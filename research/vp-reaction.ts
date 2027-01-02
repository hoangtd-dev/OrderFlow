/** Giá phản ứng với volume profile: balance (VP hôm trước) và imbalance (VP của chính nhịp tăng/giảm). */
import { mkdirSync, writeFileSync } from 'node:fs';
import type { Candle, Session } from '../server/candles.js';
import { loadBars } from './data.js';
import { flowAt, indexer } from './flow.js';
import { volumeProfile, type Profile } from './profile.js';
import { buildSessions, median, MIN_BARS, STEP } from './sessions.js';

const SPLIT = '2023';
const HOUR = 12; // số nến 5p trong 1h
const NAMES: Record<Session, string> = { asian: 'Á', london: 'London', ln: 'London+NY', newyork: 'New York' };
const bars = await loadBars();
const rows = buildSessions(bars);
const out = ['# Giá phản ứng với volume profile', '', 'Mỗi ô: **toàn bộ từ 2017** (2023–2026). "Không volume" = vạch kẻ ở vị trí trung bình của VAH/POC/VAL trong biên độ, không nhìn volume.', ''];
const table = (head: string[], body: (string | number)[][]) => out.push(`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`, ...body.map((r) => `| ${r.join(' | ')} |`), '');
const pct = (k: number, n: number) => (n ? `${Math.round((100 * k) / n)}%` : '–');
const two = <T extends { day: string }>(list: T[], f: (l: T[]) => string) => `${f(list)} (${f(list.filter((e) => e.day >= SPLIT))})`;
const share = <T extends { day: string }>(list: T[], pick: (e: T) => boolean) => two(list, (l) => pct(l.filter(pick).length, l.length));
const count = <T extends { day: string }>(list: T[]) => two(list, (l) => String(l.length));

// ---------- Balance ----------
interface Day { day: string; bars: Candle[]; high: number; low: number; open: number; close: number; n: number | null; profile: Profile | null }
const grouped = new Map<string, { bars: Candle[]; expected: number }>();
for (const r of rows) {
  const g = grouped.get(r.day) ?? grouped.set(r.day, { bars: [], expected: 0 }).get(r.day)!;
  for (const b of r.bars) g.bars.push(b);
  g.expected += r.expected;
}
const days: Day[] = [];
const ranges: number[] = [];
for (const [day, g] of grouped) {
  const full = g.bars.length >= MIN_BARS * g.expected && g.expected > 200;
  let [high, low] = [-Infinity, Infinity];
  for (const b of g.bars) [high, low] = [Math.max(high, b.high), Math.min(low, b.low)];
  days.push({ day, bars: g.bars, high, low, open: g.bars[0]?.open, close: g.bars[g.bars.length - 1]?.close, n: ranges.length >= 20 ? median(ranges.slice(-20)) : null, profile: full ? volumeProfile(g.bars) : null });
  if (full) ranges.push(Math.log(high / low));
}
/** Vị trí trung vị của VAH/POC/VAL trong biên độ, chỉ tính tới 2022. */
const fractions = (list: { high: number; low: number; p: Profile }[], up = true) =>
  Object.fromEntries((['vah', 'poc', 'val'] as const).map((k) => [k, median(list.map(({ high, low, p }) => (Math.log(p[k] / low) / Math.log(high / low))).map((v) => (up ? v : 1 - v)))])) as unknown as Profile;
const place = (high: number, low: number, f: Profile, up = true): Profile => {
  const at = (v: number) => low * Math.exp((up ? v : 1 - v) * Math.log(high / low));
  return { vah: at(f.vah), poc: at(f.poc), val: at(f.val) };
};
const dayFraction = fractions(days.filter((d) => d.profile && d.day < SPLIT).map((d) => ({ high: d.high, low: d.low, p: d.profile! })));

type Kind = 'trong range' | 'quét giả' | 'phá rồi quay lại' | 'phá thật';
const KINDS: Kind[] = ['trong range', 'quét giả', 'phá rồi quay lại', 'phá thật'];
interface Balance { day: string; kind: Kind; edge: 'vah' | 'val' | null; poc: boolean; far: boolean; both: boolean; run: number }
/** Mở trong vùng giá trị. Ra ngoài = vượt mép quá 5% biên độ thường ngày. Giữ = 12 nến 5p liền đóng ngoài mép. */
function react(list: Candle[], p: Profile, n: number, day: string): Balance | null {
  const open = list[0].open;
  if (open > p.vah || open < p.val) return null;
  const tol = Math.exp(0.05 * n);
  const first = list.findIndex((b) => b.high > p.vah * tol || b.low < p.val / tol);
  const close = list[list.length - 1].close;
  if (first < 0) return { day, kind: 'trong range', edge: null, poc: false, far: false, both: false, run: 0 };
  const edge = list[first].high > p.vah * tol ? 'vah' : 'val';
  let up = 0, down = 0, held = false;
  for (const b of list) {
    up = b.close > p.vah ? up + 1 : 0;
    down = b.close < p.val ? down + 1 : 0;
    held ||= up >= HOUR || down >= HOUR;
  }
  const rest = list.slice(first + 1);
  const hit = (level: number) => rest.some((b) => (edge === 'vah' ? b.low <= level : b.high >= level));
  const both = list.some((b) => b.high > p.vah * tol) && list.some((b) => b.low < p.val / tol);
  const outside = close > p.vah || close < p.val;
  const run = edge === 'vah' ? Math.max(...list.map((b) => b.high)) / p.vah - 1 : 1 - Math.min(...list.map((b) => b.low)) / p.val;
  return { day, kind: !held ? 'quét giả' : outside ? 'phá thật' : 'phá rồi quay lại', edge, poc: hit(p.poc), far: hit(edge === 'vah' ? p.val : p.vah), both, run };
}
const dayType = (d: Day) => {
  const m = Math.abs(Math.log(d.close / d.open)) / d.n!;
  return m < 0.5 ? 'êm' : m < 1 ? 'nhẹ' : 'mạnh';
};
const groups: Record<string, { real: Balance[]; line: Balance[] }> = {};
const bySession: Record<string, Balance[]> = {};
const byWidth: Record<string, Balance[]> = {};
for (let i = 1; i < days.length; i++) {
  const [y, d] = [days[i - 1], days[i]];
  if (!y.profile || !d.profile || !y.n || !d.n || Date.parse(d.day) - Date.parse(y.day) !== 86_400_000) continue;
  const type = dayType(y);
  const g = (groups[type] ??= { real: [], line: [] });
  const r = react(d.bars, y.profile, d.n, d.day);
  const l = react(d.bars, place(y.high, y.low, dayFraction), d.n, d.day);
  if (r) g.real.push(r);
  if (l) g.line.push(l);
  if (type !== 'êm') continue;
  const width = Math.log(y.high / y.low) / y.n;
  if (r) (byWidth[width < 0.8 ? 'hẹp (dưới 0,8 lần)' : width < 1.3 ? 'vừa (0,8–1,3 lần)' : 'rộng (trên 1,3 lần)'] ??= []).push(r);
  for (const s of rows.filter((x) => x.day === d.day && x.state)) {
    const e = react(s.bars, y.profile, d.n, d.day);
    if (e) (bySession[s.session] ??= []).push(e);
  }
}
const kindCells = (l: Balance[]) => KINDS.map((k) => share(l, (e) => e.kind === k));
out.push('## Balance: hôm nay mở trong vùng giá trị hôm trước', '', 'Quét giả = ra ngoài mép nhưng chưa từng giữ đủ 1h. Phá thật = giữ từ 1h và cuối ngày đóng ngoài.', '');
table(['Hôm trước', 'Số ngày', ...KINDS], ['êm', 'nhẹ', 'mạnh'].flatMap((t) => [[`**${t}**`, count(groups[t].real), ...kindCells(groups[t].real)], [`${t}, không volume`, count(groups[t].line), ...kindCells(groups[t].line)]]));
out.push('### Hôm trước êm, theo độ rộng hôm trước', '');
table(['Hôm trước', 'Số ngày', ...KINDS], Object.entries(byWidth).map(([k, l]) => [k, count(l), ...kindCells(l)]));
out.push('### Hôm trước êm, tính trong từng phiên (phiên mở trong vùng giá trị)', '');
table(['Phiên', 'Số phiên', ...KINDS], (Object.keys(NAMES) as Session[]).map((s) => [NAMES[s], count(bySession[s]), ...kindCells(bySession[s])]));
out.push('### Hôm trước êm: sau khi ra khỏi mép đầu tiên', '');
const med = (l: number[]) => (l.length ? median(l) : NaN);
table(['Ra khỏi', 'Số ngày', 'quét giả', 'phá rồi quay lại', 'phá thật', 'sau đó về POC trong ngày', 'sang mép kia trong ngày', 'đi xa nhất khỏi mép (trung vị)'], (['vah', 'val'] as const).flatMap((edge) => (['real', 'line'] as const).map((src) => {
  const l = groups['êm'][src].filter((e) => e.edge === edge);
  return [`${edge.toUpperCase()}${src === 'line' ? ', không volume' : ''}`, count(l), ...KINDS.slice(1).map((k) => share(l, (e) => e.kind === k)), share(l, (e) => e.poc), share(l, (e) => e.far), two(l, (x) => `${(100 * med(x.map((e) => e.run))).toFixed(1)}%`)];
})));

// ---------- Imbalance ----------
const indexAt = indexer(bars);
interface Leg { day: string; dir: 1 | -1; size: string; p: Profile; high: number; low: number; close: number; from: number }
const SIZES = ['nhẹ', 'mạnh', 'rất mạnh'];
const legs: Leg[] = [];
for (const r of rows) {
  if (!r.state || !r.n || Math.abs(r.ret) < 0.5 * r.n) continue;
  const dir = r.ret > 0 ? 1 : -1;
  const from = indexAt(r.bars[r.bars.length - 1].time + STEP);
  const back = bars.slice(indexAt(r.bars[r.bars.length - 1].time + STEP - 24 * 3_600_000), from);
  // Nhịp bắt đầu ở đáy thấp nhất (tăng) hoặc đỉnh cao nhất (giảm) trong 24h trước khi phiên đóng.
  let start = 0;
  back.forEach((b, i) => { if (dir > 0 ? b.low < back[start].low : b.high > back[start].high) start = i; });
  const leg = back.slice(start);
  const p = leg.length >= HOUR ? volumeProfile(leg) : null;
  if (!p || from + 72 * HOUR > bars.length) continue;
  const m = Math.abs(r.ret) / r.n;
  legs.push({ day: r.day, dir, size: m < 1 ? 'nhẹ' : m < 2 ? 'mạnh' : 'rất mạnh', p, high: Math.max(...leg.map((b) => b.high)), low: Math.min(...leg.map((b) => b.low)), close: r.close, from });
}
const legFraction = { 1: fractions(legs.filter((l) => l.dir > 0 && l.day < SPLIT)), [-1]: fractions(legs.filter((l) => l.dir < 0 && l.day < SPLIT), false) } as Record<1 | -1, Profile>;
interface Path { day: string; outside: boolean; outPoc: boolean; near: number; poc: number; far: number; extreme: number; start: number; react: string; pocReact: string }
function follow(l: Leg, p: Profile): Path {
  // Nhịp tăng: mép gần là VAH, mép xa là VAL. Nhịp giảm thì ngược lại.
  const [near, far] = l.dir > 0 ? [p.vah, p.val] : [p.val, p.vah];
  const top = l.dir > 0 ? l.high : l.low;
  const origin = l.dir > 0 ? l.low : l.high;
  const touch = (b: Candle, level: number) => (l.dir > 0 ? b.low <= level : b.high >= level);
  const beyond = (b: Candle) => (l.dir > 0 ? b.high > top : b.low < top);
  const path = bars.slice(l.from, l.from + 72 * HOUR);
  const time = (f: (b: Candle) => boolean) => { const i = path.findIndex(f); return i < 0 ? Infinity : (i + 1) / HOUR; };
  const t = { near: time((b) => touch(b, near)), poc: time((b) => touch(b, p.poc)), far: time((b) => touch(b, far)), extreme: time(beyond), start: time((b) => touch(b, origin)) };
  const after = (at: number, goal: number) => {
    if (at > 48) return '';
    for (const b of path.slice(Math.round(at * HOUR), Math.round(at * HOUR) + 24 * HOUR)) {
      const [go, through] = [beyond(b), touch(b, goal)];
      if (go && through) return '';
      if (go) return 'đi tiếp';
      if (through) return 'xuyên';
    }
    return 'kẹt giữa';
  };
  return { day: l.day, outside: l.dir > 0 ? l.close > near : l.close < near, outPoc: l.dir > 0 ? l.close > p.poc : l.close < p.poc, ...t, react: after(t.near, far), pocReact: after(t.poc, origin) };
}
out.push('## Imbalance: VP của chính nhịp tăng/giảm', '', 'Nhịp = từ đáy (tăng) hoặc đỉnh (giảm) trong 24h tới lúc phiên mạnh đóng. Nhẹ / mạnh / rất mạnh = phiên chạy 0,5–1 / 1–2 / trên 2 lần biên độ bình thường. Giờ tính từ lúc phiên đóng.', '');
for (const dir of [1, -1] as const) {
  const [nearName, farName] = dir > 0 ? ['VAH', 'VAL'] : ['VAL', 'VAH'];
  const f = legFraction[dir];
  const sets = SIZES.flatMap((size) => {
    const l = legs.filter((x) => x.dir === dir && x.size === size);
    return [[`**${size}**`, l.map((x) => follow(x, x.p))], [`${size}, không volume`, l.map((x) => follow(x, place(x.high, x.low, f, dir > 0)))]] as [string, Path[]][];
  });
  out.push(`### Nhịp ${dir > 0 ? 'tăng' : 'giảm'}: giá có ${dir > 0 ? 'chỉnh về' : 'hồi về'} vùng giá trị của nhịp không`, '', `Mép gần là ${nearName}, mép xa là ${farName}. Chỉ tính các nhịp lúc đóng phiên giá còn ở ngoài ${nearName}.`, '');
  const outside = sets.map(([n, l]) => [n, l.filter((e) => e.outside)] as const);
  table(['Nhịp', 'Số lần', `Đóng ngoài ${nearName}`, `Về ${nearName} trong 4h`, '12h', '24h', '72h', `${dir > 0 ? 'Đỉnh' : 'Đáy'} mới trước khi về ${nearName}`], outside.map(([n, l], i) => [n, count(l), share(sets[i][1], (e) => e.outside), ...[4, 12, 24, 72].map((h) => share(l, (e) => e.near <= h)), share(l, (e) => e.extreme < e.near)]));
  out.push(`Về tới POC và ${farName}, tính các nhịp lúc đóng phiên giá chưa qua POC:`, '');
  table(['Nhịp', 'Số lần', 'POC trong 12h', '24h', '72h', `${farName} trong 12h`, '24h', '72h', 'Xoá hết nhịp trong 72h'], sets.map(([n, all]) => [n, all.filter((e) => e.outPoc)] as const).map(([n, l]) => [n, count(l), ...[12, 24, 72].map((h) => share(l, (e) => e.poc <= h)), ...[12, 24, 72].map((h) => share(l, (e) => e.far <= h)), share(l, (e) => e.start <= 72)]));
  out.push('Khi đã chạm, 24h sau đó:', '');
  table(['Nhịp', `Chạm ${nearName}: số lần`, 'đi tiếp (đỉnh/đáy mới)', `xuyên tới ${farName}`, 'kẹt giữa', 'Chạm POC: số lần', 'đi tiếp', 'xoá hết nhịp', 'kẹt giữa'], sets.map(([n, l]) => {
    const a = l.filter((e) => e.outside && e.react);
    const b = l.filter((e) => e.outPoc && e.pocReact);
    return [n, count(a), ...['đi tiếp', 'xuyên', 'kẹt giữa'].map((k) => share(a, (e) => e.react === k)), count(b), ...['đi tiếp', 'xuyên', 'kẹt giữa'].map((k) => share(b, (e) => e.pocReact === k))];
  }));
}
// ---------- Delta và volume lúc chạm ----------
const DAY = 86_400_000;
const flow = (i: number, dir: number) => flowAt(bars, indexAt, i, dir);
interface Hit { day: string; volume: string; delta: string; result: string }
const VOLUMES = ['yếu', 'trung bình', 'mạnh'];
const DELTAS = ['cùng chiều', 'gần 0', 'ngược chiều'];
function flowTables(hits: Hit[], results: string[]) {
  const row = (name: string[], l: Hit[]) => [...name, count(l), ...results.map((r) => share(l, (e) => e.result === r))];
  table(['Volume', 'Delta', 'Số lần', ...results], [
    row(['**mọi lần**', ''], hits),
    ...VOLUMES.map((v) => row([v, 'bất kỳ'], hits.filter((h) => h.volume === v))),
    ...DELTAS.map((d) => row(['bất kỳ', d], hits.filter((h) => h.delta === d))),
    ...VOLUMES.flatMap((v) => DELTAS.map((d) => row([v, d], hits.filter((h) => h.volume === v && h.delta === d)))),
  ]);
}

const breaks: Hit[] = [];
for (let i = 1; i < days.length; i++) {
  const [y, d] = [days[i - 1], days[i]];
  if (!y.profile || !d.profile || !y.n || !d.n || Date.parse(d.day) - Date.parse(y.day) !== DAY || dayType(y) !== 'êm') continue;
  const p = y.profile;
  if (d.open > p.vah || d.open < p.val) continue;
  const tol = Math.exp(0.05 * d.n);
  const b = d.bars.find((x) => x.high > p.vah * tol || x.low < p.val / tol);
  if (!b) continue;
  const dir = b.high > p.vah * tol ? 1 : -1;
  const at = indexAt(b.time);
  const f = flow(at, dir);
  const next = bars.slice(at + 1, at + 1 + 4 * HOUR);
  if (!f || next.length < 4 * HOUR) continue;
  const out4 = (x: Candle) => (dir > 0 ? x.close > p.vah : x.close < p.val);
  let run = 0, held = false;
  for (const x of next) { run = out4(x) ? run + 1 : 0; held ||= run >= HOUR; }
  breaks.push({ day: d.day, ...f, result: !held ? 'quét giả' : out4(next[next.length - 1]) ? 'phá thật' : 'phá rồi quay lại' });
}
out.push('## Delta và volume lúc chạm', '', 'Lấy 15 phút tới hết nến chạm. Volume so với cùng khung giờ 20 ngày trước: yếu dưới 0,8 lần, mạnh từ 1,5 lần. Delta gần 0 khi dưới 10% volume.', '');
out.push('### Balance (hôm trước êm): lúc ra khỏi VAH/VAL, 4h sau đó', '', 'Delta "cùng chiều" = theo chiều cú phá. Ở đây xét 4h sau cú phá, không phải cuối ngày.', '');
flowTables(breaks, ['quét giả', 'phá rồi quay lại', 'phá thật']);

for (const [level, goal, title] of [['near', 'react', 'mép gần (tăng: VAH, giảm: VAL)'], ['poc', 'pocReact', 'POC của nhịp']] as const) {
  const hits: (Hit & { size: string; deep: boolean })[] = [];
  const seen = new Set<number>();
  for (const l of legs) {
    const e = follow(l, l.p);
    if (!e[goal] || !(level === 'near' ? e.outside : e.outPoc) || e[level] > 48) continue;
    const at = l.from + Math.round(e[level] * HOUR) - 1;
    if (seen.has(at)) continue; // các nhịp chồng nhau cùng một lần chạm
    seen.add(at);
    const f = flow(at, -l.dir);
    const depth = Math.abs(Math.log((l.dir > 0 ? l.high : l.low) / l.p.poc)) / Math.log(l.high / l.low);
    if (f) hits.push({ day: l.day, ...f, result: e[goal], size: l.size, deep: depth > 0.4 });
  }
  out.push(`### Imbalance: lúc giá về ${title}, 24h sau đó`, '', `Delta "cùng chiều" = theo chiều nhịp hồi (ngược nhịp chính). "Xuyên" = ${level === 'near' ? 'tới mép xa' : 'xoá hết nhịp'}.`, '');
  flowTables(hits, ['đi tiếp', 'xuyên', 'kẹt giữa']);
  out.push('Kiểm tra: volume mạnh và yếu có còn khác nhau khi cùng cỡ nhịp và cùng vị trí mức không', '');
  table(['Nhịp', 'Mức nằm', 'Volume', 'Số lần', 'đi tiếp', 'xuyên'], SIZES.slice(0, 2).flatMap((z) => [false, true].flatMap((deep) => ['yếu', 'mạnh'].map((v) => {
    const l = hits.filter((h) => h.size === z && h.deep === deep && h.volume === v);
    return [z, deep ? 'sâu (trên 40% nhịp)' : 'nông', v, count(l), share(l, (e) => e.result === 'đi tiếp'), share(l, (e) => e.result === 'xuyên')];
  }))));
}

mkdirSync('research/.cache', { recursive: true });
writeFileSync('research/.cache/phan-ung-vp.md', out.join('\n') + '\n');
console.log(out.join('\n'));

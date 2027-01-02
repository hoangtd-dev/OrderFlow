/** Bản đồ đọc chart: lúc mở mỗi phiên, chart là balance hay imbalance → phiên đó thường chạy ra sao, phản ứng với VP, rồi phiên kế. */
import { mkdirSync, writeFileSync } from 'node:fs';
import type { Candle, Session } from '../server/candles.js';
import { loadBars } from './data.js';
import { flowAt, indexer } from './flow.js';
import { volumeProfile, type Profile } from './profile.js';
import { buildSessions, median, MIN_BARS, type SessionRow } from './sessions.js';

const NAMES: [Session, string][] = [['asian', 'Á'], ['london', 'London'], ['ln', 'London+NY'], ['newyork', 'New York']];
const HOUR = 12;
const bars = await loadBars();
const rows = buildSessions(bars);
const indexAt = indexer(bars);

// Biên độ ngày thường và VP của từng ngày giao dịch
const days = new Map<string, { n: number | null; profile: Profile | null; range: number | null }>();
{
  const grouped = new Map<string, SessionRow[]>();
  for (const r of rows) (grouped.get(r.day) ?? grouped.set(r.day, []).get(r.day)!).push(r);
  const ranges: number[] = [];
  for (const [day, list] of grouped) {
    const all = list.flatMap((r) => r.bars);
    const expected = list.reduce((s, r) => s + r.expected, 0);
    const full = expected > 200 && all.length >= MIN_BARS * expected;
    const live = list.filter((r) => r.bars.length);
    const range = full ? Math.log(Math.max(...live.map((r) => r.high)) / Math.min(...live.map((r) => r.low))) : null;
    days.set(day, { n: ranges.length >= 20 ? median(ranges.slice(-20)) : null, profile: full ? volumeProfile(all) : null, range });
    if (range !== null) ranges.push(range);
  }
}
const yesterday = (day: string) => new Date(Date.parse(`${day}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

type Shape = 'balance hẹp' | 'balance rộng' | 'imbalance vừa' | 'imbalance mạnh';
interface Play {
  row: SessionRow;
  i: number;
  shape: Shape;
  /** chiều của 24h trước: 1 tăng, -1 giảm */
  dir: 1 | -1;
  kind: string;
  widthPct: number;
  /** Độ rộng 4 phiên trước, và biên độ ngày hôm trước, đều chia cho mức bình thường. */
  width: number;
  prev: number | null;
  balance: { where: string; kind: string; edge: 1 | -1 | 0; poc: boolean } | null;
  leg: { at: string; result: string; extreme: boolean; near: boolean; poc: boolean; origin: boolean } | null;
}

const kindOf = (r: SessionRow, dir: number) => (Math.abs(r.ret) < 0.5 * r.n! ? (r.range >= 1.3 * r.n! ? 'giằng co' : 'êm') : r.ret * dir > 0 ? 'mạnh cùng chiều' : 'mạnh ngược chiều');

/** Phản ứng trong phiên với vùng giá trị hôm trước. */
function inBalance(list: Candle[], p: Profile, n: number): Play['balance'] {
  const tol = Math.exp(0.05 * n);
  const open = list[0].open;
  const close = list[list.length - 1].close;
  const where = open > p.vah ? 'trên VAH' : open < p.val ? 'dưới VAL' : 'trong';
  const poc = list.some((b) => b.low <= p.poc && b.high >= p.poc);
  if (where !== 'trong') {
    const back = where === 'trên VAH' ? p.vah : p.val;
    const side = where === 'trên VAH' ? 1 : -1;
    const touched = list.some((b) => (side > 0 ? b.low <= back : b.high >= back));
    const inside = (close - back) * side < 0;
    return { where, kind: !touched ? 'ở ngoài, không về mép' : inside ? 'quay vào vùng' : 'về mép rồi bật ra', edge: side, poc };
  }
  const first = list.find((b) => b.high > p.vah * tol || b.low < p.val / tol);
  if (!first) return { where, kind: 'trong range', edge: 0, poc };
  let up = 0, down = 0, held = false;
  for (const b of list) {
    up = b.close > p.vah ? up + 1 : 0;
    down = b.close < p.val ? down + 1 : 0;
    held ||= up >= HOUR || down >= HOUR;
  }
  const outside = close > p.vah ? 1 : close < p.val ? -1 : 0;
  return { where, kind: !held ? 'quét giả' : outside ? 'phá thật' : 'phá rồi quay lại', edge: outside || (first.high > p.vah * tol ? 1 : -1), poc };
}

interface Leg { p: Profile; top: number; origin: number; near: number; far: number }
function legBefore(from: number, dir: 1 | -1): Leg | null {
  const back = bars.slice(indexAt(bars[from].time - 24 * 3_600_000), from);
  let start = 0;
  back.forEach((b, k) => { if (dir > 0 ? b.low < back[start].low : b.high > back[start].high) start = k; });
  const leg = back.slice(start);
  const p = leg.length >= HOUR ? volumeProfile(leg) : null;
  if (!p) return null;
  const high = Math.max(...leg.map((b) => b.high));
  const low = Math.min(...leg.map((b) => b.low));
  return dir > 0 ? { p, top: high, origin: low, near: p.vah, far: p.val } : { p, top: low, origin: high, near: p.val, far: p.vah };
}

const plays: Play[] = [];
const legs = new Map<number, Leg>();
for (let i = 4; i < rows.length; i++) {
  const row = rows[i];
  const last = rows.slice(i - 4, i);
  const day = days.get(row.day);
  if (!row.state || last.some((r) => !r.state) || !day?.n) continue;
  const move = Math.log(last[3].close / last[0].open) / day.n;
  const width = last.reduce((s, r) => s + r.range / r.n!, 0) / 4;
  const dir = move >= 0 ? 1 : -1;
  const shape: Shape = Math.abs(move) < 0.5 ? (width < 1.1 ? 'balance hẹp' : 'balance rộng') : Math.abs(move) < 1 ? 'imbalance vừa' : 'imbalance mạnh';
  const play: Play = { row, i, shape, dir, kind: kindOf(row, dir), widthPct: (row.high / row.low - 1) * 100, width, prev: (days.get(yesterday(row.day))?.range ?? NaN) / day.n || null, balance: null, leg: null };
  if (shape.startsWith('balance')) {
    const p = days.get(yesterday(row.day))?.profile;
    if (p) play.balance = inBalance(row.bars, p, day.n);
  } else {
    const from = indexAt(row.bars[0].time);
    const leg = legBefore(from, dir);
    if (leg) {
      legs.set(i, leg);
      const back = (b: Candle, level: number) => (dir > 0 ? b.low <= level : b.high >= level);
      const past = (price: number, level: number) => (price - level) * dir <= 0;
      const open = row.bars[0].open;
      const extreme = row.bars.some((b) => (dir > 0 ? b.high > leg.top : b.low < leg.top));
      const hit = (level: number) => row.bars.some((b) => back(b, level));
      const close = row.close;
      play.leg = {
        at: !past(open, leg.near) ? 'ngoài mép gần' : !past(open, leg.p.poc) ? 'giữa mép gần và POC' : 'đã qua POC',
        result: (close - leg.top) * dir > 0 ? 'đóng vượt đỉnh/đáy nhịp' : !past(close, leg.near) ? 'giữ ngoài vùng' : !past(close, leg.far) ? 'đóng trong vùng giá trị' : 'mất cả vùng',
        extreme, near: hit(leg.near), poc: hit(leg.p.poc), origin: hit(leg.origin),
      };
    }
  }
  plays.push(play);
}

const out = ['# Bản đồ balance / imbalance', '', 'Mỗi ô: toàn bộ từ 2017 (2023–2026).', ''];
const table = (head: string[], body: (string | number)[][]) => out.push(`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`, ...body.map((r) => `| ${r.join(' | ')} |`), '');
const recent = (l: Play[]) => l.filter((p) => p.row.day >= '2023');
const pct = (l: Play[], f: (p: Play) => boolean) => (l.length ? `${Math.round((100 * l.filter(f).length) / l.length)}%` : '–');
const share = (l: Play[], f: (p: Play) => boolean) => `${pct(l, f)} (${pct(recent(l), f)})`;
const count = (l: Play[]) => `${l.length} (${recent(l).length})`;
const SHAPES: Shape[] = ['balance hẹp', 'balance rộng', 'imbalance vừa', 'imbalance mạnh'];
const KINDS = ['êm', 'giằng co', 'mạnh cùng chiều', 'mạnh ngược chiều'];
const of = (shape: string, s?: Session) => plays.filter((p) => p.shape.startsWith(shape) && (!s || p.row.session === s));
const width26 = (l: Play[]) => { const v = l.filter((p) => p.row.day >= '2025').map((p) => p.widthPct); return v.length ? `${median(v).toFixed(2)}%` : '–'; };

out.push('## Chart đang ở dạng nào, và phiên đó chạy ra sao', '');
table(['Phiên', 'Dạng lúc mở', 'Số lần', ...KINDS, 'Biên độ 2025–26'], NAMES.flatMap(([s, name]) => SHAPES.map((z) => { const l = of(z, s); return [name, z, count(l), ...KINDS.map((k) => share(l, (p) => p.kind === k)), width26(l)]; })));
table(['Dạng lúc mở (mọi phiên)', 'Số lần', 'phiên kế: balance hẹp', 'balance rộng', 'imbalance cùng chiều', 'imbalance đổi chiều'], SHAPES.map((z) => {
  const byIndex = new Map(plays.map((p) => [p.i, p]));
  const l = of(z).filter((p) => byIndex.has(p.i + 1));
  const n = (p: Play) => byIndex.get(p.i + 1)!;
  return [z, count(l), share(l, (p) => n(p).shape === 'balance hẹp'), share(l, (p) => n(p).shape === 'balance rộng'), share(l, (p) => n(p).shape.startsWith('imb') && n(p).dir === p.dir), share(l, (p) => n(p).shape.startsWith('imb') && n(p).dir !== p.dir)];
}));

out.push('## Balance: phiên mở ở đâu so với VP hôm trước, rồi làm gì', '');
const INSIDE = ['trong range', 'quét giả', 'phá rồi quay lại', 'phá thật'];
const OUTSIDE = ['ở ngoài, không về mép', 'về mép rồi bật ra', 'quay vào vùng'];
table(['Phiên', 'Mở trong vùng: số lần', ...INSIDE, 'chạm POC'], NAMES.flatMap(([s, name]) => ['balance hẹp', 'balance rộng'].map((z) => { const l = of(z, s).filter((p) => p.balance?.where === 'trong'); return [`${name}, ${z}`, count(l), ...INSIDE.map((k) => share(l, (p) => p.balance!.kind === k)), share(l, (p) => p.balance!.poc)]; })));
table(['Phiên', 'Mở ngoài vùng: số lần', ...OUTSIDE, 'chạm POC'], NAMES.map(([s, name]) => { const l = of('balance', s).filter((p) => p.balance && p.balance.where !== 'trong'); return [name, count(l), ...OUTSIDE.map((k) => share(l, (p) => p.balance!.kind === k)), share(l, (p) => p.balance!.poc)]; }));

out.push('### Balance: phiên này làm xong thì phiên kế ra sao', '', 'Chiều tính theo phía giá ra khỏi vùng. "Trở lại vùng" = phiên kế có lúc chạm lại mép vừa phá.', '');
const nextRow = (p: Play) => (rows[p.i + 1]?.state ? rows[p.i + 1] : null);
table(['Phiên', 'Vừa xong', 'Số lần', 'phiên kế: êm', 'giằng co', 'mạnh theo chiều phá', 'mạnh ngược lại'], NAMES.flatMap(([s, name]) => INSIDE.map((k) => {
  const l = of('balance', s).filter((p) => p.balance?.where === 'trong' && p.balance.kind === k && nextRow(p));
  const kind = (p: Play) => kindOf(nextRow(p)!, p.balance!.edge || 1);
  return [name, k, count(l), share(l, (p) => kind(p) === 'êm'), share(l, (p) => kind(p) === 'giằng co'), ...(k === 'trong range' ? [share(l, (p) => kind(p).startsWith('mạnh')) + ' (hai chiều)', '–'] : [share(l, (p) => kind(p) === 'mạnh cùng chiều'), share(l, (p) => kind(p) === 'mạnh ngược chiều')])];
})));

out.push('## Imbalance: phiên mở ở đâu so với VP của nhịp, rồi làm gì', '');
for (const [dir, word] of [[1, 'tăng'], [-1, 'giảm']] as const) {
  const [near, far] = dir > 0 ? ['VAH', 'VAL'] : ['VAL', 'VAH'];
  const extreme = dir > 0 ? 'đỉnh' : 'đáy';
  out.push(`### Nhịp ${word} (mép gần ${near}, mép xa ${far})`, '');
  table(['Phiên', 'Nhịp', 'Mở ở', 'Số lần', `tạo ${extreme} mới`, `chạm ${near}`, 'chạm POC', 'xoá hết nhịp', `đóng vượt ${extreme}`, 'đóng ngoài vùng', 'đóng trong vùng', 'mất cả vùng'], NAMES.flatMap(([s, name]) => ['imbalance vừa', 'imbalance mạnh'].flatMap((z) => ['ngoài mép gần', 'giữa mép gần và POC', 'đã qua POC'].map((at) => {
    const l = of(z, s).filter((p) => p.dir === dir && p.leg?.at === at);
    return [name, z.slice(10), at.replace('mép gần', near), count(l), share(l, (p) => p.leg!.extreme), at === 'ngoài mép gần' ? share(l, (p) => p.leg!.near) : '–', at === 'đã qua POC' ? '–' : share(l, (p) => p.leg!.poc), share(l, (p) => p.leg!.origin), ...['đóng vượt đỉnh/đáy nhịp', 'giữ ngoài vùng', 'đóng trong vùng giá trị', 'mất cả vùng'].map((k) => share(l, (p) => p.leg!.result === k))];
  }))));
}
out.push('### Imbalance: phiên này làm xong thì phiên kế ra sao', '', '"Tạo đỉnh/đáy mới" và "xoá nhịp" tính trong phiên kế, theo nhịp đang chạy.', '');
const RESULTS = ['đóng vượt đỉnh/đáy nhịp', 'giữ ngoài vùng', 'đóng trong vùng giá trị', 'mất cả vùng'];
table(['Phiên', 'Nhịp', 'Vừa xong', 'Số lần', 'phiên kế: êm', 'mạnh theo nhịp', 'mạnh ngược nhịp', 'tạo đỉnh/đáy mới của nhịp'], NAMES.flatMap(([s, name]) => ([[1, 'tăng'], [-1, 'giảm']] as const).flatMap(([dir, word]) => RESULTS.map((k) => {
  const l = of('imbalance', s).filter((p) => p.dir === dir && p.leg?.result === k && nextRow(p));
  const beyond = (p: Play) => { const t = dir > 0 ? Math.max(legs.get(p.i)!.top, p.row.high) : Math.min(legs.get(p.i)!.top, p.row.low); const n = nextRow(p)!; return dir > 0 ? n.high > t : n.low < t; };
  return [name, word, k, count(l), share(l, (p) => kindOf(nextRow(p)!, dir) === 'êm'), share(l, (p) => kindOf(nextRow(p)!, dir) === 'mạnh cùng chiều'), share(l, (p) => kindOf(nextRow(p)!, dir) === 'mạnh ngược chiều'), share(l, beyond)];
}))));

out.push('## Bản gọn', '');
const both = (s: Session) => of('balance', s).filter((p) => p.balance);
table(['Balance', 'Số lần', 'êm', 'mạnh', 'mở trong vùng', ...INSIDE], NAMES.map(([s, name]) => { const l = both(s); const i = l.filter((p) => p.balance!.where === 'trong'); return [name, count(l), share(l, (p) => p.kind === 'êm'), share(l, (p) => p.kind.startsWith('mạnh')), share(l, (p) => p.balance!.where === 'trong'), ...INSIDE.map((k) => share(i, (p) => p.balance!.kind === k))]; }));
table(['Balance, mọi phiên: vừa xong', 'Số lần', 'phiên kế êm', 'mạnh theo chiều phá', 'mạnh ngược'], INSIDE.map((k) => { const l = of('balance').filter((p) => p.balance?.where === 'trong' && p.balance.kind === k && nextRow(p)); const e = (p: Play) => kindOf(nextRow(p)!, p.balance!.edge || 1); return [k, count(l), share(l, (p) => e(p) === 'êm'), share(l, (p) => e(p) === 'mạnh cùng chiều'), share(l, (p) => e(p) === 'mạnh ngược chiều')]; }));
table(['Imbalance', 'Mở ở', 'Số lần', 'đỉnh/đáy mới', 'chạm mép gần', 'chạm POC', 'đóng vượt cực trị', 'đóng ngoài vùng', 'đóng trong vùng', 'mất cả vùng'], NAMES.flatMap(([s, name]) => ['ngoài mép gần', 'giữa mép gần và POC', 'đã qua POC'].map((at) => { const l = of('imbalance', s).filter((p) => p.leg?.at === at); return [name, at, count(l), share(l, (p) => p.leg!.extreme), share(l, (p) => p.leg!.near), share(l, (p) => p.leg!.poc), ...RESULTS.map((k) => share(l, (p) => p.leg!.result === k))]; })));
table(['Imbalance, vừa xong', 'Phiên', 'Số lần', 'phiên kế êm', 'mạnh theo nhịp', 'mạnh ngược', 'đỉnh/đáy mới'], RESULTS.flatMap((k) => [null, ...NAMES].map((x) => { const l = of('imbalance', x?.[0]).filter((p) => p.leg?.result === k && nextRow(p)); const beyond = (p: Play) => { const d = p.dir; const t = d > 0 ? Math.max(legs.get(p.i)!.top, p.row.high) : Math.min(legs.get(p.i)!.top, p.row.low); const n = nextRow(p)!; return d > 0 ? n.high > t : n.low < t; }; return [k, x?.[1] ?? 'mọi phiên', count(l), share(l, (p) => kindOf(nextRow(p)!, p.dir) === 'êm'), share(l, (p) => kindOf(nextRow(p)!, p.dir) === 'mạnh cùng chiều'), share(l, (p) => kindOf(nextRow(p)!, p.dir) === 'mạnh ngược chiều'), share(l, beyond)]; })));
// Sau 24h không còn phiên nào chung với cửa sổ cũ, nên phép chuyển dạng này không bị chồng dữ liệu
const at4 = new Map(plays.map((p) => [p.i, p]));
table(['Dạng lúc mở', 'Số lần', '24h sau: balance', 'imbalance cùng chiều', 'imbalance ngược chiều'], [...SHAPES, null].map((z) => { const l = (z ? of(z) : plays).filter((p) => at4.has(p.i + 4)); const n = (p: Play) => at4.get(p.i + 4)!; return [z ?? 'mọi lúc', count(l), share(l, (p) => n(p).shape.startsWith('bal')), share(l, (p) => n(p).shape.startsWith('imb') && n(p).dir === p.dir), share(l, (p) => n(p).shape.startsWith('imb') && n(p).dir !== p.dir)]; }));

// Volume/delta lúc chạm POC của nhịp, theo phiên xảy ra cú chạm
out.push('### Imbalance: chạm POC của nhịp trong phiên nào, volume ra sao, 24h sau đó', '');
interface Touch { day: string; session: Session; volume: string; delta: string; result: string }
const touches: Touch[] = [];
const seen = new Set<number>();
for (const p of plays) {
  const leg = legs.get(p.i);
  if (!leg || !p.leg || p.leg.at === 'đã qua POC') continue;
  const k = p.row.bars.findIndex((b) => (p.dir > 0 ? b.low <= leg.p.poc : b.high >= leg.p.poc));
  if (k < 0) continue;
  const at = indexAt(p.row.bars[k].time);
  
  if (seen.has(at) || at + 24 * HOUR >= bars.length) continue;
  seen.add(at);
  const f = flowAt(bars, indexAt, at, -p.dir);
  if (!f) continue;
  const top = p.row.bars.slice(0, k + 1).reduce((t, b) => (p.dir > 0 ? Math.max(t, b.high) : Math.min(t, b.low)), leg.top);
  let result = 'kẹt giữa';
  for (const b of bars.slice(at + 1, at + 1 + 24 * HOUR)) {
    const go = p.dir > 0 ? b.high > top : b.low < top;
    const gone = p.dir > 0 ? b.low <= leg.origin : b.high >= leg.origin;
    if (go || gone) { result = go && gone ? 'kẹt giữa' : go ? 'đi tiếp' : 'xoá nhịp'; break; }
  }
  touches.push({ day: p.row.day, session: p.row.session, ...f, result });
}
const tShare = (l: Touch[], k: string) => { const r = l.filter((t) => t.day >= '2023'); const q = (x: Touch[]) => (x.length ? `${Math.round((100 * x.filter((t) => t.result === k).length) / x.length)}%` : '–'); return `${q(l)} (${q(r)})`; };
const tRow = (name: string, l: Touch[]) => [name, `${l.length} (${l.filter((t) => t.day >= '2023').length})`, ...['đi tiếp', 'xoá nhịp', 'kẹt giữa'].map((k) => tShare(l, k))];
table(['Chạm POC trong phiên', 'Số lần', 'đi tiếp', 'xoá nhịp', 'kẹt giữa'], [tRow('Mọi phiên', touches), ...['yếu', 'trung bình', 'mạnh'].map((v) => tRow(`Mọi phiên, volume ${v}`, touches.filter((t) => t.volume === v))), ...['cùng chiều', 'gần 0', 'ngược chiều'].map((v) => tRow(`Mọi phiên, delta ${v} nhịp hồi`, touches.filter((t) => t.delta === v))),
  ...NAMES.flatMap(([s, name]) => ['yếu', 'trung bình', 'mạnh'].map((v) => tRow(`${name}, volume ${v}`, touches.filter((t) => t.session === s && t.volume === v))))]);

mkdirSync('research/.cache', { recursive: true });
writeFileSync('research/.cache/ban-do.md', out.join('\n') + '\n');
console.log(out.join('\n'));

// Bảng tỷ lệ cho trang Dự đoán của app
const rate = (l: Play[], f: (p: Play) => boolean) => (l.length ? Math.round((100 * l.filter(f).length) / l.length) : 0);
const calm = (l: Play[]) => ({ n: l.length, calm: rate(l, (p) => p.kind === 'êm' && Math.abs(p.row.ret) < 0.5 * p.row.n!), range: l.length ? Number(median(l.map((p) => p.row.range / p.row.n!)).toFixed(2)) : 0 });
const WIDTHS = [0.8, 1.1, 1.5, 2.2];
const PREVS = [0.8, 1.2];
const bucket = (x: number, edges: number[]) => edges.filter((e) => x >= e).length;
const bySession = <T,>(f: (l: Play[]) => T) => Object.fromEntries(NAMES.map(([s]) => [s, f(plays.filter((p) => p.row.session === s))])) as Record<Session, T>;
const AT = ['ngoài mép gần', 'giữa mép gần và POC', 'đã qua POC'];
const lastRows = (s: Session, pool: 'weekday' | 'weekend') => { const l = rows.filter((r) => r.session === s && r.pool === pool && r.valid); return median(l.slice(pool === 'weekday' ? -20 : -16).map((r) => r.range)); };
const odds = {
  until: plays[plays.length - 1].row.day,
  widthEdges: WIDTHS,
  prevEdges: PREVS,
  width: bySession((l) => [0, 1, 2, 3, 4].map((w) => calm(l.filter((p) => bucket(p.width, WIDTHS) === w)))),
  prev: bySession((l) => [0, 1, 2, 3, 4].map((w) => [0, 1, 2].map((q) => calm(l.filter((p) => bucket(p.width, WIDTHS) === w && p.prev !== null && bucket(p.prev, PREVS) === q))))),
  inside: bySession((l) => { const i = l.filter((p) => p.balance?.where === 'trong'); return { n: i.length, rates: INSIDE.map((k) => rate(i, (p) => p.balance!.kind === k)) }; }),
  outside: bySession((l) => { const o = l.filter((p) => p.balance && p.balance.where !== 'trong'); return { n: o.length, rates: OUTSIDE.map((k) => rate(o, (p) => p.balance!.kind === k)) }; }),
  leg: bySession((l) => AT.map((at) => { const x = l.filter((p) => p.leg?.at === at); return { n: x.length, extreme: rate(x, (p) => p.leg!.extreme), poc: rate(x, (p) => p.leg!.poc) }; })),
  norms: { weekday: Object.fromEntries(NAMES.map(([s]) => [s, Number(lastRows(s, 'weekday').toFixed(5))])), weekend: Object.fromEntries(NAMES.map(([s]) => [s, Number(lastRows(s, 'weekend').toFixed(5))])), day: Number([...days.values()].reverse().find((d) => d.n)!.n!.toFixed(5)) },
};
writeFileSync('src/data/odds.ts', `// Sinh bởi research/playbook.ts (npm run research). Đừng sửa tay.\nexport const ODDS = ${JSON.stringify(odds)};\n`);

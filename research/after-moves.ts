/** Mô tả giá BTC sau phiên sập/tăng mạnh. Chạy từ gốc repo: npx tsx <file>. Chỉ đọc cache, không mạng. */
import { writeFileSync } from 'node:fs';
import { loadBars } from './data.js';
import { buildSessions, median, STEP } from './sessions.js';
type Row = any;
const H = 3_600_000, DAY = 24 * H;
const SES = ['asian', 'london', 'ln', 'newyork'];
const NAME: Record<string, string> = { asian: 'Á', london: 'London', ln: 'L+NY', newyork: 'NY' };
const bars = await loadBars();
const rows: Row[] = buildSessions(bars);
rows.forEach((r, i) => (r.i = i));
const out: string[] = [];
const say = (s = '') => out.push(s);
const table = (h: string[], b: (string | number)[][]) => { say(`| ${h.join(' | ')} |`); say(`|${h.map(() => '---').join('|')}|`); b.forEach((r) => say(`| ${r.join(' | ')} |`)); say(); };
const f = (v: number, d = 1) => (Number.isFinite(v) ? v.toFixed(d) : '–');
const q = (v: number[], p: number) => { const s = [...v].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const at = (time: number) => { let lo = 0, hi = bars.length; while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].time < time) lo = m + 1; else hi = m; } return lo; };
const side = (r: Row) => ['quiet', 'flat', 'chop'].includes(r.state);
const rng = (r: Row) => (r.high / r.low - 1) * 100;

// ---- chuẩn so sánh: cùng phiên, cùng loại ngày, trong ±60 ngày, bỏ chính nó
const groups = new Map<string, Row[]>();
for (const r of rows) if (r.state) { const k = `${r.session} ${r.pool}`; (groups.get(k) ?? groups.set(k, []).get(k)!).push(r); }
const near = (r: Row): Row[] => (r.near ??= groups.get(`${r.session} ${r.pool}`)!.filter((x) => x !== r && Math.abs(x.start - r.start) <= 60 * DAY));
type Cmp = { n: number; v: number; base: number; t: number };
/** Tỷ lệ/trung bình + chuẩn + t (gộp sai số theo tuần). */
function cmp(list: Row[], m: (r: Row) => number | null): Cmp {
  let n = 0, a = 0, b = 0; const weeks = new Map<number, number>(); const ds: [number, number][] = [];
  for (const r of list) {
    const v = m(r); if (v === null || Number.isNaN(v)) continue;
    const c = near(r).map(m).filter((x): x is number => x !== null && !Number.isNaN(x)); if (c.length < 5) continue;
    const e = c.reduce((s, x) => s + x, 0) / c.length;
    n++; a += v; b += e; ds.push([Math.floor(r.start / (7 * DAY)), v - e]);
  }
  const d = (a - b) / n;
  for (const [w, x] of ds) weeks.set(w, (weeks.get(w) ?? 0) + x - d);
  const se = Math.sqrt([...weeks.values()].reduce((s, x) => s + x * x, 0)) / n;
  return { n, v: a / n, base: b / n, t: d / se };
}
/** Trung vị sự kiện và trung vị chuẩn (mỗi sự kiện góp trọng số bằng nhau). */
function med(list: Row[], m: (r: Row) => number | null) {
  const ev: number[] = [], w: [number, number][] = [];
  for (const r of list) { const v = m(r); if (v === null) continue; const c = near(r).map(m).filter((x): x is number => x !== null); if (!c.length) continue; ev.push(v); for (const x of c) w.push([x, 1 / c.length]); }
  w.sort((a, b) => a[0] - b[0]); const tot = w.reduce((s, x) => s + x[1], 0); let acc = 0, base = NaN;
  for (const [x, k] of w) { acc += k; if (acc >= tot / 2) { base = x; break; } }
  return { n: ev.length, v: ev.length ? median(ev) : NaN, base, lo: q(ev, .25), hi: q(ev, .75) };
}
const star = (t: number) => (Math.abs(t) >= 3 ? '**' : Math.abs(t) >= 2 ? '*' : '');
const P = (c: Cmp) => `${f(100 * c.v, 0)}% (${f(100 * c.base, 0)}%)${star(c.t)}${c.n < 30 ? ' ⚠' : ''}`;
const M = (c: any, d = 1, u = '%') => `${f(c.v, d)}${u} (${f(c.base, d)}${u})`;

/** Biên độ 6h bình thường: trung vị 60 ngày TRƯỚC phiên (mỗi 6h một mẫu). X=0 dùng ngưỡng này. */
const six = (r: Row) => { const a: number[] = []; for (let t = r.start - 60 * DAY; t < r.start - 6 * H; t += 6 * H) { const v = s6(t); if (v) a.push(v); } return median(a); };
const c6 = new Map<number, number>();
function s6(t: number) { const k = Math.floor(t / (6 * H)) * 6 * H; if (!c6.has(k)) { const g = bars.slice(at(k), at(k + 6 * H)); c6.set(k, g.length < 60 ? 0 : Math.max(...g.map((b: any) => b.high)) / Math.min(...g.map((b: any) => b.low)) - 1); } return c6.get(k)!; }
// ---- đường giá sau khi phiên đóng
function path(r: Row) {
  if (r.p !== undefined) return r.p;
  const s = r.start + r.expected * STEP, i0 = at(s), i1 = at(s + 96 * H);
  if (!r.state || i1 - i0 < 0.97 * 96 * 12) return (r.p = null);
  const c = r.close, p: any = {};
  const idx = (h: number) => i0 + Math.round(h * 12) - 1;
  for (const h of [4, 12, 24, 48]) {
    let hi = -Infinity, lo = Infinity;
    for (let i = i0; i <= idx(h); i++) { hi = Math.max(hi, bars[i].high); lo = Math.min(lo, bars[i].low); }
    p['hi' + h] = (hi / c - 1) * 100; p['lo' + h] = (1 - lo / c) * 100; p['net' + h] = (bars[idx(h)].close / c - 1) * 100;
    p['brkL' + h] = lo < r.low ? 1 : 0; p['brkH' + h] = hi > r.high ? 1 : 0;
  }
  const t0 = at(r.start + 12 * 0);
  // +x% hay -x% trước
  for (const x of [1, 2]) { p['up' + x] = null; for (let i = i0; i < i1; i++) { const u = bars[i].high >= c * (1 + x / 100), d = bars[i].low <= c * (1 - x / 100); if (u && d) break; if (u || d) { p['up' + x] = u ? 1 : 0; break; } } }
  // nhịp ngược chiều: dir=-1 (sau sập: hồi lên), dir=1 (sau tăng: chỉnh xuống)
  for (const dir of [-1, 1]) for (const th of [1, 2]) {
    let E = dir < 0 ? r.low : r.high, Et = s;
    for (let i = t0; i < i0; i++) if (dir < 0 ? bars[i].low <= E : bars[i].high >= E) Et = bars[i].time;
    let B = E, Bt = Et, on = false, done = false, k = at(Et) + 1;
    for (; k < i1; k++) {
      const b = bars[k], ext = dir < 0 ? b.low : b.high, opp = dir < 0 ? b.high : b.low;
      const g = (x: number, y: number) => (dir < 0 ? x / y - 1 : 1 - x / y) * 100; // độ hồi của x so với y
      if (!on) {
        if (dir < 0 ? ext < E : ext > E) { [E, Et, B, Bt] = [ext, b.time, ext, b.time]; continue; }
        if (dir < 0 ? opp > B : opp < B) [B, Bt] = [opp, b.time];
        if (g(B, E) >= th) on = true;
      } else {
        if (dir < 0 ? opp > B : opp < B) { [B, Bt] = [opp, b.time]; continue; }
        if ((dir < 0 ? 1 - ext / B : ext / B - 1) * 100 >= th) { done = true; break; }
      }
    }
    const key = `z${dir}${th}`;
    if (!done || Et - s > 48 * H) { p[key] = null; continue; }
    const size = (dir < 0 ? B / E - 1 : 1 - B / E) * 100;
    const end = bars[k].time; const seg = bars.slice(k, at(end + 24 * H));
    p[key] = { extra: Math.max(0, (dir < 0 ? 1 - E / r.close : E / r.close - 1) * 100), wait: (Et - s) / H, dur: (Bt - Et) / H, size, share: 100 * Math.abs(B - E) / Math.abs(E - r.open),
      broke: seg.some((b: any) => (dir < 0 ? b.low < E : b.high > E)) ? 1 : 0 };
  }
  // đi ngang theo giờ: 6h liền nằm trong X%
  for (const X of [1, 1.5, 2, 3, 0]) {
    p['s' + X] = null; const lim = X ? X / 100 : six(r);
    for (let h = 0; h <= 72; h++) {
      const a = i0 + h * 12; let hi = -Infinity, lo = Infinity;
      for (let i = a; i < a + 72; i++) { hi = Math.max(hi, bars[i].high); lo = Math.min(lo, bars[i].low); }
      if (hi / lo - 1 > lim) continue;
      let e = a + 72 + 11, dirOut = 0;
      for (; e < bars.length; e += 12) { if (bars[e].close > hi) { dirOut = 1; break; } if (bars[e].close < lo) { dirOut = -1; break; } }
      if (!dirOut) break;
      p['s' + X] = { start: h, dur: (e + 1 - a) / 12, width: (hi / lo - 1) * 100, down: dirOut < 0 ? 1 : 0, drift: (((hi + lo) / 2) / c - 1) * 100 };
      break;
    }
  }
  return (r.p = p);
}
const pm = (k: string) => (r: Row) => path(r)?.[k] ?? null;
const sub = (k: string, g: string) => (r: Row) => path(r)?.[k]?.[g] ?? null;

const ok = (r: Row) => [1, 2, 3, 4].every((k) => rows[r.i + k]?.state);
const ev = (state: string) => rows.filter((r) => r.state === state && ok(r));
const SETS = (l: Row[]) => [['toàn bộ', l], ['2025–26', l.filter((r) => r.day >= '2025')]] as const;
say(`Nến ${bars.length}, từ ${new Date(bars[0].time).toISOString()} tới ${new Date(bars[bars.length - 1].time).toISOString()}; phiên ${rows.length}, có trạng thái ${rows.filter((r) => r.state).length}`);
say('Trong ngoặc = bình thường (cùng phiên, cùng loại ngày, ±60 ngày). * lệch ≥2 sai số chuẩn, ** ≥3. ⚠ n<30'); say();

for (const [state, dir] of [['crash', -1], ['surge', 1]] as const) {
  const E = ev(state), w = dir < 0 ? 'sập' : 'tăng';
  const cont = (r: Row) => (!side(r) && r.ret * dir > 0 ? 1 : 0), back = (r: Row) => (!side(r) && r.ret * dir < 0 ? 1 : 0), flat = (r: Row) => (side(r) ? 1 : 0), again = (r: Row) => (r.state === state ? 1 : 0);
  say(`# ${w.toUpperCase()}: n=${E.length}`);
  for (const [lab, L] of SETS(E)) {
    say(`## 1. Phiên nguồn × phiên sau — ${lab}`);
    table(['Nguồn', 'n', 'Phiên sau', 'Đi tiếp', 'Đi ngược', 'Đi ngang', `Lại ${w} mạnh`, 'Biên độ TV'], SES.flatMap((s) => { const l = L.filter((r) => r.session === s); return [1, 2, 3, 4].map((k) => { const x = l.map((r) => rows[r.i + k]); return [NAME[s], x.length, `+${k} ${NAME[x[0].session]}`, P(cmp(x, cont)), P(cmp(x, back)), P(cmp(x, flat)), P(cmp(x, again)), M(med(x, rng))]; }); }));
    say(`## 1b. Tính từ giá đóng phiên ${w} — ${lab}`);
    table(['Nguồn', 'n', 'Giá cao hơn sau 4h', '12h', '24h', '48h', 'Đổi TV 24h', '+1% trước −1%', '+2% trước −2%', 'Lên tối đa 24h TV', 'Xuống tối đa 24h TV'], [...SES, null].map((s) => { const l = L.filter((r) => !s || r.session === s); return [s ? NAME[s] : 'Tất cả', l.length, ...[4, 12, 24, 48].map((h) => P(cmp(l, (r) => { const p = path(r); return p ? (p['net' + h] > 0 ? 1 : 0) : null; }))), M(med(l, pm('net24')), 2), P(cmp(l, pm('up1'))), P(cmp(l, pm('up2'))), M(med(l, pm('hi24'))), M(med(l, pm('lo24')))]; }));
  }
  say('## 1c. Theo cỡ (toàn bộ): phiên kế + 24h');
  const size = (r: Row) => Math.abs(r.close / r.open - 1) * 100;
  const B: [string, number, number][] = [['<1%', 0, 1], ['1–2%', 1, 2], ['2–3%', 2, 3], ['3–5%', 3, 5], ['>5%', 5, 999]];
  for (const [lab, L] of SETS(E)) table([`Cỡ ${lab}`, 'n', 'Phiên kế đi tiếp', 'Đi ngược', 'Đi ngang', 'Giá cao hơn 24h', '+2% trước −2%', 'Phá cực trị 24h', 'Nhịp ngược đầu ≥1%: cỡ', 'kéo dài', 'Đi ngang 2% bắt đầu sau'], B.map(([n, a, b]) => { const l = L.filter((r) => size(r) >= a && size(r) < b), x = l.map((r) => rows[r.i + 1]); return [n, l.length, ...(l.length ? [P(cmp(x, cont)), P(cmp(x, back)), P(cmp(x, flat)), P(cmp(l, (r) => { const p = path(r); return p ? (p.net24 > 0 ? 1 : 0) : null; })), P(cmp(l, pm('up2'))), P(cmp(l, pm(dir < 0 ? 'brkL24' : 'brkH24'))), M(med(l, sub(`z${dir}1`, 'size'))), M(med(l, sub(`z${dir}1`, 'dur')), 1, 'h'), M(med(l, sub('s2', 'start')), 0, 'h')] : ['–','–','–','–','–','–','–','–','–'])]; }));
  say('## 1d. Cỡ × phiên nguồn: phiên kế');
  table(['Nguồn', 'Cỡ', 'n', 'Đi tiếp', 'Đi ngược', 'Đi ngang'], SES.flatMap((s) => B.flatMap(([n, a, b]) => { const l = E.filter((r) => r.session === s && size(r) >= a && size(r) < b).map((r) => rows[r.i + 1]); return l.length < 5 ? [] : [[NAME[s], n, l.length, P(cmp(l, cont)), P(cmp(l, back)), P(cmp(l, flat))]]; })));

  // 2. một cú / hai cú
  const dbl = E.filter((r) => rows[r.i - 1]?.state === state);
  const loose = E.filter((r) => rows[r.i - 1]?.state !== state && [2, 3, 4].some((k) => rows[r.i - k]?.state === state));
  const clean = E.filter((r) => [1, 2, 3, 4].every((k) => rows[r.i - k]?.state && rows[r.i - k].state !== state));
  const KINDS = [['Một cú (4 phiên trước không có)', clean], ['Cú thứ 2 trong 24h, không liền', loose], ['Hai cú liền', dbl]] as const;
  say('## 2. Một cú so với hai cú');
  for (const rec of [false, true]) table([rec ? '2025–26' : 'Toàn bộ', 'n', 'Phiên kế đi tiếp', 'Đi ngược', 'Đi ngang', 'Giá cao hơn 24h', 'Có đi ngang 2%/6h trong 12h', 'trong 24h', 'trong 72h', 'Bắt đầu TV', 'Kéo dài TV', '25–75%', 'Rộng TV', 'Thoát xuống'], KINDS.map(([n, l0]) => { const l = l0.filter((r) => !rec || r.day >= '2025'), x = l.map((r) => rows[r.i + 1]); const wi = (h: number) => P(cmp(l, (r) => { const p = path(r); return p ? (p.s2 && p.s2.start <= h ? 1 : 0) : null; })); const d = med(l, sub('s2', 'dur')); return [n, l.length, P(cmp(x, cont)), P(cmp(x, back)), P(cmp(x, flat)), P(cmp(l, (r) => { const p = path(r); return p ? (p.net24 > 0 ? 1 : 0) : null; })), wi(12), wi(24), wi(72), M(med(l, sub('s2', 'start')), 0, 'h'), M(d, 0, 'h'), `${f(d.lo, 0)}–${f(d.hi, 0)}h`, M(med(l, sub('s2', 'width'))), P(cmp(l, sub('s2', 'down')))]; }));
  // chuỗi: bao nhiêu cú trước khi đi ngang 6h trong 2%
  for (const [lab, L] of SETS(clean)) {
    const c = [0, 0, 0, 0]; let none = 0, n = 0;
    for (const r of L) { const p = path(r); if (!p) continue; n++; if (!p.s2) { none++; continue; } const t = r.start + r.expected * STEP + p.s2.start * H; let k = 1; for (let j = r.i + 1; rows[j] && rows[j].start + rows[j].expected * STEP <= t + H; j++) if (rows[j].state === state) k++; c[Math.min(k, 4) - 1]++; }
    say(`Chuỗi bắt đầu bằng cú ${w} mới (${lab}, n=${n}): đi ngang (2%/6h) đến sau 1 cú ${f(100 * c[0] / n, 0)}%, 2 cú ${f(100 * c[1] / n, 0)}%, 3 cú ${f(100 * c[2] / n, 0)}%, 4+ ${f(100 * c[3] / n, 0)}%, chưa có trong 72h ${f(100 * none / n, 0)}%`); say();
  }
  for (const [lab, L] of SETS(clean)) for (const win of [1, 2, 3, 4]) { const c = cmp(L.map((r) => rows[r.i + win]), again); say(`- ${lab}: sau cú mới, phiên +${win} lại ${w}: ${P(c)} n=${c.n}`); }
  say();
  say('## 2b. Đi ngang theo giờ, theo phiên nguồn và ngưỡng');
  for (const [lab, L] of SETS(E)) for (const X of [1.5, 2, 3]) table([`${X}%/6h ${lab}`, 'n', 'Trong 12h', '24h', '72h', 'Bắt đầu TV (khi có)', 'Kéo dài TV', '25–75%', 'Rộng TV', 'Thoát xuống'], [...SES, null].map((s) => { const l = L.filter((r) => !s || r.session === s), k = 's' + X; const wi = (h: number) => P(cmp(l, (r) => { const p = path(r); return p ? (p[k] && p[k].start <= h ? 1 : 0) : null; })); const d = med(l, sub(k, 'dur')); return [s ? NAME[s] : 'Tất cả', l.length, wi(12), wi(24), wi(72), M(med(l, sub(k, 'start')), 0, 'h'), M(d, 0, 'h'), `${f(d.lo, 0)}–${f(d.hi, 0)}h`, M(med(l, sub(k, 'width'))), P(cmp(l, sub(k, 'down')))]; }));
  // nhãn phiên: phiên đi ngang đầu tiên & độ dài chuỗi, so bình thường
  const firstSide = (r: Row) => { for (let k = 1; k <= 8; k++) { if (!rows[r.i + k]?.state) return null; if (side(rows[r.i + k])) return k; } return 9; };
  const runLen = (r: Row) => { const k = firstSide(r); if (!k || k > 8) return null; let n = 0; while (rows[r.i + k + n] && side(rows[r.i + k + n])) n++; return n; };
  say(`Theo nhãn phiên: phiên đi ngang đầu tiên là +1 ${P(cmp(E, (r) => { const k = firstSide(r); return k && (k === 1 ? 1 : 0); }))}, trong +2 ${P(cmp(E, (r) => { const k = firstSide(r); return k && (k <= 2 ? 1 : 0); }))}, sau +4 ${P(cmp(E, (r) => { const k = firstSide(r); return k && (k > 4 ? 1 : 0); }))}; chuỗi chỉ 1 phiên ${P(cmp(E, (r) => { const n = runLen(r); return n && (n === 1 ? 1 : 0); }))}, ≥3 phiên ${P(cmp(E, (r) => { const n = runLen(r); return n && (n >= 3 ? 1 : 0); }))}`);
  const fl = rows.filter((r) => r.state && side(r)); say(`Trong các phiên nhãn đi ngang: chop (biên độ ≥1,3× bình thường) ${f(100 * fl.filter((r) => r.state === 'chop').length / fl.length)}%, sau ${w}: ${f(100 * E.map((r) => rows[r.i + 1]).filter((r) => r.state === 'chop').length / E.map((r) => rows[r.i + 1]).filter(side).length)}%`); say();

  // 3. nhịp ngược
  say('## 3. Nhịp ngược chiều đầu tiên (đảo ≥th% từ cực trị, hết khi trả lại th%)');
  for (const [lab, L] of SETS(E)) for (const th of [1, 2]) table([`th ${th}% ${lab}`, 'n', 'Đi thêm trước đó TV', 'Cực trị cách lúc đóng TV', 'Kéo dài TV', '25–75%', 'Cỡ TV', '25–75%', '% cú TV', '25–75%', 'Sau đó phá cực trị trong 24h'], [...SES, null].map((s) => { const l = L.filter((r) => !s || r.session === s), k = `z${dir}${th}`; const d = med(l, sub(k, 'dur')), z = med(l, sub(k, 'size')), h = med(l, sub(k, 'share')); return [s ? NAME[s] : 'Tất cả', d.n, M(med(l, sub(k, 'extra')), 1), M(med(l, sub(k, 'wait')), 1, 'h'), M(d, 1, 'h'), `${f(d.lo)}–${f(d.hi)}h`, M(z), `${f(z.lo)}–${f(z.hi)}%`, `${f(h.v, 0)}%`, `${f(h.lo, 0)}–${f(h.hi, 0)}%`, P(cmp(l, sub(k, 'broke')))]; }));
  say(`Phá ${dir < 0 ? 'đáy' : 'đỉnh'} phiên ${w}:`);
  const K = dir < 0 ? 'brkL' : 'brkH';
  for (const [lab, L] of SETS(E)) table([lab, 'n', '4h', '12h', '24h', '48h'], [...SES, null].map((s) => { const l = L.filter((r) => !s || r.session === s); return [s ? NAME[s] : 'Tất cả', l.length, ...[4, 12, 24, 48].map((h) => P(cmp(l, pm(K + h))))]; }));
  const leg = (r: Row) => Math.abs(r.close / r.open - 1) * 100;
  table(['Hồi từ giá đóng, không cần đáy còn giữ', 'n', '4h', '12h', '24h', '48h'], [0.25, 0.5, 1].map((x) => [`${100 * x}% cú`, E.filter(path).length, ...[4, 12, 24, 48].map((h) => { const l = E.filter(path); return `${f(100 * l.filter((r) => path(r)[(dir < 0 ? 'hi' : 'lo') + h] >= x * leg(r)).length / l.length, 0)}%`; })]));

  // VP
  say('## VP hôm trước của phiên nguồn → phiên kế');
  const vg = new Map<string, Row[]>(); for (const r of E) if (r.vp) { const k = `mở ${r.vp.open}, ${r.vp.reaction}`; (vg.get(k) ?? vg.set(k, []).get(k)!).push(r); }
  table(['Kiểu', 'n', 'Đi tiếp', 'Đi ngược', 'Đi ngang', 'Giá cao hơn 24h', '+2% trước −2%', 'Phá cực trị 24h'], [...vg].filter(([, l]) => l.length >= 15).sort((a, b) => b[1].length - a[1].length).map(([k, l]) => { const x = l.map((r) => rows[r.i + 1]); return [k, l.length, P(cmp(x, cont)), P(cmp(x, back)), P(cmp(x, flat)), P(cmp(l, (r) => { const p = path(r); return p ? (p.net24 > 0 ? 1 : 0) : null; })), P(cmp(l, pm('up2'))), P(cmp(l, pm(K + 24)))]; }));
}

for (const [state, dir] of [['crash', -1], ['surge', 1]] as const) {
  const E = ev(state), w = dir < 0 ? 'sập' : 'tăng';
  say(`# BỔ SUNG ${w.toUpperCase()}`);
  const up = (r: Row) => (r.close > r.open ? 1 : 0);
  for (const [lab, L] of SETS(E)) table([`Phiên sau ĐÓNG TĂNG (close>open) ${lab}`, 'n', '+1', '+2', '+3', '+4'], [...SES, null].map((s) => { const l = L.filter((r) => !s || r.session === s); return [s ? NAME[s] : 'Tất cả', l.length, ...[1, 2, 3, 4].map((k) => P(cmp(l.map((r) => rows[r.i + k]), up)))]; }));
  table(['Giá cao hơn sau 24h theo giai đoạn', ...SES.map((s) => NAME[s]), 'Tất cả'], [['2017–2019', '2017', '2020'], ['2020–2022', '2020', '2023'], ['2023–2024', '2023', '2025'], ['2025–2026', '2025', '2028']].map(([n, a, b]) => [n, ...[...SES, null].map((s) => { const c = cmp(E.filter((r) => r.day >= a && r.day < b && (!s || r.session === s)), (r) => { const p = path(r); return p ? (p.net24 > 0 ? 1 : 0) : null; }); return `${P(c)} n${c.n}`; })]));
  // đua: hồi x% cú trước hay phá cực trị phiên trước; "ngẫu nhiên" = a/(a+b) theo khoảng cách
  for (const [lab, L] of SETS(E)) table([`Hồi trước hay phá ${dir < 0 ? 'đáy' : 'đỉnh'} trước, ${lab}`, 'n', 'Giá đóng cách cực trị TV', ...[25, 50, 100].map((x) => `Hồi ${x}% cú trước (theo khoảng cách)`)], [...SES, null].map((s) => { const l = L.filter((r) => (!s || r.session === s) && path(r)); const cell = (x: number) => { let n = 0, v = 0, e = 0; for (const r of l) { const ex = dir < 0 ? r.low : r.high, a = Math.abs(Math.log(r.close / ex)), b = Math.abs(r.ret) * x; const tgt = r.close * Math.exp(-dir * b), i0 = at(r.start + r.expected * STEP); if (a <= 0) continue; for (let i = i0; i < i0 + 1152 && i < bars.length; i++) { const br = dir < 0 ? bars[i].low < ex : bars[i].high > ex, hit = dir < 0 ? bars[i].high >= tgt : bars[i].low <= tgt; if (br && hit) break; if (br || hit) { n++; v += hit ? 1 : 0; e += a / (a + b); break; } } } return `${f(100 * v / n, 0)}% (${f(100 * e / n, 0)}%) n${n}`; }; return [s ? NAME[s] : 'Tất cả', l.length, `${f(median(l.map((r) => Math.abs(r.close / (dir < 0 ? r.low : r.high) - 1) * 100)), 2)}%`, cell(.25), cell(.5), cell(1)]; }));
  const clean = E.filter((r) => [1, 2, 3, 4].every((k) => rows[r.i - k]?.state && rows[r.i - k].state !== state)), dbl = E.filter((r) => rows[r.i - 1]?.state === state);
  for (const X of [1, 0]) for (const [lab, L0] of [...SES.map((s) => [NAME[s], E.filter((r) => r.session === s)]), ['Tất cả', E], ['Một cú', clean], ['Hai cú liền', dbl]] as any) { if (lab === 'Á') { say(`Đi ngang, ngưỡng ${X ? X + '%/6h' : '6h hẹp hơn mức thường 60 ngày trước'}`); say('| | giai đoạn | n | trong 12h | 24h | 72h | bắt đầu TV | kéo dài TV | 25–75% | ≥12h | ≥24h | rộng | thoát xuống |'); say('|---|---|---|---|---|---|---|---|---|---|---|---|---|'); }
    for (const [sl, l] of SETS(L0 as Row[])) { const k = 's' + X, wi = (h: number) => P(cmp(l, (r) => { const p = path(r); return p ? (p[k] && p[k].start <= h ? 1 : 0) : null; })), d = med(l, sub(k, 'dur')), ge = (h: number) => P(cmp(l, (r) => { const v = sub(k, 'dur')(r); return v === null ? null : v >= h ? 1 : 0; })); say(`| ${lab} | ${sl} | ${l.length} | ${wi(12)} | ${wi(24)} | ${wi(72)} | ${M(med(l, sub(k, 'start')), 0, 'h')} | ${M(d, 0, 'h')} | ${f(d.lo, 0)}–${f(d.hi, 0)}h | ${ge(12)} | ${ge(24)} | ${M(med(l, sub(k, 'width')))} | ${P(cmp(l, sub(k, 'down')))} |`); }
    if (lab === 'Hai cú liền') say(); }
  for (const X of [1, 0]) for (const [lab, L] of SETS(clean)) { const c = [0, 0, 0]; let none = 0, n = 0; for (const r of L) { const p = path(r); if (!p) continue; n++; const z = p['s' + X]; if (!z) { none++; continue; } const t = r.start + r.expected * STEP + z.start * H; let k = 1; for (let j = r.i + 1; rows[j] && rows[j].start + rows[j].expected * STEP <= t + H; j++) if (rows[j].state === state) k++; c[Math.min(k, 3) - 1]++; } say(`Chuỗi mới, ngưỡng ${X || 'tương đối'}, ${lab} n=${n}: sau 1 cú ${f(100 * c[0] / n, 0)}%, 2 cú ${f(100 * c[1] / n, 0)}%, 3+ ${f(100 * c[2] / n, 0)}%, không có trong 72h ${f(100 * none / n, 0)}%`); say(); }
  table(['Hai cú liền, theo phiên của cú 2', 'n', 'Phiên kế đi tiếp', 'Đi ngược', 'Đi ngang'], SES.map((s) => { const l = dbl.filter((r) => r.session === s).map((r) => rows[r.i + 1]); return [NAME[s], l.length, P(cmp(l, (r) => (!side(r) && r.ret * dir > 0 ? 1 : 0))), P(cmp(l, (r) => (!side(r) && r.ret * dir < 0 ? 1 : 0))), P(cmp(l, (r) => (side(r) ? 1 : 0)))]; }));
}
// ---- 4
say('# 4. Phiên mạnh/yếu');
const V = rows.filter((r) => r.state);
for (const [lab, L] of SETS(V)) for (const pool of ['weekday', 'weekend']) table([`${lab} ${pool}`, 'n', 'Dài', 'Biên độ TV', '25–75%', 'Biên độ/√giờ', '|đóng−mở| TV', '≥1%', '≥2%', 'Đóng tăng', '|đóng−mở|/biên độ', 'Sập mạnh', 'Tăng mạnh'], SES.map((s) => { const l = L.filter((r) => r.session === s && r.pool === pool), g = l.map(rng), m = l.map((r) => Math.abs(r.close / r.open - 1) * 100), hrs = median(l.map((r) => r.expected / 12)); const pc = (k: (r: Row, i: number) => boolean) => `${f(100 * l.filter(k).length / l.length, 0)}%`; return [NAME[s], l.length, `${hrs}h`, `${f(median(g), 2)}%`, `${f(q(g, .25))}–${f(q(g, .75))}%`, f(median(l.map((r) => rng(r) / Math.sqrt(r.expected / 12))), 2), `${f(median(m), 2)}%`, pc((_, i) => m[i] >= 1), pc((_, i) => m[i] >= 2), pc((r) => r.close > r.open), f(median(l.map((r) => Math.abs(r.ret) / r.range)), 2), pc((r) => r.state === 'crash'), pc((r) => r.state === 'surge')]; }));
say('Theo năm: biên độ TV ngày thường'); const years = [...new Set(V.map((r) => r.day.slice(0, 4)))].filter((y) => y < '2027');
table(['Năm', ...SES.map((s) => NAME[s])], years.map((y) => [y, ...SES.map((s) => f(median(V.filter((r) => r.day.startsWith(y) && r.session === s && r.pool === 'weekday').map(rng)), 2) + '%')]));
// cực trị ngày
const days = new Map<string, Row[]>(); for (const r of V) if (r.pool === 'weekday') (days.get(r.day) ?? days.set(r.day, []).get(r.day)!).push(r);
for (const from of ['2017', '2025']) { const d = [...days].filter(([k, l]) => k >= from && l.length === 4).map(([, l]) => l); table([`Cực trị ngày từ ${from} (n=${d.length})`, ...SES.map((s) => NAME[s])], [['Đỉnh ngày', 'high', Math.max], ['Đáy ngày', 'low', Math.min]].map(([n, k, fn]: any) => [n, ...SES.map((s) => `${f(100 * d.filter((l) => l.find((r) => r.session === s)[k] === fn(...l.map((r) => r[k]))).length / d.length, 0)}%`)])); }
const DN = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
for (const [lab, L] of SETS(V)) table([`Thứ (ngày giao dịch) ${lab}: biên độ TV / |đóng−mở| TV / n`, ...SES.map((s) => NAME[s])], [1, 2, 3, 4, 5, 6, 0].map((d) => [DN[d], ...SES.map((s) => { const l = L.filter((r) => r.session === s && new Date(r.day + 'T00:00:00Z').getUTCDay() === d); return `${f(median(l.map(rng)), 2)}% / ${f(median(l.map((r) => Math.abs(r.close / r.open - 1) * 100)), 2)}% / ${l.length}`; })]));
// giờ Sydney, chia cho trung vị ±30 ngày để bỏ mùa biến động
const part = new Intl.DateTimeFormat('en-GB', { timeZone: 'Australia/Sydney', hour: '2-digit', hourCycle: 'h23' }), nyf = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/New_York', hour: '2-digit', hourCycle: 'h23', weekday: 'short' });
const hm = new Map<number, any>(); for (const b of bars) { const k = Math.floor(b.time / H); const h = hm.get(k); if (h) { h.hi = Math.max(h.hi, b.high); h.lo = Math.min(h.lo, b.low); h.c = b.close; } else hm.set(k, { t: k * H, hi: b.high, lo: b.low, o: b.open, c: b.close }); }
const hrs = [...hm.values()].map((h) => ({ ...h, r: (h.hi / h.lo - 1) * 100 }));
const dm = new Map<number, number[]>(); for (const h of hrs) { const k = Math.floor(h.t / DAY); (dm.get(k) ?? dm.set(k, []).get(k)!).push(h.r); }
const dmed = new Map<number, number>(); for (const k of dm.keys()) { const a: number[] = []; for (let j = k - 30; j <= k + 30; j++) a.push(...(dm.get(j) ?? [])); dmed.set(k, median(a)); }
const REG = ['AEDT + NY mùa đông (11→3)', 'AEDT + NY mùa hè (10, cuối 3)', 'AEST + NY mùa hè (4→10)'];
const acc: Record<string, number[][][]> = {};
for (const from of ['2017', '2025']) { acc[from] = REG.map(() => Array.from({ length: 24 }, () => [])); }
const raw = REG.map(() => Array.from({ length: 24 }, () => [] as number[]));
for (const h of hrs) { const pp = nyf.formatToParts(h.t), wd = pp.find((p) => p.type === 'weekday')!.value, nh = +pp.find((p) => p.type === 'hour')!.value;
  // ngày giao dịch NY: bỏ cuối tuần (17h thứ 6 → 17h CN)
  if (wd === 'Sat' || (wd === 'Fri' && nh >= 17) || (wd === 'Sun' && nh < 17)) continue;
  const sy = +part.format(h.t), u = new Date(h.t).getUTCHours(), so = (sy - u + 24) % 24, no = (u - nh + 24) % 24; const g = so === 11 ? (no === 5 ? 0 : 1) : 2; const x = h.r / dmed.get(Math.floor(h.t / DAY))!;
  acc['2017'][g][sy].push(x); if (h.t >= Date.parse('2025-01-01')) { acc['2025'][g][sy].push(x); raw[g][sy].push(h.r); } }
table(['Giờ Sydney: × mức TB (toàn bộ / 2025–26 / biên độ TV 25–26)', ...REG], Array.from({ length: 24 }, (_, h) => [h + 'h', ...REG.map((_, g) => `${f(median(acc['2017'][g][h]), 2)} / ${f(median(acc['2025'][g][h]), 2)} / ${f(median(raw[g][h]), 2)}% (n${raw[g][h].length})`)]));
say('Biên độ 6h bình thường (TV) theo năm: ' + years.map((y) => { const a: number[] = []; for (const r of V) if (r.day.startsWith(y)) { const i = at(r.start); let hi = 0, lo = Infinity; for (const b of bars.slice(i, i + 72)) { hi = Math.max(hi, b.high); lo = Math.min(lo, b.low); } a.push((hi / lo - 1) * 100); } return `${y} ${f(median(a), 2)}%`; }).join(', '));
writeFileSync('research/.cache/sau-cu-sap.md', out.join('\n') + '\n');
console.log('xong');

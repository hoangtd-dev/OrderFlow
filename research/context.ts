/** Tỷ lệ gốc của từng phiên, và bối cảnh trước đó làm tỷ lệ thay đổi ra sao (cây tách đơn giản, tự chọn từ dữ liệu). */
import { mkdirSync, writeFileSync } from 'node:fs';
import type { Session } from '../server/candles.js';
import { loadBars } from './data.js';
import { buildEvents } from './events.js';
import { buildSessions, type SessionRow } from './sessions.js';

const SESSIONS: [Session, string][] = [['asian', 'Á'], ['london', 'London'], ['ln', 'London+NY'], ['newyork', 'New York']];
const label = (s: string) => SESSIONS.find(([k]) => k === s)![1];
const SPLIT = '2023';
type Value = string | number;
interface Item { day: string; cls: string; x: Record<string, Value> }

/** Phiên mạnh: đóng cách mở từ nửa biên độ bình thường. Giằng co: không mạnh nhưng biên độ từ 1,3 lần. Còn lại là êm. */
const kind = (r: SessionRow) => (r.ret <= -0.5 * r.n! ? 'xuống' : r.ret >= 0.5 * r.n! ? 'lên' : r.range >= 1.3 * r.n! ? 'giằng co' : 'êm');

const rows = buildSessions(await loadBars());
const source = new Map(buildEvents(rows).map((e) => [`${e.day} ${e.session}`, e]));
/** Bối cảnh biết được lúc phiên i đóng. */
function context(i: number): Record<string, Value> | null {
  const next = rows[i + 1];
  const e = next && source.get(`${next.day} ${rows[i].session}`);
  const last = rows.slice(i - 3, i + 1);
  if (!e || last.length < 4 || last.some((r) => !r.state)) return null;
  const f = e.features;
  const high = Math.max(...last.map((r) => r.high));
  const low = Math.min(...last.map((r) => r.low));
  return {
    'phiên trước': kind(rows[i]), 'phiên trước nữa': kind(rows[i - 1]),
    'biên độ phiên trước (× bình thường)': rows[i].range / rows[i].n!, 'biên độ TB 4 phiên trước (×)': last.reduce((s, r) => s + r.range / r.n!, 0) / 4,
    'phiên trước chạy (× bình thường, âm là giảm)': rows[i].ret / rows[i].n!, 'số phiên mạnh trong 4 phiên trước': last.filter((r) => ['xuống', 'lên'].includes(kind(r))).length,
    'giá đóng trong biên 24h (0 đáy, 1 đỉnh)': (rows[i].close - low) / (high - low), 'volume phiên trước (×)': f.volume, 'delta phiên trước': f.delta,
    'xu hướng 1h': f.trend1h, 'xu hướng 4h': f.trend4h, 'giá so TB 20 ngày': f.trend20, 'mở so vùng giá trị hôm trước': f.vpOpen, 'phản ứng VAH/VAL': f.vpReaction,
    'thủng đáy hôm trước': f.tookPrevDayLow, 'vượt đỉnh hôm trước': f.tookPrevDayHigh, 'loại ngày': f.pool,
  };
}

type Test = { name: string; yes: string; no: string; pass: (x: Item['x']) => boolean };
function tests(items: Item[]): Test[] {
  return Object.keys(items[0].x).flatMap((name): Test[] => {
    const values = items.map((i) => i.x[name]);
    if (typeof values[0] === 'number') {
      const sorted = [...new Set(values as number[])].sort((a, b) => a - b);
      const cuts = [...new Set([0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9].map((q) => Math.round(sorted[Math.floor(q * (sorted.length - 1))] * 100) / 100))];
      return cuts.map((c) => ({ name, yes: `${name} ≤ ${c}`, no: `${name} > ${c}`, pass: (x) => (x[name] as number) <= c }));
    }
    return [...new Set(values)].map((v) => ({ name, yes: `${name} = ${v}`, no: `${name} ≠ ${v}`, pass: (x) => x[name] === v }));
  });
}
const gini = (items: Item[]) => {
  const c = new Map<string, number>();
  for (const i of items) c.set(i.cls, (c.get(i.cls) ?? 0) + 1);
  return items.length - [...c.values()].reduce((s, n) => s + (n * n) / items.length, 0);
};
interface Leaf { path: string[]; old: Item[]; recent: Item[] }
function grow(old: Item[], recent: Item[], depth: number, min: number, path: string[] = []): Leaf[] {
  let best: Test | null = null;
  let gain = 3; // dưới mức này coi như may rủi
  if (depth) {
    const parent = gini(old);
    for (const t of tests(old)) {
      const a = old.filter((i) => t.pass(i.x));
      if (a.length < min || old.length - a.length < min) continue;
      const g = parent - gini(a) - gini(old.filter((i) => !t.pass(i.x)));
      if (g > gain) [best, gain] = [t, g];
    }
  }
  if (!best) return [{ path, old, recent }];
  const { pass, yes, no } = best;
  return [
    ...grow(old.filter((i) => pass(i.x)), recent.filter((i) => pass(i.x)), depth - 1, min, [...path, yes]),
    ...grow(old.filter((i) => !pass(i.x)), recent.filter((i) => !pass(i.x)), depth - 1, min, [...path, no]),
  ];
}
const rate = (items: Item[], cls: string) => (items.length ? `${Math.round((100 * items.filter((i) => i.cls === cls).length) / items.length)}%` : '–');
const out = ['# Xác suất từng phiên theo bối cảnh trước đó', '', 'Bảng tra nhanh và các bảng sau cú sập/tăng: **toàn bộ từ 2017 / 2023–2026**. Bảng theo bối cảnh: **đến 2022 / 2023–2026**. Cách tách chọn trên dữ liệu đến 2022; cột sau cho biết còn đúng không.',
  'Mạnh = đóng cách mở từ nửa biên độ bình thường của phiên. Giằng co = không mạnh nhưng biên độ từ 1,3 lần bình thường. Êm = còn lại.', ''];
function show(title: string, items: Item[], classes: string[], depth: number, min: number, sortBy: string) {
  const old = items.filter((i) => i.day < SPLIT);
  const recent = items.filter((i) => i.day >= SPLIT);
  const line = (name: string, a: Item[], b: Item[]) => `| ${name} | ${a.length} / ${b.length} | ${classes.map((c) => `${rate(a, c)} / ${rate(b, c)}`).join(' | ')} |`;
  out.push(`## ${title}`, '', `| Bối cảnh | Số lần | ${classes.join(' | ')} |`, `|---|---|${classes.map(() => '---').join('|')}|`, line('**Tỷ lệ gốc**', old, recent));
  const share = (l: Leaf) => l.old.filter((i) => i.cls === sortBy).length / l.old.length;
  for (const l of grow(old, recent, depth, min).sort((a, b) => share(b) - share(a))) if (l.path.length) out.push(line(l.path.join(' **và** '), l.old, l.recent));
  out.push('');
}

// 1. Từng phiên: êm hay mạnh
for (const [s, name] of SESSIONS) {
  const items: Item[] = [];
  for (let i = 4; i + 1 < rows.length; i++) {
    const x = rows[i + 1].session === s && rows[i + 1].state ? context(i) : null;
    if (x) items.push({ day: rows[i + 1].day, cls: kind(rows[i + 1]), x });
  }
  show(`Phiên ${name}`, items, ['êm', 'giằng co', 'xuống', 'lên'], 3, 80, 'êm');
}

// Bảng tra nhanh: cùng một thang biên độ cho cả bốn phiên
const BANDS: [string, number, number][] = [['dưới 0,8', 0, 0.8], ['0,8–1,1', 0.8, 1.1], ['1,1–1,5', 1.1, 1.5], ['1,5–2,2', 1.5, 2.2], ['trên 2,2', 2.2, Infinity]];
out.push('## Tra nhanh: biên độ trung bình 4 phiên trước → phiên kế', '', '| Phiên kế | Biên độ TB 4 phiên trước (× bình thường) | Số lần | êm | giằng co | mạnh (lên hoặc xuống) |', '|---|---|---|---|---|---|');
for (const [s, name] of SESSIONS) {
  for (const [band, lo, hi] of BANDS) {
    const items: Item[] = [];
    for (let i = 4; i + 1 < rows.length; i++) {
      const last = rows.slice(i - 3, i + 1);
      if (rows[i + 1].session !== s || !rows[i + 1].state || last.some((r) => !r.state)) continue;
      const width = last.reduce((sum, r) => sum + r.range / r.n!, 0) / 4;
      const cls = kind(rows[i + 1]);
      if (width >= lo && width < hi) items.push({ day: rows[i + 1].day, cls: cls === 'lên' || cls === 'xuống' ? 'mạnh' : cls, x: {} });
    }
    const a = items;
    const b = items.filter((i) => i.day >= SPLIT);
    out.push(`| ${name} | ${band} | ${a.length} / ${b.length} | ${['êm', 'giằng co', 'mạnh'].map((c) => `${rate(a, c)} / ${rate(b, c)}`).join(' | ')} |`);
  }
}
out.push('');

// 2. Sau cú sập / tăng mạnh: phiên mạnh kế tiếp trong 4 phiên (khoảng 24h) đi hướng nào, có nghỉ trước không
const CLASSES = ['tiếp ngay', 'nghỉ rồi tiếp', 'ngược ngay', 'nghỉ rồi ngược', '4 phiên không mạnh'];
function follow(i: number, dir: number): string | null {
  const next = rows.slice(i + 1, i + 5);
  if (next.length < 4 || next.some((r) => !r.state)) return null;
  const k = next.findIndex((r) => Math.abs(r.ret) >= 0.5 * r.n!);
  if (k < 0) return CLASSES[4];
  const same = next[k].ret * dir > 0;
  return CLASSES[(same ? 0 : 2) + (k ? 1 : 0)];
}
for (const [state, dir, word] of [['crash', -1, 'sập mạnh'], ['surge', 1, 'tăng mạnh']] as const) {
  const all: (Item & { s: Session })[] = [];
  const normal: (Item & { s: Session })[] = [];
  for (let i = 4; i < rows.length; i++) {
    if (!rows[i].state) continue;
    const cls = follow(i, dir);
    const x = cls && context(i);
    if (!cls || !x) continue;
    const item = { day: rows[i].day, cls, x, s: rows[i].session };
    normal.push(item);
    if (rows[i].state === state) all.push(item);
  }
  out.push(`## Sau một phiên ${word}: phiên mạnh kế tiếp đi hướng nào`, '', `"Nghỉ rồi tiếp" = 1–3 phiên không mạnh, rồi một phiên mạnh cùng chiều cú ${word}. Dòng "bình thường" là cùng phép đếm sau mọi phiên.`, '',
    `| Phiên ${word} | Số lần | ${CLASSES.join(' | ')} |`, `|---|---|${CLASSES.map(() => '---').join('|')}|`);
  for (const [s, name] of SESSIONS) {
    for (const [tag, list] of [[`**${name}**`, all], [`${name}, bình thường`, normal]] as const) {
      const a = list.filter((i) => i.s === s);
      const b = list.filter((i) => i.s === s && i.day >= SPLIT);
      out.push(`| ${tag} | ${a.length} / ${b.length} | ${CLASSES.map((c) => `${rate(a, c)} / ${rate(b, c)}`).join(' | ')} |`);
    }
  }
  out.push('');
  const merged = all.map((i) => ({ ...i, x: { ...i.x, 'phiên sập/tăng': label(i.s) }, cls: i.cls.includes('tiếp') ? 'đi tiếp (ngay hoặc sau nghỉ)' : i.cls.includes('ngược') ? 'đảo ngược' : 'không mạnh' }));
  show(`Bối cảnh nào làm cú ${word} dễ đi tiếp nhất`, merged, ['đi tiếp (ngay hoặc sau nghỉ)', 'đảo ngược', 'không mạnh'], 3, 50, 'đi tiếp (ngay hoặc sau nghỉ)');
}

// 3. Sập rồi nghỉ: phiên sau nữa thế nào
out.push('## Sập mạnh, phiên kế nghỉ (êm hoặc giằng co), phiên sau nữa', '', '| Chuỗi | Số lần | xuống | lên | êm | giằng co |', '|---|---|---|---|---|---|');
SESSIONS.forEach(([s, name], k) => {
  const items: Item[] = [];
  const normal: Item[] = [];
  rows.forEach((r, i) => {
    const [a, b] = [rows[i + 1], rows[i + 2]];
    if (r.session !== s || !r.state || !a?.state || !b?.state) return;
    const item = { day: b.day, cls: kind(b), x: {} };
    normal.push(item);
    if (r.state === 'crash' && ['êm', 'giằng co'].includes(kind(a))) items.push(item);
  });
  for (const [tag, list] of [[`**${name} sập → ${SESSIONS[(k + 1) % 4][1]} nghỉ → ${SESSIONS[(k + 2) % 4][1]}**`, items], [`${SESSIONS[(k + 2) % 4][1]} bình thường`, normal]] as const) {
    const a = list;
    const b = list.filter((i) => i.day >= SPLIT);
    out.push(`| ${tag} | ${a.length} / ${b.length} | ${['xuống', 'lên', 'êm', 'giằng co'].map((c) => `${rate(a, c)} / ${rate(b, c)}`).join(' | ')} |`);
  }
});

mkdirSync('research/.cache', { recursive: true });
writeFileSync('research/.cache/xac-suat-theo-boi-canh.md', out.join('\n') + '\n');
console.log(out.join('\n'));

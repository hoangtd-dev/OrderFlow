/** Logistic regression (Newton), walk-forward theo năm, các thước đo và bootstrap theo tuần. */
import type { Sample } from './features.js';

export const design = (s: Sample): number[] => [
  1,
  ...Array.from({ length: 16 }, (_, k) => (k === s.shape * 4 + s.session ? 1 : 0)),
  Math.log(s.width),
  ...Array.from({ length: 7 }, (_, k) => (k === s.weekday ? 1 : 0)),
  s.weekend,
];

const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));

function solve(a: number[][], b: number[]): number[] {
  const n = b.length;
  const m = a.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r;
    [m[c], m[p]] = [m[p], m[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = m[r][c] / m[c][c];
      for (let k = c; k <= n; k++) m[r][k] -= f * m[c][k];
    }
  }
  return m.map((row, i) => row[n] / row[i]);
}

export function fitLogistic(x: number[][], y: number[], l2 = 1, steps = 25): number[] {
  const d = x[0].length;
  const w = new Array<number>(d).fill(0);
  for (let it = 0; it < steps; it++) {
    const grad = w.map((v, j) => (j ? -l2 * v : 0));
    const hess = Array.from({ length: d }, (_, j) => Array.from({ length: d }, (_, k) => (j === k ? (j ? l2 : 1e-9) : 0)));
    for (let i = 0; i < x.length; i++) {
      const row = x[i];
      const p = sigmoid(row.reduce((s, v, j) => s + v * w[j], 0));
      const h = p * (1 - p);
      for (let j = 0; j < d; j++) {
        if (!row[j]) continue;
        grad[j] += (y[i] - p) * row[j];
        for (let k = 0; k < d; k++) hess[j][k] += h * row[j] * row[k];
      }
    }
    const step = solve(hess, grad);
    step.forEach((v, j) => (w[j] += v));
    if (Math.max(...step.map(Math.abs)) < 1e-8) break;
  }
  return w;
}

export interface Prediction { sample: Sample; model: number; base: number }

/** Mỗi năm kiểm tra chỉ học từ các mẫu trước năm đó. */
export function walkForward(samples: Sample[], years: number[]): Prediction[] {
  return years.flatMap((year) => {
    const train = samples.filter((s) => s.year < year);
    const test = samples.filter((s) => s.year === year);
    if (!train.length || !test.length) return [];
    const w = fitLogistic(train.map(design), train.map((s) => s.y));
    const cells = new Map<number, [number, number]>();
    for (const s of train) {
      const c = cells.get(s.shape * 4 + s.session) ?? cells.set(s.shape * 4 + s.session, [0, 0]).get(s.shape * 4 + s.session)!;
      c[0] += s.y;
      c[1]++;
    }
    return test.map((sample) => {
      const [sum, n] = cells.get(sample.shape * 4 + sample.session) ?? [0.5, 1];
      return { sample, base: sum / n, model: sigmoid(design(sample).reduce((a, v, j) => a + v * w[j], 0)) };
    });
  });
}

export const brier = (list: Prediction[], key: 'model' | 'base') => list.reduce((s, p) => s + (p[key] - p.sample.y) ** 2, 0) / list.length;

export function auc(list: Prediction[], key: 'model' | 'base'): number {
  const sorted = [...list].sort((a, b) => a[key] - b[key]);
  let rankSum = 0;
  let positives = 0;
  for (let i = 0; i < sorted.length; ) {
    let j = i;
    while (j < sorted.length && sorted[j][key] === sorted[i][key]) j++;
    const rank = (i + j + 1) / 2;
    for (let k = i; k < j; k++) if (sorted[k].sample.y) { rankSum += rank; positives++; }
    i = j;
  }
  return (rankSum - (positives * (positives + 1)) / 2) / (positives * (sorted.length - positives));
}

/** Khoảng tin cậy 95% bằng cách lấy lại mẫu theo tuần, có seed. */
export function bootstrap(list: Prediction[], stats: ((l: Prediction[]) => number)[], times = 1000, seed = 1): [number, number][] {
  const weeks = new Map<number, Prediction[]>();
  for (const p of list) {
    const w = Math.floor(p.sample.start / (7 * 86_400_000));
    (weeks.get(w) ?? weeks.set(w, []).get(w)!).push(p);
  }
  const blocks = [...weeks.values()];
  const next = () => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };
  const results = stats.map(() => [] as number[]);
  for (let t = 0; t < times; t++) {
    const pick = blocks.flatMap(() => blocks[Math.floor(next() * blocks.length)]);
    stats.forEach((f, i) => results[i].push(f(pick)));
  }
  return results.map((r) => {
    r.sort((a, b) => a - b);
    return [r[Math.floor(0.025 * times)], r[Math.floor(0.975 * times)]];
  });
}

export function wilson(k: number, n: number): [number, number] {
  const z = 1.96;
  const p = k / n;
  const d = 1 + (z * z) / n;
  const mid = (p + (z * z) / (2 * n)) / d;
  const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return [mid - half, mid + half];
}

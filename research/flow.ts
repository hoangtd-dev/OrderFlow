/** Tìm nến theo giờ, và volume/delta 15 phút lúc chạm một mức. */
import type { Candle } from '../server/candles.js';

const DAY = 86_400_000;
export const indexer = (bars: Candle[]) => (time: number) => {
  let lo = 0;
  let hi = bars.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (bars[mid].time < time) lo = mid + 1;
    else hi = mid;
  }
  return lo;
};

export interface Flow { volume: string; delta: string }
/** Volume so với cùng khung giờ 20 ngày trước; delta tính theo chiều `dir`. */
export function flowAt(bars: Candle[], indexAt: (time: number) => number, i: number, dir: number): Flow | null {
  const sum = (j: number, f: (b: Candle) => number) => f(bars[j]) + f(bars[j - 1]) + f(bars[j - 2]);
  const volume = i >= 2 ? sum(i, (b) => b.volume) : 0;
  const past: number[] = [];
  for (let k = 1; k <= 20; k++) {
    const j = indexAt(bars[i].time - k * DAY);
    if (j >= 2 && bars[j].time === bars[i].time - k * DAY) past.push(sum(j, (b) => b.volume));
  }
  if (past.length < 15 || !volume) return null;
  const ratio = volume / (past.reduce((x, y) => x + y, 0) / past.length);
  const d = (dir * sum(i, (b) => 2 * b.takerBuy - b.volume)) / volume;
  return { volume: ratio < 0.8 ? 'yếu' : ratio < 1.5 ? 'trung bình' : 'mạnh', delta: d >= 0.1 ? 'cùng chiều' : d <= -0.1 ? 'ngược chiều' : 'gần 0' };
}

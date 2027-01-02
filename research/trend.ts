/**
 * Xu hướng theo cấu trúc: tăng khi đỉnh sau cao hơn và đáy sau cao hơn (HH, HL), giữ cho tới khi nến đóng thủng đáy đã xác nhận gần nhất.
 * Giảm thì ngược lại. Đỉnh/đáy chỉ dùng được sau khi đủ `side` nến bên phải đã đóng.
 */
import type { Candle } from '../server/candles.js';

export interface TrendPoint {
  /** thời điểm đóng nến khung lớn */
  at: number;
  dir: 1 | -1 | 0;
  close: number;
}

export function trendSeries(bars: Candle[], hours: number, side = 3): TrendPoint[] {
  const size = hours * 3_600_000;
  const frames: { at: number; high: number; low: number; close: number }[] = [];
  for (const b of bars) {
    const at = (Math.floor(b.time / size) + 1) * size;
    const f = frames[frames.length - 1];
    if (f?.at === at) {
      f.high = Math.max(f.high, b.high);
      f.low = Math.min(f.low, b.low);
      f.close = b.close;
    } else frames.push({ at, high: b.high, low: b.low, close: b.close });
  }

  const highs: number[] = [];
  const lows: number[] = [];
  let dir: 1 | -1 | 0 = 0;
  return frames.map((frame, i) => {
    const m = i - side;
    if (m >= side) {
      const around = frames.slice(m - side, i + 1);
      if (around.every((f, k) => k === side || f.high < frames[m].high)) highs.push(frames[m].high);
      if (around.every((f, k) => k === side || f.low > frames[m].low)) lows.push(frames[m].low);
    }
    const [h1, h2] = [highs[highs.length - 2], highs[highs.length - 1]];
    const [l1, l2] = [lows[lows.length - 2], lows[lows.length - 1]];
    if (dir === 1 && frame.close < l2) dir = -1;
    else if (dir === -1 && frame.close > h2) dir = 1;
    else if (dir === 0 && h2 > h1 && l2 > l1) dir = 1;
    else if (dir === 0 && h2 < h1 && l2 < l1) dir = -1;
    return { at: frame.at, dir, close: frame.close };
  });
}

export const FEE = 0.0015; // phí khứ hồi cộng trượt giá, giả định

/** Vào theo xu hướng tại `entry`, ra ở nến đóng đầu tiên mà xu hướng đổi. `from` là chỉ số của điểm đang hiệu lực. */
export function ride(series: TrendPoint[], from: number, entry: number): { net: number; exit: number } | undefined {
  const { dir } = series[from];
  if (!dir) return undefined;
  for (let i = from + 1; i < series.length; i++) {
    if (series[i].dir !== dir) return { net: dir * (series[i].close / entry - 1) - FEE, exit: series[i].at };
  }
  return undefined;
}

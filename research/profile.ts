/** Volume profile gần đúng từ nến 5p, và phản ứng của một phiên tại VAH/VAL/POC. */
import type { Candle } from '../server/candles.js';

export interface Profile {
  vah: number;
  poc: number;
  val: number;
}

export const BIN = 0.0002; // bậc giá 0,02%

export function volumeProfile(bars: Candle[], bin = BIN, share = 0.7): Profile | null {
  const step = Math.log1p(bin);
  const volume = new Map<number, number>();
  let total = 0;
  for (const b of bars) {
    const from = Math.floor(Math.log(b.low) / step);
    const to = Math.floor(Math.log(b.high) / step);
    const each = b.volume / (to - from + 1);
    for (let i = from; i <= to; i++) volume.set(i, (volume.get(i) ?? 0) + each);
    total += b.volume;
  }
  if (!total) return null;
  let poc = 0;
  let best = -1;
  let min = Infinity;
  let max = -Infinity;
  for (const [i, v] of volume) {
    if (v > best) [poc, best] = [i, v];
    min = Math.min(min, i);
    max = Math.max(max, i);
  }
  let low = poc;
  let high = poc;
  let inside = best;
  while (inside < total * share - 1e-9 && (low > min || high < max)) {
    const up = high < max ? (volume.get(high + 1) ?? 0) : -1;
    const down = low > min ? (volume.get(low - 1) ?? 0) : -1;
    if (up >= down) inside += volume.get(++high) ?? 0;
    else inside += volume.get(--low) ?? 0;
  }
  return { vah: Math.exp((high + 1) * step), poc: Math.exp((poc + 0.5) * step), val: Math.exp(low * step) };
}

export type OpenAt = 'above' | 'in' | 'below';
export type Reaction = 'none' | 'bounceVAH' | 'bounceVAL' | 'holdVAH' | 'holdVAL' | 'fakeVAH' | 'fakeVAL' | 'lateVAH' | 'lateVAL';
export type PocReaction = 'none' | 'held' | 'crossed';

export interface VpLabel {
  open: OpenAt;
  reaction: Reaction;
  both: boolean;
  poc: PocReaction;
}

/** Nến đầu tiên chạm mức (sai số `tol`, dạng log), hoặc -1. */
const firstTouch = (bars: Candle[], level: number, tol: number) =>
  bars.findIndex((b) => b.high >= level * Math.exp(-tol) && b.low <= level * Math.exp(tol));

/** Phía của giá lúc mở phiên so với mức: 1 là trên. */
const sideOf = (price: number, level: number) => (price >= level ? 1 : -1);

export function vpLabel(bars: Candle[], profile: Profile, tol: number): VpLabel {
  const open = bars[0].open;
  const close = bars[bars.length - 1].close;
  const at: OpenAt = open > profile.vah ? 'above' : open < profile.val ? 'below' : 'in';

  const touches = (['VAH', 'VAL'] as const)
    .map((edge) => {
      const level = edge === 'VAH' ? profile.vah : profile.val;
      return { edge, level, i: firstTouch(bars, level, tol) };
    })
    .filter((t) => t.i >= 0)
    .sort((a, b) => a.i - b.i || Math.abs(open - a.level) - Math.abs(open - b.level));

  let reaction: Reaction = 'none';
  if (touches.length) {
    const { edge, level } = touches[0];
    const from = sideOf(open, level);
    let run = 0;
    let longest = 0;
    for (const b of bars) {
      run = (b.close - level) * from < 0 ? run + 1 : 0;
      longest = Math.max(longest, run);
    }
    const endsAcross = (close - level) * from < 0;
    const kind = !longest ? 'bounce' : !endsAcross ? 'fake' : longest >= 3 ? 'hold' : 'late';
    reaction = `${kind}${edge}`;
  }

  const poc: PocReaction = firstTouch(bars, profile.poc, tol) < 0 ? 'none' : sideOf(close, profile.poc) === sideOf(open, profile.poc) ? 'held' : 'crossed';
  return { open: at, reaction, both: touches.length === 2, poc };
}

const HOUR = 12; // số nến 5p trong 1 giờ

/** Phản ứng trong phiên với vùng giá trị hôm trước. `n` là biên độ ngày bình thường. */
export function balanceOutcome(list: Candle[], p: Profile, n: number) {
  const tol = Math.exp(0.05 * n);
  const open = list[0].open;
  const close = list[list.length - 1].close;
  const where = open > p.vah ? 'trên VAH' : open < p.val ? 'dưới VAL' : 'trong';
  const poc = list.some((b) => b.low <= p.poc && b.high >= p.poc);
  const result = (kind: string, edge: 1 | -1 | 0) => ({ where, kind, edge, poc });
  if (where !== 'trong') {
    const back = where === 'trên VAH' ? p.vah : p.val;
    const side = where === 'trên VAH' ? 1 : -1;
    const touched = list.some((b) => (side > 0 ? b.low <= back : b.high >= back));
    const inside = (close - back) * side < 0;
    return result(!touched ? 'ở ngoài, không về mép' : inside ? 'quay vào vùng' : 'về mép rồi bật ra', side);
  }
  const first = list.find((b) => b.high > p.vah * tol || b.low < p.val / tol);
  if (!first) return result('trong range', 0);
  let up = 0;
  let down = 0;
  let held = false;
  for (const b of list) {
    up = b.close > p.vah ? up + 1 : 0;
    down = b.close < p.val ? down + 1 : 0;
    held ||= up >= HOUR || down >= HOUR;
  }
  const outside = close > p.vah ? 1 : close < p.val ? -1 : 0;
  return result(!held ? 'quét giả' : outside ? 'phá thật' : 'phá rồi quay lại', outside || (first.high > p.vah * tol ? 1 : -1));
}

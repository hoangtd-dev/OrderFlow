/** Gom nến thành phiên, gắn trạng thái và phản ứng VP. Mọi nhãn chỉ dùng dữ liệu tới lúc phiên đóng. */
import { sessionOf, type Candle, type Session } from '../server/candles.js';
import { vpLabel, volumeProfile, type Profile, type VpLabel } from './profile.js';

export const STEP = 300_000;
export const STATES = ['crash', 'down', 'quiet', 'flat', 'chop', 'up', 'surge'] as const;
export type State = (typeof STATES)[number];
export type Pool = 'weekday' | 'weekend';

const newYork = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
const dayCache = new Map<number, string>();

/** Ngày giao dịch: ngày theo giờ New York sau khi cộng 7 tiếng. */
export function tradeDay(time: number): string {
  const key = Math.floor(time / 3_600_000);
  let day = dayCache.get(key);
  if (!day) dayCache.set(key, (day = newYork.format(time + 7 * 3_600_000)));
  return day;
}

export interface SessionRow {
  day: string;
  session: Session;
  start: number;
  pool: Pool;
  expected: number;
  bars: Candle[];
  valid: boolean;
  open: number;
  high: number;
  low: number;
  close: number;
  /** ln(close/open) và ln(high/low) */
  ret: number;
  range: number;
  volume: number;
  delta: number;
  /** Biên độ bình thường (trung vị các phiên cùng loại trước đó), null khi chưa đủ lịch sử. */
  n: number | null;
  state: State | null;
  vp: VpLabel | null;
}

export const NORM = { weekday: 20, weekend: 16 };
export const MIN_BARS = 0.95;

export function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function stateOf(ret: number, range: number, n: number): State {
  if (ret <= -n) return 'crash';
  if (ret >= n) return 'surge';
  if (Math.abs(ret) > 0.25 * n) return ret < 0 ? 'down' : 'up';
  return range <= 0.8 * n ? 'quiet' : range >= 1.3 * n ? 'chop' : 'flat';
}

/** Số nến đáng lẽ có của từng phiên trong khoảng [from, to]. */
function expectedSlots(from: number, to: number) {
  const slots = new Map<string, { start: number; count: number }>();
  for (let t = from; t <= to; t += STEP) {
    const key = `${tradeDay(t)} ${sessionOf(t)}`;
    const slot = slots.get(key);
    if (slot) slot.count++;
    else slots.set(key, { start: t, count: 1 });
  }
  return slots;
}

/** Danh sách phiên theo thời gian, kể cả phiên thiếu dữ liệu (valid = false). `bars` phải xếp tăng dần. */
export function buildSessions(bars: Candle[], { bin }: { bin?: number } = {}): SessionRow[] {
  if (!bars.length) return [];
  const grouped = new Map<string, Candle[]>();
  const days = new Map<string, Candle[]>();
  for (const bar of bars) {
    const day = tradeDay(bar.time);
    const key = `${day} ${sessionOf(bar.time)}`;
    (grouped.get(key) ?? grouped.set(key, []).get(key)!).push(bar);
    (days.get(day) ?? days.set(day, []).get(day)!).push(bar);
  }

  const slots = expectedSlots(bars[0].time, bars[bars.length - 1].time);
  const dayCount = new Map<string, number>();
  for (const [key, slot] of slots) {
    const day = key.split(' ')[0];
    dayCount.set(day, (dayCount.get(day) ?? 0) + slot.count);
  }

  const profiles = new Map<string, Profile>();
  for (const [day, list] of days) {
    if (list.length < MIN_BARS * dayCount.get(day)!) continue;
    const profile = volumeProfile(list, bin);
    if (profile) profiles.set(day, profile);
  }

  const history = new Map<string, number[]>();
  return [...slots].map(([key, slot]) => {
    const [day, session] = key.split(' ') as [string, Session];
    const list = grouped.get(key) ?? [];
    const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
    const pool: Pool = weekday === 0 || weekday === 6 ? 'weekend' : 'weekday';
    const valid = list.length >= MIN_BARS * slot.count;
    const open = list[0]?.open ?? NaN;
    const close = list[list.length - 1]?.close ?? NaN;
    let high = -Infinity;
    let low = Infinity;
    let volume = 0;
    let delta = 0;
    for (const b of list) {
      high = Math.max(high, b.high);
      low = Math.min(low, b.low);
      volume += b.volume;
      delta += 2 * b.takerBuy - b.volume;
    }
    const ret = Math.log(close / open);
    const range = Math.log(high / low);

    const past = history.get(`${session} ${pool}`) ?? history.set(`${session} ${pool}`, []).get(`${session} ${pool}`)!;
    const n = past.length >= NORM[pool] ? median(past.slice(-NORM[pool])) : null;
    if (valid) past.push(range);

    // Ngày giao dịch liền trước theo lịch; thiếu thì không gắn VP.
    const previous = new Date(Date.parse(`${day}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
    const profile = profiles.get(previous);
    const state = valid && n ? stateOf(ret, range, n) : null;
    const vp = state && profile ? vpLabel(list, profile, 0.05 * n!) : null;
    return { day, session, start: slot.start, pool, expected: slot.count, bars: list, valid, open, high, low, close, ret, range, volume, delta, n, state, vp };
  });
}

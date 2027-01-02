/** Tính sẵn số liệu cho trang Dự đoán, cùng định nghĩa với research/ nên khớp với bảng tỷ lệ. */
import type { Backtest, Context, Outcome } from '../shared/schema.js';
import { dailyNorm } from '../research/features.js';
import { balanceOutcome, volumeProfile } from '../research/profile.js';
import { buildSessions, median, MIN_BARS, NORM, STEP, tradeDay } from '../research/sessions.js';
import { trendSeries } from '../research/trend.js';
import { candleStore, fetchBinance, loadCandles, sessionOf, SYMBOL, type Candle } from './candles.js';
import type { Query } from './db.js';

const HOUR_MS = 3_600_000;
/** Đủ cho 16 phiên cuối tuần cùng tên (8 tuần) cộng dư. */
const DAYS = 80;

const key = (time: number) => `${tradeDay(time)} ${sessionOf(time)}`;

/** Phiên cần dự đoán: phiên đang chạy, hoặc phiên kế nếu phiên này còn không quá 1 giờ. */
export function targetSession(now: number) {
  const at = Math.floor(now / STEP) * STEP;
  let start = at;
  while (key(start - STEP) === key(at)) start -= STEP;
  let end = at + STEP;
  while (key(end) === key(at)) end += STEP;
  return end - now <= HOUR_MS ? end : start;
}

const round = (x: number, digits = 2) => Number(x.toFixed(digits));

/** `bars` xếp tăng dần, chỉ gồm nến đã đóng trước `now`. */
export function computeContext(bars: Candle[], now: number): Context | null {
  const start = targetSession(now);
  const day = tradeDay(start);
  const session = sessionOf(start);
  const before = bars.filter((b) => b.time < start);
  if (!before.length) return null;
  const rows = buildSessions(before);
  const last = rows.slice(-4);
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
  const weekend = weekday === 0 || weekday === 6;
  const pool = weekend ? 'weekend' : 'weekday';
  const ranges = rows.filter((r) => r.session === session && r.pool === pool && r.valid).map((r) => r.range);
  // Ngày đang chạy chưa đủ nến: thêm một dòng giả để lấy trung vị 20 ngày đã đóng.
  const closedRows = rows.filter((r) => r.day < day);
  const daily = dailyNorm([...closedRows, { ...rows[rows.length - 1], day, bars: [], expected: 0 }]).get(day);
  if (last.length < 4 || last.some((r) => !r.state) || ranges.length < NORM[pool] || !daily) return null;

  const norm = median(ranges.slice(-NORM[pool]));
  const move = Math.log(last[3].close / last[0].open);
  const yesterday = new Date(Date.parse(`${day}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  const prevBars = before.filter((b) => tradeDay(b.time) === yesterday);
  const prevProfile = volumeProfile(prevBars);
  if (!prevProfile) return null;

  // Nhịp 24h: từ đáy thấp nhất (nhịp tăng) hoặc đỉnh cao nhất (nhịp giảm) tới giờ mở phiên.
  const back = before.filter((b) => b.time >= start - 24 * HOUR_MS);
  const up = move >= 0;
  let from = 0;
  back.forEach((b, i) => { if (up ? b.low < back[from].low : b.high > back[from].high) from = i; });
  const leg = back.slice(from);
  const legProfile = leg.length >= 12 ? volumeProfile(leg) : null;

  const latest = bars[bars.length - 1];
  const price = latest.close;
  const trend = (hours: number) => {
    const series = trendSeries(bars, hours);
    return series[series.length - 1].dir;
  };
  const levels = (p: { vah: number; poc: number; val: number }) => ({ vah: Math.round(p.vah), poc: Math.round(p.poc), val: Math.round(p.val) });

  return {
    asset: 'BTC',
    day,
    asOf: latest.time + STEP,
    session,
    weekend,
    price,
    open: bars.find((b) => b.time >= start)?.open ?? price,
    norm: round(norm, 5),
    dailyNorm: round(daily, 5),
    width: round(last.reduce((s, r) => s + r.range / r.n!, 0) / 4),
    movePct: round((Math.exp(move) - 1) * 100),
    prevHigh: Math.max(...prevBars.map((b) => b.high)),
    prevLow: Math.min(...prevBars.map((b) => b.low)),
    ...levels(prevProfile),
    leg: legProfile ? { up, top: up ? Math.max(...leg.map((b) => b.high)) : Math.min(...leg.map((b) => b.low)), ...levels(legProfile) } : null,
    crash: last[3].ret <= -last[3].n!,
    trend1h: trend(1),
    trend4h: trend(4),
  };
}

const BUDGET_MS = 35_000;
const DAY_MS = 24 * HOUR_MS;

/** Nạp phần nến còn thiếu trong khoảng rồi đọc ra. null = chưa nạp kịp. */
async function barsBetween(query: Query, from: number, to: number, now: number, fetchPage: typeof fetchBinance): Promise<Candle[] | null> {
  const store = candleStore(query);
  await store.setup();
  const deadline = Date.now() + BUDGET_MS;
  await loadCandles(store, '5m', { from, to }, { fetchPage, now, shouldStop: () => Date.now() >= deadline });
  if (Date.now() >= deadline) return null;
  const rows = await query(
    `SELECT open_time, open, high, low, close, volume, taker_buy, trades FROM candles
     WHERE symbol = $1 AND interval = '5m' AND open_time >= $2 AND open_time < $3 ORDER BY open_time`,
    [SYMBOL, new Date(from).toISOString(), new Date(to).toISOString()],
  );
  return rows.map((r) => ({
    time: new Date(r.open_time).getTime(), open: r.open, high: r.high, low: r.low, close: r.close,
    volume: r.volume, takerBuy: r.taker_buy, trades: r.trades,
  }));
}

const NOT_ENOUGH = 'Chưa đủ nến để tính (cần khoảng 2 tháng liền trước, không hở nhiều).';

/** Nạp nến còn thiếu rồi tính. Trả về chuỗi nếu chưa tính được. */
export async function prepareContext(query: Query, { now = Date.now(), fetchPage = fetchBinance } = {}): Promise<Context | string> {
  const bars = await barsBetween(query, now - DAYS * DAY_MS, now, now, fetchPage);
  if (!bars) return 'CHƯA XONG: còn đang nạp nến, gọi prepare_setup lại.';
  return computeContext(bars, now) ?? NOT_ENOUGH;
}

/** Dự đoán lúc mở từng phiên của ngày `day` (chỉ dùng nến trước giờ mở), kèm kết quả thật. */
export async function prepareBacktest(query: Query, day: string, { now = Date.now(), fetchPage = fetchBinance } = {}): Promise<Backtest | string> {
  const noon = Date.parse(`${day}T12:00:00Z`);
  if (Number.isNaN(noon) || noon < Date.parse('2017-11-01T00:00:00Z')) return 'Ngày không hợp lệ, dữ liệu dùng được từ 11/2017.';
  const slots = new Map<string, Candle['time'][]>();
  for (let t = noon - 2 * DAY_MS; t < noon + 2 * DAY_MS; t += STEP)
    if (tradeDay(t) === day) (slots.get(sessionOf(t)) ?? slots.set(sessionOf(t), []).get(sessionOf(t))!).push(t);
  const end = Math.max(...[...slots.values()].flat()) + STEP;
  if (end > now) return 'Ngày này chưa đóng, chọn ngày trước đó.';
  const bars = await barsBetween(query, noon - DAYS * DAY_MS, end, now, fetchPage);
  if (!bars) return 'CHƯA XONG: còn đang nạp nến, gọi backtest_day lại.';

  const sessions: Backtest['sessions'] = [];
  for (const times of slots.values()) {
    const start = times[0];
    const list = bars.filter((b) => b.time >= start && b.time <= times[times.length - 1]);
    const context = list.length >= MIN_BARS * times.length ? computeContext(bars.filter((b) => b.time < start), start) : null;
    if (context) sessions.push({ context: { ...context, open: list[0].open }, actual: outcome(list, context) });
  }
  return sessions.length ? { asset: 'BTC', day, sessions } : NOT_ENOUGH;
}

function outcome(list: Candle[], context: Context): Outcome {
  const high = Math.max(...list.map((b) => b.high));
  const low = Math.min(...list.map((b) => b.low));
  const close = list[list.length - 1].close;
  const { leg, norm } = context;
  return {
    high,
    low,
    close,
    calm: Math.abs(Math.log(close / list[0].open)) < 0.5 * norm && Math.log(high / low) < 1.3 * norm,
    balance: balanceOutcome(list, context, context.dailyNorm).kind,
    leg: leg && { extreme: leg.up ? high > leg.top : low < leg.top, poc: low <= leg.poc && high >= leg.poc },
  };
}

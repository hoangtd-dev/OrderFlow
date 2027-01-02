/** Mỗi sự kiện: đặc điểm lúc một phiên đóng, và điều xảy ra ở phiên thứ `ahead` sau đó. */
import type { Candle } from '../server/candles.js';
import { median, STEP, type SessionRow } from './sessions.js';
import { ride, trendSeries } from './trend.js';

export interface Event {
  day: string;
  session: string;
  features: Record<string, string | number>;
  targets: Record<string, number | undefined>;
  /** lớp đối chứng: cùng phiên, loại ngày, mức biến động, độ rộng, vị trí đóng cửa */
  stratum: string;
  /** lớp riêng cho thước đo phụ thuộc cơ học vào khoảng cách tới đỉnh/đáy */
  strata: Record<string, string>;
  /** lãi/lỗ sau phí của lệnh theo xu hướng, giữ tới khi cấu trúc đảo */
  nets: Record<string, number>;
  /** ngày thoát lệnh, để không chấm lệnh bằng giá của giai đoạn sau */
  exits: Record<string, string>;
}

const bin = (value: number, edges: number[]) => edges.filter((e) => value > e).length;
const TENTHS = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9];

/** Xác suất "chạm đích trước" nếu giá đi ngẫu nhiên: khoảng cách tới biên kia / tổng hai khoảng cách. */
function distanceOdds(from: SessionRow, x: number): number {
  const leg = from.close - from.open;
  const away = leg < 0 ? from.close - from.low : from.high - from.close;
  const goal = x * Math.abs(leg);
  return away + goal ? away / (away + goal) : 0;
}

/** 1 nếu giá hồi `x` phần của nhịp (open → close) trước khi phá cực trị của phiên nguồn. Cùng một nến tính là không. */
function retraceFirst(from: SessionRow, bars: Candle[], x: number): number | undefined {
  const leg = from.close - from.open;
  if (!leg) return undefined;
  const goal = from.close - x * leg;
  for (const b of bars) {
    if (leg < 0 ? b.low < from.low : b.high > from.high) return 0;
    if (leg < 0 ? b.high >= goal : b.low <= goal) return 1;
  }
  return 0;
}

/** `path` là mọi nến từ sau tín hiệu tới hết phiên cần đo, để không bỏ sót lần thủng mức ở giữa. */
function targetsOf(from: SessionRow, to: SessionRow, path: Candle[]): Event['targets'] {
  const move = Math.max(Math.abs(to.high / from.close - 1), Math.abs(to.low / from.close - 1));
  let highFirst: number | undefined;
  for (const b of path) {
    const up = b.high > from.high;
    const down = b.low < from.low;
    if (up !== down) highFirst = up ? 1 : 0;
    if (up || down) break;
  }
  const brokeHigh = path.some((b) => b.high > from.high);
  const brokeLow = path.some((b) => b.low < from.low);
  return {
    up: to.ret > 0 ? 1 : 0,
    reversal: from.ret ? (to.ret * from.ret < 0 ? 1 : 0) : undefined,
    within05: move <= 0.005 ? 1 : 0,
    within1: move <= 0.01 ? 1 : 0,
    within2: move <= 0.02 ? 1 : 0,
    within3: move <= 0.03 ? 1 : 0,
    quiet: to.state === 'quiet' ? 1 : 0,
    retrace38: retraceFirst(from, path, 0.382),
    retrace50: retraceFirst(from, path, 0.5),
    highFirst,
    closeAboveHigh: to.close > from.high ? 1 : 0,
    closeBelowLow: to.close < from.low ? 1 : 0,
    inside: !brokeHigh && !brokeLow ? 1 : 0,
    bothSides: brokeHigh && brokeLow ? 1 : 0,
  };
}

export function buildEvents(rows: SessionRow[], ahead = 1): Event[] {
  const history = new Map<string, { n: number[]; volume: number[] }>();
  const days: { day: string; high: number; low: number; close: number }[] = [];
  const out: Event[] = [];
  const bars = rows.flatMap((r) => r.bars);
  const frames = [1, 4].map((hours) => ({ name: `${hours}h`, series: trendSeries(bars, hours), at: -1 }));

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    // days[last] là ngày đang chạy; các ngày trước đó đã đóng.
    let today = days[days.length - 1];
    if (today?.day !== row.day) days.push((today = { day: row.day, high: -Infinity, low: Infinity, close: NaN }));
    const closed = days.slice(0, -1);
    if (row.bars.length) {
      today.high = Math.max(today.high, row.high);
      today.low = Math.min(today.low, row.low);
      today.close = row.close;
    }
    if (!row.state || !row.n) continue;

    const key = `${row.session} ${row.pool}`;
    const past = history.get(key) ?? history.set(key, { n: [], volume: [] }).get(key)!;
    const recent = past.n.slice(-260);
    const vol = Math.min(2, Math.floor((recent.filter((v) => v < row.n!).length / (recent.length || 1)) * 3));
    const volumeRatio = past.volume.length >= 16 ? row.volume / median(past.volume.slice(-20)) : 1;
    past.n.push(row.n);
    past.volume.push(row.volume);

    const to = rows[i + ahead];
    const prior = rows[i - 1];
    // Xu hướng tại lúc phiên đóng: nến khung lớn cuối cùng đã đóng.
    const end = row.bars[row.bars.length - 1].time + STEP;
    for (const f of frames) while (f.at + 1 < f.series.length && f.series[f.at + 1].at <= end) f.at++;
    if (!to?.state || !prior?.state || closed.length < 20) continue;

    const yesterday = closed[closed.length - 1];
    const mean20 = closed.slice(-20).reduce((s, d) => s + d.close, 0) / 20;
    const width = bin(row.range / row.n, [0.6, 0.8, 1, 1.3, 1.8]);
    const closeAt = row.high > row.low ? (row.close - row.low) / (row.high - row.low) : 0.5;
    const event: Event = {
      day: to.day,
      session: row.session,
      nets: {},
      exits: {},
      stratum: `${row.session} ${to.pool} ${vol} ${width} ${bin(closeAt, [0.33, 0.67])}`,
      strata: Object.fromEntries(
        ([['highFirst', closeAt], ['retrace38', distanceOdds(row, 0.382)], ['retrace50', distanceOdds(row, 0.5)]] as const)
          .map(([target, odds]) => [target, `${row.session} ${to.pool} ${bin(odds, TENTHS)}`]),
      ),
      features: {
        state: row.state,
        prevState: prior.state,
        ret: row.ret / row.n,
        width: row.range / row.n,
        pct: (row.close / row.open - 1) * 100,
        closeAt,
        delta: row.volume ? row.delta / row.volume : 0,
        volume: volumeRatio,
        vol,
        vpOpen: row.vp?.open ?? 'na',
        vpReaction: row.vp?.reaction ?? 'na',
        vpPoc: row.vp?.poc ?? 'na',
        tookPrevDayHigh: row.high > yesterday.high ? 'yes' : 'no',
        tookPrevDayLow: row.low < yesterday.low ? 'yes' : 'no',
        trend20: row.close > mean20 ? 'up' : 'down',
        weekday: new Date(`${to.day}T00:00:00Z`).getUTCDay(),
        pool: to.pool,
      },
      targets: targetsOf(row, to, rows.slice(i + 1, i + ahead + 1).flatMap((r) => r.bars)),
    };
    for (const f of frames) {
      const dir = f.at < 0 ? 0 : f.series[f.at].dir;
      event.features[`trend${f.name}`] = dir > 0 ? 'up' : dir < 0 ? 'down' : 'none';
      if (!dir) continue;
      const first = event.targets.highFirst;
      event.targets[`with${f.name}`] = to.ret * dir > 0 ? 1 : 0;
      event.strata[`with${f.name}`] = `${event.stratum} ${dir}`;
      event.targets[`break${f.name}`] = first === undefined ? undefined : dir > 0 ? first : 1 - first;
      event.strata[`break${f.name}`] = `${row.session} ${to.pool} ${dir} ${bin(dir > 0 ? closeAt : 1 - closeAt, TENTHS)}`;
      const trade = ride(f.series, f.at, row.close);
      if (!trade) continue;
      const { net, exit } = trade;
      event.exits[`ride${f.name}`] = new Date(exit).toISOString().slice(0, 10);
      event.targets[`ride${f.name}`] = net > 0 ? 1 : 0;
      event.nets[`ride${f.name}`] = net;
      event.strata[`ride${f.name}`] = `${row.session} ${dir}`;
    }
    out.push(event);
  }
  return out;
}

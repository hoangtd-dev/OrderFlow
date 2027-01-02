import { describe, expect, it } from 'vitest';
import { sessionOf, type Candle } from '../server/candles';
import { buildEvents } from '../research/events';
import { volumeProfile, vpLabel } from '../research/profile';
import { buildSessions, stateOf, STEP, tradeDay } from '../research/sessions';
import { trendSeries } from '../research/trend';

const bar = (open: number, close: number, { high = Math.max(open, close), low = Math.min(open, close), volume = 1, time = 0 } = {}): Candle =>
  ({ time, open, close, high, low, volume, takerBuy: volume / 2, trades: 1 });

describe('ngày và trạng thái', () => {
  it('ngày giao dịch đổi lúc 17:00 New York, thứ 6 New York sang thứ 7 Á', () => {
    const before = Date.parse('2026-01-09T21:55:00Z'); // thứ 6, 16:55 NY
    const after = Date.parse('2026-01-09T22:00:00Z');
    expect([tradeDay(before), sessionOf(before)]).toEqual(['2026-01-09', 'newyork']);
    expect([tradeDay(after), sessionOf(after)]).toEqual(['2026-01-10', 'asian']);
  });

  it('bảy trạng thái loại trừ nhau', () => {
    expect([stateOf(-1, 1, 1), stateOf(-0.5, 1, 1), stateOf(0, 0.5, 1), stateOf(0, 1, 1), stateOf(0, 2, 1), stateOf(0.5, 1, 1), stateOf(1.2, 2, 1)])
      .toEqual(['crash', 'down', 'quiet', 'flat', 'chop', 'up', 'surge']);
  });
});

describe('volume profile', () => {
  it('POC ở nơi nhiều volume nhất, vùng giá trị bao 70%', () => {
    const p = volumeProfile([bar(100, 100, { volume: 80 }), bar(110, 110, { volume: 10 }), bar(90, 90, { volume: 10 })])!;
    expect(p.poc).toBeCloseTo(100, 1);
    expect(p.vah).toBeCloseTo(100, 1);
    expect(p.val).toBeCloseTo(100, 1);
  });

  it('gắn đúng phản ứng tại mép', () => {
    const profile = { vah: 110, poc: 105, val: 100 };
    const label = (closes: number[]) => vpLabel(closes.map((c, i) => bar(i ? closes[i - 1] : 105, c)), profile, 0.0005).reaction;
    expect(label([106, 104])).toBe('none');
    expect(label([100.01, 104])).toBe('bounceVAL');
    expect(label([99, 104])).toBe('fakeVAL');
    expect(label([99, 98, 97])).toBe('holdVAL');
    expect(label([106, 108, 111])).toBe('lateVAH');
  });
});

/** Bộ sinh số ngẫu nhiên có seed (mulberry32). */
function random(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Giá ngẫu nhiên, không có xu hướng nào. */
function randomBars(days: number, seed: number): Candle[] {
  const next = random(seed);
  const start = Date.parse('2019-01-01T00:00:00Z');
  let price = 100;
  return Array.from({ length: days * 288 }, (_, i) => {
    const open = price;
    price *= Math.exp((next() - 0.5) * 0.004);
    const wick = 1 + next() * 0.001;
    return bar(open, price, { high: Math.max(open, price) * wick, low: Math.min(open, price) / wick, volume: 1 + next(), time: start + i * STEP });
  });
}

describe('không nhìn trước', () => {
  const bars = randomBars(1800, 7);

  it('không nhìn trước: cắt dữ liệu thì nhãn các phiên cũ không đổi', () => {
    const short = buildSessions(bars.slice(0, 288 * 60));
    const long = buildSessions(bars.slice(0, 288 * 90));
    for (const [i, row] of short.slice(0, -4).entries()) {
      expect([row.state, row.vp, row.n]).toEqual([long[i].state, long[i].vp, long[i].n]);
    }
  });

  it('đặc điểm của sự kiện không đổi khi cắt dữ liệu', () => {
    const short = buildEvents(buildSessions(bars.slice(0, 288 * 120)));
    const long = buildEvents(buildSessions(bars.slice(0, 288 * 150)));
    expect(short.length).toBeGreaterThan(100);
    for (const [i, e] of short.slice(0, -4).entries()) expect(e.features).toEqual(long[i].features);
  });

  it('xu hướng theo HH/HL, chỉ đổi khi thủng đáy cao dần, và không nhìn trước', () => {
    const path = [10, 12, 11, 14, 13, 16, 15, 18, 17, 12];
    const series = trendSeries(path.map((p, i) => bar(p, p, { time: i * 3_600_000 })), 1, 1);
    expect(series.map((s) => s.dir)).toEqual([0, 0, 0, 0, 0, 1, 1, 1, 1, -1]);
    expect(trendSeries(bars.slice(0, 5000), 1).slice(0, -1)).toEqual(trendSeries(bars.slice(0, 8000), 1).slice(0, 416));
  });

});

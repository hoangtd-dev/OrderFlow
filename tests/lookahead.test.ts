import { describe, expect, it } from 'vitest';
import type { Candle } from '../server/candles';
import { buildSamples } from '../research/features';
import { walkForward } from '../research/model';
import { STEP } from '../research/sessions';

function randomBars(days: number): Candle[] {
  let seed = 11;
  const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const start = Date.parse('2019-01-01T00:00:00Z');
  let price = 100;
  return Array.from({ length: days * 288 }, (_, i) => {
    const open = price;
    price *= Math.exp((next() - 0.5) * 0.004 * (1 + 3 * (Math.floor(i / 2000) % 3)));
    return { time: start + i * STEP, open, close: price, high: Math.max(open, price) * 1.0005, low: Math.min(open, price) * 0.9995, volume: 1, takerBuy: 0.5, trades: 1 };
  });
}
const features = ({ y: _, ...rest }: ReturnType<typeof buildSamples>[number]) => rest;

describe('không nhìn trước', () => {
  const bars = randomBars(420).slice();
  const samples = buildSamples(bars);

  it('đổi mọi giá từ giờ mở phiên trở đi thì đặc trưng của phiên đó không đổi', () => {
    for (const pick of [100, 301, 702, 1203]) {
      const target = samples[pick];
      const changed = bars.map((b) => (b.time < target.start ? b : { ...b, open: b.open * 1.04, high: b.high * 1.09, low: b.low * 0.93, close: b.close * 0.97 }));
      const again = buildSamples(changed).find((s) => s.start === target.start)!;
      expect(features(again)).toEqual(features(target));
    }
  });

  it('dự báo của một năm không đổi khi bỏ dữ liệu của các năm sau', () => {
    const short = walkForward(samples.filter((s) => s.year < 2020 || s.day < '2020-02'), [2020]);
    const long = walkForward(samples, [2020]);
    expect(short.length).toBeGreaterThan(20);
    for (const [i, p] of short.entries()) expect([p.model, p.base]).toEqual([long[i].model, long[i].base]);
  });
});

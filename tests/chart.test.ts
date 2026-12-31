import { describe, expect, it } from 'vitest';
import { layoutChart } from '../src/analysis/chart';
import { zonesOf } from '../src/analysis/setup';

const zones = (...prices: number[]) => zonesOf(prices.map((price) => ({ price, label: 'x' })));

describe('sơ đồ giá', () => {
  it('giữ tỷ lệ khi các mức đủ xa nhau', () => {
    const { zoneY } = layoutChart(zones(100, 90, 70));
    expect((zoneY[2] - zoneY[1]) / (zoneY[1] - zoneY[0])).toBeCloseTo(2);
  });
  it('giãn mức sát nhau mà không tràn khung, giá vẫn nằm đúng phía', () => {
    const list = zones(100, 99.8, 99.6, 99.4, 50);
    const { zoneY, yOf, height } = layoutChart(list, 99.7);
    for (let i = 1; i < zoneY.length; i++) expect(zoneY[i] - zoneY[i - 1]).toBeGreaterThanOrEqual(42);
    expect(zoneY[0]).toBeGreaterThanOrEqual(0);
    expect(zoneY.at(-1)!).toBeLessThanOrEqual(height);
    expect(yOf(99.7)).toBeGreaterThan(zoneY[1]);
    expect(yOf(99.7)).toBeLessThan(zoneY[2]);
  });
  it('giá nằm ngoài mọi mức vẫn nằm trong khung', () => {
    for (const price of [120, 40]) {
      const { yOf, height, zoneY } = layoutChart(zones(100, 60), price);
      expect(yOf(price)).toBeGreaterThanOrEqual(0);
      expect(yOf(price)).toBeLessThanOrEqual(height);
      expect(price > 100 ? yOf(price) < zoneY[0] : yOf(price) > zoneY[1]).toBe(true);
    }
  });
});

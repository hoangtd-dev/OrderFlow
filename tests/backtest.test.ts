import { describe, expect, it } from 'vitest';
import { addTrials, score } from '../src/analysis/backtest';
import { prepareBacktest } from '../server/context';
import type { Candle } from '../server/candles';
import { getQuery } from '../server/db';
import type { Backtest } from '../shared/schema';

const STEP = 300_000;
const NOW = Date.parse('2026-06-20T00:00:00Z');
const bars: Candle[] = Array.from({ length: (100 * 86_400_000) / STEP }, (_, i) => {
  const time = NOW - 100 * 86_400_000 + i * STEP;
  const mid = 100_000 * (1 + 0.02 * Math.sin(time / 30_000_000));
  return { time, open: mid, high: mid * 1.002, low: mid * 0.998, close: mid * 1.0005, volume: 10, takerBuy: 5, trades: 1 };
});
const fetchPage = (source: Candle[]) => async (_: string, from: number, to: number) => source.filter((b) => b.time >= from && b.time < to).slice(0, 1000);

describe('backtest theo ngày', () => {
  it('dự đoán 4 phiên và chấm điểm, chạy lại không đếm trùng', async () => {
    const query = (await getQuery())!;
    const result = (await prepareBacktest(query, '2026-06-10', { now: NOW, fetchPage: fetchPage(bars) })) as Backtest;
    expect(result.sessions.map((s) => s.context.session)).toEqual(['asian', 'london', 'ln', 'newyork']);
    // Số liệu lúc mở không được biết trước giá trong phiên.
    for (const { context } of result.sessions) expect(context.asOf).toBeLessThanOrEqual(Date.parse('2026-06-10T21:00:00Z'));

    const trials = addTrials(addTrials([], result), result);
    expect(trials).toHaveLength(4);
    expect(score(trials).n).toBe(4);
  }, 30_000);

  it('từ chối ngày chưa đóng và ngày quá cũ', async () => {
    const query = (await getQuery())!;
    expect(await prepareBacktest(query, '2026-06-20', { now: NOW })).toContain('chưa đóng');
    expect(await prepareBacktest(query, '2017-09-01', { now: NOW })).toContain('không hợp lệ');
  });
});

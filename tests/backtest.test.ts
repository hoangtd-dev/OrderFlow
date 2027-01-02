import { describe, expect, it } from 'vitest';
import { addTrials, evaluateDay, score } from '../src/analysis/backtest';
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
  it('đi từng phiên của ngày kế, không lộ phiên chưa tới, không đếm trùng', async () => {
    const query = (await getQuery())!;
    const run = async (done: number) => (await prepareBacktest(query, '2026-06-09', done, { now: NOW, fetchPage: fetchPage(bars) })) as Backtest;
    const first = await run(0);
    expect(first.day).toBe('2026-06-10');
    expect(first.sessions.map((s) => [s.context.session, s.actual])).toEqual([['asian', null]]);

    const second = await run(1);
    expect(second.sessions.map((s) => [s.context.session, s.actual === null])).toEqual([['asian', false], ['london', true]]);
    expect(second.sessions[1].context.asOf).toBeLessThanOrEqual(Date.parse('2026-06-10T08:00:00Z'));

    const all = await run(4);
    expect(all.sessions.map((s) => s.actual === null)).toEqual([false, false, false, false]);
    expect(evaluateDay(first)!.actual).toBeNull();
    expect(evaluateDay(second)!.prediction).toEqual(evaluateDay(first)!.prediction);
    expect(evaluateDay(all)!.actual).not.toBeNull();
    const trials = addTrials(addTrials(addTrials([], first), second), all);
    expect(trials).toHaveLength(4);
    expect(score(trials).n).toBe(4);
  }, 60_000);

  it('từ chối ngày chưa đóng và ngày quá cũ', async () => {
    const query = (await getQuery())!;
    expect(await prepareBacktest(query, '2026-06-20', 0, { now: NOW })).toContain('chưa tới');
    expect(await prepareBacktest(query, '2017-09-01', 0, { now: NOW })).toContain('không hợp lệ');
  });
});

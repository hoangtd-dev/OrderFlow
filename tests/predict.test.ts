import { describe, expect, it } from 'vitest';
import { applyContext, defaultChoices, defaultValues, predict } from '../src/analysis/predict';
import { today, type Setups } from '../src/analysis/setup';
import { computeContext, prepareContext, targetSession } from '../server/context';
import { sessionOf, type Candle } from '../server/candles';
import { getQuery } from '../server/db';
import type { Context } from '../shared/schema';

const STEP = 300_000;
const NOW = Date.parse('2026-06-10T03:00:00Z');
const make = (time: number): Candle => {
  const mid = 100_000 * (1 + 0.02 * Math.sin(time / 30_000_000));
  return { time, open: mid, high: mid * 1.002, low: mid * 0.998, close: mid * 1.0005, volume: 10, takerBuy: 5, trades: 1 };
};
const bars = Array.from({ length: (80 * 86_400_000) / STEP }, (_, i) => make(NOW - 80 * 86_400_000 + i * STEP));

describe('số liệu dự đoán', () => {
  it('chọn phiên đang chạy, sắp hết thì chọn phiên kế', () => {
    const start = targetSession(NOW);
    expect(start).toBeLessThanOrEqual(NOW);
    expect(sessionOf(start)).toBe('asian');
    // 06:30 UTC mùa hè: còn 30 phút là London mở (07:00 UTC).
    expect(sessionOf(targetSession(Date.parse('2026-06-10T06:30:00Z')))).toBe('london');
  });

  it('không dùng nến từ lúc mở phiên trở đi cho số liệu nền', () => {
    const context = computeContext(bars, NOW)!;
    const start = targetSession(NOW);
    const later = bars.map((b) => (b.time >= start ? { ...b, high: b.high * 1.05, close: b.close * 1.03 } : b));
    const changed = computeContext(later, NOW)!;
    for (const key of ['width', 'movePct', 'norm', 'dailyNorm', 'vah', 'val', 'prevHigh', 'crash'] as const)
      expect(changed[key]).toEqual(context[key]);
    expect(context.vah).toBeGreaterThanOrEqual(context.poc);
    expect(context.poc).toBeGreaterThanOrEqual(context.val);
  });

  it('nạp phần nến còn thiếu rồi tính từ database', async () => {
    const query = (await getQuery())!;
    const fetchPage = async (_: string, from: number, to: number) => bars.filter((b) => b.time >= from && b.time < to).slice(0, 1000);
    const context = (await prepareContext(query, { now: NOW, fetchPage })) as Context;
    expect(context.session).toBe('asian');
    expect(context.vah).toBe(computeContext(bars, NOW)!.vah);
  }, 30_000);

  it('ra tỷ lệ, và không ghi đè số đã nhập ở setup', () => {
    const context = computeContext(bars, NOW)!;
    const result = predict(defaultChoices(context), defaultValues(context), context);
    expect(result.calm!.n).toBeGreaterThan(100);
    expect(result.shape).not.toBeNull();

    const day = today(new Date(context.asOf));
    const first = applyContext({}, context, 'a', day);
    expect(first.BTC!.vah).toBe(String(context.vah));
    const edited: Setups = { BTC: { ...first.BTC!, vah: '1', supports: [], resistances: [] } };
    expect(applyContext(edited, context, 'a', day)).toBe(edited);
    expect(applyContext(edited, context, 'b', day).BTC!.vah).toBe('1');
  });
});

import { PGlite } from '@electric-sql/pglite';
import { describe, expect, it } from 'vitest';
import { candleStore, loadCandles, loadChunk, missingSpans, sessionOf, type FetchPage } from '../server/candles';

const at = (iso: string) => Date.parse(iso);

describe('session', () => {
  it('đúng mốc khi Anh, Mỹ giờ mùa đông và mùa hè', () => {
    const winter = ['07:00', '08:00', '13:00', '17:00', '22:00'].map((t) => sessionOf(at(`2026-01-15T${t}:00Z`)));
    expect(winter).toEqual(['asian', 'london', 'ln', 'newyork', 'asian']);
    const summer = ['06:00', '07:00', '12:00', '16:00', '21:00'].map((t) => sessionOf(at(`2026-07-15T${t}:00Z`)));
    expect(summer).toEqual(['asian', 'london', 'ln', 'newyork', 'asian']);
  });
});

describe('khoảng đã nạp', () => {
  it('trừ đúng phần đã có', () => {
    const covered = [{ from: 20, to: 30 }, { from: 50, to: 60 }];
    expect(missingSpans({ from: 10, to: 70 }, covered)).toEqual([{ from: 10, to: 20 }, { from: 30, to: 50 }, { from: 60, to: 70 }]);
    expect(missingSpans({ from: 22, to: 28 }, covered)).toEqual([]);
  });

  it('nạp thêm không tải lại, các khoảng liền nhau được gộp', async () => {
    const pg = new PGlite();
    const store = candleStore(async (text, params) => (await pg.query<Record<string, any>>(text, params)).rows);
    await store.setup();
    const asked: number[] = [];
    const fake: FetchPage = async (_i, from, to) => {
      const out = [];
      for (let time = from; time < to && out.length < 1000; time += 300_000)
        out.push({ time, open: 1, high: 2, low: 0.5, close: 1.5, volume: 10, takerBuy: 7, trades: 3 });
      asked.push(...out.map((c) => c.time));
      return out;
    };
    const now = at('2027-01-01T00:00:00Z');
    const span = (a: string, b: string) => ({ from: at(a), to: at(b) });

    expect(await loadCandles(store, '5m', span('2026-01-01T00:00Z', '2026-01-06T00:00Z'), { fetchPage: fake, now })).toBe(1440);
    expect(await loadCandles(store, '5m', span('2026-01-10T00:00Z', '2026-01-11T00:00Z'), { fetchPage: fake, now })).toBe(288);
    // Bao trùm cả hai khoảng cũ: chỉ tải phần hở.
    expect(await loadCandles(store, '5m', span('2026-01-01T00:00Z', '2026-01-11T00:00Z'), { fetchPage: fake, now })).toBe(4 * 288);
    expect(new Set(asked).size).toBe(asked.length);
    expect(await store.covered('5m')).toEqual([span('2026-01-01T00:00Z', '2026-01-11T00:00Z')]);
    const [row] = (await pg.query<{ n: number; d: number }>('SELECT count(*)::int AS n, max(delta) AS d FROM candles')).rows;
    expect(row).toEqual({ n: 2880, d: 4 });
    // Nến chưa đóng không được nạp.
    expect(await loadCandles(store, '5m', span('2027-01-01T00:00Z', '2027-01-02T00:00Z'), { fetchPage: fake, now })).toBe(0);
  }, 30_000);
});

describe('nạp từng phần qua MCP', () => {
  it('hết thời gian thì báo chưa xong, gọi lại thì nạp tiếp', async () => {
    const pg = new PGlite();
    const store = candleStore(async (text, params) => (await pg.query<Record<string, any>>(text, params)).rows);
    const fake: FetchPage = async (interval, from, to) => {
      const step = interval === '5m' ? 300_000 : 86_400_000;
      const out = [];
      for (let time = from; time < to && out.length < 1000; time += step)
        out.push({ time, open: 1, high: 1, low: 1, close: 1, volume: 1, takerBuy: 1, trades: 1 });
      return out;
    };
    const wanted = { from: at('2026-01-01T00:00Z'), to: at('2026-01-05T00:00Z') };
    const now = at('2027-01-01T00:00Z');
    expect(await loadChunk(store, wanted, { fetchPage: fake, now, budgetMs: 0 })).toContain('CHƯA XONG');
    const done = await loadChunk(store, wanted, { fetchPage: fake, now });
    expect(done).toContain('5m: thêm 1152 nến');
    expect(done).toContain('XONG: đã nạp đủ');
  }, 30_000);
});

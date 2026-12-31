import { describe, expect, it } from 'vitest';
import { isStale, SOURCES } from '../src/analysis/price';

describe('giá trực tiếp', () => {
  it('đọc đúng định dạng của hai nguồn', () => {
    expect(SOURCES.BTC!.read({ price: '51072.20000000' }, 5)).toEqual({ price: 51072.2, at: 5 });
    expect(SOURCES.GOLD!.read({ price: 3573.100098, updatedAt: '2026-12-31T03:40:57Z' }, 5)).toEqual({
      price: 3573.1,
      at: Date.parse('2026-12-31T03:40:57Z'),
    });
  });
  it('quá 2 phút là giá cũ', () => {
    expect(isStale({ price: 1, at: 0 }, 119_000)).toBe(false);
    expect(isStale({ price: 1, at: 0 }, 121_000)).toBe(true);
  });
});

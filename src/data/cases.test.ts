import { describe, expect, it } from 'vitest';
import { BREAKOUT_CASES, findCase, POSITION_CASES, SIGNAL_CASES } from './cases';

describe('cases', () => {
  it('đánh số đủ 1–40, không trùng', () => {
    const ids = [...SIGNAL_CASES, ...POSITION_CASES, ...BREAKOUT_CASES].map((c) => c.id).sort((a, b) => a - b);
    expect(ids).toEqual(Array.from({ length: 40 }, (_, i) => i + 1));
  });

  it('mọi tổ hợp delta / giá / volume có đúng một case', () => {
    for (const d of ['positive', 'zero', 'negative'] as const)
      for (const p of ['up', 'flat', 'down'] as const)
        for (const v of ['strong', 'medium', 'weak'] as const) {
          expect(SIGNAL_CASES.filter((c) => c.delta === d && c.price === p && c.volume === v)).toHaveLength(1);
          expect(findCase(d, p, v)).toMatchObject({ delta: d, price: p, volume: v });
        }
  });
});

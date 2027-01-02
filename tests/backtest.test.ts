import { describe, expect, it } from 'vitest';
import { actualCalm, movePctOf, previousFour, score, widthOf } from '../src/analysis/backtest';

describe('backtest nhập tay', () => {
  it('lấy đúng 4 phiên đứng trước', () => {
    expect(previousFour('asian')).toEqual(['asian', 'london', 'ln', 'newyork']);
    expect(previousFour('ln')).toEqual(['ln', 'newyork', 'asian', 'london']);
  });
  it('tính độ rộng, giá đi và kết quả thật', () => {
    expect(widthOf(['2', '2', '2', '2'], ['2', '2', '2', '2'])).toBeCloseTo(1);
    expect(widthOf(['2', '', '2', '2'], ['2', '2', '2', '2'])).toBeNull();
    expect(movePctOf('100', '97')).toBeCloseTo(-3);
    expect(actualCalm('100', '101', '99.5', '100.2', '2')).toBe(true);
    expect(actualCalm('100', '104', '99', '103', '2')).toBe(false);
    expect(actualCalm('100', '99', '98', '100', '2')).toBeNull();
  });
  it('chấm điểm', () => {
    const t = { id: 1, date: '2020-01-01', session: 'asian' as const };
    expect(score([{ ...t, predicted: 70, calm: true }, { ...t, predicted: 30, calm: true }])).toEqual({ n: 2, hits: 1, actual: 100, predicted: 50 });
  });
});

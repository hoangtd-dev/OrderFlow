import { describe, expect, it } from 'vitest';
import { countReads } from '../src/analysis/usage';

describe('đếm lượt TradingView', () => {
  const at = new Date(2026, 11, 31, 10).toISOString();
  it('chỉ đếm đọc nến hôm nay, không đếm trùng', () => {
    const items = [
      { kind: 'read' as const, receivedAt: at },
      { kind: 'read' as const, receivedAt: at },
      { kind: 'setup' as const, receivedAt: at },
      { kind: 'read' as const, receivedAt: new Date(2026, 11, 30, 10).toISOString() },
    ];
    const usage = countReads({ day: '2026-12-30', reads: ['x'] }, items, '2026-12-31');
    expect(usage.reads).toEqual([at]);
    expect(countReads(usage, items, '2026-12-31')).toBe(usage);
  });
});

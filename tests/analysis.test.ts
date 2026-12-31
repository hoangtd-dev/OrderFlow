import { markTouched, setupFor } from '../src/analysis/carry';
import { describe, expect, it } from 'vitest';
import { classify } from '../src/analysis/classify';
import { PINE_SCRIPT } from '../src/analysis/pine';
import { readPrompt, setupPrompt } from '../src/analysis/prompt';
import { emptySetup, levelsOf, mergeRows, nearestZone, shiftDay, toPrice, warningsOf, zonesOf } from '../src/analysis/setup';

const setup = { ...emptySetup('2026-12-31'), vah: '96,000', poc: '95000', val: '94000', supports: [{ price: '93500', tf: '15m' }, { price: '', tf: '15m' }], notes: 'x' };
const candle = { open: 100, close: 110, volume: 200, delta: 60, avgVolume: 100, avgBody: 10 };

describe('setup', () => {
  it('đọc số và sắp mức từ cao xuống thấp', () => {
    expect(toPrice('96,000.5')).toBe(96000.5);
    expect(toPrice('abc')).toBeNull();
    expect(levelsOf(setup).map((l) => l.price)).toEqual([96000, 95000, 94000, 93500]);
  });
  it('cảnh báo mức vô lý', () => {
    expect(warningsOf(setup)).toEqual([]);
    expect(warningsOf({ ...setup, vah: '1' }).join()).toContain('sai thứ tự');
    expect(warningsOf(setup, 93000).join()).toContain('hỗ trợ');
  });
});

describe('zonesOf', () => {
  it('gộp mức sát nhau, không nối chuỗi quá 0,1%', () => {
    const zones = zonesOf([100, 99.92, 99.84, 98].map((price) => ({ price, label: 'x' })));
    expect(zones.map((z) => [z.high, z.low])).toEqual([[100, 99.92], [99.84, 99.84], [98, 98]]);
  });
});

describe('classify', () => {
  it('ra đúng case theo ngưỡng', () => {
    expect(classify(candle).item.id).toBe(1);
    expect(classify({ ...candle, volume: 100, delta: 30 }).item.id).toBe(32);
    expect(classify({ ...candle, volume: 79, delta: 30 }).item.id).toBe(2);
    expect(classify({ ...candle, close: 101, delta: -5 }).item.id).toBe(15);
  });
});

describe('mức thêm sau khi đã phân tích', () => {
  it('hiện ngay, giữ nhận định cũ, bỏ mức đã xoá', () => {
    const rows = mergeRows(
      [{ price: 100, label: 'VAH' }, { price: 90, label: 'Hỗ trợ' }],
      [{ price: 100, label: 'VAH', hold: 'a', fail: 'b' }, { price: 80, label: 'POC', hold: 'x', fail: 'y' }],
    );
    expect(rows.map((r) => [r.price, r.hold])).toEqual([[100, 'a'], [90, undefined]]);
  });
  it('chọn vùng gần giá nhất', () => {
    const zones = zonesOf([100, 90].map((price) => ({ price, label: 'x' })));
    expect(nearestZone(zones, 94)?.high).toBe(90);
    expect(nearestZone(zones, 96)?.high).toBe(100);
  });
});

describe('shiftDay', () => {
  it('qua được ranh giới tháng, năm', () => {
    expect(shiftDay('2027-01-01', -1)).toBe('2026-12-31');
    expect(shiftDay('2026-03-01', -7)).toBe('2026-02-22');
  });
});

describe('mức qua ngày', () => {
  const saved = {
    ...setup,
    day: '2026-12-30',
    supports: [{ price: '93500', tf: '15m' }, { price: '92000', tf: '4h' }],
    resistances: [{ price: '99000', tf: '1h' }],
    blocks: [{ side: 'buy' as const, tf: '1D', low: '90000', high: '90500' }],
  };
  it('chỉ mang theo khung lớn', () => {
    const next = setupFor(saved, '2026-12-31');
    expect(levelsOf(next).map((l) => l.label)).toEqual(['Kháng cự 1h', 'Hỗ trợ 4h', 'OB mua 1D trên', 'OB mua 1D dưới']);
    expect([next.vah, next.notes]).toEqual(['', '']);
  });
  it('chạm thì hôm đó còn, hôm sau xoá', () => {
    const watched = markTouched(setupFor(saved, '2026-12-31'), [], 95000, 1000);
    expect(markTouched(watched, [], 95100, 2000)).toBe(watched);
    const hit = markTouched(watched, [{ time: 5000, high: 93000, low: 91900 }], undefined, 6000);
    expect(levelsOf(hit).map((l) => l.label)).toContain('Hỗ trợ 4h (đã chạm)');
    expect(levelsOf(setupFor(hit, '2027-01-01')).map((l) => l.price)).toEqual([99000, 90500, 90000]);
  });
  it('bỏ qua giá trước lúc nhập; đi xuyên qua mức cũng là chạm', () => {
    const watched = markTouched(setupFor(saved, '2026-12-31'), [], 95000, 1000);
    expect(markTouched(watched, [{ time: 500, high: 93000, low: 91000 }])).toBe(watched);
    expect(markTouched(watched, [], 99500).resistances[0].touched).toBe('2026-12-31');
  });
  it('đọc được dữ liệu cũ dạng chuỗi', () => {
    const old = { ...setup, supports: ['93500'], resistances: [] } as unknown as typeof setup;
    expect(setupFor(old, setup.day).supports).toEqual([{ price: '93500', tf: '15m' }]);
  });
});

describe('lời nhắc', () => {
  it('setup không gọi TradingView', () => {
    const text = setupPrompt('BTC', setup, 95100);
    expect(text).toContain('KHÔNG gọi TradingView');
    expect(text).not.toContain('mcp-tv');
    expect(text).toContain('from "2026-12-24", to "2026-12-30"');
    expect(text).toContain('Giá hiện tại: 95100');
  });
  it('đọc nến gọi một lần, kèm vùng gần nhất', () => {
    const rows = levelsOf(setup);
    const read = readPrompt('BTC', '2026-12-31', rows, rows[1], 95100);
    expect(read).toContain('Vùng gần nhất: POC 95000');
    expect(read).toContain('đúng MỘT lần');
    expect(read).toContain(PINE_SCRIPT);
  });
});

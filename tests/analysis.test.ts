import { describe, expect, it } from 'vitest';
import { classify } from '../src/analysis/classify';
import { PINE_SCRIPT } from '../src/analysis/pine';
import { readPrompt, setupPrompt } from '../src/analysis/prompt';
import { emptySetup, levelsOf, toPrice, warningsOf, zonesOf } from '../src/analysis/setup';

const setup = { ...emptySetup('2026-12-31'), vah: '96,000', poc: '95000', val: '94000', supports: ['93500', ''], notes: 'x' };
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

describe('lời nhắc', () => {
  it('chỉ cho gọi một công cụ TradingView', () => {
    expect(setupPrompt('BTC', setup)).toContain('mcp-tv-get-ohlcv');
    const read = readPrompt('BTC', '2026-12-31', 95000, 'POC');
    expect(read).toContain('BINANCE:BTCUSDT');
    expect(read).toContain(PINE_SCRIPT);
  });
});

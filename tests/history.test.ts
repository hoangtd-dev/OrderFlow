import { describe, expect, it } from 'vitest';
import { mergeTrades, rMultiple, stopWarning } from '../src/analysis/journal';
import { handleHistory } from '../server/history';
import { handleMcp } from '../server/mcp';

const code = 'c'.repeat(32);
const api = async (method = 'GET', body?: unknown, c = code) => {
  const res = await handleHistory(
    new Request(`https://x.test/api/history/${c}?from=2026-12-01&to=2026-12-31`, { method, body: body ? JSON.stringify(body) : undefined }),
  );
  return { status: res.status, body: await res.json() };
};
const tool = async (name: string, args: unknown) => {
  const res = await handleMcp(
    new Request(`https://x.test/api/mcp/${code}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }),
    }),
  );
  return (await res.json()).result;
};
const trade = { id: 'd'.repeat(32), day: '2026-12-30', asset: 'BTC' as const, side: 'long' as const, entry: 100, stop: 90, exit: 120, reason: 'r', note: '' };
const setup = { asset: 'BTC', day: '2026-12-30', price: 95000, levels: [{ price: 96000, label: 'VAH', hold: 'a', fail: 'b' }], missing: [] };

describe('lịch sử (SQL chạy trên PGlite)', () => {
  it('mỗi lần phân tích là một bản ghi, không ghi đè', async () => {
    await tool('save_setup', setup);
    await tool('save_setup', { ...setup, price: 94000 });
    expect((await api()).body.analyses).toHaveLength(2);
  });
  it('lưu, sửa, xoá lệnh; người khác mã không đọc được', async () => {
    await api('PUT', { trade });
    await api('PUT', { trade: { ...trade, exit: 110 } });
    expect((await api()).body.trades).toEqual([{ ...trade, exit: 110 }]);
    expect((await api('GET', undefined, 'e'.repeat(32))).body.trades).toEqual([]);
    await api('DELETE', { id: trade.id });
    expect((await api()).body.trades).toEqual([]);
    expect((await api('PUT', { trade: { ...trade, entry: -1 } })).status).toBe(400);
  });
  it('tổng kết tạo bài học chờ duyệt, bỏ rồi thì không hiện lại', async () => {
    const review = { from: '2026-12-25', to: '2026-12-31', summary: 's', lessons: ['Chờ nến đóng'] };
    await tool('save_review', review);
    await tool('save_review', review);
    const [lesson, ...rest] = (await api()).body.lessons;
    expect(rest).toEqual([]);
    expect(lesson.status).toBe('proposed');
    await api('PUT', { lesson: { id: lesson.id, status: 'rejected' } });
    await tool('save_review', review);
    expect((await api()).body.lessons).toEqual([]);
    const out = await tool('get_history', { from: '2026-12-01', to: '2026-12-31' });
    expect(JSON.parse(out.content[0].text).reviews).toHaveLength(1);
  });
});

describe('ghi lệnh từ fill', () => {
  const fill = { day: '2026-12-20', time: '21:05', asset: 'BTC', side: 'long', entry: 100, size: 1 };
  it('gửi lại thì cập nhật, giữ phần đã bổ sung', async () => {
    expect((await tool('save_trades', { trades: [fill] })).content[0].text).toContain('thiếu cắt lỗ, lý do');
    await tool('save_trades', { trades: [{ ...fill, stop: 90, reason: 'hấp thụ' }] });
    const out = await tool('save_trades', { trades: [{ ...fill, entry: 101, exit: 110, reason: '' }] });
    expect(out.content[0].text).toContain('Cập nhật');
    const saved = (await api()).body.trades.filter((t: { day: string }) => t.day === fill.day);
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ entry: 101, exit: 110, stop: 90, reason: 'hấp thụ' });
  });
  it('từ chối giờ sai', async () => {
    expect((await tool('save_trades', { trades: [{ ...fill, time: '25:00' }] })).isError).toBe(true);
  });
});

describe('lệnh', () => {
  it('tính R và cảnh báo cắt lỗ sai phía', () => {
    expect(rMultiple(trade)).toBe(2);
    expect(rMultiple({ ...trade, side: 'short', stop: 110 })).toBe(-2);
    expect(stopWarning({ ...trade, stop: 110 })).toContain('dưới');
  });
  it('không để server ghi đè thay đổi chưa gửi', () => {
    const local = { [trade.id]: { ...trade, exit: 130, dirty: true } };
    expect(mergeTrades(local, [trade])[trade.id].exit).toBe(130);
  });
});

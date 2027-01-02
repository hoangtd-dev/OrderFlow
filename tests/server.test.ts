import { describe, expect, it } from 'vitest';
import { handleInbox } from '../server/inbox';
import { handleMcp } from '../server/mcp';

const code = 'a'.repeat(32);
const rpc = async (method: string, params: unknown, path = code) => {
  const res = await handleMcp(
    new Request(`https://x.test/api/mcp/${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    }),
  );
  return { status: res.status, body: await res.json() };
};
const inbox = async () => (await handleInbox(new Request(`https://x.test/api/inbox/${code}`))).json();
const setup = { asset: 'BTC', day: '2026-12-31', price: 95000, levels: [{ price: 96000, label: 'VAH', hold: 'a', fail: 'b' }], missing: [] };

describe('API', () => {
  it('liệt kê công cụ', async () => {
    const tools = await rpc('tools/list', {});
    expect(tools.body.result.tools.map((t: { name: string }) => t.name)).toEqual(['save_setup', 'save_read', 'get_history', 'save_trades', 'load_candles', 'get_sessions', 'check_candles', 'prepare_setup', 'backtest_day', 'save_review']);
  });
  it('từ chối câu quá dài', async () => {
    const long = { ...setup, levels: [{ ...setup.levels[0], hold: 'x'.repeat(61) }] };
    expect((await rpc('tools/call', { name: 'save_setup', arguments: long })).body.result.isError).toBe(true);
    expect((await inbox()).items).toHaveLength(0);
  });
  it('lưu rồi đọc, bản mới thay bản cũ', async () => {
    await rpc('tools/call', { name: 'save_setup', arguments: setup });
    await rpc('tools/call', { name: 'save_setup', arguments: { ...setup, price: 94000 } });
    const { items } = await inbox();
    expect(items).toHaveLength(1);
    expect(items[0].data.price).toBe(94000);
  });
  it('backtest nhận done dạng chuỗi, nhưng không cho bỏ trống', async () => {
    const call = async (args: object) => (await rpc('tools/call', { name: 'backtest_day', arguments: args })).body.result;
    // Ngày quá cũ: công cụ trả lời luôn, không tải nến.
    expect((await call({ date: '2017-01-01', done: '0' })).content[0].text).toContain('không hợp lệ');
    expect((await call({ date: '2017-01-01' })).isError).toBe(true);
  });
  it('từ chối mã sai', async () => {
    expect((await rpc('tools/list', {}, 'abc')).status).toBe(404);
  });
});

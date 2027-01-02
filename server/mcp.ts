import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { backtestShape, candlesShape, historyShape, sessionsShape, readShape, reviewShape, setupShape, tradesShape, type InboxItem } from '../shared/schema.js';
import { evaluateDay } from '../src/analysis/backtest.js';
import { prepareBacktest, prepareContext } from './context.js';
import { candleStore, checkCandles, loadChunk, MAX_SESSION_DAYS, sessionSummary } from './candles.js';
import { getDb, getQuery } from './db.js';
import { codeFrom, json } from './http.js';
import { getStore } from './store.js';

const MAX_BODY = 50_000;
const text = (value: string) => ({ content: [{ type: 'text' as const, text: value }] });
const DONE = text('Đã gửi về app. Chỉ trả lời người dùng đúng một câu: "Đã gửi về app."');
const NO_DB = { ...text('Máy chủ chưa cấu hình Neon (DATABASE_URL), chưa có lịch sử.'), isError: true };

export async function handleMcp(request: Request): Promise<Response> {
  const code = codeFrom(request);
  if (!code) return json({ error: 'Địa chỉ không hợp lệ' }, 404);
  if (request.method !== 'POST') return new Response(null, { status: 405, headers: { allow: 'POST' } });
  const body = await request.text();
  if (body.length > MAX_BODY) return json({ error: 'Dữ liệu quá lớn' }, 413);

  const save = async (item: InboxItem) => {
    await getStore().put(code, item);
    // Lưu lịch sử là việc phụ: lỗi database không được làm mất kết quả đã gửi.
    try {
      await (await getDb())?.addAnalysis(code, item);
    } catch (error) {
      console.error(error);
      return text('Đã gửi về app nhưng CHƯA lưu được vào lịch sử. Báo người dùng đúng câu này.');
    }
    return DONE;
  };

  const server = new McpServer({ name: 'so-tay-orderflow', version: '1.0.0' });
  server.registerTool(
    'save_setup',
    { title: 'Lưu bảng setup ngày', description: 'Gửi bảng setup ngày về app Sổ tay orderflow.', inputSchema: setupShape },
    (data) => save({ kind: 'setup', receivedAt: new Date().toISOString(), data }),
  );
  server.registerTool(
    'save_read',
    { title: 'Lưu kết quả đọc nến', description: 'Gửi nến 5p và nhận định tại một vùng giá về app Sổ tay orderflow.', inputSchema: readShape },
    (data) => save({ kind: 'read', receivedAt: new Date().toISOString(), data }),
  );

  server.registerTool(
    'get_history',
    { title: 'Đọc lịch sử', description: 'Đọc phân tích, lệnh trade và bài học đã lưu trong khoảng ngày.', inputSchema: historyShape },
    async ({ from, to }) => {
      const db = await getDb();
      return db ? text(JSON.stringify(await db.history(code, from, to))) : NO_DB;
    },
  );
  server.registerTool(
    'save_trades',
    { title: 'Ghi lệnh trade', description: 'Ghi các lệnh đã trade (gộp từ fill) vào nhật ký của app.', inputSchema: tradesShape },
    async ({ trades }) => {
      const db = await getDb();
      if (!db) return NO_DB;
      const lines = [];
      for (const input of trades) {
        const { trade, updated } = await db.importTrade(code, input);
        const missing = [trade.stop === undefined && 'cắt lỗ', !trade.reason && 'lý do'].filter(Boolean);
        lines.push(`${updated ? 'Cập nhật' : 'Mới'}: ${trade.day} ${trade.time} ${trade.asset} ${trade.side}${missing.length ? ` (thiếu ${missing.join(', ')})` : ''}`);
      }
      return text(`Đã ghi ${trades.length} lệnh.\n${lines.join('\n')}\nBáo lại người dùng thật ngắn, nêu phần còn thiếu.`);
    },
  );
  server.registerTool(
    'load_candles',
    {
      title: 'Nạp nến BTC',
      description: 'Tải nến BTCUSDT 5p và 1D từ Binance vào database. Mỗi lần nạp một phần, gọi lại đến khi báo XONG.',
      inputSchema: candlesShape,
    },
    async ({ from, to }) => {
      const query = await getQuery();
      if (!query) return NO_DB;
      // Binance bắt đầu có BTCUSDT từ 08/2017.
      const start = Math.max(Date.parse(`${from ?? '2020-01-01'}T00:00:00Z`), Date.parse('2017-08-17T00:00:00Z'));
      const end = to ? Date.parse(`${to}T00:00:00Z`) : Date.now();
      if (Number.isNaN(start) || Number.isNaN(end)) return { ...text('Ngày không hợp lệ.'), isError: true };
      try {
        return text(await loadChunk(candleStore(query), { from: start, to: end }));
      } catch (error) {
        console.error(error);
        const reason = error instanceof Error ? error.message : 'không rõ';
        return { ...text(`Lỗi khi nạp: ${reason}. Phần đã nạp vẫn được giữ.`), isError: true };
      }
    },
  );
  server.registerTool(
    'get_sessions',
    {
      title: 'Đọc nến BTC theo phiên',
      description:
        'OHLC, volume, delta của BTCUSDT theo từng ngày và phiên (asian, london, ln = London + New York, newyork). Ngày giao dịch đổi lúc 17:00 New York.',
      inputSchema: sessionsShape,
    },
    async ({ from, to }) => {
      const query = await getQuery();
      if (!query) return NO_DB;
      const days = (Date.parse(to) - Date.parse(from)) / 86_400_000;
      if (!(days >= 0 && days <= MAX_SESSION_DAYS)) return { ...text(`Khoảng ngày không hợp lệ, tối đa ${MAX_SESSION_DAYS} ngày.`), isError: true };
      return text(await sessionSummary(query, from, to));
    },
  );
  server.registerTool(
    'check_candles',
    { title: 'Soát dữ liệu nến', description: 'Đếm nến đã nạp, tìm chỗ thiếu và nến chưa có session.', inputSchema: {} },
    async () => {
      const query = await getQuery();
      return query ? text(await checkCandles(query)) : NO_DB;
    },
  );
  server.registerTool(
    'prepare_setup',
    {
      title: 'Chuẩn bị setup BTC',
      description: 'Server tự nạp nến BTC mới, tính số liệu cho phiên hiện tại và gửi về app. Không cần tham số. Báo CHƯA XONG thì gọi lại.',
      inputSchema: {},
    },
    async () => {
      const query = await getQuery();
      if (!query) return NO_DB;
      try {
        const data = await prepareContext(query);
        if (typeof data === 'string') return text(data);
        // Chỉ giữ trong hộp thư: tính lại được bất cứ lúc nào nên không cần vào lịch sử.
        await getStore().put(code, { kind: 'context', receivedAt: new Date().toISOString(), data });
        return DONE;
      } catch (error) {
        console.error(error);
        return { ...text(`Lỗi khi chuẩn bị: ${error instanceof Error ? error.message : 'không rõ'}.`), isError: true };
      }
    },
  );
  server.registerTool(
    'backtest_day',
    {
      title: 'Backtest một ngày BTC',
      description: 'Backtest từng phiên cho ngày kế sau date: trả dự đoán phiên tiếp theo và kết quả các phiên đã qua, gửi về app.',
      inputSchema: backtestShape,
    },
    async ({ date, done }) => {
      const query = await getQuery();
      if (!query) return NO_DB;
      try {
        const data = await prepareBacktest(query, date, done);
        if (typeof data === 'string') return text(data);
        await getStore().put(code, { kind: 'backtest', receivedAt: new Date().toISOString(), data });
        const lines = data.sessions.map(({ context: c, actual: a }) =>
          [c.session, `độ rộng ${c.width}`, `24h ${c.movePct}%`, c.crash ? 'sau cú sập' : '', `mở ${c.open}`, `VAH ${c.vah} POC ${c.poc} VAL ${c.val}`,
            a ? `thật: ${a.calm ? 'êm' : 'động'}, cao ${a.high} thấp ${a.low} đóng ${a.close}, ${a.balance}` : 'CHƯA DIỄN RA (đang đoán)'].filter(Boolean).join('; '));
        const whole = evaluateDay(data);
        if (whole) {
          const { prediction: d, actual: a } = whole;
          lines.unshift(`CẢ NGÀY (đoán lúc mở): êm ${d.calm}% (${d.n} lần, ±${d.margin}), biên độ hay gặp ${d.rangePct.toFixed(1)}%${a ? `; thật: ${a.calm ? 'êm' : 'động'}` : ''}`);
        }
        return text(`Đã gửi về app ngày ${data.day}.\n${lines.join('\n')}`);
      } catch (error) {
        console.error(error);
        return { ...text(`Lỗi khi backtest: ${error instanceof Error ? error.message : 'không rõ'}.`), isError: true };
      }
    },
  );
  server.registerTool(
    'save_review',
    { title: 'Lưu tổng kết', description: 'Gửi tổng kết và bài học về app để người dùng duyệt.', inputSchema: reviewShape },
    async (review) => {
      const db = await getDb();
      if (!db) return NO_DB;
      await db.saveReview(code, review);
      return DONE;
    },
  );

  // Không giữ phiên: mỗi request một server và transport riêng (hợp với serverless).
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  return transport.handleRequest(new Request(request.url, { method: 'POST', headers: request.headers, body }));
}

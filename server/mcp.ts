import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { readShape, setupShape, type InboxItem } from '../shared/schema.js';
import { codeFrom, json } from './http.js';
import { getStore } from './store.js';

const MAX_BODY = 50_000;
const DONE = { content: [{ type: 'text' as const, text: 'Đã gửi về app. Chỉ trả lời người dùng đúng một câu: "Đã gửi về app."' }] };

export async function handleMcp(request: Request): Promise<Response> {
  const code = codeFrom(request);
  if (!code) return json({ error: 'Địa chỉ không hợp lệ' }, 404);
  if (request.method !== 'POST') return new Response(null, { status: 405, headers: { allow: 'POST' } });
  const body = await request.text();
  if (body.length > MAX_BODY) return json({ error: 'Dữ liệu quá lớn' }, 413);

  const save = async (item: InboxItem) => {
    await getStore().put(code, item);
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

  // Không giữ phiên: mỗi request một server và transport riêng (hợp với serverless).
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  return transport.handleRequest(new Request(request.url, { method: 'POST', headers: request.headers, body }));
}

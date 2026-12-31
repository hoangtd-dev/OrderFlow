import { codeFrom, json } from './http.js';
import { getStore } from './store.js';

export async function handleInbox(request: Request): Promise<Response> {
  const code = codeFrom(request);
  if (!code) return json({ error: 'Địa chỉ không hợp lệ' }, 404);
  if (request.method !== 'GET') return json({ error: 'Không hỗ trợ' }, 405);
  return json({ items: await getStore().list(code) });
}

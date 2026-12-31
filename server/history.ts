import { z } from 'zod';
import { tradeSchema } from '../shared/schema.js';
import { getDb } from './db.js';
import { codeFrom, json } from './http.js';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const lessonSchema = z.object({ id: z.number().int().positive(), status: z.enum(['proposed', 'approved', 'rejected']) });
const idSchema = tradeSchema.pick({ id: true });

/** GET đọc lịch sử; PUT/DELETE ghi lệnh và duyệt bài học. */
export async function handleHistory(request: Request): Promise<Response> {
  const code = codeFrom(request);
  if (!code) return json({ error: 'Địa chỉ không hợp lệ' }, 404);
  const db = await getDb();
  if (!db) return json({ error: 'Chưa cấu hình Neon' }, 503);

  if (request.method === 'GET') {
    const params = new URL(request.url).searchParams;
    const [from, to] = [params.get('from') ?? '', params.get('to') ?? ''];
    if (!DAY.test(from) || !DAY.test(to)) return json({ error: 'Thiếu from/to' }, 400);
    return json(await db.history(code, from, to));
  }

  const body = await request.json().catch(() => null);
  if (request.method === 'PUT') {
    const trade = tradeSchema.safeParse(body?.trade);
    if (trade.success) await db.saveTrade(code, trade.data);
    const lesson = lessonSchema.safeParse(body?.lesson);
    if (lesson.success) await db.setLesson(code, lesson.data.id, lesson.data.status);
    return trade.success || lesson.success ? json({ ok: true }) : json({ error: 'Dữ liệu không hợp lệ' }, 400);
  }
  if (request.method === 'DELETE') {
    const parsed = idSchema.safeParse(body);
    if (!parsed.success) return json({ error: 'Dữ liệu không hợp lệ' }, 400);
    await db.removeTrade(code, parsed.data.id);
    return json({ ok: true });
  }
  return json({ error: 'Không hỗ trợ' }, 405);
}

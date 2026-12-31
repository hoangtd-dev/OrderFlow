import { neon } from '@neondatabase/serverless';
import type { History, InboxItem, Lesson, LessonStatus, Review, Trade } from '../shared/schema.js';

export type Query = (text: string, params?: unknown[]) => Promise<Record<string, any>[]>;

const TABLES = [
  `CREATE TABLE IF NOT EXISTS analyses (
     id bigserial PRIMARY KEY, code text NOT NULL, kind text NOT NULL, asset text NOT NULL,
     day date NOT NULL, data jsonb NOT NULL, received_at timestamptz NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS analyses_code_day ON analyses (code, day)`,
  `CREATE TABLE IF NOT EXISTS trades (
     code text NOT NULL, id text NOT NULL, day date NOT NULL, data jsonb NOT NULL, PRIMARY KEY (code, id))`,
  `CREATE TABLE IF NOT EXISTS reviews (
     code text NOT NULL, from_day date NOT NULL, to_day date NOT NULL, summary text NOT NULL,
     PRIMARY KEY (code, from_day, to_day))`,
  `CREATE TABLE IF NOT EXISTS lessons (
     id bigserial PRIMARY KEY, code text NOT NULL, text text NOT NULL, status text NOT NULL DEFAULT 'proposed',
     UNIQUE (code, text))`,
];

export function createDb(query: Query) {
  let ready: Promise<unknown> | undefined;
  const run: Query = async (text, params) => {
    // Tạo bảng ở lần dùng đầu; nếu lỗi thì lần sau thử lại.
    ready ??= (async () => {
      for (const sql of TABLES) await query(sql);
    })().catch((error) => {
      ready = undefined;
      throw error;
    });
    await ready;
    return query(text, params);
  };

  return {
    async addAnalysis(code: string, item: InboxItem) {
      await run('INSERT INTO analyses (code, kind, asset, day, data, received_at) VALUES ($1, $2, $3, $4, $5::jsonb, $6)', [
        code, item.kind, item.data.asset, item.data.day, JSON.stringify(item.data), item.receivedAt,
      ]);
    },
    async saveTrade(code: string, trade: Trade) {
      await run(
        `INSERT INTO trades (code, id, day, data) VALUES ($1, $2, $3, $4::jsonb)
         ON CONFLICT (code, id) DO UPDATE SET day = excluded.day, data = excluded.data`,
        [code, trade.id, trade.day, JSON.stringify(trade)],
      );
    },
    async removeTrade(code: string, id: string) {
      await run('DELETE FROM trades WHERE code = $1 AND id = $2', [code, id]);
    },
    async saveReview(code: string, review: Review) {
      await run(
        `INSERT INTO reviews (code, from_day, to_day, summary) VALUES ($1, $2, $3, $4)
         ON CONFLICT (code, from_day, to_day) DO UPDATE SET summary = excluded.summary`,
        [code, review.from, review.to, review.summary],
      );
      for (const text of review.lessons)
        await run('INSERT INTO lessons (code, text) VALUES ($1, $2) ON CONFLICT (code, text) DO NOTHING', [code, text]);
    },
    async setLesson(code: string, id: number, status: LessonStatus) {
      await run('UPDATE lessons SET status = $3 WHERE code = $1 AND id = $2', [code, id, status]);
    },
    async history(code: string, from: string, to: string): Promise<History> {
      const range = [code, from, to];
      const analyses = await run(
        `SELECT kind, day::text AS day, data, received_at FROM analyses
         WHERE code = $1 AND day BETWEEN $2 AND $3 ORDER BY received_at DESC LIMIT 200`,
        range,
      );
      const trades = await run('SELECT data FROM trades WHERE code = $1 AND day BETWEEN $2 AND $3 ORDER BY day DESC LIMIT 500', range);
      const reviews = await run(
        `SELECT from_day::text AS "from", to_day::text AS "to", summary FROM reviews
         WHERE code = $1 AND to_day BETWEEN $2 AND $3 ORDER BY to_day DESC`,
        range,
      );
      // Bài học không theo khoảng ngày: đã duyệt thì còn hiệu lực đến khi bỏ.
      const lessons = await run(`SELECT id, text, status FROM lessons WHERE code = $1 AND status <> 'rejected' ORDER BY id DESC LIMIT 30`, [code]);
      return {
        analyses: analyses.map((r) => ({ kind: r.kind, day: r.day, data: r.data, receivedAt: new Date(r.received_at).toISOString() }) as History['analyses'][number]),
        trades: trades.map((r) => r.data as Trade),
        reviews: reviews as History['reviews'],
        lessons: lessons.map((r) => ({ id: Number(r.id), text: r.text, status: r.status }) as Lesson),
      };
    },
  };
}

export type Db = ReturnType<typeof createDb>;

let cached: Promise<Db | null> | undefined;
/** null = chưa gắn Neon trên Vercel; app vẫn nhận kết quả qua Redis như cũ. */
export function getDb(): Promise<Db | null> {
  return (cached ??= (async () => {
    const url = process.env.DATABASE_URL ?? process.env.POSTGRES_URL;
    if (url) {
      const sql = neon(url);
      return createDb((text, params) => sql.query(text, params));
    }
    if (process.env.VERCEL) return null;
    // Chạy trên máy: Postgres trong bộ nhớ, tắt là mất.
    const { PGlite } = await import('@electric-sql/pglite');
    const local = new PGlite();
    return createDb(async (text, params) => (await local.query<Record<string, any>>(text, params)).rows);
  })());
}

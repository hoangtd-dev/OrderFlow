/** Đọc nến 5p BTCUSDT từ Neon (chỉ SELECT) và cache vào research/.cache. */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { neon } from '@neondatabase/serverless';
import { SYMBOL, type Candle } from '../server/candles.js';

const CACHE = 'research/.cache/5m.json';
const PAGE = 50_000;
type Row = [number, number, number, number, number, number, number, number];

const toCandle = ([time, open, high, low, close, volume, takerBuy, trades]: Row): Candle => ({ time, open, high, low, close, volume, takerBuy, trades });

export async function loadBars(refresh = false): Promise<Candle[]> {
  if (!refresh && existsSync(CACHE)) return (JSON.parse(readFileSync(CACHE, 'utf8')) as Row[]).map(toCandle);

  for (const file of ['.env.local', '.env']) {
    try {
      process.loadEnvFile(file);
    } catch {
      // không có file thì thôi
    }
  }
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url) throw new Error('Thiếu DATABASE_URL trong .env.local');
  const sql = neon(url);
  const rows: Row[] = [];
  let after = new Date(0).toISOString();
  for (;;) {
    const page = await sql.query(
      `SELECT open_time, open, high, low, close, volume, taker_buy, trades FROM candles
       WHERE symbol = $1 AND interval = '5m' AND open_time > $2 ORDER BY open_time LIMIT ${PAGE}`,
      [SYMBOL, after],
    );
    for (const r of page) rows.push([new Date(r.open_time).getTime(), r.open, r.high, r.low, r.close, r.volume, r.taker_buy, r.trades]);
    if (rows.length) console.log(`  đã đọc ${rows.length.toLocaleString('en-US')} nến`);
    if (page.length < PAGE) break;
    after = new Date(rows[rows.length - 1][0]).toISOString();
  }
  mkdirSync('research/.cache', { recursive: true });
  writeFileSync(CACHE, JSON.stringify(rows));
  return rows.map(toCandle);
}

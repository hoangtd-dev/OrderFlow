/**
 * Nạp nến BTCUSDT 5p và 1D từ Binance vào Neon.
 *   npm run candles                      nạp từ 2020-01-01 đến nến đã đóng gần nhất
 *   npm run candles -- --from 2019-01-01 --to 2020-01-01
 *   npm run candles -- --status          chỉ xem đã nạp từ đâu đến đâu
 */
import { neon } from '@neondatabase/serverless';
import { candleStore, INTERVALS, loadCandles, SYMBOL, type Interval } from '../server/candles.js';

for (const file of ['.env.local', '.env']) {
  try {
    process.loadEnvFile(file);
  } catch {
    // không có file thì thôi
  }
}

const args = process.argv.slice(2);
const option = (name: string) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const parseDay = (text: string) => {
  const time = /^\d{4}-\d{2}-\d{2}$/.test(text) ? Date.parse(`${text}T00:00:00Z`) : NaN;
  if (Number.isNaN(time)) throw new Error(`Ngày không hợp lệ: ${text} (cần YYYY-MM-DD)`);
  return time;
};

const url = process.env.DATABASE_URL ?? process.env.POSTGRES_URL;
if (!url) {
  console.error('Thiếu DATABASE_URL. Chạy: npx vercel link && npx vercel env pull .env.local');
  process.exit(1);
}
const sql = neon(url);
const store = candleStore((text, params) => sql.query(text, params));
await store.setup();

const local = (time: number) => new Date(time).toLocaleString('en-AU', { timeZone: 'Australia/Sydney', dateStyle: 'medium', timeStyle: 'short' });

async function printStatus() {
  for (const interval of Object.keys(INTERVALS) as Interval[]) {
    const spans = await store.covered(interval);
    const [row] = await sql.query('SELECT count(*)::int AS n FROM candles WHERE symbol = $1 AND interval = $2', [SYMBOL, interval]);
    console.log(`${interval}: ${row.n.toLocaleString('en-US')} nến`);
    for (const s of spans) console.log(`   đã nạp ${local(s.from)} → ${local(s.to)} (giờ Sydney)`);
    if (!spans.length) console.log('   chưa nạp gì');
  }
  const [size] = await sql.query(`SELECT pg_size_pretty(pg_total_relation_size('candles')) AS s`);
  console.log(`Dung lượng bảng candles: ${size.s}`);
}

if (!args.includes('--status')) {
  const wanted = { from: parseDay(option('--from') ?? '2020-01-01'), to: option('--to') ? parseDay(option('--to')!) : Date.now() };
  for (const interval of ['1d', '5m'] as const) {
    let pages = 0;
    const total = await loadCandles(store, interval, wanted, {
      onProgress: (done, upTo) => {
        if (++pages % 20 === 0) console.log(`  ${interval}: ${done.toLocaleString('en-US')} nến, tới ${local(upTo)}`);
      },
    });
    console.log(`${interval}: tải thêm ${total.toLocaleString('en-US')} nến`);
  }
}
await printStatus();

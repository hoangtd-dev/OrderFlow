import type { Query } from './db.js';

export const SYMBOL = 'BTCUSDT';
export const INTERVALS = { '5m': 300_000, '1d': 86_400_000 } as const;
export type Interval = keyof typeof INTERVALS;
export type Session = 'asian' | 'london' | 'ln' | 'newyork';

const hourFormat = (timeZone: string) => new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', hourCycle: 'h23' });
const londonHour = hourFormat('Europe/London');
const newYorkHour = hourFormat('America/New_York');
const cache = new Map<number, Session>();

/**
 * Session theo giờ mở nến. Mốc tính theo giờ London và New York nên tự đúng khi hai nơi đổi giờ mùa hè.
 * London 08:00 mở phiên London, New York 08:00 bắt đầu L+N, London 17:00 sang New York, New York 17:00 sang Asian.
 */
export function sessionOf(time: number): Session {
  const key = Math.floor(time / 3_600_000);
  let session = cache.get(key);
  if (!session) {
    const london = Number(londonHour.format(time));
    const newYork = Number(newYorkHour.format(time));
    const newYorkOpen = newYork >= 8 && newYork < 17;
    session = london >= 8 && london < 17 ? (newYorkOpen ? 'ln' : 'london') : newYorkOpen ? 'newyork' : 'asian';
    cache.set(key, session);
  }
  return session;
}

/** Khoảng nửa mở [from, to) tính theo giờ mở nến (ms). */
export interface Span {
  from: number;
  to: number;
}

/** Phần của `wanted` chưa nằm trong khoảng đã nạp. */
export function missingSpans(wanted: Span, covered: Span[]): Span[] {
  const out: Span[] = [];
  let cursor = wanted.from;
  for (const c of [...covered].sort((a, b) => a.from - b.from)) {
    if (c.to <= cursor || c.from >= wanted.to) continue;
    if (c.from > cursor) out.push({ from: cursor, to: c.from });
    cursor = c.to;
  }
  if (cursor < wanted.to) out.push({ from: cursor, to: wanted.to });
  return out;
}

export interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  takerBuy: number;
  trades: number;
}

const TABLES = [
  `CREATE TABLE IF NOT EXISTS candles (
     symbol text NOT NULL, interval text NOT NULL, open_time timestamptz NOT NULL,
     open double precision NOT NULL, high double precision NOT NULL, low double precision NOT NULL, close double precision NOT NULL,
     volume double precision NOT NULL, taker_buy double precision NOT NULL,
     delta double precision GENERATED ALWAYS AS (2 * taker_buy - volume) STORED,
     trades integer NOT NULL, session text,
     PRIMARY KEY (symbol, interval, open_time))`,
  `CREATE TABLE IF NOT EXISTS candle_coverage (
     symbol text NOT NULL, interval text NOT NULL, from_time timestamptz NOT NULL, to_time timestamptz NOT NULL,
     PRIMARY KEY (symbol, interval, from_time))`,
];

const iso = (time: number) => new Date(time).toISOString();

export function candleStore(query: Query) {
  const covered = async (interval: Interval): Promise<Span[]> => {
    const rows = await query('SELECT from_time, to_time FROM candle_coverage WHERE symbol = $1 AND interval = $2 ORDER BY from_time', [SYMBOL, interval]);
    return rows.map((r) => ({ from: new Date(r.from_time).getTime(), to: new Date(r.to_time).getTime() }));
  };

  return {
    covered,
    async setup() {
      for (const sql of TABLES) await query(sql);
    },
    /** Ghi nến rồi mới đánh dấu đã nạp: đứt giữa chừng thì lần sau nạp lại đúng đoạn đó. */
    async save(interval: Interval, candles: Candle[], span: Span) {
      if (candles.length) {
        const rows = candles.map((c) => ({ ...c, time: iso(c.time), session: interval === '1d' ? null : sessionOf(c.time) }));
        await query(
          `INSERT INTO candles (symbol, interval, open_time, open, high, low, close, volume, taker_buy, trades, session)
           SELECT $1, $2, r.time, r.open, r.high, r.low, r.close, r.volume, r."takerBuy", r.trades, r.session
           FROM jsonb_to_recordset($3::jsonb) AS r(time timestamptz, open float8, high float8, low float8, close float8,
             volume float8, "takerBuy" float8, trades int, session text)
           ON CONFLICT (symbol, interval, open_time) DO NOTHING`,
          [SYMBOL, interval, JSON.stringify(rows)],
        );
      }
      // Gộp với các khoảng chạm hoặc chồng lên trong một câu lệnh.
      await query(
        `WITH old AS (
           DELETE FROM candle_coverage WHERE symbol = $1 AND interval = $2 AND from_time <= $4 AND to_time >= $3
           RETURNING from_time, to_time)
         INSERT INTO candle_coverage (symbol, interval, from_time, to_time)
         SELECT $1, $2, LEAST($3::timestamptz, min(from_time)), GREATEST($4::timestamptz, max(to_time)) FROM old`,
        [SYMBOL, interval, iso(span.from), iso(span.to)],
      );
    },
  };
}

export type CandleStore = ReturnType<typeof candleStore>;

const PAGE = 1000;
export type FetchPage = (interval: Interval, from: number, to: number) => Promise<Candle[]>;

export const fetchBinance: FetchPage = async (interval, from, to) => {
  const url = `https://data-api.binance.vision/api/v3/klines?symbol=${SYMBOL}&interval=${interval}&limit=${PAGE}&startTime=${from}&endTime=${to - 1}`;
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
      if (!res.ok) throw new Error(`Binance trả về ${res.status}`);
      return ((await res.json()) as (string | number)[][]).map((k) => ({
        time: Number(k[0]), open: Number(k[1]), high: Number(k[2]), low: Number(k[3]), close: Number(k[4]),
        volume: Number(k[5]), trades: Number(k[8]), takerBuy: Number(k[9]),
      }));
    } catch (error) {
      if (attempt === 4) throw error;
      await new Promise((resolve) => setTimeout(resolve, attempt * 5_000));
    }
  }
};

/** Nạp phần còn thiếu của khoảng `wanted`, chỉ lấy nến đã đóng. Trả về số nến đã tải. */
export async function loadCandles(
  store: CandleStore,
  interval: Interval,
  wanted: Span,
  { fetchPage = fetchBinance, now = Date.now(), onProgress = (_done: number, _upTo: number) => {}, shouldStop = (): boolean => false } = {},
): Promise<number> {
  const step = INTERVALS[interval];
  // Lùi 1 phút để chắc Binance đã có nến vừa đóng.
  const closed = Math.floor((now - 60_000) / step) * step;
  const range = { from: Math.ceil(wanted.from / step) * step, to: Math.min(wanted.to, closed) };
  if (range.from >= range.to) return 0;

  let total = 0;
  for (const gap of missingSpans(range, await store.covered(interval))) {
    for (let cursor = gap.from; cursor < gap.to; ) {
      if (shouldStop()) return total;
      const candles = await fetchPage(interval, cursor, gap.to);
      // Trang chưa đầy nghĩa là không còn nến nào trong khoảng (kể cả lúc sàn bảo trì).
      const next = candles.length < PAGE ? gap.to : candles[candles.length - 1].time + step;
      await store.save(interval, candles, { from: cursor, to: next });
      total += candles.length;
      cursor = next;
      onProgress(total, next);
    }
  }
  return total;
}

/** Một lần gọi công cụ chỉ nạp trong khoảng này rồi trả lời, để không bị ngắt giữa chừng. */
const BUDGET_MS = 40_000;

const sydney = (time: number) => new Date(time).toLocaleString('en-AU', { timeZone: 'Australia/Sydney', dateStyle: 'short', timeStyle: 'short' });

/** Nạp tiếp phần còn thiếu trong giới hạn thời gian, trả về báo cáo ngắn cho Claude. */
export async function loadChunk(store: CandleStore, wanted: Span, { fetchPage = fetchBinance, now = Date.now(), budgetMs = BUDGET_MS } = {}) {
  await store.setup();
  const deadline = Date.now() + budgetMs;
  const lines: string[] = [];
  let remaining = 0;
  for (const interval of ['1d', '5m'] as const) {
    const added = await loadCandles(store, interval, wanted, { fetchPage, now, shouldStop: () => Date.now() >= deadline });
    const step = INTERVALS[interval];
    const covered = await store.covered(interval);
    const closed = Math.floor((now - 60_000) / step) * step;
    const left = missingSpans({ from: Math.ceil(wanted.from / step) * step, to: Math.min(wanted.to, closed) }, covered)
      .reduce((sum, s) => sum + Math.max(0, (s.to - s.from) / step), 0);
    remaining += left;
    const ranges = covered.map((s) => `${sydney(s.from)} → ${sydney(s.to)}`).join('; ') || 'chưa có';
    lines.push(`${interval}: thêm ${added} nến, còn khoảng ${Math.round(left)}. Đã nạp (giờ Sydney): ${ranges}`);
  }
  lines.push(remaining > 0 ? 'CHƯA XONG: gọi load_candles lại với đúng tham số cũ.' : 'XONG: đã nạp đủ.');
  return lines.join('\n');
}

/**
 * Ngày giao dịch đổi lúc 17:00 New York (đầu phiên Á), nên bốn phiên Asian → London → L+N → New York
 * của cùng một vòng nằm chung một ngày.
 */
const TRADE_DAY = `((open_time AT TIME ZONE 'America/New_York') + interval '7 hours')::date`;

export const MAX_SESSION_DAYS = 62;

/** Tóm tắt từng phiên, để Claude không phải đọc hàng trăm nến. */
export async function sessionSummary(query: Query, from: string, to: string): Promise<string> {
  const rows = await query(
    `SELECT ${TRADE_DAY}::text AS day, session,
       (array_agg(open ORDER BY open_time))[1] AS open, max(high) AS high, min(low) AS low,
       (array_agg(close ORDER BY open_time DESC))[1] AS close,
       round(sum(volume)::numeric)::float8 AS volume, round(sum(delta)::numeric)::float8 AS delta, count(*)::int AS candles
     FROM candles
     WHERE symbol = $1 AND interval = '5m'
       -- Lọc thô theo open_time để dùng được khoá chính, rồi lọc đúng theo ngày giao dịch.
       AND open_time >= $2::date - interval '2 days' AND open_time < $3::date + interval '2 days'
       AND ${TRADE_DAY} BETWEEN $2::date AND $3::date
     GROUP BY 1, 2 ORDER BY 1, min(open_time)`,
    [SYMBOL, from, to],
  );
  if (!rows.length) return 'Không có nến nào trong khoảng này.';
  const lines = rows.map((r) => [r.day, r.session, r.open, r.high, r.low, r.close, r.volume, r.delta, r.candles].join(','));
  return `BTCUSDT theo phiên. volume và delta tính bằng BTC.\nday,session,open,high,low,close,volume,delta,candles\n${lines.join('\n')}`;
}

/** Soát dữ liệu: số nến, chỗ thiếu, nến chưa có session. */
export async function checkCandles(query: Query): Promise<string> {
  const lines: string[] = [];
  for (const [interval, step] of Object.entries(INTERVALS)) {
    const params = [SYMBOL, interval];
    const [total] = await query(
      `SELECT count(*)::int AS n, min(open_time) AS first, max(open_time) AS last,
         count(*) FILTER (WHERE session IS NULL)::int AS no_session
       FROM candles WHERE symbol = $1 AND interval = $2`,
      params,
    );
    if (!total.n) {
      lines.push(`${interval}: chưa có nến nào.`);
      continue;
    }
    const gaps = await query(
      `SELECT prev, open_time AS next FROM (
         SELECT open_time, lag(open_time) OVER (ORDER BY open_time) AS prev FROM candles WHERE symbol = $1 AND interval = $2
       ) t WHERE open_time - prev > make_interval(secs => $3) ORDER BY open_time - prev DESC`,
      [...params, step / 1000],
    );
    const time = (v: string) => new Date(v).getTime();
    const missing = gaps.reduce((sum, g) => sum + (time(g.next) - time(g.prev)) / step - 1, 0);
    const utc = (v: string) => new Date(v).toISOString().slice(0, 16).replace('T', ' ');
    lines.push(`${interval}: ${total.n} nến, ${utc(total.first)} → ${utc(total.last)} UTC. Thiếu ${missing} nến ở ${gaps.length} chỗ.`);
    if (interval === '5m') lines.push(`5m chưa có session: ${total.no_session}.`);
    for (const g of gaps.slice(0, 5)) lines.push(`   hở: ${utc(g.prev)} → ${utc(g.next)}`);
  }
  const sessions = await query(`SELECT session, count(*)::int AS n FROM candles WHERE symbol = $1 AND interval = '5m' GROUP BY 1 ORDER BY 1`, [SYMBOL]);
  lines.push(`Số nến mỗi phiên: ${sessions.map((s) => `${s.session} ${s.n}`).join(', ')}`);
  return lines.join('\n');
}

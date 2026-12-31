import type { AssetId } from '../../shared/schema';

export interface Quote {
  price: number;
  /** Thời điểm của giá (ms). */
  at: number;
}

interface Source {
  url: string;
  everyMs: number;
  read: (body: any, now: number) => Quote;
}

/** Nguồn giá miễn phí, gọi thẳng từ trình duyệt. Asset không có ở đây thì không cập nhật giá. */
export const SOURCES: Partial<Record<AssetId, Source>> = {
  BTC: {
    url: 'https://data-api.binance.vision/api/v3/ticker/price?symbol=BTCUSDT',
    everyMs: 5_000,
    read: (body, now) => ({ price: Number(body.price), at: now }),
  },
  GOLD: {
    url: 'https://api.gold-api.com/price/XAU',
    everyMs: 10_000,
    read: (body) => ({ price: Math.round(body.price * 100) / 100, at: Date.parse(body.updatedAt) }),
  },
};

/** Quá 2 phút không có giá mới thì coi là cũ. */
export const isStale = (quote: Quote, now = Date.now()) => now - quote.at > 120_000;

export async function fetchQuote(source: Source): Promise<Quote> {
  const res = await fetch(source.url, { cache: 'no-store', signal: AbortSignal.timeout(8_000) });
  if (!res.ok) throw new Error(`Lỗi ${res.status}`);
  const quote = source.read(await res.json(), Date.now());
  if (!(quote.price > 0) || !Number.isFinite(quote.at)) throw new Error('Dữ liệu giá không hợp lệ');
  return quote;
}

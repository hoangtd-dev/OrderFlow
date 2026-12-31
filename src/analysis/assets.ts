import type { AssetId } from '../../shared/schema';

export const ASSETS: Record<AssetId, { label: string; symbol: string; note?: string }> = {
  BTC: { label: 'BTC', symbol: 'BINANCE:BTCUSDT' },
  GOLD: { label: 'Vàng', symbol: 'OANDA:XAUUSD', note: 'Volume là tick volume, delta kém tin cậy hơn BTC.' },
  NASDAQ: { label: 'NASDAQ', symbol: 'CME_MINI:NQ1!', note: 'Có thể bị trễ nếu TradingView chưa mua dữ liệu CME.' },
};

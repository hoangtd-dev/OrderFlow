import type { AssetId } from '../../shared/schema';

export const ASSETS: Record<AssetId, { label: string; symbol: string; note?: string }> = {
  BTC: { label: 'BTC', symbol: 'BINANCE:BTCUSDT' },
  GOLD: { label: 'Vàng', symbol: 'OANDA:XAUUSD', note: 'Volume là tick volume, delta kém tin cậy hơn BTC.' },
  NASDAQ: { label: 'NASDAQ', symbol: 'CME_MINI:NQ1!', note: 'Có thể bị trễ nếu TradingView chưa mua dữ liệu CME.' },
};

/** NASDAQ tạm ẩn vì chưa có nguồn giá miễn phí đủ nhanh. Dữ liệu cũ vẫn đọc được. */
export const VISIBLE_ASSETS: AssetId[] = ['BTC', 'GOLD'];
export const ASSET_OPTIONS = VISIBLE_ASSETS.map((id) => ({ value: id, label: ASSETS[id].label }));

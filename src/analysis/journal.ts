import type { History, LessonStatus, Trade } from '../../shared/schema';

/** Bản lệnh trên máy: dirty = chưa đẩy lên, deleted = chờ xoá trên server. */
export type LocalTrade = Trade & { dirty?: boolean; deleted?: boolean };
export type Trades = Record<string, LocalTrade>;

export const emptyHistory: History = { analyses: [], trades: [], reviews: [], lessons: [] };

/** Chênh giá theo hướng lệnh: dương là lãi. null nếu chưa thoát. */
export function priceMove(t: Pick<Trade, 'side' | 'entry' | 'exit'>): number | null {
  if (t.exit === undefined) return null;
  return t.side === 'long' ? t.exit - t.entry : t.entry - t.exit;
}

/** Lãi/lỗ tính theo R (1R = khoảng cách từ giá vào đến cắt lỗ), chưa trừ phí. */
export function rMultiple(t: Pick<Trade, 'side' | 'entry' | 'stop' | 'exit'>): number | null {
  const move = priceMove(t);
  if (move === null || t.stop === undefined || t.stop === t.entry) return null;
  return move / Math.abs(t.entry - t.stop);
}

export function stopWarning(t: Pick<Trade, 'side' | 'entry' | 'stop'>): string | null {
  if (t.stop === undefined) return null;
  const ok = t.side === 'long' ? t.stop < t.entry : t.stop > t.entry;
  return ok ? null : `Lệnh ${t.side === 'long' ? 'mua' : 'bán'} thì cắt lỗ phải ${t.side === 'long' ? 'dưới' : 'trên'} giá vào.`;
}

/** Gộp lệnh từ server; thay đổi chưa đẩy trên máy được giữ nguyên. */
export function mergeTrades(local: Trades, remote: Trade[]): Trades {
  const next: Trades = { ...local };
  for (const t of remote) if (!next[t.id]?.dirty && !next[t.id]?.deleted) next[t.id] = t;
  return next;
}

async function request(code: string, init?: RequestInit, query = '') {
  const res = await fetch(`/api/history/${code}${query}`, init);
  if (!res.ok) throw new Error(res.status === 503 ? 'Server chưa gắn Neon.' : `Máy chủ lỗi ${res.status}`);
  return res.json();
}
const send = (code: string, method: string, body: unknown) =>
  request(code, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

export const fetchHistory = (code: string, from: string, to: string): Promise<History> => request(code, undefined, `?from=${from}&to=${to}`);
export const setLessonStatus = (code: string, id: number, status: LessonStatus) => send(code, 'PUT', { lesson: { id, status } });
export const pushTrade = (code: string, { dirty, deleted, ...trade }: LocalTrade) =>
  deleted ? send(code, 'DELETE', { id: trade.id }) : send(code, 'PUT', { trade });

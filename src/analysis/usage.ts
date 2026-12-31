import type { InboxItem } from '../../shared/schema';
import { today } from './setup';

/** Mỗi kết quả đọc nến nhận về là một lượt gọi TradingView. */
export interface Usage {
  day: string;
  /** receivedAt của các lần đọc trong ngày, để không đếm trùng giữa Redis và Neon. */
  reads: string[];
}

export function countReads(usage: Usage, items: Pick<InboxItem, 'kind' | 'receivedAt'>[], day: string): Usage {
  const known = usage.day === day ? (usage.reads ?? []) : [];
  const fresh = items.filter((i) => i.kind === 'read' && today(new Date(i.receivedAt)) === day).map((i) => i.receivedAt);
  const reads = [...new Set([...known, ...fresh])];
  return usage.day === day && reads.length === known.length ? usage : { day, reads };
}

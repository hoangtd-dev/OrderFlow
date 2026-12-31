import type { InboxItem } from '../../shared/schema';

export function newCode(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
}

export const connectorUrl = (code: string) => `${location.origin}/api/mcp/${code}`;

export async function fetchInbox(code: string): Promise<InboxItem[]> {
  const res = await fetch(`/api/inbox/${code}`);
  if (!res.ok) throw new Error(`Máy chủ lỗi ${res.status}`);
  return ((await res.json()) as { items: InboxItem[] }).items;
}

/** Gộp kết quả mới vào bản lưu trên máy để đọc được khi offline. */
export function mergeInbox(saved: Record<string, InboxItem>, items: InboxItem[]): Record<string, InboxItem> {
  const next = { ...saved };
  for (const item of items) next[`${item.kind}:${item.data.asset}`] = item;
  return next;
}

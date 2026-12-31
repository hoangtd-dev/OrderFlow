import { Redis } from '@upstash/redis';
import type { InboxItem } from '../shared/schema.js';

export interface Store {
  list(code: string): Promise<InboxItem[]>;
  put(code: string, item: InboxItem): Promise<void>;
}

const TTL_SECONDS = 7 * 24 * 3600;
const key = (code: string) => `of:inbox:${code}`;
/** Mỗi asset chỉ giữ bản setup và bản đọc nến mới nhất. */
const field = (item: InboxItem) => `${item.kind}:${item.data.asset}`;

function memoryStore(): Store {
  const data = new Map<string, Map<string, InboxItem>>();
  return {
    async list(code) {
      return [...(data.get(code)?.values() ?? [])];
    },
    async put(code, item) {
      const box = data.get(code) ?? new Map<string, InboxItem>();
      data.set(code, box.set(field(item), item));
    },
  };
}

function redisStore(url: string, token: string): Store {
  const redis = new Redis({ url, token });
  return {
    async list(code) {
      return Object.values((await redis.hgetall<Record<string, InboxItem>>(key(code))) ?? {});
    },
    async put(code, item) {
      await redis.hset(key(code), { [field(item)]: item });
      await redis.expire(key(code), TTL_SECONDS);
    },
  };
}

let cached: Store | undefined;
export function getStore(): Store {
  if (cached) return cached;
  const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) return (cached = redisStore(url, token));
  if (process.env.VERCEL) throw new Error('Chưa cấu hình Redis: thiếu KV_REST_API_URL và KV_REST_API_TOKEN');
  return (cached = memoryStore());
}

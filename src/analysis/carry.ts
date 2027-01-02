import { emptySetup, isHigherTf, newEntry, toPrice, type Entry, type OrderBlock, type Setup, type Tracking } from './setup.js';

/** Bản cũ lưu hỗ trợ/kháng cự là chuỗi, chưa có khung. */
const upgrade = (list: (Entry | string)[]): Entry[] => list.map((e) => (typeof e === 'string' ? { price: e, tf: '15m' } : e));

/**
 * Setup của ngày `day`. Sang ngày mới thì bắt đầu từ trống, chỉ mang theo mức khung lớn chưa bị chạm.
 * VAH/POC/VAL và ghi chú thuộc về từng ngày nên không mang theo.
 */
export function setupFor(saved: Setup | undefined, day: string): Setup {
  if (!saved) return emptySetup(day);
  const current = { ...saved, supports: upgrade(saved.supports), resistances: upgrade(saved.resistances) };
  if (saved.day === day) return current;
  const keep = (x: { tf: string; touched?: string }) => isHigherTf(x.tf) && !x.touched;
  const entries = (list: Entry[]) => {
    const kept = list.filter((e) => keep(e) && toPrice(e.price) !== null);
    return kept.length ? kept : [newEntry()];
  };
  return {
    ...emptySetup(day),
    supports: entries(current.supports),
    resistances: entries(current.resistances),
    blocks: current.blocks.filter(keep),
  };
}

/** Khoảng giá đã đi qua. */
export interface Range {
  time: number;
  high: number;
  low: number;
}

/** Coi là chạm khi cách mức không quá 0,05%. */
const TOLERANCE = 0.0005;

function track<T extends Tracking>(item: T, low: number, high: number, ranges: Range[], price: number | undefined, day: string, now: number): T {
  if (item.touched) return item;
  const since = item.since ?? now;
  const hits = (a: number, b: number) => a <= high * (1 + TOLERANCE) && b >= low * (1 - TOLERANCE);
  const side = price === undefined ? undefined : price > high ? 'above' : price < low ? 'below' : undefined;
  const from = item.from ?? side;
  const touched =
    ranges.some((r) => r.time >= since && hits(r.low, r.high)) ||
    (price !== undefined && hits(price, price)) ||
    (side !== undefined && from !== undefined && side !== from);
  if (!touched && since === item.since && from === item.from) return item;
  return { ...item, since, from, ...(touched ? { touched: day } : {}) };
}

/** Đánh dấu mức khung lớn đã bị giá chạm. Trả về đúng object cũ nếu không có gì đổi. */
export function markTouched(setup: Setup, ranges: Range[], price?: number, now = Date.now()): Setup {
  let changed = false;
  const apply = <T extends Entry | OrderBlock>(item: T, texts: string[]): T => {
    const prices = texts.map(toPrice);
    if (!isHigherTf(item.tf) || prices.some((p) => p === null)) return item;
    const values = prices as number[];
    const next = track(item, Math.min(...values), Math.max(...values), ranges, price, setup.day, now);
    if (next !== item) changed = true;
    return next;
  };
  const next: Setup = {
    ...setup,
    supports: setup.supports.map((e) => apply(e, [e.price])),
    resistances: setup.resistances.map((e) => apply(e, [e.price])),
    blocks: setup.blocks.map((b) => apply(b, [b.low, b.high])),
  };
  return changed ? next : setup;
}

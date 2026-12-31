import type { AssetId } from '../../shared/schema';

export interface OrderBlock {
  side: 'buy' | 'sell';
  tf: string;
  low: string;
  high: string;
}

/** Giữ nguyên chuỗi người dùng gõ, chỉ đổi sang số khi dùng. */
export interface Setup {
  day: string;
  vah: string;
  val: string;
  poc: string;
  supports: string[];
  resistances: string[];
  blocks: OrderBlock[];
  notes: string;
}

export interface Level {
  price: number;
  label: string;
}

export const emptySetup = (day: string): Setup => ({
  day, vah: '', val: '', poc: '', supports: [''], resistances: [''], blocks: [], notes: '',
});

export const today = (now = new Date()) =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

/** Dấu phẩy được coi là phân cách nghìn (95,000), số lẻ dùng dấu chấm. */
export function toPrice(text: string): number | null {
  const n = Number(text.replace(/[\s,]/g, ''));
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function levelsOf(s: Setup): Level[] {
  const out: Level[] = [];
  const add = (text: string, label: string) => {
    const price = toPrice(text);
    if (price !== null) out.push({ price, label });
  };
  add(s.vah, 'VAH');
  add(s.poc, 'POC');
  add(s.val, 'VAL');
  s.supports.forEach((t) => add(t, 'Hỗ trợ'));
  s.resistances.forEach((t) => add(t, 'Kháng cự'));
  for (const b of s.blocks) {
    const name = `OB ${b.side === 'buy' ? 'mua' : 'bán'} ${b.tf}`.trim();
    add(b.high, `${name} trên`);
    add(b.low, `${name} dưới`);
  }
  return out.sort((a, b) => b.price - a.price);
}

export function warningsOf(s: Setup, price?: number): string[] {
  const out: string[] = [];
  const [vah, val, poc] = [toPrice(s.vah), toPrice(s.val), toPrice(s.poc)];
  if (vah === null || val === null || poc === null) out.push('Thiếu VAH, VAL hoặc POC.');
  else if (!(val <= poc && poc <= vah)) out.push('VAH, POC, VAL sai thứ tự (cần VAH ≥ POC ≥ VAL).');

  const levels = levelsOf(s);
  if (levels.length > 1 && levels[0].price / levels[levels.length - 1].price > 1.2)
    out.push('Các mức cách nhau trên 20%, kiểm tra lại số đã gõ.');
  if (price !== undefined) {
    if (levels.some((l) => l.label === 'Hỗ trợ' && l.price > price)) out.push('Có hỗ trợ đang nằm trên giá.');
    if (levels.some((l) => l.label === 'Kháng cự' && l.price < price)) out.push('Có kháng cự đang nằm dưới giá.');
  }
  for (const b of s.blocks) {
    const [lo, hi] = [toPrice(b.low), toPrice(b.high)];
    if (lo === null || hi === null) out.push('Order block thiếu giá trên hoặc dưới.');
    else if (lo > hi) out.push('Order block có giá dưới lớn hơn giá trên.');
  }
  if (!s.notes.trim()) out.push('Chưa ghi xu hướng khung lớn và giờ tin tức.');
  return out;
}

export const distancePct = (level: number, price: number) => ((level - price) / price) * 100;
/** Coi là giá đang ở vùng khi cách không quá 0,2%. */
export const isNear = (level: number, price: number) => Math.abs(distancePct(level, price)) <= 0.2;

export type Setups = Partial<Record<AssetId, Setup>>;

export interface Row extends Level {
  hold?: string;
  fail?: string;
}

/** Các mức sát nhau (≤ 0,1%) gộp thành một vùng, xếp từ cao xuống thấp. */
export interface Zone {
  high: number;
  low: number;
  rows: Row[];
}

export function zonesOf(rows: Row[]): Zone[] {
  const zones: Zone[] = [];
  for (const row of [...rows].sort((a, b) => b.price - a.price)) {
    const last = zones[zones.length - 1];
    // So với đỉnh vùng để một chuỗi mức gần nhau không kéo vùng dài mãi.
    if (last && (last.high - row.price) / last.high <= 0.001) {
      last.rows.push(row);
      last.low = row.price;
    } else zones.push({ high: row.price, low: row.price, rows: [row] });
  }
  return zones;
}

/** Cạnh của vùng gần giá nhất; bằng chính giá nếu giá đang nằm trong vùng. */
export const edgeFor = (z: Zone, price: number) => Math.min(Math.max(price, z.low), z.high);

export const formatPrice = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 5 });
export const formatPct = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(2)}%`;

/** Ghép số liệu (server tính hoặc bạn sửa) với bảng tần suất trong ODDS. Không đưa ra hướng mua/bán. */
import type { Context } from '../../shared/schema';
import { ODDS } from '../data/odds.js';
import { setupFor } from './carry.js';
import { emptySetup, newEntry, toPrice, today, type Entry, type Setup, type Setups } from './setup.js';

export type SessionId = Context['session'];
export const SESSION_LABELS: Record<SessionId, string> = { asian: 'Á', london: 'London', ln: 'LN+NY', newyork: 'New York' };

export const FIELDS = ['width', 'movePct', 'open', 'prevHigh', 'prevLow', 'vah', 'poc', 'val', 'legVah', 'legPoc', 'legVal'] as const;
export type Field = (typeof FIELDS)[number];

export interface Choices {
  session: SessionId;
  weekend: boolean;
  crash: boolean;
}
export type Values = Record<Field, string>;

export const defaultChoices = (c?: Context): Choices => ({ session: c?.session ?? 'asian', weekend: c?.weekend ?? false, crash: c?.crash ?? false });

export function defaultValues(c?: Context): Values {
  const s = (x: number | undefined) => (x === undefined ? '' : String(x));
  return {
    width: s(c?.width), movePct: s(c?.movePct), open: s(c?.open), prevHigh: s(c?.prevHigh), prevLow: s(c?.prevLow),
    vah: s(c?.vah), poc: s(c?.poc), val: s(c?.val), legVah: s(c?.leg?.vah), legPoc: s(c?.leg?.poc), legVal: s(c?.leg?.val),
  };
}

/** Số có dấu, chấp nhận dấu phẩy làm dấu thập phân. */
const decimal = (text: string) => {
  const n = Number(text.trim().replace(',', '.'));
  return text.trim() && Number.isFinite(n) ? n : null;
};

const bucket = (x: number, edges: number[]) => edges.filter((e) => x >= e).length;
const WIDTH_NAMES = ['rất hẹp', 'hẹp', 'hơi rộng', 'rộng', 'rất rộng'];
const PREV_NAMES = ['hẹp', 'bình thường', 'rộng'];
/** Nửa khoảng tin cậy 95%, đơn vị điểm phần trăm. */
const margin = (pct: number, n: number) => (n ? Math.round(196 * Math.sqrt(((pct / 100) * (1 - pct / 100)) / n)) : 0);
/** Dưới mức này thì không đủ để đọc. */
export const MIN_SAMPLES = 100;

export function predict(choices: Choices, values: Values, context?: Pick<Context, 'session' | 'weekend' | 'norm' | 'dailyNorm'>) {
  const { session, weekend } = choices;
  const same = context && context.session === session && context.weekend === weekend;
  const norm = same ? context.norm : ODDS.norms[weekend ? 'weekend' : 'weekday'][session];
  const dailyNorm = context?.dailyNorm ?? ODDS.norms.day;
  const percent = (ln: number) => (Math.exp(ln) - 1) * 100;

  const width = decimal(values.width);
  const movePct = decimal(values.movePct);
  const open = toPrice(values.open);
  const [high, low] = [toPrice(values.prevHigh), toPrice(values.prevLow)];
  const prevRatio = high && low && high > low ? Math.log(high / low) / dailyNorm : null;

  const w = width === null || width < 0 ? null : bucket(width, ODDS.widthEdges);
  const cell = w === null ? null : ODDS.width[session][w];
  const calm = cell && {
    ...cell,
    label: WIDTH_NAMES[w!],
    margin: margin(cell.calm, cell.n),
    /** Biên độ hay gặp của phiên này (trung vị), % giá. */
    rangePct: percent(cell.range * norm),
  };

  const prevBucket = prevRatio === null ? null : bucket(prevRatio, ODDS.prevEdges);
  const prevCell = w === null || prevBucket === null ? null : ODDS.prev[session][w][prevBucket];
  const previous = prevRatio === null ? null : {
    ratio: prevRatio,
    rangePct: percent(prevRatio * dailyNorm),
    label: PREV_NAMES[prevBucket!],
    cell: prevCell && prevCell.n >= MIN_SAMPLES ? { ...prevCell, margin: margin(prevCell.calm, prevCell.n) } : null,
  };

  const move = movePct === null || movePct <= -100 ? null : Math.abs(Math.log1p(movePct / 100)) / dailyNorm;
  const shape = move === null ? null : move < 0.5 ? ('balance' as const) : move < 1 ? ('imbalance vừa' as const) : ('imbalance mạnh' as const);
  const up = (movePct ?? 0) >= 0;

  let inside: { n: number; rates: number[] } | null = null;
  let outside: { n: number; rates: number[]; side: 'trên VAH' | 'dưới VAL' } | null = null;
  let leg: { n: number; extreme: number; poc: number; at: number; up: boolean } | null = null;
  if (shape === 'balance') {
    const [vah, val] = [toPrice(values.vah), toPrice(values.val)];
    if (open && vah && val && vah > val) {
      if (open > vah) outside = { ...ODDS.outside[session], side: 'trên VAH' };
      else if (open < val) outside = { ...ODDS.outside[session], side: 'dưới VAL' };
      else inside = ODDS.inside[session];
    }
  } else if (shape) {
    const [vah, poc, val] = [toPrice(values.legVah), toPrice(values.legPoc), toPrice(values.legVal)];
    if (open && vah && poc && val) {
      const dir = up ? 1 : -1;
      const past = (level: number) => (open - level) * dir <= 0;
      const at = !past(up ? vah : val) ? 0 : !past(poc) ? 1 : 2;
      leg = { ...ODDS.leg[session][at], at, up };
    }
  }

  return { calm, previous, shape, inside, outside, leg, normPct: percent(norm), moveRatio: move };
}

/** Dự đoán cả ngày, từ độ rộng 4 phiên lúc mở ngày. */
export function predictDay(width: number, dailyNorm: number) {
  const w = bucket(width, ODDS.widthEdges);
  const cell = ODDS.day[w];
  return { ...cell, label: WIDTH_NAMES[w], margin: margin(cell.calm, cell.n), rangePct: (Math.exp(cell.range * dailyNorm) - 1) * 100 };
}

const LEVEL_TF = '1D';

/**
 * Đưa số Claude chuẩn bị vào setup hôm nay. Chỉ điền ô đang trống, không ghi đè số bạn đã sửa,
 * và mỗi lần chuẩn bị chỉ áp dụng một lần để mức bạn xoá không tự quay lại.
 */
export function applyContext(all: Setups, context: Context, receivedAt: string, day = today()): Setups {
  if (today(new Date(context.asOf)) !== day) return all;
  const before: Setup = setupFor(all[context.asset] ?? emptySetup(day), day);
  if (before.prepared === receivedAt) return all;
  const has = (price: number) => [...before.supports, ...before.resistances].some((e) => toPrice(e.price) === price);
  const add = (list: Entry[], price: number, wanted: boolean) => {
    if (!wanted || has(price)) return list;
    const filled = list.filter((e) => e.price.trim());
    return [...filled, { ...newEntry(), price: String(price), tf: LEVEL_TF }];
  };
  let { supports, resistances } = before;
  for (const price of [Math.round(context.prevHigh), Math.round(context.prevLow)]) {
    supports = add(supports, price, price <= context.price);
    resistances = add(resistances, price, price > context.price);
  }
  return {
    ...all,
    [context.asset]: {
      ...before,
      vah: before.vah || String(context.vah),
      poc: before.poc || String(context.poc),
      val: before.val || String(context.val),
      supports,
      resistances,
      prepared: receivedAt,
    },
  };
}

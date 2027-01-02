/** Backtest nhập tay (tính năng tạm). Xoá: file này, BacktestView.tsx, tests/backtest.test.ts và tab trong TabBar/App. */
import { ODDS } from '../data/odds';
import type { SessionId } from './predict';
import { toPrice } from './setup';

export const ORDER: SessionId[] = ['asian', 'london', 'ln', 'newyork'];

/** 4 phiên đứng trước phiên đang xét, cũ trước mới sau. */
export const previousFour = (session: SessionId): SessionId[] => [0, 1, 2, 3].map((i) => ORDER[(ORDER.indexOf(session) + i) % 4]);

const percent = (text: string) => {
  const n = Number(text.trim().replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : null;
};
/** Biên độ % (cao/thấp − 1) sang dạng ln mà bảng dùng. */
export const toLn = (text: string) => {
  const n = percent(text);
  return n === null ? null : Math.log1p(n / 100);
};

export const defaultNorm = (session: SessionId, weekend: boolean) => ((Math.exp(ODDS.norms[weekend ? 'weekend' : 'weekday'][session]) - 1) * 100).toFixed(2);
export const defaultDaily = () => ((Math.exp(ODDS.norms.day) - 1) * 100).toFixed(2);

/** Độ rộng = trung bình (biên độ / bình thường) của 4 phiên trước. */
export function widthOf(ranges: string[], norms: string[]): number | null {
  const ratios = ranges.map((r, i) => {
    const [range, norm] = [toLn(r), toLn(norms[i])];
    return range === null || norm === null ? null : range / norm;
  });
  return ratios.length === 4 && ratios.every((x) => x !== null) ? ratios.reduce((s, x) => s + x!, 0) / 4 : null;
}

export function movePctOf(before: string, open: string): number | null {
  const [a, b] = [toPrice(before), toPrice(open)];
  return a && b ? (b / a - 1) * 100 : null;
}

/** Phiên thật êm hay động, cùng quy tắc với nghiên cứu. */
export function actualCalm(open: string, high: string, low: string, close: string, norm: string): boolean | null {
  const [o, h, l, c] = [open, high, low, close].map(toPrice);
  const n = toLn(norm);
  if (!o || !h || !l || !c || !n || h < Math.max(o, c) || l > Math.min(o, c)) return null;
  return Math.abs(Math.log(c / o)) < 0.5 * n && Math.log(h / l) < 1.3 * n;
}

export interface Trial {
  id: number;
  date: string;
  session: SessionId;
  /** % êm theo bảng lúc chấm. */
  predicted: number;
  calm: boolean;
}

export function score(trials: Trial[]) {
  const n = trials.length;
  return {
    n,
    /** Đúng khi phía trên 50% xảy ra thật. */
    hits: trials.filter((t) => t.predicted >= 50 === t.calm).length,
    actual: n ? Math.round((100 * trials.filter((t) => t.calm).length) / n) : 0,
    predicted: n ? Math.round(trials.reduce((s, t) => s + t.predicted, 0) / n) : 0,
  };
}

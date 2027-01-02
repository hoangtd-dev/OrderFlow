/** Backtest theo ngày (tính năng tạm). Xoá: file này, BacktestView.tsx, tests/backtest.test.ts, công cụ backtest_day và tab trong TabBar/App. */
import type { Backtest } from '../../shared/schema';
import { defaultChoices, defaultValues, predict, predictDay, type SessionId } from './predict.js';

export interface Trial {
  id: string;
  date: string;
  session: SessionId;
  /** % êm theo bảng lúc chấm. */
  predicted: number;
  calm: boolean;
}

export const evaluate = (backtest: Backtest) =>
  backtest.sessions.map(({ context, actual }) => ({
    context,
    actual,
    result: predict(defaultChoices(context), defaultValues(context), context),
  }));

/** Cả ngày: đoán lúc mở phiên Á; chỉ chấm khi đủ 4 phiên đã qua. */
export function evaluateDay({ sessions }: Backtest) {
  const first = sessions.find((s) => s.context.session === 'asian')?.context;
  if (!first) return null;
  const done = sessions.flatMap((s) => (s.actual ? [s.actual] : []));
  let actual: { high: number; low: number; close: number; calm: boolean } | null = null;
  if (done.length === 4) {
    const high = Math.max(...done.map((a) => a.high));
    const low = Math.min(...done.map((a) => a.low));
    const close = done[3].close;
    const n = first.dailyNorm;
    actual = { high, low, close, calm: Math.abs(Math.log(close / first.open)) < 0.5 * n && Math.log(high / low) < 1.3 * n };
  }
  return { context: first, prediction: predictDay(first.width, first.dailyNorm), actual };
}

/** Gộp các ca của ngày vừa nhận; chạy lại cùng ngày thì thay ca cũ. */
export function addTrials(trials: Trial[], backtest: Backtest): Trial[] {
  const fresh = evaluate(backtest).flatMap(({ context, actual, result }) =>
    result.calm && actual ? [{ id: `${backtest.day} ${context.session}`, date: backtest.day, session: context.session, predicted: result.calm.calm, calm: actual.calm }] : [],
  );
  const ids = new Set(fresh.map((t) => t.id));
  return [...fresh, ...trials.filter((t) => !ids.has(t.id))];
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

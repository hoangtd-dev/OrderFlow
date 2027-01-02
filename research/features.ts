/** Đặc trưng biết được trước giờ mở phiên, và kết quả êm/động của phiên đó. Định nghĩa giống playbook.ts. */
import type { Candle, Session } from '../server/candles.js';
import { buildSessions, median, MIN_BARS, type SessionRow } from './sessions.js';

export const SHAPES = ['balance hẹp', 'balance rộng', 'imbalance vừa', 'imbalance mạnh'] as const;
export const SESSIONS: Session[] = ['asian', 'london', 'ln', 'newyork'];

export interface Sample {
  start: number;
  day: string;
  year: number;
  session: number;
  shape: number;
  width: number;
  weekday: number;
  weekend: number;
  /** 1 = phiên êm */
  y: number;
}

/** Biên độ ngày bình thường: trung vị 20 ngày đủ dữ liệu liền trước, không gồm ngày đang xét. */
export function dailyNorm(rows: SessionRow[]): Map<string, number> {
  const grouped = new Map<string, SessionRow[]>();
  for (const r of rows) (grouped.get(r.day) ?? grouped.set(r.day, []).get(r.day)!).push(r);
  const out = new Map<string, number>();
  const ranges: number[] = [];
  for (const [day, list] of grouped) {
    if (ranges.length >= 20) out.set(day, median(ranges.slice(-20)));
    const live = list.filter((r) => r.bars.length);
    const count = live.reduce((s, r) => s + r.bars.length, 0);
    const expected = list.reduce((s, r) => s + r.expected, 0);
    if (expected > 200 && count >= MIN_BARS * expected) ranges.push(Math.log(Math.max(...live.map((r) => r.high)) / Math.min(...live.map((r) => r.low))));
  }
  return out;
}

export function buildSamples(bars: Candle[]): Sample[] {
  const rows = buildSessions(bars);
  const norm = dailyNorm(rows);
  const out: Sample[] = [];
  for (let i = 4; i < rows.length; i++) {
    const row = rows[i];
    const last = rows.slice(i - 4, i);
    const n = norm.get(row.day);
    if (!row.state || !n || last.some((r) => !r.state)) continue;
    const move = Math.abs(Math.log(last[3].close / last[0].open)) / n;
    const width = last.reduce((s, r) => s + r.range / r.n!, 0) / 4;
    const weekday = new Date(`${row.day}T00:00:00Z`).getUTCDay();
    out.push({
      start: row.start,
      day: row.day,
      year: Number(row.day.slice(0, 4)),
      session: SESSIONS.indexOf(row.session),
      shape: move < 0.5 ? (width < 1.1 ? 0 : 1) : move < 1 ? 2 : 3,
      width,
      weekday,
      weekend: weekday === 0 || weekday === 6 ? 1 : 0,
      y: Math.abs(row.ret) < 0.5 * row.n! && row.range < 1.3 * row.n! ? 1 : 0,
    });
  }
  return out;
}

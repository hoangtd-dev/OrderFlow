import { z } from 'zod';
import { ASSET_IDS } from './assets.js';

export const CODE_PATTERN = /^[a-f0-9]{32}$/;

const asset = z.enum(ASSET_IDS);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const price = z.number().positive();
/** Giới hạn độ dài để Claude buộc phải viết ngắn. */
const short = (max: number) => z.string().max(max);

export const setupShape = {
  asset,
  day,
  price: price.describe('Giá hiện tại'),
  levels: z
    .array(
      z.object({
        price,
        label: short(24).describe('Loại mức: VAH, POC, Hỗ trợ, OB mua 15m...'),
        hold: short(60).describe('Nếu giá giữ được mức này thì quan sát gì'),
        fail: short(60).describe('Nếu giá thủng/vượt mức này thì quan sát gì'),
      }),
    )
    .min(1)
    .max(20),
  missing: z.array(short(80)).max(3).describe('Thông tin còn thiếu hoặc mức đáng ngờ'),
};

export const readShape = {
  asset,
  day,
  level: price.describe('Mức giá đang xét'),
  candles: z
    .array(
      z.object({
        t: z.number().int().describe('Unix giây, giờ mở nến'),
        open: price,
        close: price,
        volume: z.number().nonnegative(),
        delta: z.number(),
        avgVolume: z.number().positive(),
        avgBody: z.number().nonnegative(),
      }),
    )
    .min(1)
    .max(6)
    .describe('Nến 5p đã đóng, cũ trước mới sau, lấy đúng số từ script'),
  view: short(120).describe('Một câu nhận định, không khuyên mua/bán'),
  waitFor: short(120).describe('Cần chờ thấy gì tiếp theo'),
};

const setupSchema = z.object(setupShape);
const readSchema = z.object(readShape);

export type AssetId = z.infer<typeof asset>;
export type SetupResult = z.infer<typeof setupSchema>;
export type ReadResult = z.infer<typeof readSchema>;
export type InboxItem =
  | { kind: 'setup'; receivedAt: string; data: SetupResult }
  | { kind: 'read'; receivedAt: string; data: ReadResult };

const num = z.number().finite();

/** Lệnh do người dùng tự ghi trên app. */
export const tradeSchema = z.object({
  id: z.string().regex(/^[a-f0-9]{32}$/),
  day,
  asset,
  side: z.enum(['long', 'short']),
  entry: price,
  stop: price,
  target: price.optional(),
  exit: price.optional(),
  size: num.nonnegative().optional(),
  fee: num.optional(),
  caseId: z.number().int().min(1).max(40).optional(),
  reason: short(300),
  note: short(300),
});

export const historyShape = {
  from: day.describe('Ngày bắt đầu, YYYY-MM-DD'),
  to: day.describe('Ngày kết thúc, YYYY-MM-DD'),
};

export const reviewShape = {
  from: day,
  to: day,
  summary: short(300).describe('Tóm tắt tuần, cực ngắn'),
  lessons: z.array(short(160)).max(5).describe('Bài học rút ra, mỗi câu một ý, kiểm chứng được'),
};

const reviewSchema = z.object(reviewShape);

export type Trade = z.infer<typeof tradeSchema>;
export type Review = z.infer<typeof reviewSchema>;
export type LessonStatus = 'proposed' | 'approved' | 'rejected';
export interface Lesson {
  id: number;
  text: string;
  status: LessonStatus;
}
export type Analysis = InboxItem & { day: string };
export interface History {
  analyses: Analysis[];
  trades: Trade[];
  reviews: { from: string; to: string; summary: string }[];
  lessons: Lesson[];
}

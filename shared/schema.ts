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
  price: price.optional().describe('Giá hiện tại, chỉ điền nếu lời nhắc có ghi'),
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
  recap: short(200).optional().describe('Một hai câu rút ra từ các ngày trước; bỏ trống nếu chưa có dữ liệu'),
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
/** Số liệu server tính sẵn cho trang Dự đoán. Biên độ là ln(cao/thấp). */
export interface Context {
  asset: 'BTC';
  /** Ngày giao dịch (đổi lúc 17:00 New York). */
  day: string;
  asOf: number;
  session: 'asian' | 'london' | 'ln' | 'newyork';
  weekend: boolean;
  price: number;
  open: number;
  norm: number;
  dailyNorm: number;
  /** Biên độ trung bình 4 phiên trước so với bình thường. */
  width: number;
  /** Giá đi trong 4 phiên trước, %. */
  movePct: number;
  prevHigh: number;
  prevLow: number;
  vah: number;
  poc: number;
  val: number;
  /** `top` là cực trị của nhịp (đỉnh nếu tăng, đáy nếu giảm). */
  leg: { up: boolean; top: number; vah: number; poc: number; val: number } | null;
  crash: boolean;
  trend1h: -1 | 0 | 1;
  trend4h: -1 | 0 | 1;
}

/** Diễn biến thật của một phiên đã đóng. */
export interface Outcome {
  high: number;
  low: number;
  close: number;
  calm: boolean;
  /** Phản ứng với vùng giá trị hôm trước (dùng khi balance). */
  balance: string;
  /** Có tạo đỉnh/đáy mới của nhịp, có về POC của nhịp không (dùng khi imbalance). */
  leg: { extreme: boolean; poc: boolean } | null;
}

export interface Backtest {
  asset: 'BTC';
  /** Ngày được đoán: ngày kế sau `from`. */
  day: string;
  /** Ngày người dùng chọn, dữ liệu coi như biết tới hết ngày này. */
  from: string;
  /** Số phiên của `day` đã qua. */
  done: number;
  /** Các phiên đã qua (có `actual`), và phiên kế đang đoán (`actual` là null). */
  sessions: { context: Context; actual: Outcome | null }[];
}

/** Ngày cần backtest. */
export const backtestShape = {
  date: day.describe('Ngày đã biết dữ liệu; dự đoán cho ngày kế tiếp. YYYY-MM-DD'),
  // Nhận cả chuỗi "0": client còn nhớ danh sách tham số cũ sẽ gửi số dưới dạng chữ.
  done: z.coerce.number().int().min(0).max(4).describe('Số phiên của ngày kế đã qua: 0 = chưa phiên nào, 1 = đã qua Á, 2 = qua London, 3 = qua LN, 4 = hết ngày'),
};

/** Hai loại có lưu vào lịch sử. */
export type Saved =
  | { kind: 'setup'; receivedAt: string; data: SetupResult }
  | { kind: 'read'; receivedAt: string; data: ReadResult };
export type InboxItem =
  | Saved
  | { kind: 'context'; receivedAt: string; data: Context }
  | { kind: 'backtest'; receivedAt: string; data: Backtest };

const num = z.number().finite();

/** Lệnh do người dùng tự ghi trên app. */
export const tradeSchema = z.object({
  id: z.string().regex(/^[a-f0-9]{32}$/),
  day,
  asset,
  /** Giờ VN của fill đầu tiên, HH:mm. */
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
  side: z.enum(['long', 'short']),
  entry: price,
  // Fill thường không có cắt lỗ; thiếu thì không tính được R.
  stop: price.optional(),
  target: price.optional(),
  exit: price.optional(),
  size: num.nonnegative().optional(),
  fee: num.optional(),
  caseId: z.number().int().min(1).max(40).optional(),
  reason: short(300),
  note: short(300),
});

const fields = tradeSchema.shape;
export const tradesShape = {
  trades: z
    .array(
      z.object({
        day: fields.day.describe('Ngày vào lệnh theo giờ VN'),
        time: fields.time.unwrap().describe('Giờ VN của fill vào đầu tiên, HH:mm'),
        asset: fields.asset,
        side: fields.side,
        entry: fields.entry.describe('Giá vào trung bình theo khối lượng'),
        exit: fields.exit.describe('Giá thoát trung bình; bỏ trống nếu lệnh còn mở'),
        stop: fields.stop.describe('Chỉ điền khi người dùng cung cấp, không tự đoán'),
        target: fields.target,
        size: fields.size,
        fee: fields.fee.describe('Tổng phí'),
        caseId: fields.caseId.describe('Chỉ điền khi người dùng nói'),
        reason: fields.reason.optional().describe('Lý do, đúng ý người dùng nói'),
        note: fields.note.optional(),
      }),
    )
    .min(1)
    .max(20),
};
const tradesSchema = z.object(tradesShape);
export type ImportedTrade = z.infer<typeof tradesSchema>['trades'][number];

export const candlesShape = {
  from: day.optional().describe('Ngày bắt đầu YYYY-MM-DD (UTC), mặc định 2020-01-01'),
  to: day.optional().describe('Ngày kết thúc (không gồm), mặc định đến hiện tại'),
};

export const sessionsShape = {
  from: day.describe('Ngày giao dịch bắt đầu, YYYY-MM-DD'),
  to: day.describe('Ngày giao dịch kết thúc (gồm cả ngày này), tối đa 62 ngày sau from'),
};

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
export type Analysis = Saved & { day: string };
export interface History {
  analyses: Analysis[];
  trades: Trade[];
  reviews: { from: string; to: string; summary: string }[];
  lessons: Lesson[];
}

export type Delta = 'positive' | 'zero' | 'negative';
export type Price = 'up' | 'flat' | 'down';
export type Volume = 'strong' | 'medium' | 'weak';
export type Lean = 'up' | 'down' | 'wait';

export interface Case {
  id: number;
  lean: Lean;
  verdict: string;
  detail: string;
  tags?: string[];
}

export interface SignalCase extends Case {
  delta: Delta;
  price: Price;
  volume: Volume;
}

export const DELTA_LABEL: Record<Delta, string> = {
  positive: 'Delta dương',
  zero: 'Delta gần 0',
  negative: 'Delta âm',
};
export const PRICE_LABEL: Record<Price, string> = { up: 'Giá tăng', flat: 'Giá đứng yên', down: 'Giá giảm' };
export const VOLUME_LABEL: Record<Volume, string> = { strong: 'Volume mạnh', medium: 'Volume trung bình', weak: 'Volume yếu' };

type Row = [Delta, Price, Volume, Lean, verdict: string, reason: string, bubble: string];

// Thứ tự dòng quyết định số case, đừng đảo: 18 dòng đầu là 1–18,
// các dòng sau là 32 trở đi (19–31 dành cho vị trí và phá vỡ).
const SIGNAL_ROWS: Row[] = [
  ['positive', 'up', 'strong', 'up', 'Dễ tăng tiếp', 'Lực mua thật', 'Xanh lớn'],
  ['positive', 'up', 'weak', 'wait', 'Tăng nhưng dễ hồi lại', 'Đường trống', 'Xanh nhỏ / không'],
  ['positive', 'flat', 'strong', 'down', 'Dễ giảm nếu ở kháng cự', 'Mua bị hấp thụ', 'Xanh lớn'],
  ['positive', 'flat', 'weak', 'wait', 'Chờ', 'Mua lèo tèo', 'Không'],
  ['positive', 'down', 'strong', 'down', 'Dễ giảm tiếp', 'Người mua kẹt nặng', 'Xanh lớn'],
  ['positive', 'down', 'weak', 'wait', 'Hơi yếu, chờ', 'Thiếu lệnh mua chờ', 'Xanh nhỏ / không'],
  ['negative', 'down', 'strong', 'down', 'Dễ giảm tiếp', 'Lực bán thật', 'Đỏ lớn'],
  ['negative', 'down', 'weak', 'wait', 'Giảm nhưng dễ hồi lại', 'Đường trống', 'Đỏ nhỏ / không'],
  ['negative', 'flat', 'strong', 'up', 'Dễ tăng nếu ở hỗ trợ', 'Bán bị hấp thụ', 'Đỏ lớn'],
  ['negative', 'flat', 'weak', 'wait', 'Chờ', 'Bán lèo tèo', 'Không'],
  ['negative', 'up', 'strong', 'up', 'Dễ tăng tiếp', 'Người bán kẹt nặng', 'Đỏ lớn'],
  ['negative', 'up', 'weak', 'wait', 'Hơi mạnh, chờ', 'Thiếu lệnh bán chờ', 'Đỏ nhỏ / không'],
  ['zero', 'up', 'strong', 'up', 'Nghiêng tăng', 'Phe mua thắng sau giằng co', 'Xanh + đỏ'],
  ['zero', 'up', 'weak', 'wait', 'Dễ hồi lại', 'Tăng thiếu lực', 'Không'],
  ['zero', 'flat', 'strong', 'wait', 'Sắp chạy, chưa rõ hướng', 'Tranh chấp lớn', 'Xanh + đỏ'],
  ['zero', 'flat', 'weak', 'wait', 'Đứng ngoài', 'Thị trường ngủ', 'Không'],
  ['zero', 'down', 'strong', 'down', 'Nghiêng giảm', 'Phe bán thắng sau giằng co', 'Xanh + đỏ'],
  ['zero', 'down', 'weak', 'wait', 'Dễ hồi lại', 'Giảm thiếu lực', 'Không'],
  // Volume trung bình: case 32–40.
  ['positive', 'up', 'medium', 'up', 'Nghiêng tăng, chờ xác nhận', 'Lực mua vừa phải', 'Xanh vừa'],
  ['positive', 'flat', 'medium', 'wait', 'Chờ, để ý kháng cự', 'Mua bắt đầu bị cản', 'Xanh vừa'],
  ['positive', 'down', 'medium', 'wait', 'Nghiêng yếu, chờ xác nhận', 'Người mua bắt đầu kẹt', 'Xanh vừa'],
  ['negative', 'down', 'medium', 'down', 'Nghiêng giảm, chờ xác nhận', 'Lực bán vừa phải', 'Đỏ vừa'],
  ['negative', 'flat', 'medium', 'wait', 'Chờ, để ý hỗ trợ', 'Bán bắt đầu bị cản', 'Đỏ vừa'],
  ['negative', 'up', 'medium', 'wait', 'Nghiêng mạnh, chờ xác nhận', 'Người bán bắt đầu kẹt', 'Đỏ vừa'],
  ['zero', 'up', 'medium', 'wait', 'Tăng nhẹ, chờ thêm', 'Phe mua nhỉnh hơn', 'Xanh + đỏ'],
  ['zero', 'flat', 'medium', 'wait', 'Đứng ngoài', 'Cân bằng, chưa ai thắng', 'Không'],
  ['zero', 'down', 'medium', 'wait', 'Giảm nhẹ, chờ thêm', 'Phe bán nhỉnh hơn', 'Xanh + đỏ'],
];

export const SIGNAL_CASES: SignalCase[] = SIGNAL_ROWS.map(
  ([delta, price, volume, lean, verdict, detail, bubble], i) => ({
    id: i < 18 ? i + 1 : i + 14,
    delta,
    price,
    volume,
    lean,
    verdict,
    detail,
    tags: [DELTA_LABEL[delta], PRICE_LABEL[price], VOLUME_LABEL[volume], `Bubble: ${bubble}`],
  }),
);

export const POSITION_CASES: Case[] = [
  { id: 19, lean: 'up', verdict: 'Đáng tin nhất cho tăng', detail: 'Case 1 ngay khi thoát vùng' },
  { id: 20, lean: 'wait', verdict: 'Cẩn thận mua đuổi', detail: 'Case 1 sau nhịp tăng dài' },
  { id: 21, lean: 'down', verdict: 'Đáng tin nhất cho giảm', detail: 'Case 7 ngay khi thủng vùng' },
  { id: 22, lean: 'wait', verdict: 'Cẩn thận bán tháo cuối', detail: 'Case 7 sau nhịp giảm dài' },
  { id: 23, lean: 'down', verdict: 'Tín hiệu giảm tốt', detail: 'Case 3 hoặc 5 ở kháng cự' },
  { id: 24, lean: 'up', verdict: 'Tín hiệu tăng tốt', detail: 'Case 9 hoặc 11 ở hỗ trợ' },
  { id: 25, lean: 'wait', verdict: 'Bỏ qua', detail: 'Bất kỳ case nào ở giữa biên độ' },
];

export const BREAKOUT_CASES: Case[] = [
  { id: 26, lean: 'up', verdict: 'Phá thật, chờ hồi', detail: 'Phá đỉnh · Delta dương · Volume mạnh · Đóng trên đỉnh' },
  { id: 27, lean: 'down', verdict: 'Phá giả, dễ giảm', detail: 'Phá đỉnh · Delta dương · Đóng lại dưới đỉnh' },
  { id: 28, lean: 'wait', verdict: 'Nghi ngờ, chờ kiểm tra lại', detail: 'Phá đỉnh · Volume yếu · Đóng trên đỉnh' },
  { id: 29, lean: 'down', verdict: 'Phá thật, chờ hồi', detail: 'Phá đáy · Delta âm · Volume mạnh · Đóng dưới đáy' },
  { id: 30, lean: 'up', verdict: 'Phá giả, dễ tăng', detail: 'Phá đáy · Delta âm · Đóng lại trên đáy' },
  { id: 31, lean: 'wait', verdict: 'Nghi ngờ, chờ kiểm tra lại', detail: 'Phá đáy · Volume yếu · Đóng dưới đáy' },
];

export function findCase(delta: Delta, price: Price, volume: Volume): SignalCase {
  // Đủ 3×3×3 tổ hợp (có test), nên luôn tìm thấy.
  return SIGNAL_CASES.find((c) => c.delta === delta && c.price === price && c.volume === volume)!;
}

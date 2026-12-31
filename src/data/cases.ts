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

type Row = [Delta, Price, Volume, Lean, verdict: string, outlook: string, bubble: string];

// Thứ tự dòng quyết định số case, đừng đảo: 18 dòng đầu là 1–18,
// các dòng sau là 32 trở đi (19–31 dành cho vị trí và phá vỡ).
const SIGNAL_ROWS: Row[] = [
  ['positive', 'up', 'strong', 'up', 'Mua chủ động mạnh, giá lên theo', 'Dễ tăng tiếp', 'Xanh lớn'],
  ['positive', 'up', 'weak', 'wait', 'Mua chủ động ít, giá vẫn lên', 'Tăng nhưng dễ hồi lại', 'Xanh nhỏ / không'],
  ['positive', 'flat', 'strong', 'down', 'Mua chủ động mạnh, giá không lên', 'Dễ giảm nếu ở kháng cự', 'Xanh lớn'],
  ['positive', 'flat', 'weak', 'wait', 'Mua chủ động ít, giá đứng yên', 'Chờ', 'Không'],
  ['positive', 'down', 'strong', 'down', 'Mua chủ động mạnh, giá lại xuống', 'Dễ giảm tiếp', 'Xanh lớn'],
  ['positive', 'down', 'weak', 'wait', 'Mua chủ động ít, giá xuống', 'Hơi yếu, chờ', 'Xanh nhỏ / không'],
  ['negative', 'down', 'strong', 'down', 'Bán chủ động mạnh, giá xuống theo', 'Dễ giảm tiếp', 'Đỏ lớn'],
  ['negative', 'down', 'weak', 'wait', 'Bán chủ động ít, giá vẫn xuống', 'Giảm nhưng dễ hồi lại', 'Đỏ nhỏ / không'],
  ['negative', 'flat', 'strong', 'up', 'Bán chủ động mạnh, giá không xuống', 'Dễ tăng nếu ở hỗ trợ', 'Đỏ lớn'],
  ['negative', 'flat', 'weak', 'wait', 'Bán chủ động ít, giá đứng yên', 'Chờ', 'Không'],
  ['negative', 'up', 'strong', 'up', 'Bán chủ động mạnh, giá lại lên', 'Dễ tăng tiếp', 'Đỏ lớn'],
  ['negative', 'up', 'weak', 'wait', 'Bán chủ động ít, giá lên', 'Hơi mạnh, chờ', 'Đỏ nhỏ / không'],
  ['zero', 'up', 'strong', 'up', 'Hai bên giằng co, giá lên', 'Nghiêng tăng', 'Xanh + đỏ'],
  ['zero', 'up', 'weak', 'wait', 'Giá lên, hai bên đều giao dịch ít', 'Dễ hồi lại', 'Không'],
  ['zero', 'flat', 'strong', 'wait', 'Hai bên đánh mạnh, giá đứng yên', 'Sắp chạy, chưa rõ hướng', 'Xanh + đỏ'],
  ['zero', 'flat', 'weak', 'wait', 'Hai bên đều ít, giá đứng yên', 'Đứng ngoài', 'Không'],
  ['zero', 'down', 'strong', 'down', 'Hai bên giằng co, giá xuống', 'Nghiêng giảm', 'Xanh + đỏ'],
  ['zero', 'down', 'weak', 'wait', 'Giá xuống, hai bên đều giao dịch ít', 'Dễ hồi lại', 'Không'],
  // Volume trung bình: case 32–40.
  ['positive', 'up', 'medium', 'up', 'Mua chủ động vừa, giá lên theo', 'Nghiêng tăng, chờ xác nhận', 'Xanh vừa'],
  ['positive', 'flat', 'medium', 'wait', 'Mua chủ động vừa, giá không lên', 'Chờ, để ý kháng cự', 'Xanh vừa'],
  ['positive', 'down', 'medium', 'wait', 'Mua chủ động vừa, giá lại xuống', 'Nghiêng yếu, chờ xác nhận', 'Xanh vừa'],
  ['negative', 'down', 'medium', 'down', 'Bán chủ động vừa, giá xuống theo', 'Nghiêng giảm, chờ xác nhận', 'Đỏ vừa'],
  ['negative', 'flat', 'medium', 'wait', 'Bán chủ động vừa, giá không xuống', 'Chờ, để ý hỗ trợ', 'Đỏ vừa'],
  ['negative', 'up', 'medium', 'wait', 'Bán chủ động vừa, giá lại lên', 'Nghiêng mạnh, chờ xác nhận', 'Đỏ vừa'],
  ['zero', 'up', 'medium', 'wait', 'Hai bên ngang nhau, giá nhích lên', 'Tăng nhẹ, chờ thêm', 'Xanh + đỏ'],
  ['zero', 'flat', 'medium', 'wait', 'Hai bên ngang nhau, giá đứng yên', 'Đứng ngoài, chưa ai thắng', 'Không'],
  ['zero', 'down', 'medium', 'wait', 'Hai bên ngang nhau, giá nhích xuống', 'Giảm nhẹ, chờ thêm', 'Xanh + đỏ'],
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

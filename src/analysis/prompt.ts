import type { AssetId } from '../../shared/schema';
import { SIGNAL_CASES } from '../data/cases';
import { ASSETS } from './assets';
import { PINE_SCRIPT } from './pine';
import { HISTORY_DAYS, levelsOf, shiftDay, type Level, type Setup } from './setup';

const COMMON = `Quy tắc:
- Viết cực ngắn, không giải thích dài dòng.
- Không khuyên mua/bán, không đặt lệnh. Tôi tự quyết định.
- Gửi xong chỉ trả lời một câu: "Đã gửi về app."`;

/** Bài học người dùng đã duyệt, nhắc lại để Claude để ý. */
const lessonBlock = (lessons: string[]) =>
  lessons.length ? `\nBài học tôi đã rút ra (giả thuyết để để ý, không phải luật):\n${lessons.map((l) => `- ${l}`).join('\n')}\n` : '';

export function tradesPrompt(today: string): string {
  return `Ghi lệnh vào nhật ký. Tôi gửi kèm fill (ảnh hoặc chữ) ngay trong tin nhắn này. Hôm nay là ${today}.

Bước 1: gộp các fill của cùng một vị thế thành một lệnh: giá vào/thoát trung bình theo khối lượng, cộng khối lượng và phí. Giờ đổi sang giờ Việt Nam, lấy giờ fill vào đầu tiên.
Bước 2: gọi save_trades của connector Orderflow. KHÔNG gọi TradingView.

Quy tắc:
- Không tự đoán cắt lỗ, chốt lời, số case hay lý do: không thấy thì bỏ trống.
- Nếu không rõ hướng, ngày giờ, giá vào hoặc múi giờ thì hỏi lại trước khi ghi.
- Chỉ ghi được BTC và Vàng (GOLD). Tài sản khác thì báo tôi.
- Trả lời cực ngắn: đã ghi lệnh nào, còn thiếu gì. Tôi trả lời bổ sung thì gọi save_trades lại với cùng ngày giờ.

Cắt lỗ / lý do (nếu muốn ghi): `;
}

export function reviewPrompt(from: string, to: string): string {
  return `Tổng kết giao dịch từ ${from} đến ${to}.

Bước 1: gọi get_history (from "${from}", to "${to}") của connector Orderflow. KHÔNG gọi TradingView.
Bước 2: so lệnh trade với bảng setup và kết quả đọc nến cùng ngày: điều gì lặp lại, lệnh nào đi ngược dữ liệu.
Bước 3: gọi save_review (from "${from}", to "${to}"), tối đa 5 bài học ngắn. Ít lệnh thì nói rõ là chưa đủ để kết luận, đừng ép ra bài học.

Quy tắc: viết cực ngắn, không khuyên mua/bán. Gửi xong chỉ trả lời một câu: "Đã gửi về app."`;
}

export function preparePrompt(): string {
  return `Chuẩn bị dữ liệu dự đoán BTC cho tôi: gọi prepare_setup của connector Orderflow. KHÔNG gọi TradingView.
Nếu công cụ báo CHƯA XONG thì gọi lại cho đến khi xong. Không tự tính hay thêm số nào.
Gửi xong chỉ trả lời một câu: "Đã gửi về app."`;
}

export function backtestPrompt(date: string, done: number): string {
  return `Backtest BTC: gọi backtest_day (date "${date}", done ${done}) của connector Orderflow. KHÔNG gọi TradingView.
Nếu công cụ báo CHƯA XONG thì gọi lại cho đến khi xong.
Sau đó phân tích cực ngắn: một dòng dự đoán cả ngày, rồi phiên đang đoán, dựa trên hôm trước và các phiên đã qua (done 4 thì tóm tắt cả ngày). Không tra giá hay tin của ngày này, không đoán diễn biến từ trí nhớ; chỉ dùng số công cụ trả về, không khuyên mua/bán.`;
}

export function setupPrompt(asset: AssetId, setup: Setup, price?: number, lessons: string[] = []): string {
  const levels = levelsOf(setup).map((l) => `- ${l.label}: ${l.price}`).join('\n');
  return `Lập bảng setup ngày ${setup.day} cho ${asset} (${ASSETS[asset].symbol}).

Mức của tôi (VAH/VAL/POC là của hôm trước, lấy từ Session Volume Profile):
${levels || '- (chưa có)'}
${price === undefined ? '' : `Giá hiện tại: ${price}\n`}Ghi chú: ${setup.notes.trim() || '(không có)'}
${lessonBlock(lessons)}
KHÔNG gọi TradingView.
Bước 1: gọi get_history của connector Orderflow (from "${shiftDay(setup.day, -HISTORY_DAYS)}", to "${shiftDay(setup.day, -1)}") để xem setup, kết quả đọc nến và lệnh của các ngày trước. Mỗi ngày chỉ lấy bảng setup mới nhất.
Bước 2: đối chiếu mức hôm nay với các ngày đó: mức nào lặp lại, giá và delta đã phản ứng ra sao, lệnh nào đúng/sai quanh vùng đó. Chỉ nói điều có trong dữ liệu; chưa có lịch sử thì bỏ trống recap, đừng suy đoán.
Bước 3: gọi save_setup (asset "${asset}", day "${setup.day}"): mỗi mức của tôi một dòng, giữ nguyên giá và tên. Không thêm mức mới. Mức nghi sai hoặc thông tin còn thiếu ghi vào missing, điều rút ra từ các ngày trước ghi vào recap.

${COMMON}`;
}

export function readPrompt(asset: AssetId, day: string, rows: Level[], near: Level, price?: number, lessons: string[] = []): string {
  const legend = SIGNAL_CASES.map((c) => `${c.id}=${c.verdict} (${c.detail})`).join('; ');
  return `Đọc nến 5p cho ${asset} (${ASSETS[asset].symbol}).

${price === undefined ? '' : `Giá app đang thấy: ${price}. `}Vùng gần nhất: ${near.label} ${near.price}.
Các mức hôm nay: ${rows.map((l) => `${l.label} ${l.price}`).join('; ')}

Bước 1: gọi mcp-tv-run-pine-indicator với symbol "${ASSETS[asset].symbol}", timeframe "5m", return_bars 7, code là script bên dưới.
Bước 2: bỏ nến cuối nếu chưa đóng, lấy 6 nến đã đóng gần nhất.
Bước 3: nếu giá đóng mới nhất gần một mức khác hơn thì xét mức đó. Gọi save_read (asset "${asset}", day "${day}", level = giá của mức đang xét) với đúng số liệu từ script.

Ý nghĩa số case: ${legend}
${lessonBlock(lessons)}
- TradingView MCP của tôi chỉ có 10 lượt/ngày: gọi đúng MỘT lần, không tìm mã, không gọi thêm công cụ TradingView nào. Nếu lỗi thì báo tôi, đừng tự thử lại.
${COMMON}

Script:
\`\`\`
${PINE_SCRIPT}\`\`\``;
}

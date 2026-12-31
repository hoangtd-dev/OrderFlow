import type { AssetId } from '../../shared/schema';
import { SIGNAL_CASES } from '../data/cases';
import { ASSETS } from './assets';
import { PINE_SCRIPT } from './pine';
import { levelsOf, type Setup } from './setup';

const COMMON = `Quy tắc:
- TradingView MCP của tôi chỉ có 10 lượt/ngày: gọi đúng MỘT lần công cụ nêu dưới đây, không tìm mã, không gọi thêm công cụ TradingView nào. Nếu lỗi thì báo tôi, đừng tự thử lại.
- Viết cực ngắn, không giải thích dài dòng.
- Không khuyên mua/bán, không đặt lệnh. Tôi tự quyết định.
- Gửi xong chỉ trả lời một câu: "Đã gửi về app."`;

/** Bài học người dùng đã duyệt, nhắc lại để Claude để ý. */
const lessonBlock = (lessons: string[]) =>
  lessons.length ? `\nBài học tôi đã rút ra (giả thuyết để để ý, không phải luật):\n${lessons.map((l) => `- ${l}`).join('\n')}\n` : '';

export function reviewPrompt(from: string, to: string): string {
  return `Tổng kết giao dịch từ ${from} đến ${to}.

Bước 1: gọi get_history (from "${from}", to "${to}") của connector Orderflow. KHÔNG gọi TradingView.
Bước 2: so lệnh trade với bảng setup và kết quả đọc nến cùng ngày: điều gì lặp lại, lệnh nào đi ngược dữ liệu.
Bước 3: gọi save_review (from "${from}", to "${to}"), tối đa 5 bài học ngắn. Ít lệnh thì nói rõ là chưa đủ để kết luận, đừng ép ra bài học.

Quy tắc: viết cực ngắn, không khuyên mua/bán. Gửi xong chỉ trả lời một câu: "Đã gửi về app."`;
}

export function setupPrompt(asset: AssetId, setup: Setup, lessons: string[] = []): string {
  const levels = levelsOf(setup).map((l) => `- ${l.label}: ${l.price}`).join('\n');
  return `Lập bảng setup ngày ${setup.day} cho ${asset} (${ASSETS[asset].symbol}).

Mức của tôi (VAH/VAL/POC là của hôm trước, lấy từ Session Volume Profile):
${levels || '- (chưa có)'}
Ghi chú: ${setup.notes.trim() || '(không có)'}
${lessonBlock(lessons)}
Bước 1: gọi mcp-tv-get-ohlcv với symbol "${ASSETS[asset].symbol}", interval "1D", count 10.
Bước 2: đối chiếu các mức với dữ liệu (đỉnh/đáy/đóng hôm trước, mở cửa hôm nay, giá hiện tại). Nếu thấy thiếu mức quan trọng thì thêm vào bảng, ghi rõ trong label (vd "Đỉnh hôm trước").
Bảng phải có TẤT CẢ mức của tôi.
Bước 3: gọi save_setup (asset "${asset}", day "${setup.day}"). Mức nghi sai hoặc thông tin còn thiếu ghi vào missing.

${COMMON}`;
}

export function readPrompt(asset: AssetId, day: string, level: number, label: string, lessons: string[] = []): string {
  const legend = SIGNAL_CASES.map((c) => `${c.id}=${c.verdict}`).join('; ');
  return `${asset} (${ASSETS[asset].symbol}) đang ở vùng ${label} ${level}. Đọc nến 5p.

Bước 1: gọi mcp-tv-run-pine-indicator với symbol "${ASSETS[asset].symbol}", timeframe "5m", return_bars 7, code là script bên dưới.
Bước 2: bỏ nến cuối nếu chưa đóng, lấy 6 nến đã đóng gần nhất.
Bước 3: gọi save_read (asset "${asset}", day "${day}", level ${level}) với đúng số liệu từ script.

Ý nghĩa số case: ${legend}
${lessonBlock(lessons)}
${COMMON}

Script:
\`\`\`
${PINE_SCRIPT}\`\`\``;
}

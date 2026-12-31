# Sổ tay orderflow

PWA tra cứu orderflow cho điện thoại. Preact + TypeScript + Vite.

    npm install
    npm run dev      # mở địa chỉ "Network" bằng điện thoại cùng Wi-Fi
    npm test
    npm run build    # ra thư mục dist/

- Sửa nội dung case: `src/data/cases.ts`
- Cài lên điện thoại và chạy offline cần deploy `dist/` lên host HTTPS.

## Tab Phân tích

App tạo lời nhắc → bạn dán vào Claude → Claude gọi TradingView MCP → gửi kết quả ngắn về app qua MCP server của app (`server/mcp.ts`).

### Cài đặt một lần
1. `npx vercel login` rồi `npx vercel`.
2. Vercel → Storage → Upstash Redis (gói Free), kết nối với dự án. Cần `KV_REST_API_URL` + `KV_REST_API_TOKEN` (hoặc cặp `UPSTASH_REDIS_REST_*`).
3. `npx vercel --prod`, mở tên miền chính trên điện thoại, thêm vào màn hình chính.
4. Trên claude.ai: Settings → Connectors → Add custom connector, địa chỉ `https://TEN-MIEN/api/mcp/MA`. `MA` là giá trị `orderflow:code` (bỏ dấu ngoặc kép) trong localStorage của app.
5. Kiểm tra connector TradingView đang bật trong chat.

### Lịch sử (Neon Postgres)
Vercel → Storage → Neon (gói Free), kết nối với dự án (cần biến `DATABASE_URL`), rồi redeploy. Bảng tự tạo ở lần dùng đầu. Sau đó tắt/bật lại connector trên claude.ai để thấy công cụ `get_history`, `save_trades`, `save_review`.

- Redis: hộp thư chuyển kết quả từ Claude về app, mỗi tài sản một bản, giữ 7 ngày.
- Neon: lịch sử phân tích, lệnh trade, tổng kết và bài học, không tự xoá.

Địa chỉ connector chứa mã bí mật, ai có nó đọc được cả lịch sử trade. Đừng chia sẻ.

Chỉ "Đọc nến" gọi TradingView; lập setup thì không. TradingView Essential: tài liệu MCP ghi 10 lượt/ngày. Script Pine trên biểu đồ không tốn lượt (script nằm trong `src/analysis/pine.ts`, cũng có trong lời nhắc đọc nến).

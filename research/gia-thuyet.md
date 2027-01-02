# Giả thuyết và tiêu chí, ghi trước khi chạy

Ghi ngày 02/01/2027. Sau khi có kết quả, không sửa các mục đạt/trượt.

## Điều đã biết trước (nên đọc kết quả với mức dè dặt tương ứng)
- Mọi giai đoạn, kể cả 2023–2026, đã được xem khi làm KET-QUA.md. Không có holdout sạch. Holdout sạch chỉ là dữ liệu sau 02/01/2027.
- Mục 1 và mục 3 của KET-QUA.md đã cho thấy dạng chart, độ rộng và volume lúc chạm POC có liên quan tới kết quả.

## Bước 1: phiên êm hay động
**Giả thuyết:** thêm độ rộng (số liên tục), thứ và cuối tuần vào dạng chart và phiên thì dự báo "phiên êm" tốt hơn bảng tỷ lệ theo dạng chart × phiên.

**Đối tượng:** mọi phiên có trạng thái, và 4 phiên liền trước cũng vậy (đúng như playbook.ts). Kết quả y = 1 nếu phiên êm (|đóng − mở| < 0,5 bình thường và biên độ < 1,3 bình thường), còn lại 0.

**Đặc trưng, chỉ dùng dữ liệu trước giờ mở phiên:** dạng chart (4), tên phiên (4), log của độ rộng trung bình 4 phiên trước, thứ của ngày giao dịch, cờ cuối tuần.

**Mô hình (chỉ một, không thử biến thể):** logistic regression, biến giả cho 16 tổ hợp dạng chart × phiên, cộng log độ rộng, thứ, cuối tuần. Phạt L2 = 1 trên mọi hệ số trừ hằng số.

**Mốc:** tỷ lệ êm của ô dạng chart × phiên, tính trên cùng tập huấn luyện.

**Walk-forward:** kiểm tra từng năm 2019–2026. Huấn luyện bằng mọi phiên trước 01/01 của năm đó.

**Đạt:** Brier của mô hình thấp hơn mốc ở **ít nhất 5 trong 8 năm**. Không đạt thì ghi "không cải thiện".
**Báo thêm, không phải tiêu chí:** chênh lệch Brier gộp và AUC kèm khoảng tin cậy 95% (bootstrap theo tuần), calibration, từng năm.

## Bước 2: hồi về POC trong imbalance (chạy sau khi Bước 1 được xem)
**Giả thuyết:** chạm POC của nhịp với volume dưới 0,8 lần, delta ngược nhịp hồi, ở phiên Á hoặc New York, thì "đi tiếp theo nhịp" trong 24h nhiều hơn mọi lần chạm POC.

**Thời điểm quyết định:** lúc đóng nến chạm POC. Volume và delta lấy 3 nến kết thúc tại nến đó. Kết quả tính từ nến kế tiếp.

**Các bước:** mọi lần chạm → + volume yếu → + delta ngược → + phiên Á/New York.

**Đạt:** đủ cả ba:
1. còn ít nhất 100 mẫu;
2. khoảng tin cậy 95% của chênh lệch "đi tiếp" so với mọi lần chạm nằm trên 0;
3. chênh lệch dương ở đa số các năm có từ 10 mẫu trở lên.

Dưới 100 mẫu: ghi "chưa đủ để kết luận".

## Bước 3
Giả thuyết sẽ được ghi thêm sau khi bạn duyệt nguồn dữ liệu, trước khi tải.

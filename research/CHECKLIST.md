# Checklist trước mỗi phiên (BTC)

Số lấy từ toàn bộ dữ liệu 2017–2027. Đây là tần suất trong quá khứ để bạn phán đoán, không phải tín hiệu vào lệnh.

## Ngưỡng % hiện tại (tính tại 02/01/2027, sẽ đổi theo thị trường)
"Bình thường" = biên độ (đỉnh − đáy) trung vị của 20 phiên cùng tên gần nhất (cuối tuần: 16).

| | Á | London | London+NY | New York |
|---|---|---|---|---|
| Giờ Sydney (hè Úc) | 9h–19h | 19h–0h | 0h–4h | 4h–9h |
| Bình thường, ngày thường | 3,4% | 1,9% | 2,9% | 1,8% |
| Bình thường, cuối tuần | 3,0% | 1,5% | 1,6% | 1,6% |

Một ngày bình thường: **4,7%**.

## Bước 1. 24h qua rộng hay hẹp?
- [ ] Với mỗi phiên trong 4 phiên vừa rồi: lấy biên độ chia cho "bình thường" của phiên đó, rồi lấy trung bình 4 số.

| Trung bình | Phiên tới êm khoảng | Nghĩ tới |
|---|---|---|
| dưới 0,8 | 70% | phiên yên |
| 0,8–1,1 | 65% | nghiêng về yên |
| 1,1–1,5 | 55% | gần như 50/50 |
| 1,5–2,2 | 40% | nghiêng về động |
| trên 2,2 | 10–15% | gần chắc là động |

"Êm" = đóng cách mở chưa tới nửa bình thường, và biên độ dưới 1,3 lần.

## Bước 2. Balance hay imbalance?
- [ ] Giá đi bao xa trong 24h qua (mở của phiên thứ 4 trước → đóng phiên vừa rồi)?
  - Dưới **2,3%** → **BALANCE**, sang Bước 3A. VP dùng: **ngày hôm trước**.
  - Từ 2,3% → **IMBALANCE** (từ 4,7% là mạnh), sang Bước 3B. VP dùng: **chính nhịp đó**, từ đáy/đỉnh trong 24h tới giờ.
- [ ] Ghi VAH, POC, VAL.

Lưu ý: balance nhưng 4 phiên trước rộng (từ 1,1) thì vẫn hay giật, chỉ êm khoảng 47%.

## Bước 3A. BALANCE
- [ ] Giá đang mở trong hay ngoài vùng giá trị?

**Mở trong vùng** → tỷ lệ kết quả của phiên đó:

| Phiên | Trong range | Quét giả | Phá rồi quay lại | Phá thật |
|---|---|---|---|---|
| Á | 17% | 19% | 17% | **47%** |
| London | **45%** | 22% | 7% | 26% |
| London+NY | 38% | **27%** | 6% | 28% |
| New York | **45%** | 22% | 6% | 26% |

**Mở ngoài vùng** → London, London+NY, New York: **quay vào vùng chỉ 25–30%**. Á: quay vào 40%.

- [ ] Khi giá ra khỏi mép: chờ xem nó có giữ bên ngoài đủ 1h không. **Đừng dựa vào delta/volume để đoán thật hay giả**, vì không phân biệt được.

## Bước 3B. IMBALANCE
Nhịp tăng: mép gần = VAH. Nhịp giảm: mép gần = VAL.

- [ ] Giá đang ở đâu?

| Giá đang ở | Tạo đỉnh/đáy mới trong phiên | Về POC trong phiên |
|---|---|---|
| Ngoài mép gần | Á 63%, London 53%, LN+NY 65%, NY 65% | 13–18% |
| Giữa mép gần và POC | Á 47%, London 31%, LN+NY 41%, NY 44% | 59–68% |
| Đã qua POC | Á 34%, London 16%, LN+NY 27%, NY 18% | — |

- [ ] London thường là phiên nghỉ của nhịp. Đợi London+NY mới biết nhịp còn sống không.
- [ ] **Chạm POC của nhịp?** Xem volume 15 phút lúc chạm (đã đóng) so với cùng giờ các ngày trước. Xét 24h sau:

| Volume | Đi tiếp theo nhịp | Xoá hết nhịp |
|---|---|---|
| Yếu (dưới 0,8 lần) | 56% | 13% |
| Mạnh (từ 1,5 lần) | 43% | 22% |

Dùng được ở Á và New York, không dùng ở London. *Chưa qua phép kiểm chặt (Bước 2 của nghiên cứu).*

## Bước 4. Vừa có cú sập mạnh? (đóng thấp hơn mở ít nhất một "bình thường")
- [ ] Phiên kế biến động rộng hơn thường lệ khoảng 25–50%.
- [ ] Đừng đoán hướng: sập tiếp 41%, đảo lên 49%, không có phiên mạnh 11% (trong 24h).
- [ ] Đi ngang thường bắt đầu sau khoảng 4h và kéo dài khoảng 10h. Hai cú sập liền: chờ khoảng 15h.
- [ ] Nhịp hồi 1–2% thường chỉ kéo dài vài giờ. Đáy bị thủng trong 24h ở khoảng 70% số lần.

## Bước 5. Hướng và vào lệnh: phần bạn phán đoán
Dữ liệu **không** cho biết phiên tới lên hay xuống.
- [ ] Xu hướng theo HH/HL trên 1h và 4h là gì?
- [ ] Chỉ đi thuận xu hướng, không bắt đỉnh đáy (quy tắc của bạn).
- [ ] Điểm vô hiệu (cắt lỗ) đặt ở đâu? Có đủ rộng so với biên độ bình thường của phiên không?
- [ ] Phiên dự kiến êm thì mục tiêu gần. Phiên dự kiến động thì cắt lỗ phải rộng hơn hoặc khối lượng nhỏ hơn.

## Đừng dựa vào
- VAH/POC/VAL như một bức tường: giá không phản ứng với nó tốt hơn một vạch bất kỳ.
- "Quy tắc 80%": chỉ đúng khoảng 45%.
- Delta lúc phá mép để biết thật hay giả.
- Bất kỳ tỷ lệ nào quanh 50% để chọn hướng.

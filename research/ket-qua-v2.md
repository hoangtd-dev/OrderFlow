# Kết quả nghiên cứu tiếp

Tiêu chí ghi trước khi chạy ở [gia-thuyet.md](gia-thuyet.md). Giai đoạn 2023–2026 đã được xem từ trước nên **không phải holdout sạch**.

## Bước 1: dự báo phiên êm hay động — ĐẠT

**Kết luận:** mô hình dự báo tốt hơn bảng "dạng chart × phiên" ở cả 8 năm kiểm tra (tiêu chí là 5). Mức cải thiện **nhỏ nhưng ổn định**, và gần như toàn bộ đến từ **độ rộng 4 phiên gần nhất**. Thứ và cuối tuần không thêm gì đáng kể.

| Gộp 2019–2026 (11.576 phiên) | Mốc | Mô hình | Chênh [khoảng tin cậy 95%] |
|---|---|---|---|
| Brier (càng thấp càng tốt) | 0,2366 | 0,2238 | −0,0128 [−0,0154; −0,0099] |
| AUC (0,5 là đoán mò) | 0,622 | 0,666 | +0,044 [+0,035; +0,053] |

AUC 0,67 nghĩa là còn rất xa mức "biết trước": lấy ngẫu nhiên một phiên êm và một phiên động, mô hình xếp đúng thứ tự khoảng 2 trong 3 lần.

### Từng năm
| Năm | Số phiên | Tỷ lệ êm | Brier mốc | Brier mô hình | Chênh [95%] |
|---|---|---|---|---|---|
| 2019 | 1427 | 59% | 0,2248 | 0,2138 | −0,0110 [−0,0202; −0,0031] |
| 2020 | 1421 | 52% | 0,2362 | 0,2219 | −0,0143 [−0,0238; −0,0055] |
| 2021 | 1429 | 54% | 0,2421 | 0,2308 | −0,0113 [−0,0179; −0,0054] |
| 2022 | 1460 | 61% | 0,2279 | 0,2148 | −0,0131 [−0,0188; −0,0076] |
| 2023 | 1455 | 55% | 0,2342 | 0,2258 | −0,0084 [−0,0164; −0,0018] |
| 2024 | 1464 | 54% | 0,2433 | 0,2305 | −0,0128 [−0,0201; −0,0060] |
| 2025 | 1460 | 53% | 0,2395 | 0,2263 | −0,0132 [−0,0199; −0,0071] |
| 2026 | 1460 | 50% | 0,2445 | 0,2266 | −0,0179 [−0,0258; −0,0103] |

### Calibration: mô hình nói X% thì thực tế là bao nhiêu
![Calibration](calibration.svg)

| Mô hình nói êm | Số phiên | Thực tế êm [95%] |
|---|---|---|
| 0–10% | 97 | 0% [0–4] |
| 10–20% | 276 | 9% [6–13] |
| 20–30% | 567 | 20% [17–23] |
| 30–40% | 898 | 37% [34–40] |
| 40–50% | 1471 | 46% [44–49] |
| 50–60% | 2791 | 56% [54–58] |
| 60–70% | 3114 | 63% [61–64] |
| 70–80% | 1875 | 70% [68–72] |
| 80–90% | 470 | 77% [73–80] |
| 90–100% | 17 | 71% [47–87] |

- Vùng 30–60% khớp rất tốt.
- Ở hai đầu, mô hình **nói quá một chút**: nói 74% thì thực tế 70%, nói 83% thì thực tế 77%; nói 16% thì thực tế 9%.

### Điểm khác bảng cũ
Mô hình tách được phiên rất động mà bảng cũ không tách được: khoảng 370 phiên mô hình nói dưới 20% êm, thực tế đúng là dưới 10–13%. Mốc không bao giờ nói dưới 29%.

### Phần thăm dò (làm sau khi thấy kết quả, không tính vào tiêu chí)
| So với mốc | Chênh Brier [95%] | Số năm tốt hơn |
|---|---|---|
| Thêm chỉ độ rộng | −0,0128 [−0,0155; −0,0100] | 8/8 |
| Thêm chỉ thứ và cuối tuần | −0,0002 [−0,0007; +0,0003] | 5/8 |

Nghĩa là nếu dùng trên app, chỉ cần dạng chart, phiên và độ rộng 4 phiên.

## Kiểm tra không nhìn trước
`tests/lookahead.test.ts`: đổi mọi giá từ giờ mở phiên trở đi thì đặc trưng của phiên đó không đổi; bỏ dữ liệu năm sau thì dự báo năm trước không đổi. Cả hai đều qua.

## Bước 2 và 3
Chưa chạy. Tiêu chí Bước 2 đã ghi sẵn trong gia-thuyet.md.

## Tính lại
`npx tsx research/step1.ts` (khoảng 1 phút, phần lớn là bootstrap).

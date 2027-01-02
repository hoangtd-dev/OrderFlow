# BTC: đọc chart theo balance và imbalance

Toàn bộ nến 5 phút BTCUSDT Binance spot trong Neon: 984.703 nến, 17/08/2017 – 02/01/2027, chia thành hơn 13.000 phiên.
Mỗi ô là tỷ lệ của **toàn bộ dữ liệu**, trong ngoặc là riêng 2023–2026. Hai số gần nhau nghĩa là quy luật bền.
Đây là tần suất trong quá khứ, không phải tín hiệu mua bán.

## Đọc theo thứ tự này trước mỗi phiên
1. **24h qua là balance hay imbalance?** (mục 1) → biết phiên tới dễ êm hay dễ mạnh.
2. **Giá đang mở ở đâu so với VP?** (mục 2 nếu balance, mục 3 nếu imbalance) → biết phiên này thường làm gì.
3. **Khi giá tới mức, volume mạnh hay yếu?** Có ích khi chạm POC của nhịp imbalance, không có ích ở VAH/VAL của balance.
4. **Phiên vừa đóng thế nào?** → biết phiên kế thường ra sao.

Điều dữ liệu **không** cho biết: phiên tới lên hay xuống. Ở cả hai dạng chart, mạnh cùng chiều và mạnh ngược chiều luôn gần bằng nhau.

## Từ dùng trong file
| Từ | Nghĩa |
|---|---|
| Bình thường | Trung vị biên độ 20 phiên (hoặc 20 ngày) cùng loại trước đó |
| Phiên mạnh | Đóng cách mở từ nửa biên độ bình thường của phiên |
| Phiên êm | Không mạnh, và biên độ dưới 1,3 lần bình thường |
| Balance | 24h qua giá đi chưa tới nửa biên độ ngày. VP = ngày hôm trước |
| Imbalance | 24h qua giá đi từ nửa biên độ ngày. VP = chính nhịp đó, từ đáy/đỉnh của 24h tới lúc mở phiên |
| Mép gần / mép xa | Nhịp tăng: VAH / VAL. Nhịp giảm: VAL / VAH |

Giờ Sydney hiện tại: Á 9h–19h, London 19h–0h, London+NY 0h–4h, New York 4h–9h. Mùa đông Úc: 7h–17h, 17h–22h, 22h–2h, 2h–7h.

## 1. Chart đang ở dạng nào
| Dạng lúc mở phiên | Hay gặp | Á êm | London êm | London+NY êm | New York êm |
|---|---|---|---|---|---|
| **Balance hẹp** | 41% | 66% (65%) | 65% (64%) | 66% (61%) | **70%** (66%) |
| **Balance rộng** | 20% | 49% (46%) | 47% (45%) | 46% (46%) | 48% (47%) |
| **Imbalance vừa** | 24% | 59% (56%) | 53% (53%) | 52% (50%) | 54% (52%) |
| **Imbalance mạnh** | 15% | **36%** (36%) | **36%** (35%) | **35%** (33%) | **34%** (37%) |

Balance hẹp / rộng: 4 phiên vừa rồi trung bình dưới / từ 1,1 lần bình thường. Imbalance vừa / mạnh: giá đi 0,5–1 lần / từ 1 lần biên độ ngày.

- **Balance hẹp thì chờ phiên êm, imbalance mạnh thì chờ phiên động**, phiên nào cũng vậy.
- **Balance rộng dễ gây nhầm:** giá không đi đâu nhưng vẫn giật mạnh, chỉ êm khoảng 47%.
- **Nhìn riêng độ rộng còn rõ hơn:** nếu 4 phiên vừa rồi trung bình trên 2,2 lần bình thường, phiên tới chỉ êm 9–16% (15–19%).
- **Imbalance không tự kéo dài:** 24h sau một imbalance mạnh, 53% là balance, 23% đi tiếp cùng chiều, 24% ngược chiều. Mức chung mọi lúc là 61%, 20%, 20%.

## 2. Balance
### Từng phiên làm gì với VAH/VAL hôm trước
Tính các phiên mở trong vùng giá trị. Kết quả chốt lúc phiên đóng.

| Phiên | Trong range | Quét giả | Phá rồi quay lại | Phá thật | Số lần |
|---|---|---|---|---|---|
| Á | 17% (22%) | 19% (15%) | 17% (18%) | **47%** (45%) | 1346 (568) |
| London | **45%** (54%) | 22% (17%) | 7% (6%) | 26% (23%) | 1126 (516) |
| London+NY | 38% (36%) | **27%** (26%) | 6% (5%) | 28% (33%) | 1145 (516) |
| New York | **45%** (41%) | 22% (22%) | 6% (7%) | 26% (30%) | 1001 (431) |

Quét giả = ra ngoài nhưng chưa giữ đủ 1h. Phá thật = giữ từ 1h và đóng phiên ở ngoài.

- **Á là phiên hay phá vùng hôm trước nhất**, một phần vì dài 10 tiếng. Trong lúc đó giá cũng chạm POC khoảng 80% số lần.
- **London hay ở yên trong range nhất**, những năm gần đây còn rõ hơn.
- **London+NY hay quét giả nhất.**
- **Tính cả ngày thì range hầu như không giữ được:** sau một ngày êm, chỉ 3% (5%) số ngày ở trọn trong vùng, 70% (69%) đóng cửa ngoài vùng. Hôm trước càng hẹp, càng dễ phá (77%).

### Phiên mở ngoài vùng giá trị
| Phiên | Ở ngoài, không về mép | Về mép rồi bật ra | Quay vào vùng | Số lần |
|---|---|---|---|---|
| Á | 22% (24%) | 38% (34%) | **40%** (42%) | 699 (313) |
| London | 44% (47%) | 27% (24%) | 30% (29%) | 878 (372) |
| London+NY | 42% (39%) | 31% (32%) | 27% (29%) | 896 (390) |
| New York | **49%** (48%) | 27% (26%) | 25% (26%) | 999 (449) |

Nối với bảng trên: Á hay phá ra, rồi London và New York phần nhiều **giữ nguyên bên ngoài** chứ không kéo về.

### Delta và volume lúc ra khỏi mép
Không phân biệt được quét giả với phá thật: 4h sau, phá thật 51% với volume yếu, 53% với volume mạnh, 52% khi delta theo chiều phá.

### Phiên vừa xong thì phiên kế ra sao
| Vừa xong | Phiên kế êm | Mạnh theo chiều phá | Mạnh ngược lại | Số lần |
|---|---|---|---|---|
| Trong range | 63% (61%) | mạnh cả hai chiều 32% (34%) | | 1626 (768) |
| Quét giả | 57% (55%) | 19% (19%) | 17% (18%) | 1043 (400) |
| Phá rồi quay lại | 65% (61%) | 16% (20%) | 16% (16%) | 437 (188) |
| Phá thật | 55% (52%) | 20% (20%) | 19% (21%) | 1503 (675) |

**Phá thật không có nghĩa là phiên kế chạy tiếp**, và quét giả cũng không báo trước đảo chiều. Cái thay đổi chỉ là phiên kế bớt êm.

## 3. Imbalance
### Từng phiên làm gì, tuỳ giá đang mở ở đâu so với VP của nhịp
| Phiên | Giá mở ở | Tạo đỉnh/đáy mới | Chạm mép gần | Chạm POC | Mất cả vùng giá trị | Số lần |
|---|---|---|---|---|---|---|
| Á | Ngoài mép gần | 63% (62%) | 65% (63%) | 18% (14%) | 3% (1%) | 546 (252) |
| | Giữa mép gần và POC | 47% (43%) | – | 59% (55%) | 10% (10%) | 461 (204) |
| | Đã qua POC | 34% (31%) | – | – | 19% (19%) | 277 (124) |
| London | Ngoài mép gần | 53% (51%) | 56% (56%) | 16% (14%) | 3% (4%) | 396 (152) |
| | Giữa mép gần và POC | 31% (30%) | – | 64% (61%) | 6% (2%) | 588 (246) |
| | Đã qua POC | **16%** (13%) | – | – | 14% (15%) | 346 (175) |
| London+NY | Ngoài mép gần | **65%** (67%) | 58% (64%) | 18% (23%) | 2% (2%) | 404 (132) |
| | Giữa mép gần và POC | 41% (46%) | – | **68%** (75%) | 12% (14%) | 534 (239) |
| | Đã qua POC | 27% (27%) | – | – | 21% (26%) | 355 (183) |
| New York | Ngoài mép gần | **65%** (68%) | 54% (57%) | 13% (15%) | 1% (0%) | 595 (273) |
| | Giữa mép gần và POC | 44% (50%) | – | 63% (53%) | 7% (6%) | 479 (201) |
| | Đã qua POC | 18% (22%) | – | – | 25% (28%) | 262 (106) |

- **Còn ở ngoài mép gần** (nhịp tăng: trên VAH; nhịp giảm: dưới VAL): Á, London+NY và New York tạo đỉnh/đáy mới khoảng 2/3 số lần, và hiếm khi về tới POC trong cùng phiên (13–18%). Nhịp mạnh đúng là chưa về liền.
- **Đã vào vùng giá trị:** cả bốn phiên về tới POC khoảng 59–68%.
- **London là phiên nghỉ của imbalance:** ít tạo đỉnh/đáy mới nhất ở cả ba vị trí, nhưng cũng ít làm mất cả vùng. Muốn biết nhịp còn sống không thì phải chờ London+NY.
- Các tỷ lệ này cao thấp một phần vì khoảng cách: giá mở càng xa đỉnh/đáy thì càng khó tạo đỉnh/đáy mới.

### Khi giá chạm POC của nhịp: nhìn volume
Xét 24h sau cú chạm. Volume là 15 phút lúc chạm so với cùng khung giờ 20 ngày trước.

| Lúc chạm POC | Đi tiếp theo nhịp | Xoá hết nhịp | Kẹt giữa | Số lần |
|---|---|---|---|---|
| Mọi lần | 49% (50%) | 18% (18%) | 33% (32%) | 1626 (674) |
| **Volume yếu** (dưới 0,8 lần) | **56%** (52%) | **13%** (14%) | 31% (34%) | 477 (213) |
| Volume trung bình | 49% (53%) | 19% (20%) | 32% (27%) | 581 (225) |
| **Volume mạnh** (từ 1,5 lần) | **43%** (44%) | **22%** (21%) | 35% (34%) | 568 (236) |
| Delta theo nhịp hồi | 44% (46%) | 21% (19%) | 35% (35%) | 810 (382) |
| Delta ngược nhịp hồi | 60% (59%) | 11% (14%) | 29% (27%) | 139 (63) |

Theo phiên xảy ra cú chạm, tỷ lệ đi tiếp:

| Phiên | Volume yếu | Volume mạnh | Chênh |
|---|---|---|---|
| Á | 56% (49%) | 37% (34%) | rõ |
| London | 52% (51%) | 52% (58%) | không có |
| London+NY | 55% (53%) | 43% (43%) | vừa |
| New York | 61% (55%) | 39% (40%) | rõ nhất |

- **Hồi về POC bằng volume yếu và delta ngược nhịp hồi** là lúc nhịp chính hay đi tiếp.
- **Hồi bằng volume mạnh ở Á hoặc New York** là lúc cần cẩn thận với nhịp chính.
- **Ở London, volume tại POC không nói lên gì.** Đây lại là phiên hay về POC.
- Đo theo cách chọn nhịp khác (từng phiên mạnh), kết quả cùng hướng: 58% với volume yếu, 36% với volume mạnh.

### Phiên vừa xong thì phiên kế ra sao
| Vừa đóng ở | Phiên kế êm | Mạnh theo nhịp | Mạnh ngược nhịp | Tạo đỉnh/đáy mới | Số lần |
|---|---|---|---|---|---|
| Vượt đỉnh/đáy nhịp | 44% (41%) | 21% (25%) | 23% (24%) | **56%** (56%) | 1036 (464) |
| Còn ngoài vùng giá trị | 48% (47%) | 22% (23%) | 20% (21%) | 41% (40%) | 1114 (456) |
| Trong vùng giá trị | 49% (48%) | 21% (21%) | 21% (22%) | 21% (22%) | 2618 (1158) |
| Mất cả vùng | 52% (51%) | 23% (23%) | 17% (18%) | **3%** (3%) | 461 (208) |

- **Vừa vượt đỉnh/đáy ở London+NY** thì New York tạo đỉnh/đáy mới 65% (67%). Vừa vượt ở Á thì London chỉ 40% (42%).
- **Tạo đỉnh/đáy mới không đồng nghĩa phiên đó đóng mạnh theo nhịp:** mạnh theo và mạnh ngược vẫn ngang nhau.
- **Đã mất cả vùng giá trị** thì phiên kế gần như không lấy lại đỉnh/đáy nhịp.

### Khi imbalance là một cú sập mạnh
Sập mạnh = phiên đóng thấp hơn mở ít nhất một biên độ bình thường (1.009 lần).

| Phiên sập | Phiên kế | Giảm tiếp | Hồi | Gần như không đổi | Biên độ phiên kế (bình thường) |
|---|---|---|---|---|---|
| Á | London | **38%** | 39% | 23% | 2,3% (1,5%) |
| London | London+NY | 34% | 42% | 24% | 2,4% (1,9%) |
| London+NY | New York | 30% | 41% | 29% | 2,4% (1,7%) |
| New York | Á | 28% | **44%** | 28% | 3,2% (2,3%) |

Ở bảng này, ngoặc là mức bình thường. Bình thường: giảm tiếp khoảng 30%, hồi 32%, không đổi 38%.

- **Tính tới phiên mạnh kế tiếp trong 24h:** sập tiếp 41% (42%), gồm khoảng 23% sập ngay và 18% nghỉ rồi mới sập; đảo lên 49% (48%); không có phiên mạnh 11% (10%).
- **Á sập → London nghỉ → London+NY giảm mạnh:** 29% (37%), bình thường 19% (21%). Đây là chuỗi nghỉ rồi sập tiếp rõ nhất, nhưng chỉ có 109 (51) lần.
- **Đi ngang:** 80% số lần đến trước khi có cú sập thứ hai, bắt đầu sau khoảng 4h, kéo dài khoảng 10h. Sau hai cú liền thì phải chờ khoảng 15h.
- **Nhịp hồi từ 1%:** kéo dài khoảng 0,8h (2025–2026: 2,1h), cỡ 1,9% (1,7%), khoảng nửa cú sập. Sau đó đáy bị thủng trong 24h ở 70% số lần, bình thường 62%.
- **Hồi từ 2%:** kéo dài khoảng 4h (7h), cỡ 3,5% (3,3%).

## 4. Phiên nào mạnh, khi nào yếu
| Ngày thường | Dài | Biên độ từ 2017 | 2025–2026 | Đóng cách mở từ 1% (2025–2026) |
|---|---|---|---|---|
| Á | 10h | 2,38% | 1,84% | 39% |
| London | 5h | 1,54% | 1,14% | 19% |
| London+NY | 4h | 2,18% | **1,93%** | 43% |
| New York | 5h | 1,83% | 1,42% | 24% |

- **London+NY mạnh nhất tính theo giờ**, London yếu nhất. Cuối tuần biên độ chỉ còn khoảng 40–60% ngày thường (2025–2026).
- **Theo thứ (2025–2026):** Á mạnh nhất thứ 2, yếu nhất thứ 4. London+NY mạnh nhất thứ 6.
- **Giờ Sydney, tháng 11 đến đầu tháng 3:** mạnh nhất 1h–3h, yếu nhất 15h–18h và 21h–24h.
- **Giờ Sydney, tháng 4 đến đầu tháng 10:** mạnh nhất 23h–2h, yếu nhất 13h–18h và 19h–22h.

## 5. Đã thử mà không thấy gì
- **Bản thân VAH/POC/VAL không có lực đặc biệt.** Kẻ một vạch ở cùng vị trí mà không nhìn volume thì tỷ lệ phá, quét, quay lại gần như y hệt. VP có ích để biết giá đang ở đâu, không phải vì giá phản ứng riêng với nó.
- "Quy tắc 80%" (mở ngoài vùng giá trị rồi quay vào thì tới mép kia): chỉ 45–46%.
- Hơn 1,2 triệu cách kết hợp điều kiện để đánh thuận xu hướng HH/HL: không cách nào còn lãi sau phí trên 2023–2024.

## Giới hạn
- VP tự tính từ nến 5 phút, ngày đổi lúc 17h New York, nên có thể lệch với chart của bạn.
- Không có tin tức, funding, thanh lý, open interest. Delta chỉ của Binance spot.
- Nhóm khoảng 100 lần có thể lệch 10 điểm %, nhóm 400 lần khoảng 5 điểm %.
- Tôi so rất nhiều ô cùng lúc, nên vài chênh lệch nhỏ có thể chỉ là may rủi. Hãy tin những chỗ hai số trong và ngoài ngoặc gần nhau.

## Tính lại
`npm run research` tính lại mục 1–4, ghi bảng đầy đủ vào `research/.cache/` (`ban-do.md` là bảng chi tiết balance/imbalance, tách cả nhịp tăng và nhịp giảm). Mục 5 chạy một phần bằng code đã dọn khỏi dự án.

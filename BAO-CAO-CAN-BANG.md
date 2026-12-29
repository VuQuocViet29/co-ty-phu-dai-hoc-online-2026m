# Báo cáo cân bằng - Cờ tỷ phú đại học (bản bot, chưa chơi thật)

Nguồn: `node src/sim.js --games 1000` và `node src/variants.js --games 400 --players 2,4,6`. Cấu hình đang dùng: 1500 tr, lương 200, chia sẵn 3 tài sản/người, khu nhà giàu tính theo 2 xúc xắc. Bot chơi đơn giản nên số liệu chỉ để so sánh tương đối.

| Số người | Có người phá sản | Phá sản đầu tiên (phút) | Ván xong vì còn 1 người |
|---|---|---|---|
| 2 | 54% | 43.1 | 54% |
| 3 | 59% | 41.6 | 26% |
| 4 | 51% | 42.0 | 12% |
| 5 | 44% | 40.5 | 7% |
| 6 | 41% | 41.3 | 3% |



Khu nhà giàu giờ mạnh hơn hẳn: chiếm khoảng 29% tổng tiền thuê ở ván 4 người (dùng 1 xúc xắc thì khoảng 17%). Muốn nhẹ bớt thì đặt `richDice: 1`.

## So sánh phương án

| Số người | Phương án | Có >=1 phá sản | Phá sản TB/ván | Phá sản đầu tiên (phút) | Ván xong vì còn 1 người | Phút TB | Vào tăng tốc | Thắng từ nửa dưới (phút 25) |
|---|---|---|---|---|---|---|---|---|
| 2 | A. Đúng bản thiết kế (1500 tr, lương 200, ~23 giây/lượt) | 45% | 0.45 | 45.9 | 45% | 50.0 | 69% | - |
| 2 | B. Luật giữ nguyên, lượt nhanh (~16 giây/lượt) | 84% | 0.84 | 40.4 | 84% | 41.7 | 29% | - |
| 2 | C. Khởi đầu 1000 tr, lương 150 | 50% | 0.50 | 42.0 | 50% | 47.9 | 62% | - |
| 2 | D. Khởi đầu 1000 tr, lương 150, lượt nhanh | 82% | 0.82 | 36.9 | 82% | 40.0 | 31% | - |
| 2 | E. Chia sẵn 3 tài sản/người, còn lại như A (đang dùng) | 60% | 0.60 | 40.9 | 60% | 46.0 | 52% | - |
| 2 | F. Chia sẵn 3 tài sản/người + lượt nhanh | 89% | 0.89 | 35.1 | 89% | 36.9 | 18% | - |
| 2 | G. Chia sẵn 3 tài sản + 1000 tr, lương 150 + lượt nhanh | 85% | 0.84 | 37.1 | 85% | 39.6 | 25% | - |
| 4 | A. Đúng bản thiết kế (1500 tr, lương 200, ~23 giây/lượt) | 37% | 0.60 | 44.9 | 7% | 54.8 | 97% | 13% |
| 4 | B. Luật giữ nguyên, lượt nhanh (~16 giây/lượt) | 73% | 1.52 | 41.5 | 29% | 52.7 | 82% | 18% |
| 4 | C. Khởi đầu 1000 tr, lương 150 | 42% | 0.58 | 43.6 | 4% | 55.0 | 99% | 18% |
| 4 | D. Khởi đầu 1000 tr, lương 150, lượt nhanh | 76% | 1.41 | 38.5 | 23% | 53.3 | 85% | 14% |
| 4 | E. Chia sẵn 3 tài sản/người, còn lại như A (đang dùng) | 45% | 0.84 | 40.8 | 13% | 53.9 | 92% | 23% |
| 4 | F. Chia sẵn 3 tài sản/người + lượt nhanh | 79% | 1.69 | 37.7 | 33% | 51.1 | 76% | 22% |
| 4 | G. Chia sẵn 3 tài sản + 1000 tr, lương 150 + lượt nhanh | 81% | 1.76 | 36.6 | 38% | 51.2 | 74% | 20% |
| 6 | A. Đúng bản thiết kế (1500 tr, lương 200, ~23 giây/lượt) | 25% | 0.37 | 50.2 | 1% | 55.2 | 100% | 16% |
| 6 | B. Luật giữ nguyên, lượt nhanh (~16 giây/lượt) | 51% | 1.17 | 42.8 | 4% | 55.0 | 99% | 15% |
| 6 | C. Khởi đầu 1000 tr, lương 150 | 31% | 0.42 | 45.7 | 0% | 55.3 | 100% | 16% |
| 6 | D. Khởi đầu 1000 tr, lương 150, lượt nhanh | 69% | 1.33 | 42.7 | 4% | 54.9 | 98% | 15% |
| 6 | E. Chia sẵn 3 tài sản/người, còn lại như A (đang dùng) | 38% | 0.89 | 39.6 | 4% | 55.0 | 98% | 20% |
| 6 | F. Chia sẵn 3 tài sản/người + lượt nhanh | 62% | 1.71 | 37.3 | 10% | 54.1 | 94% | 22% |
| 6 | G. Chia sẵn 3 tài sản + 1000 tr, lương 150 + lượt nhanh | 65% | 1.84 | 37.1 | 12% | 53.9 | 91% | 22% |

---

# Phụ lục: mô phỏng cấu hình đang dùng

1000 ván bot cho mỗi cỡ phòng, pace 1 (1.0 = ~27.6 giây/lượt), seed 1. Bot có 3 kiểu chơi (liều / vừa / giữ tiền) xếp ngẫu nhiên, nên số liệu chỉ để so sánh tương đối, không thay được chơi thật với bạn bè.

## 1. Thời lượng và phá sản

| Số người | Ván xong vì còn 1 người | Phút TB (cả 3 phút chuẩn bị) | Trung vị | P90 | Vào chế độ tăng tốc | Có >=1 phá sản | Phá sản TB/ván | Phá sản đầu tiên (phút, trung vị) | Vỡ nợ cho người chơi (còn lại cho ngân hàng/hũ) |
|---|---|---|---|---|---|---|---|---|---|
| 2 | 54% | 48.0 | 54.0 | 55.5 | 59% | 54% | 0.54 | 43.1 | 94% |
| 3 | 26% | 52.6 | 55.1 | 55.6 | 83% | 59% | 0.85 | 41.6 | 96% |
| 4 | 12% | 54.1 | 55.2 | 55.6 | 92% | 51% | 0.90 | 42.0 | 96% |
| 5 | 7% | 54.7 | 55.2 | 55.6 | 96% | 44% | 0.92 | 40.5 | 97% |
| 6 | 3% | 55.1 | 55.2 | 55.5 | 98% | 41% | 0.88 | 41.3 | 97% |

## 2. Lật kèo

| Số người | Thắng khi phút 25 đang hạng 1 | Thắng khi phút 25 đang nửa dưới | Thắng khi phút 25 đang bét | Số ván tính |
|---|---|---|---|---|
| 2 | - | - | - | 0 |
| 3 | 64% | 36% | 10% | 911 |
| 4 | 56% | 20% | 8% | 969 |
| 5 | 54% | 26% | 6% | 988 |
| 6 | 51% | 19% | 5% | 998 |

(Cột "phút 25" chỉ tính ván còn từ 3 người trở lên ở phút 25.)

## 3. Công bằng chỗ ngồi và kiểu chơi

| Số người | Tỉ lệ thắng theo ghế (ghế 1 đi đầu → ghế cuối) | Kỳ vọng đều | Thắng/ghế: liều | vừa | giữ tiền |
|---|---|---|---|---|---|
| 2 | 50% / 50% | 50% | 52% | 49% | 49% |
| 3 | 35% / 33% / 32% | 33% | 38% | 32% | 30% |
| 4 | 26% / 28% / 23% / 24% | 25% | 28% | 23% | 24% |
| 5 | 22% / 21% / 19% / 21% / 17% | 20% | 20% | 20% | 20% |
| 6 | 18% / 17% / 16% / 15% / 19% / 15% | 17% | 17% | 16% | 17% |

## 4. Bến xe, khu nhà giàu và trường

| Số người | Tiền thuê/ván (tr) | Từ trường | Từ bến xe | Từ khu nhà giàu | Người thắng có >=3 bến | Người thắng có >=3 khu nhà giàu | Người thắng có >=1 khu đủ bộ | Khu đủ bộ đầu tiên (phút, trung vị) | Ván không ai đủ bộ |
|---|---|---|---|---|---|---|---|---|---|
| 2 | 2421 | 57% | 9% | 34% | 39% | 45% | 97% | 12.8 | 1% |
| 3 | 4200 | 63% | 7% | 30% | 18% | 22% | 89% | 16.3 | 3% |
| 4 | 5411 | 64% | 7% | 29% | 10% | 12% | 75% | 18.8 | 12% |
| 5 | 6068 | 65% | 6% | 29% | 6% | 9% | 68% | 20.9 | 20% |
| 6 | 6517 | 64% | 6% | 30% | 3% | 4% | 60% | 21.3 | 29% |

Hiệu quả thu thuê theo khu (4 người): tiền thuê thu được mỗi ván chia cho tổng giá mua của khu. Số càng cao càng "ăn tiền".

| Khu | Giá mua cả khu | Thuê thu TB/ván | Thuê/giá mua |
|---|---|---|---|
| Nâu | 120 | 183 | 1.52 |
| Xanh nhạt | 320 | 225 | 0.70 |
| Hồng | 440 | 261 | 0.59 |
| Cam | 560 | 451 | 0.81 |
| Đỏ | 680 | 429 | 0.63 |
| Vàng | 800 | 387 | 0.48 |
| Xanh lá | 920 | 325 | 0.35 |
| Xanh đậm | 760 | 1217 | 1.60 |

| Bến xe / khu nhà giàu | Thuê/giá mua |
|---|---|
| Bến xe Mỹ Đình | 0.51 |
| Royal City | 1.81 |
| Vinhomes Smart City | 1.74 |
| Bến xe Giáp Bát | 0.51 |
| Bến xe Yên Nghĩa | 0.45 |
| Starlake Tây Hồ Tây | 1.47 |
| Ciputra | 1.29 |
| Bến xe Sơn Tây | 0.29 |

## 5. Thẻ, vòng quay và hũ

| Số người | Bến bị cướp/ván | Thu hồi mặt bằng/ván | Thanh tra/ván | Hũ nổ/ván | Hũ trung bình lúc nổ (tr) | Hũ lớn nhất (tr) | Thâu tóm + Đổi trường/ván | Xây miễn phí/ván |
|---|---|---|---|---|---|---|---|---|
| 2 | 0.52 | 0.54 | 0.55 | 0.30 | 414 | 1800 | 0.90 | 0.00 |
| 3 | 0.70 | 0.71 | 0.73 | 0.32 | 480 | 1520 | 1.13 | 0.00 |
| 4 | 0.85 | 0.82 | 0.83 | 0.38 | 509 | 2260 | 1.27 | 0.00 |
| 5 | 0.90 | 0.87 | 0.90 | 0.39 | 557 | 2020 | 1.29 | 0.00 |
| 6 | 0.90 | 0.88 | 0.94 | 0.39 | 588 | 2320 | 1.29 | 0.00 |

Tần suất ô vòng quay (4 người, số lần/ván): Họp lớp bất ngờ 0.39, Đảo ví 0.37, Cả lớp quay cóp 0.39, Cướp giàu chia nghèo 0.36, Thánh nhọ bao cả phòng 0.39, Đi lùi tập thể 0.35, Thâu tóm 0.38, Trúng độc đắc 0.38.

Tần suất bốc thẻ (4 người, số lần/ván, thẻ có dấu * là thẻ bổ sung thêm):

| Thẻ | Lần/ván |
|---|---|
| Học bổng hvtc | 0.92 |
| Mẹ gửi tiền đầu tháng | 0.84 |
| Tự nhiên bố cho thêm | 0.89 |
| Nhặt được tiền trong áo giặt | 0.91 |
| Đăng ký học lại | 0.90 |
| KTX mất nước, phải đi mua nước ở ngoài | 0.94 |
| Chơi UNO ai thắng được một cốc đô đô | 0.93 |
| Đi xe bus 74 tăng giá | 0.87 |
| Đóng bảo hiểm y tế | 0.91 |
| Về quê ăn Tết | 0.88 |
| Nhập học | 0.86 |
| Lễ khai giảng | 0.87 |
| Đi trao đổi sinh viên | 0.85 |
| Xe buýt đi nhầm tuyến | 0.88 |
| Ngủ quên, chạy vội đến lớp | 0.89 |
| Bị bắt quả tang dùng phao | 0.86 |
| Giấy xin phép thần thánh | 0.75 |
| Bạn thân cho ở nhờ | 0.78 |
| Phao cứu sinh | 0.73 |
| Giảm học phí | 0.75 |
| Sinh nhật ở trọ | 0.85 |
| Thua kèo trà sữa | 0.89 |
| Ra mắt bạn cùng phòng | 0.90 |
| Mượn vở không trả | 0.88 |
| Cúp điện cả khu | 0.88 |
| Trao đổi trường | 0.93 |
| Rủ nhau đi phượt | 0.90 |
| Cướp bến xe | 0.90 |
| Cướp đất | 0.86 |
| Thu hồi mặt bằng | 0.86 |
| Vé tháng sinh viên | 0.89 |
| Thanh tra quy hoạch | 0.87 |
| Người xấu | 0.43 |
| Cưa đôi tài sản | 0.46 |
| Lô đề cuối tháng * | 0.88 |
| Đổi chỗ định mệnh * | 0.91 |
| Trợ cấp sinh viên vượt khó * | 0.89 |
| Quỹ lớp đi họp phụ huynh * | 0.86 |
| Đại gia bị khoá thẻ * | 0.87 |

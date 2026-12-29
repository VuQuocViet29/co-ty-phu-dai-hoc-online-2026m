# Báo cáo mô phỏng cân bằng - Cờ tỷ phú đại học

1000 ván bot cho mỗi cỡ phòng, pace 1 (1.0 = ~27.9 giây/lượt), seed 1. Bot có 3 kiểu chơi (liều / vừa / giữ tiền) xếp ngẫu nhiên, nên số liệu chỉ để so sánh tương đối, không thay được chơi thật với bạn bè.

## 1. Thời lượng và phá sản

| Số người | Ván xong vì còn 1 người | Phút TB (cả 3 phút chuẩn bị) | Trung vị | P90 | Vào chế độ tăng tốc | Có >=1 phá sản | Phá sản TB/ván | Phá sản đầu tiên (phút, trung vị) | Vỡ nợ cho người chơi (còn lại cho ngân hàng/hũ) |
|---|---|---|---|---|---|---|---|---|---|
| 2 | 45% | 49.4 | 55.0 | 55.6 | 65% | 45% | 0.45 | 44.7 | 94% |
| 3 | 14% | 54.2 | 55.2 | 55.6 | 93% | 42% | 0.57 | 46.3 | 94% |
| 4 | 3% | 55.1 | 55.2 | 55.6 | 99% | 36% | 0.52 | 46.6 | 95% |
| 5 | 1% | 55.2 | 55.2 | 55.5 | 99% | 26% | 0.39 | 48.0 | 97% |
| 6 | 0% | 55.2 | 55.2 | 55.5 | 100% | 21% | 0.35 | 47.1 | 96% |

## 2. Lật kèo

| Số người | Thắng khi phút 25 đang hạng 1 | Thắng khi phút 25 đang nửa dưới | Thắng khi phút 25 đang bét | Số ván tính |
|---|---|---|---|---|
| 2 | - | - | - | 0 |
| 3 | 65% | 35% | 10% | 968 |
| 4 | 58% | 18% | 5% | 999 |
| 5 | 52% | 26% | 4% | 1000 |
| 6 | 46% | 19% | 4% | 1000 |

(Cột "phút 25" chỉ tính ván còn từ 3 người trở lên ở phút 25.)

## 3. Công bằng chỗ ngồi và kiểu chơi

| Số người | Tỉ lệ thắng theo ghế (ghế 1 đi đầu → ghế cuối) | Kỳ vọng đều | Thắng/ghế: liều | vừa | giữ tiền |
|---|---|---|---|---|---|
| 2 | 48% / 52% | 50% | 49% | 50% | 51% |
| 3 | 36% / 35% / 29% | 33% | 38% | 34% | 28% |
| 4 | 28% / 27% / 23% / 22% | 25% | 29% | 25% | 21% |
| 5 | 20% / 23% / 20% / 18% / 19% | 20% | 23% | 21% | 17% |
| 6 | 20% / 21% / 16% / 16% / 14% / 13% | 17% | 18% | 17% | 15% |

## 4. Bến xe, khu nhà giàu và trường

| Số người | Tiền thuê/ván (tr) | Từ trường | Từ bến xe | Từ khu nhà giàu | Người thắng có >=3 bến | Người thắng có >=3 khu nhà giàu | Người thắng có >=1 khu đủ bộ | Khu đủ bộ đầu tiên (phút, trung vị) | Ván không ai đủ bộ |
|---|---|---|---|---|---|---|---|---|---|
| 2 | 1953 | 51% | 10% | 39% | 39% | 48% | 93% | 17.8 | 3% |
| 3 | 2837 | 50% | 9% | 40% | 21% | 30% | 80% | 22.9 | 7% |
| 4 | 3324 | 51% | 9% | 40% | 12% | 18% | 62% | 26.9 | 16% |
| 5 | 3550 | 50% | 10% | 41% | 7% | 11% | 49% | 29.2 | 28% |
| 6 | 3652 | 47% | 9% | 43% | 4% | 9% | 38% | 33.0 | 42% |

Hiệu quả thu thuê theo khu (4 người): tiền thuê thu được mỗi ván chia cho tổng giá mua của khu. Số càng cao càng "ăn tiền".

| Khu | Giá mua cả khu | Thuê thu TB/ván | Thuê/giá mua |
|---|---|---|---|
| Nâu | 120 | 113 | 0.95 |
| Xanh nhạt | 320 | 110 | 0.34 |
| Hồng | 440 | 140 | 0.32 |
| Cam | 560 | 252 | 0.45 |
| Đỏ | 680 | 212 | 0.31 |
| Vàng | 800 | 198 | 0.25 |
| Xanh lá | 920 | 170 | 0.18 |
| Xanh đậm | 760 | 500 | 0.66 |

| Bến xe / khu nhà giàu | Thuê/giá mua |
|---|---|
| Bến xe Mỹ Đình | 0.43 |
| Royal City | 1.46 |
| Vinhomes Smart City | 1.45 |
| Bến xe Giáp Bát | 0.45 |
| Bến xe Yên Nghĩa | 0.40 |
| Starlake Tây Hồ Tây | 1.30 |
| Ciputra | 1.07 |
| Bến xe Sơn Tây | 0.24 |

## 5. Thẻ, vòng quay và hũ

| Số người | Bến bị cướp/ván | Thu hồi mặt bằng/ván | Thanh tra/ván | Hũ nổ/ván | Hũ trung bình lúc nổ (tr) | Hũ lớn nhất (tr) | Thâu tóm + Đổi trường/ván | Xây miễn phí/ván |
|---|---|---|---|---|---|---|---|---|
| 2 | 0.47 | 0.54 | 0.52 | 0.32 | 401 | 1480 | 0.95 | 0.00 |
| 3 | 0.65 | 0.67 | 0.66 | 0.33 | 461 | 2480 | 1.02 | 0.00 |
| 4 | 0.72 | 0.75 | 0.72 | 0.36 | 547 | 1840 | 1.15 | 0.00 |
| 5 | 0.82 | 0.84 | 0.83 | 0.37 | 536 | 2400 | 1.18 | 0.00 |
| 6 | 0.83 | 0.86 | 0.89 | 0.42 | 606 | 2180 | 1.19 | 0.00 |

Tần suất ô vòng quay (4 người, số lần/ván): Họp lớp bất ngờ 0.37, Đảo ví 0.38, Cả lớp quay cóp 0.37, Cướp giàu chia nghèo 0.37, Thánh nhọ bao cả phòng 0.39, Đi lùi tập thể 0.36, Thâu tóm 0.39, Trúng độc đắc 0.36.

Tần suất bốc thẻ (4 người, số lần/ván, thẻ có dấu * là thẻ bổ sung thêm):

| Thẻ | Lần/ván |
|---|---|
| Học bổng hvtc | 0.85 |
| Mẹ gửi tiền đầu tháng | 0.82 |
| Tự nhiên bố cho thêm | 0.86 |
| Nhặt được tiền trong áo giặt | 0.85 |
| Đăng ký học lại | 0.88 |
| KTX mất nước, phải đi mua nước ở ngoài | 0.86 |
| Chơi UNO ai thắng được một cốc đô đô | 0.85 |
| Đi xe bus 74 tăng giá | 0.91 |
| Đóng bảo hiểm y tế | 0.87 |
| Về quê ăn Tết | 0.88 |
| Nhập học | 0.84 |
| Lễ khai giảng | 0.84 |
| Đi trao đổi sinh viên | 0.83 |
| Xe buýt đi nhầm tuyến | 0.86 |
| Ngủ quên, chạy vội đến lớp | 0.89 |
| Bị bắt quả tang dùng phao | 0.83 |
| Giấy xin phép thần thánh | 0.73 |
| Bạn thân cho ở nhờ | 0.75 |
| Phao cứu sinh | 0.76 |
| Giảm học phí | 0.77 |
| Sinh nhật ở trọ | 0.85 |
| Thua kèo trà sữa | 0.90 |
| Ra mắt bạn cùng phòng | 0.88 |
| Mượn vở không trả | 0.85 |
| Cúp điện cả khu | 0.85 |
| Trao đổi trường | 0.86 |
| Rủ nhau đi phượt | 0.89 |
| Cướp bến xe | 0.83 |
| Cướp đất | 0.88 |
| Thu hồi mặt bằng | 0.85 |
| Vé tháng sinh viên | 0.86 |
| Thanh tra quy hoạch | 0.83 |
| Người xấu | 0.41 |
| Cưa đôi tài sản | 0.46 |
| Lô đề cuối tháng * | 0.88 |
| Đổi chỗ định mệnh * | 0.88 |
| Trợ cấp sinh viên vượt khó * | 0.87 |
| Quỹ lớp đi họp phụ huynh * | 0.83 |
| Đại gia bị khoá thẻ * | 0.88 |

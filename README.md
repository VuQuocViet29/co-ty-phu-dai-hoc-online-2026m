# Cờ tỷ phú đại học – phiên bản v23

Game web 2-6 người: engine luật, máy chủ phòng và giao diện 2D. Cách chơi online xem `README-ONLINE.md`.
Cần Node 18+, không phải cài thêm gì.

```
npm start                                 # mở http://localhost:3000
npm test                                  # test luật và máy chủ
node src/sim.js --games 1000 --md out.md  # mô phỏng, in báo cáo cân bằng
node src/variants.js --games 400          # so sánh các phương án chỉnh kinh tế
node src/demo.js 4 3                      # nhật ký một ván bot
```

## Cấu trúc

- `src/data.js`: bàn cờ 48 ô, 8 nhóm màu, 41 thẻ, vòng quay 8 ô, `CONFIG` (mọi con số luật nằm ở đây).
- `src/engine.js`: toàn bộ luật. Viết dạng generator; mỗi lúc cần người chơi quyết định thì engine dừng và đưa ra `game.pending`.
- `src/bot.js`, `src/sim.js`, `src/variants.js`: bot, mô phỏng, báo cáo.
- `server/server.js`: phòng chơi, mã mời, đồng hồ mỗi bước (SSE, dự phòng hỏi định kỳ).
- `public/index.html`: giao diện, bàn 2D.
- `public/board3d.js`: bàn 3D (kéo để xoay, lăn chuột hoặc chụm hai ngón để phóng to, bấm ô để xem). Camera tự bám quân đang đi (tắt bằng nút 🎥; tự xoay/phóng thì camera để yên). Nút 2D/3D trên bàn; máy không có WebGL tự dùng 2D.
- `public/origami.js`: mô hình gấp giấy hybrid 3D của 12 con giáp và 5 nhân vật Huyền Thoại Sử Thi dùng làm quân trên bàn.
- `public/vendor/`: Three.js r180 (giấy phép MIT), để sẵn nên chơi không cần tải từ ngoài.
- `test/`: test luật và máy chủ.

## Dùng engine

```js
const g = new Game({ players: [{id:'a',name:'An'}, ...], seed: crypto.randomInt(2**31), simClock: false });
g.pending      // { type:'roll'|'buy'|'auction'|'rent'|'sellOffer'|'choice'|'raise'|'manage'|'jail'|..., player:'a', ... }
g.act('a', { type:'roll' });   // ném lỗi GameError nếu sai người / sai luật
g.autoAct();                   // hết giờ: lấy lựa chọn mặc định an toàn
g.view();                      // JSON gửi client (đã bỏ hàm)
g.setClock(giayDaChoi);        // server tự cấp đồng hồ thật khi simClock:false
```
Đồng hồ mỗi bước (trong `server.js`): đổ xúc xắc 20 giây, quyết định khác 45 giây, đấu giá 15 giây sau mỗi lần ra giá (tối đa 60 giây).
Popup thẻ và vòng quay tự đóng sau 5 giây.

## Những chỗ tao tự chốt vì bản thiết kế chưa nói (cần duyệt)

1. **Phá sản là bị loại ngay**, không có hồi sinh. Đất của người đó thành đất ma ám (xem mục Đất ma ám).
2. **Đấu giá công khai**: không mua thì cả phòng trả giá tăng dần, mỗi lần nâng ít nhất 10 tr, giá cao nhất thắng.
3. **Không giao dịch tự do** (cho nhanh). Đất đổi chủ qua: ra giá mua lại khi dừng ở đất người khác (chủ được từ chối), thẻ và ô Thâu tóm. **Không chia sẵn đất** (`dealStart: 0`), ai cũng gom đất từ đầu bằng cách mua. **Người đi đầu được bốc thăm ngẫu nhiên** (`randomFirst`), không mặc định là chủ phòng, rồi đi theo thứ tự ghế. Vòng mới tính khi lượt quay lại người đi đầu.
4. **Mốc thời gian** theo đồng hồ phòng: 3 phút chuẩn bị, tăng tốc từ phút 50, hết giờ phút 55 (còn 5 phút xử lý kết quả). Hết giờ thì người có tổng tài sản (tiền + đất theo giá mua, đất thế chấp tính bằng tiền thế chấp, + giá cơ sở đã xây) cao nhất thắng.
5. **"1 vòng" / "2 vòng"** (Cúp điện, Thu hồi mặt bằng) = số lượt bằng số người còn lượt chơi. **Vé tháng sinh viên** = 3 lượt kế tiếp của chính người bốc, không tính lượt đang bốc.
6. **Cướp bến xe** đang thế chấp: người cướp trả ngay 55% giá mua (gốc thế chấp + 10% lãi) cho ngân hàng, bến hết thế chấp. Không đủ tiền thì không chọn được bến đó. Thanh tra quy hoạch / Thu hồi mặt bằng chỉ chọn khu nhà giàu của **người khác**.
7. **Phá sản**: cơ sở bán 50% cho ngân hàng, rồi toàn bộ tiền và đất (còn nguyên trạng thế chấp) sang chủ nợ. Nợ ngân hàng hoặc hũ thì đất về trống cho người khác mua.
8. **Thiếu tiền**: được bán cơ sở / thế chấp để đủ tiền; nếu bán hết vẫn không đủ thì phá sản ngay, không hỏi.
9. **Thâu tóm** cho phép lấy một đất chưa xây từ khu đã đủ bộ (đó là cách khắc chế); **Trao đổi trường** giữ hạn chế "khu chưa đủ bộ" như bản gốc.
10. **Bộ bài rút không hoàn lại**: thẻ đã ra không ra lại cho tới khi hết bộ, rồi trộn lại (trừ thẻ đang được ai đó giữ).
11. Lễ khai giảng thả cả người đang ở phòng thi lại. 
12. **Sửa lỗi bản thiết kế**: thẻ *Rủ nhau đi phượt* ghi "kéo họ đến ô bạn đang đứng, có chủ thì trả thuê" nhưng ô bạn đứng luôn là ô thẻ nên không bao giờ có chủ. Đã đổi thành kéo họ đến ô tài sản (trường/bến xe/khu nhà giàu) kế tiếp phía trước bạn.
13. **5 thẻ vui thêm** (đánh dấu `extra: true` trong `data.js`, xoá dòng là bỏ): Lô đề cuối tháng, Đổi chỗ định mệnh, Trợ cấp sinh viên vượt khó (kéo người nghèo nhất lên), Quỹ lớp đi họp phụ huynh, Đại gia bị khoá thẻ. Cả bộ 41 thẻ; hai chồng Cơ hội và Khí vận rút riêng, mỗi chồng 39 thẻ.
14. **Vận may trong tay** (Cơ hội): ở lượt kế tiếp, người bốc tự chọn tổng xúc xắc từ 2 đến 12; lựa chọn này không kích hoạt lượt thưởng do ra đôi. **Cạm bẫy bất ngờ** (Khí vận): người chơi gần nhất phía trước theo chiều di chuyển mất lượt kế tiếp.
15. Cuối lượt chỉ hiện bảng quản lý (xây/chuộc) khi thật sự xây hoặc chuộc được, để không ai phải chờ vô ích.

## Luật đã chỉnh thêm

- **Khu nhà giàu**: người bước vào tung 2 xúc xắc, trả tổng × 20 / 40 / 60 / 80 theo số khu chủ đang có (`richMult`, `richDice` trong `CONFIG`). Đang tăng tốc thì +25%.
- **Người xấu** (chỉ ở Khí vận): nhận 150 tr, hoặc nộp 30 tr cho ngân hàng để kéo một người (không ở phòng thi) tới ô bất kỳ. Người bị kéo trả thuê, phí, bị đi thi lại nếu là ô Quay cóp; không được mua đất, bốc thẻ hay quay vòng quay; không nhận tiền Khai giảng.
- **Cưa đôi tài sản** (chỉ ở Cơ hội): gộp tiền mặt với một người rồi chia đôi, bắt buộc chọn, lẻ 1 tr thì người bốc được. Đất không chia.
- **Lô đề cuối tháng**: tung 2 xúc xắc rồi đi, qua Khai giảng vẫn nhận lương. Dừng ở trường / bến xe / khu nhà giàu của người khác thì chủ trả tiền thuê cho bạn (đất thế chấp hoặc đang bị khoá thu thì không ai trả). Ô khác xử lý như thường.
- **Vòng quay** (8 ô, đều nhau): Họp lớp, Đảo ví, Cả lớp quay cóp, Cướp giàu chia nghèo (200 tr), Thánh nhọ bao cả phòng (50 tr/người), Đi lùi tập thể (5 ô), Thâu tóm, Nổ hũ. Họp lớp: người quay được mua ô trống, người khác chỉ trả thuê/phí.

## Đất ma ám

- Phá sản: **toàn bộ đất** thành đất ma ám (không chủ, không thu thuê, nhà đã xây thành nhà hoang). Chủ nợ lấy tiền mặt (gồm tiền bán cơ sở) và 1 **bùa miễn vong** dùng một lần. Nợ ngân hàng hoặc hũ thì không ai được bùa.
- Tự đi tới đất ma thì được **mời thầy cúng**: trả 1,5 lần giá đất, lấy đất. Không mời (hoặc không đủ tiền, hoặc bị kéo tới) thì **vong nhập**.
- **Vong lây**: vong bám đến hết lượt kế tiếp. Trong lượt đó, đi ngang hoặc dừng cùng ô người khác thì được đẩy sang (người nhận lại có một lượt của họ để đẩy tiếp). Đang ở phòng thi không đi được nên không đẩy được.
- Hết lượt mà còn vong thì phát tác, ngẫu nhiên đều: mất 100 tr vào hũ, vào phòng thi lại, lùi 5 ô, hoặc nhận 200 tr.

- **Ma ám từ đầu ván**: mỗi ván có sẵn 2 trường bị ma ám (3 trường nếu từ 5 người), chọn ngẫu nhiên, công khai cho cả phòng. Chỉ chọn trong các khu có 3 trường, mỗi khu tối đa một ô. Thầy cúng cho các ô này là 1,25 lần giá (`haunt.start.rate`); đất ma do phá sản vẫn 1,5 lần. Ô ma được chọn trước khi chia sẵn tài sản nên không ai nhận phải. Tắt bằng `haunt.start.on = false`.

- **Chọn quân đại diện**: ở phòng chờ mỗi người chọn một trong 17 quân: 12 con giáp 🐭 🐮 🐯 🐱 🐲 🐍 🐴 🐐 🐵 🐔 🐶 🐷 và 5 nhân vật Huyền Thoại Sử Thi 🏹 Nhân Mã, 🦄 Kỳ Lân, 🔥 Phượng Hoàng, 🧝 Yêu Tinh, 🧜 Tiên Cá. Mỗi nhân vật có mô hình 3D riêng; mỗi phòng không cho hai người chọn trùng. Vào phòng được cấp ngẫu nhiên một quân còn trống, đổi được đến lúc chủ phòng bấm bắt đầu. Danh sách nằm ở `AVATARS` trong `server/server.js`. Màu của mỗi người vẫn theo thứ tự vào phòng.

## Chưa làm

Các hằng số thời gian trong `CONFIG.cost` là ước lượng, cần chỉnh theo lần chơi thật.

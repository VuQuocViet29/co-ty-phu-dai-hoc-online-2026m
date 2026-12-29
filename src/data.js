// Dữ liệu tĩnh của game: bàn cờ 48 ô, nhóm màu, bộ thẻ, vòng quay, cấu hình.
// Tiền tính bằng triệu đồng (tr).

export const CONFIG = {
  startCash: 1500,
  salary: 200,
  jailFee: 50,
  jailMaxFails: 3,
  mortgageRate: 0.5,
  redeemRate: 0.55, // 50% + 10% lãi
  dealStart: 0, // chia sẵn n tài sản ngẫu nhiên cho mỗi người (0 = không chia, gom đất bằng cách mua; bản cũ là 3)
  randomFirst: true, // người đi đầu chọn ngẫu nhiên (không mặc định là chủ phòng), sau đó đi theo thứ tự ghế
  maxLevel: 5, // 1-4 cơ sở, 5 = Làng đại học
  rentMultByLevel: [1, 5, 14, 30, 40, 50], // nhân với mức gốc (10% giá mua)
  monopolyMult: 2, // đủ khu, chưa xây: gấp đôi
  busRent: [0, 25, 50, 100, 200],
  richMult: [0, 20, 40, 60, 80], // khu nhà giàu: tổng xúc xắc × số này (theo số khu đang sở hữu)
  richDice: 2, // số xúc xắc khi tính thuê khu nhà giàu
  discountRate: 0.7, // thẻ Giảm học phí
  minBid: 10,
  // Đất ma ám (đất của người phá sản) và vong.
  haunt: {
    exorciseRate: 1.5, debt: 100, omen: 200, back: 5,
    // Đất ma có sẵn từ đầu ván: chọn ngẫu nhiên, công khai, mỗi khu 3 trường tối đa một ô, thầy cúng rẻ hơn.
    start: { on: true, count: 2, countBig: 3, bigFrom: 5, rate: 1.25 },
  },
  bidStep: 10, // mỗi lần nâng giá tối thiểu
  speed: { rentMult: 1.25 },
  // Thời gian tính theo "đồng hồ phòng": 3 phút chuẩn bị, tăng tốc từ phút 50, hết giờ phút 55
  // (còn 5 phút xử lý tài sản/kết thúc để vừa 60 phút).
  time: { prepSec: 3 * 60, speedAtSec: 50 * 60, endAtSec: 55 * 60 },
  // Chi phí thời gian ước lượng (giây) cho mỗi sự kiện, chỉ dùng khi mô phỏng (simClock).
  cost: {
    turn: 4, roll: 7, land: 2, buyDecision: 6, auction: 12, auctionBid: 3, card: 6, choice: 5,
    wheel: 8, manageEnter: 3, manageAction: 6, raise: 6, bankrupt: 10, jail: 4,
  },
};

export const GROUPS = {
  brown: { name: 'Nâu', cost: 50, color: '#8B5A2B' },
  lightblue: { name: 'Xanh nhạt', cost: 50, color: '#8FD3F4' },
  pink: { name: 'Hồng', cost: 100, color: '#F48FB1' },
  orange: { name: 'Cam', cost: 100, color: '#FFA94D' },
  red: { name: 'Đỏ', cost: 150, color: '#E03131' },
  yellow: { name: 'Vàng', cost: 150, color: '#FCC419' },
  green: { name: 'Xanh lá', cost: 200, color: '#2F9E44' },
  navy: { name: 'Xanh đậm', cost: 200, color: '#1C3F94' },
};

const T = (id, kind, name, extra = {}) => ({ id, kind, name, ...extra });
const S = (id, name, group, price) => T(id, 'school', name, { group, price });
const BUS = (id, name) => T(id, 'bus', name, { price: 200 });
const RICH = (id, name) => T(id, 'rich', name, { price: 250 });

export const BOARD = [
  T(0, 'go', 'Khai giảng'),
  S(1, 'ĐH Mỏ - Địa chất', 'brown', 60),
  T(2, 'fortune', 'Khí vận'),
  S(3, 'ĐH Thủy lợi', 'brown', 60),
  T(4, 'chance', 'Cơ hội'),
  T(5, 'fee', 'Đóng học phí', { amount: 200 }),
  BUS(6, 'Bến xe Mỹ Đình'),
  S(7, 'ĐH Công đoàn', 'lightblue', 100),
  T(8, 'chance', 'Cơ hội'),
  S(9, 'ĐH Lâm nghiệp', 'lightblue', 100),
  RICH(10, 'Royal City'),
  S(11, 'HV Nông nghiệp Việt Nam', 'lightblue', 120),
  T(12, 'jail', 'Phòng thi lại'),
  S(13, 'ĐH Hà Nội', 'pink', 140),
  RICH(14, 'Vinhomes Smart City'),
  S(15, 'HV Báo chí và Tuyên truyền', 'pink', 140),
  T(16, 'fortune', 'Khí vận'),
  S(17, 'ĐH Văn hóa Hà Nội', 'pink', 160),
  BUS(18, 'Bến xe Giáp Bát'),
  S(19, 'ĐH Công nghiệp Hà Nội', 'orange', 180),
  T(20, 'fortune', 'Khí vận'),
  S(21, 'ĐH Giao thông Vận tải', 'orange', 180),
  T(22, 'chance', 'Cơ hội'),
  S(23, 'ĐH Xây dựng Hà Nội', 'orange', 200),
  T(24, 'rest', 'Về quê'),
  S(25, 'ĐH Sư phạm Hà Nội', 'red', 220),
  T(26, 'chance', 'Cơ hội'),
  S(27, 'ĐH Luật Hà Nội', 'red', 220),
  T(28, 'fortune', 'Khí vận'),
  S(29, 'HV Ngân hàng', 'red', 240),
  BUS(30, 'Bến xe Yên Nghĩa'),
  S(31, 'ĐH Bách khoa TP.HCM', 'yellow', 260),
  T(32, 'wheel', 'Vòng quay may mắn'),
  S(33, 'ĐH Đà Nẵng', 'yellow', 260),
  RICH(34, 'Starlake Tây Hồ Tây'),
  S(35, 'ĐH Cần Thơ', 'yellow', 280),
  T(36, 'gojail', 'Quay cóp: đi thi lại'),
  S(37, 'ĐH Kinh tế Quốc dân', 'green', 300),
  S(38, 'HV Ngoại giao', 'green', 300),
  T(39, 'fortune', 'Khí vận'),
  RICH(40, 'Ciputra'),
  S(41, 'ĐH Y Hà Nội', 'green', 320),
  BUS(42, 'Bến xe Sơn Tây'),
  T(43, 'chance', 'Cơ hội'),
  S(44, 'ĐH Ngoại thương', 'navy', 360),
  T(45, 'chance', 'Cơ hội'),
  T(46, 'fee', 'Phí gửi xe', { amount: 100 }),
  S(47, 'ĐH Bách khoa Hà Nội', 'navy', 400),
];

export const BOARD_SIZE = BOARD.length;
export const JAIL_TILE = 12;
export const GOJAIL_TILE = 36;
export const WHEEL_TILE = 32;
export const BUYABLE = BOARD.filter((t) => ['school', 'bus', 'rich'].includes(t.kind)).map((t) => t.id);
export const GROUP_TILES = {};
for (const t of BOARD) if (t.kind === 'school') (GROUP_TILES[t.group] ||= []).push(t.id);

// kind: money | move | hold | player | counter (thẻ khắc chế) | fun (thẻ vui, bổ sung thêm)
// extra: true = thẻ do mình thêm ngoài thiết kế gốc, dễ bỏ.
export const CARDS = [
  { id: 'scholarship', kind: 'money', name: 'Học bổng hvtc', text: 'Nhận 200 tr' },
  { id: 'mom', kind: 'money', name: 'Mẹ gửi tiền đầu tháng', text: 'Nhận 100 tr' },
  { id: 'dad', kind: 'money', name: 'Tự nhiên bố cho thêm', text: 'Nhận 80 tr' },
  { id: 'laundry', kind: 'money', name: 'Nhặt được tiền trong áo giặt', text: 'Nhận 50 tr' },
  { id: 'retake', kind: 'money', name: 'Đăng ký học lại', text: 'Nộp 150 tr' },
  { id: 'water', kind: 'money', name: 'KTX mất nước, phải đi mua nước ở ngoài', text: 'Nộp 100 tr' },
  { id: 'uno', kind: 'money', name: 'Chơi UNO ai thắng được một cốc đô đô', text: 'Nộp 120 tr' },
  { id: 'bus74', kind: 'money', name: 'Đi xe bus 74 tăng giá', text: 'Nộp 50 tr' },
  { id: 'insurance', kind: 'money', name: 'Đóng bảo hiểm y tế', text: 'Người bốc nộp 100 tr, mỗi người còn lại nộp 50 tr, tất cả nộp cho ngân hàng' },

  { id: 'hometown', kind: 'move', name: 'Về quê ăn Tết', text: 'Đến bến xe gần nhất phía trước, có chủ thì trả thuê' },
  { id: 'enroll', kind: 'move', name: 'Nhập học', text: 'Đến ô Khai giảng, nhận 200 tr' },
  { id: 'ceremony', kind: 'move', name: 'Lễ khai giảng', text: 'Mọi người cùng về ô Khai giảng, mỗi người nhận 200 tr' },
  { id: 'exchange', kind: 'move', name: 'Đi trao đổi sinh viên', text: 'Đến ĐH Bách khoa Hà Nội, có chủ thì trả thuê' },
  { id: 'wrongbus', kind: 'move', name: 'Xe buýt đi nhầm tuyến', text: 'Lùi 3 ô' },
  { id: 'hurry', kind: 'move', name: 'Ngủ quên, chạy vội đến lớp', text: 'Tiến 5 ô' },
  { id: 'cheat', kind: 'move', name: 'Bị bắt quả tang dùng phao', text: 'Vào phòng thi lại, không nhận tiền Khai giảng' },

  { id: 'jailfree', kind: 'hold', hold: 'jailFree', name: 'Giấy xin phép thần thánh', text: 'Ra khỏi phòng thi lại miễn phí' },
  { id: 'lodging', kind: 'hold', hold: 'houseFree', name: 'Bạn thân cho ở nhờ', text: 'Miễn một lần trả tiền thuê' },
  { id: 'lifesaver', kind: 'hold', hold: 'reroll', name: 'Phao cứu sinh', text: 'Đổ lại xúc xắc một lần' },
  { id: 'discount', kind: 'hold', hold: 'discount', name: 'Giảm học phí', text: 'Mua một trường với giá 70%' },

  { id: 'birthday', kind: 'player', name: 'Sinh nhật ở trọ', text: 'Mỗi người tặng bạn 30 tr' },
  { id: 'milktea', kind: 'player', name: 'Thua kèo trà sữa', text: 'Tặng mỗi người 20 tr' },
  { id: 'roommate', kind: 'player', name: 'Ra mắt bạn cùng phòng', text: 'Nộp cho mỗi người khác 50 tr' },
  { id: 'borrow', kind: 'player', name: 'Mượn vở không trả', text: 'Lấy 100 tr của một người bạn chọn' },
  { id: 'blackout', kind: 'player', name: 'Cúp điện cả khu', text: 'Chọn một trường của người khác, mất thu thuê 1 vòng' },
  { id: 'swapschool', kind: 'player', name: 'Trao đổi trường', text: 'Đổi một trường chưa xây của bạn lấy một trường chưa xây của người khác (khu chưa đủ bộ), họ phải đổi' },
  // Bản gốc ghi "kéo họ đến ô bạn đang đứng, có chủ thì trả thuê" nhưng ô đang đứng luôn là ô thẻ
  // (không có chủ) nên câu "trả thuê" không bao giờ xảy ra. Sửa: kéo họ đến ô tài sản kế tiếp phía trước ô bạn.
  { id: 'trip', kind: 'player', name: 'Rủ nhau đi phượt', text: 'Chọn một người, kéo họ đến ô tài sản (trường/bến xe/khu nhà giàu) kế tiếp phía trước bạn, có chủ thì họ trả thuê' },

  // Thẻ khắc chế bến xe / khu nhà giàu (theo thiết kế chốt)
  { id: 'stealbus', kind: 'counter', name: 'Cướp bến xe', text: 'Chọn một bến xe của người khác, chuyển sang mình, không cần trả tiền (nếu đang thế chấp phải thanh toán khoản thế chấp trước)' },
  { id: 'stealland', kind: 'counter', name: 'Cướp đất', text: 'Lấy một trường chưa xây cơ sở của người khác, không mất tiền (nếu đang thế chấp phải thanh toán khoản thế chấp trước)' },
  { id: 'reclaim', kind: 'counter', name: 'Thu hồi mặt bằng', text: 'Chọn một khu nhà giàu của người khác, chủ sở hữu mất quyền thu thuê trong 2 vòng' },
  { id: 'ticket', kind: 'counter', name: 'Vé tháng sinh viên', text: 'Miễn phí tiền thuê bến xe trong 3 lượt tiếp theo' },
  { id: 'inspect', kind: 'counter', name: 'Thanh tra quy hoạch', text: 'Chọn một khu nhà giàu của người khác, chủ sở hữu nộp 150 tr vào ngân hàng' },

  // deck: thẻ chỉ có trong một chồng ('chance' = Cơ hội, 'fortune' = Khí vận); không ghi thì có ở cả hai.
  { id: 'villain', kind: 'player', deck: 'fortune', name: 'Người xấu', text: 'Chọn một: nhận 150 tr, HOẶC nộp 30 tr để kéo một người đến ô bất kỳ' },
  { id: 'split', kind: 'player', deck: 'chance', name: 'Cưa đôi tài sản', text: 'Chọn một người: gộp tiền mặt của hai bạn rồi chia đôi' },

  // Hai thẻ mới v23.
  { id: 'choose_dice', kind: 'special', deck: 'chance', name: 'Vận may trong tay', text: 'Ở lượt tiếp theo của bạn, tự chọn tổng xúc xắc từ 2 đến 12 để di chuyển' },
  { id: 'landmine', kind: 'special', deck: 'fortune', name: 'Cạm bẫy bất ngờ', text: 'Người chơi gần nhất phía trước bạn theo chiều di chuyển sẽ mất lượt kế tiếp' },

  // Thẻ vui bổ sung (extra) để tăng bất ngờ + kéo người đang thua lên. Muốn bỏ thì xoá dòng.
  { id: 'lottery', kind: 'fun', extra: true, name: 'Lô đề cuối tháng', text: 'Tung xúc xắc rồi đi đúng số bước. Dừng ở đất người khác thì CHỦ ĐẤT trả tiền thuê cho bạn' },
  { id: 'swappos', kind: 'fun', extra: true, name: 'Đổi chỗ định mệnh', text: 'Chọn một người, hai bạn đổi chỗ đứng cho nhau, bạn xử lý ô mới như vừa bước vào' },
  { id: 'subsidy', kind: 'fun', extra: true, name: 'Trợ cấp sinh viên vượt khó', text: 'Người có tổng tài sản thấp nhất nhận 150 tr từ ngân hàng' },
  { id: 'classfund', kind: 'fun', extra: true, name: 'Quỹ lớp đi họp phụ huynh', text: 'Mỗi người (kể cả bạn) nộp 40 tr vào hũ' },
  { id: 'cardfreeze', kind: 'fun', extra: true, name: 'Đại gia bị khoá thẻ', text: 'Người đang có nhiều tiền mặt nhất nộp 120 tr vào hũ' },
];

// Các loại vong, xác suất đều. Chỉ lộ mặt khi phát tác.
export const VONG = [
  { id: 'debt', name: 'Vong đòi nợ', text: 'Mất 100 tr vào hũ' },
  { id: 'retake', name: 'Vong sinh viên nợ môn', text: 'Vào phòng thi lại' },
  { id: 'wander', name: 'Vong ham chơi', text: 'Bị kéo lùi 5 ô' },
  { id: 'omen', name: 'Vong báo mộng', text: 'Trúng lộc, nhận 200 tr' },
];

// Vòng quay: 8 phần, xác suất đều.
export const WHEEL = [
  { id: 'reunion', tag: 'Họp lớp', name: 'Họp lớp bất ngờ', text: 'Bạn chọn một ô, TẤT CẢ cùng đến đó. Ai cũng phải trả thuê/phí của ô' },
  { id: 'walletpass', tag: 'Đảo ví', name: 'Đảo ví', text: 'Tiền mặt của mỗi người chuyền sang người kế tiếp' },
  { id: 'cheatall', tag: 'Thi lại', name: 'Cả lớp quay cóp', text: 'Mọi người, kể cả bạn, vào phòng thi lại' },
  { id: 'robin', tag: 'Cướp giàu', name: 'Cướp giàu chia nghèo', text: 'Người nhiều tiền mặt nhất đưa 200 tr cho người ít tiền nhất' },
  { id: 'simp', tag: 'Bao cả phòng', name: 'Thánh nhọ bao cả phòng', text: 'Bạn trả mỗi người 50 tr' },
  { id: 'moonwalk', tag: 'Đi lùi', name: 'Đi lùi tập thể', text: 'Mọi người khác lùi 5 ô và chịu thuê/phí ở ô mới' },
  { id: 'takeover', tag: 'Đổi chủ', name: 'Thâu tóm', text: 'Đổi một tài sản chưa xây dựng với người khác, họ bắt buộc đồng ý' },
  { id: 'jackpot', tag: 'Nổ hũ', name: 'Trúng độc đắc', text: 'Nhận toàn bộ tiền trong hũ' },
];

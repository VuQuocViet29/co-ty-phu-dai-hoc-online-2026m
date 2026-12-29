import test from 'node:test';
import assert from 'node:assert/strict';
import { BOARD, CARDS, GROUP_TILES, WHEEL, GROUPS } from '../src/data.js';
import { Game } from '../src/engine.js';
import { makeBot, runBots, STYLES } from '../src/bot.js';

const P = (n) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i }));
const mk = (n = 3, script = {}, extra = {}) => new Game({ players: P(n), seed: 1, script, ...extra, config: { dealStart: 0, randomFirst: false, haunt: { start: { on: false } }, ...extra.config } });
const roll = (g, id = g.current.id) => g.act(id, { type: 'roll' });
const give = (g, id, tiles) => tiles.forEach((t) => { g.props[t].owner = id; });

test('bàn cờ đúng số lượng như thiết kế', () => {
  assert.equal(BOARD.length, 48);
  const c = (k) => BOARD.filter((t) => t.kind === k).length;
  assert.deepEqual([c('school'), c('bus'), c('rich'), c('chance'), c('fortune'), c('wheel'), c('fee')], [22, 4, 4, 6, 5, 1, 2]);
  assert.equal(BOARD.filter((t) => ['go', 'jail', 'rest', 'gojail'].includes(t.kind)).length, 4);
  BOARD.forEach((t, i) => assert.equal(t.id, i));
  assert.equal(Object.values(GROUP_TILES).flat().length, 22);
});

test('bộ thẻ: 41 lá (thẻ riêng được xếp đúng chồng), Cướp bến xe chỉ một bản, vòng quay 8 ô', () => {
  assert.equal(CARDS.length, 41);
  assert.equal(CARDS.filter((c) => !c.extra).length, 36);
  assert.equal(CARDS.filter((c) => c.id === 'stealbus').length, 1);
  assert.equal(new Set(CARDS.map((c) => c.id)).size, CARDS.length);
  assert.equal(WHEEL.length, 8);
});

test('tiền thuê: ví dụ trong bản thiết kế (Bách khoa Hà Nội 40 tr / Làng đại học 2.000 tr)', () => {
  const g = mk(2);
  give(g, 'p0', [44, 47]);
  assert.equal(g.rentOf(44), 72); // 36 x2 vì đủ khu
  assert.equal(g.rentOf(47), 80); // 40 x2
  g.props[47].level = 5;
  assert.equal(g.rentOf(47), 2000);
  g.props[47].level = 0; g.props[44].owner = null;
  assert.equal(g.rentOf(47), 40); // thiếu khu: đất trống 40 tr
  g.props[47].level = 3;
  assert.equal(g.rentOf(47), 1200);
});

test('bến xe 25/50/100/200, khu nhà giàu ước lượng 7 × (20/40/60/80)', () => {
  const g = mk(2);
  const out = [];
  for (const t of [6, 18, 30, 42]) { g.props[t].owner = 'p0'; out.push(g.rentOf(6)); }
  assert.deepEqual(out, [25, 50, 100, 200]);
  const rich = [];
  for (const t of [10, 14, 34, 40]) { g.props[t].owner = 'p1'; rich.push(g.rentOf(10)); }
  assert.deepEqual(rich, [140, 280, 420, 560]);
});

test('đổ xúc xắc, đi, mua trường chưa có chủ', () => {
  const g = mk(2, { dice: [[1, 2]] });
  roll(g);
  assert.equal(g.pending.type, 'buy');
  assert.equal(g.pending.tile, 3);
  g.act('p0', { type: 'buy' });
  assert.equal(g.props[3].owner, 'p0');
  assert.equal(g.player('p0').cash, 1500 - 60);
  assert.equal(g.current.id, 'p1');
});

test('không mua thì đấu giá công khai, người dẫn giá khi các đối thủ bỏ cuộc thì thắng', () => {
  const g = mk(3, { dice: [[1, 2]] });
  roll(g);
  g.act('p0', { type: 'pass' });
  assert.equal(g.pending.type, 'auction');
  g.act('p0', { type: 'bid', amount: 30 });
  assert.equal(g.pending.leader, 'p0');
  assert.equal(g.pending.minNext, 40);
  g.act('p1', { type: 'bid', amount: 80 });
  assert.throws(() => g.act('p2', { type: 'bid', amount: 50 })); // thấp hơn giá đang dẫn
  g.act('p2', { type: 'bid', amount: 90 });
  assert.equal(g.pending.leader, 'p2');
  g.act('p0', { type: 'pass' });
  assert.equal(g.pending.type, 'auction'); // p1 còn nâng được
  g.act('p1', { type: 'pass' });
  assert.equal(g.props[3].owner, 'p2');
  assert.equal(g.player('p2').cash, 1410);
  assert.throws(() => g.act('p0', { type: 'roll' }));
});

test('đi qua Khai giảng nhận 200', () => {
  const g = mk(2, { dice: [[3, 3]], cards: ['laundry'] });
  g.player('p0').pos = 44;
  roll(g); // 44 + 6 = 50 -> ô 2 (Khí vận), đã qua Khai giảng
  assert.equal(g.player('p0').pos, 2);
  assert.equal(g.player('p0').cash, 1500 + 200 + 50);
});

test('ra đôi được đi tiếp, đôi 3 lần liền vào phòng thi lại', () => {
  const g = mk(2, { dice: [[1, 1], [2, 2], [3, 3]], cards: ['laundry'] });
  let guard = 0;
  while (!g.player('p0').inJail && guard++ < 30) {
    if (g.pending.player === 'p0' && g.pending.type === 'roll') g.act('p0', { type: 'roll' });
    else g.autoAct();
  }
  assert.equal(g.player('p0').inJail, true);
  assert.equal(g.player('p0').pos, 12);
  assert.equal(g.player('p0').turns, 1); // cả 3 lần đổ nằm trong một lượt
});

test('thi lại: trượt 3 lần bị bắt nộp 50 rồi đi theo số vừa đổ; ra đôi thì thoát không nộp', () => {
  const skipOthers = (g, id) => { while (g.pending && (g.pending.multi || g.pending.open || g.pending.player !== id)) g.autoAct(); };
  const jailed = (g) => { g.player('p0').inJail = true; g.player('p0').pos = 12; };
  const g = mk(2, { dice: [[1, 2], [1, 2], [1, 3], [1, 2], [2, 5]] }, { init: jailed });
  const p = g.player('p0');
  g.act('p0', { type: 'roll' }); assert.equal(p.inJail, true);
  skipOthers(g, 'p0');
  g.act('p0', { type: 'roll' }); assert.equal(p.inJail, true);
  skipOthers(g, 'p0');
  const cash = p.cash;
  g.act('p0', { type: 'roll' });
  assert.equal(p.inJail, false);
  assert.equal(p.pos, 12 + 7);
  assert.ok(p.cash <= cash - 50);

  const h = mk(2, { dice: [[4, 4]], cards: ['laundry'] }, { init: jailed });
  const q = h.player('p0');
  h.act('p0', { type: 'roll' });
  assert.equal(q.inJail, false);
  assert.equal(q.pos, 20);
  assert.equal(q.cash, 1550); // không mất 50 tiền phạt, chỉ nhận thẻ Nhặt được tiền
});

test('xây phải đủ khu và xây đều, tối đa Làng đại học', () => {
  const g = mk(2);
  const p = g.player('p0');
  give(g, 'p0', [1]);
  assert.equal(g.canBuild(p, 1), false); // thiếu khu
  give(g, 'p0', [3]);
  assert.equal(g.canBuild(p, 1), true);
  g.applyProperty(p, { type: 'build', tile: 1 });
  assert.equal(g.canBuild(p, 1), false); // phải xây đều
  assert.equal(g.canBuild(p, 3), true);
  for (let i = 0; i < 6; i++) { p.cash += 1000; for (const t of [3, 1]) if (g.canBuild(p, t)) g.applyProperty(p, { type: 'build', tile: t }); }
  assert.equal(g.props[1].level, 5);
  assert.equal(g.props[3].level, 5);
  assert.equal(g.canBuild(p, 1), false);
});

test('thế chấp nhận 50%, chuộc trả 55%, trường có cơ sở trong khu thì chưa thế chấp được', () => {
  const g = mk(2);
  const p = g.player('p0');
  give(g, 'p0', [1, 3, 6]);
  g.applyProperty(p, { type: 'build', tile: 1 });
  assert.equal(g.canMortgage(p, 3), false);
  assert.equal(g.canMortgage(p, 6), true);
  const c0 = p.cash;
  g.applyProperty(p, { type: 'mortgage', tile: 6 });
  assert.equal(p.cash, c0 + 100);
  assert.equal(g.rentOf(6), 25); // vẫn đếm quyền sở hữu
  g.applyProperty(p, { type: 'redeem', tile: 6 });
  assert.equal(p.cash, c0 + 100 - 110);
});

test('ô mức phí: Đóng học phí 200 vào hũ, Nổ hũ ăn cả hũ', () => {
  const g = mk(2, { dice: [[2, 3]], wheel: ['jackpot'] });
  roll(g); // ô 5
  assert.equal(g.pot, 200);
  assert.equal(g.player('p0').cash, 1300);
  g.pot = 900;
  const q = g.player('p1');
  q.pos = 30;
  g.script.dice.push([1, 1]);
  while (g.current.id !== 'p1') g.autoAct();
  roll(g, 'p1'); // 30 + 2 = 32 vòng quay
  assert.equal(q.cash, 1500 + 900);
  assert.equal(g.pot, 0);
});

test('thẻ Cướp bến xe: chuyển bến miễn phí, nếu đang thế chấp phải trả khoản chuộc', () => {
  const g = mk(2, { dice: [[1, 3]], cards: ['stealbus'] });
  give(g, 'p1', [6, 18]);
  g.props[18].mortgaged = true;
  roll(g); // ô 4: Cơ hội
  assert.equal(g.pending.type, 'choice');
  assert.equal(g.pending.options.length, 2);
  const idx = g.pending.options.findIndex((o) => o.meta.tile === 18);
  const cash = g.player('p0').cash;
  g.act('p0', { type: 'choose', index: idx });
  assert.equal(g.props[18].owner, 'p0');
  assert.equal(g.props[18].mortgaged, false);
  assert.equal(g.player('p0').cash, cash - 110);
});

test('thẻ Thu hồi mặt bằng chặn thu thuê 2 vòng, Thanh tra bắt nộp 150, Vé tháng miễn thuê bến 3 lượt', () => {
  const g = mk(2, { dice: [[1, 3]], cards: ['reclaim'] });
  give(g, 'p1', [10]);
  roll(g);
  g.act('p0', { type: 'choose', index: 0 });
  assert.ok(g.props[10].noRentUntilTurn > g.turnNo);

  const h = mk(2, { dice: [[1, 3]], cards: ['inspect'] });
  give(h, 'p1', [10]);
  roll(h);
  h.act('p0', { type: 'choose', index: 0 });
  assert.equal(h.player('p1').cash, 1350);

  const k = mk(2, { dice: [[1, 3]], cards: ['ticket'] });
  roll(k);
  assert.equal(k.player('p0').freeBus, 3);
});

test('vòng quay Thâu tóm: đổi tài sản chưa xây, đối thủ bắt buộc đồng ý', () => {
  const g = mk(2, { dice: [[1, 1]], wheel: ['takeover'] });
  g.player('p0').pos = 30;
  give(g, 'p0', [1]);
  give(g, 'p1', [47]);
  roll(g);
  g.act('p0', { type: 'choose', index: 0 });
  g.act('p0', { type: 'choose', index: 0 });
  assert.equal(g.props[47].owner, 'p0');
  assert.equal(g.props[1].owner, 'p1');
});

test('phá sản vì nợ người chơi: tài sản chuyển cho chủ nợ, người phá sản bị loại, đất thành ma ám', () => {
  const g = mk(3, { dice: [[1, 3]], cards: ['borrow'] });
  const v = g.player('p1');
  v.cash = 20;
  give(g, 'p1', [13]);
  roll(g);
  g.act('p0', { type: 'choose', index: g.pending.options.findIndex((o) => o.meta.player === 'p1') });
  // v có thể bán/thế chấp 13 (70 tr) cho đủ 100? 20 + 70 < 100 -> phá sản ngay
  assert.equal(v.status, 'out');
  assert.equal(g.props[13].owner, null);
  assert.equal(g.props[13].haunted, true);
  assert.equal(g.player('p0').charms, 1);
  assert.equal(g.player('p0').cash, 1500 + 20);
});

test('chỉ còn một người thì ván kết thúc ngay', () => {
  const g = mk(2, { dice: [[1, 3]], cards: ['borrow'] });
  g.player('p1').cash = 0;
  roll(g);
  g.act('p0', { type: 'choose', index: 0 });
  assert.equal(g.over, true);
  assert.equal(g.winner, 'p0');
  assert.equal(g.endReason, 'last');
});

test('người bị loại không còn lượt', () => {
  const g = mk(3, { dice: [[1, 2]] }, { init: (x) => { x.players[1].status = 'out'; } });
  g.act('p0', { type: 'roll' });
  g.act('p0', { type: 'buy' });
  assert.equal(g.pending.type, 'roll');
  assert.equal(g.pending.player, 'p2');
});

test('chế độ tăng tốc: tiền thuê +25%', () => {
  const g = mk(3);
  give(g, 'p0', [6]);
  const r = g.rentOf(6);
  g.enterSpeed();
  assert.equal(g.rentOf(6), Math.ceil(r * 1.25));
});

test('hết giờ: người có tổng tài sản cao nhất thắng', () => {
  const g = mk(3);
  g.player('p2').cash = 5000;
  g.setClock(60 * 60);
  g.autoAct();
  assert.equal(g.over, true);
  assert.equal(g.endReason, 'time');
  assert.equal(g.winner, 'p2');
});

test('bot chơi trọn 200 ván ở mọi cỡ phòng không lỗi, tiền không âm, mỗi ván có người thắng', () => {
  for (const n of [2, 3, 4, 5, 6]) {
    for (let seed = 1; seed <= 40; seed++) {
      const players = P(n);
      const g = new Game({ players, seed, config: { randomFirst: false } });
      const bots = {};
      players.forEach((p, i) => { bots[p.id] = makeBot(Object.keys(STYLES)[(seed + i) % 3], seed * 31 + i); });
      runBots(g, bots);
      assert.ok(g.winner);
      for (const p of g.players) assert.ok(p.cash >= 0, `tiền âm: ${p.name} ${p.cash}`);
      // mỗi tài sản có chủ phải thuộc người còn trong ván
      for (const [tid, st] of Object.entries(g.props)) {
        if (st.owner !== null) assert.equal(g.player(st.owner).status, 'active', `tile ${tid} thuộc người đã phá sản`);
        if (st.level > 0) assert.equal(BOARD[tid].kind, 'school');
      }
    }
  }
});

test('Vận may trong tay: chọn tổng xúc xắc 2-12 ở lượt kế tiếp, không kích hoạt lượt đôi', () => {
  const g = mk(2);
  const p = g.player('p0');
  p.turns = 2;
  g.applyCard(p, CARDS.find((c) => c.id === 'choose_dice')).next();
  assert.equal(p.nextDiceChoiceTurn, 3);
  p.turns = 3;
  const it = g.rollDice(p, true);
  const ask = it.next();
  assert.equal(ask.value.type, 'diceChoice');
  assert.equal(ask.value.min, 2);
  assert.equal(ask.value.max, 12);
  const result = it.next({ type: 'chooseDice', total: 12 });
  assert.equal(result.value.total, 12);
  assert.equal(result.value.isDouble, false);
  assert.equal(p.nextDiceChoiceTurn, null);
});

test('Cạm bẫy bất ngờ: đặt mìn lên người gần nhất phía trước theo chiều di chuyển', () => {
  const g = mk(3);
  const p = g.player('p0');
  p.pos = 10;
  g.player('p1').pos = 20;
  g.player('p2').pos = 15;
  g.applyCard(p, CARDS.find((c) => c.id === 'landmine')).next();
  assert.equal(g.player('p2').skipTurns, 1);
  assert.equal(g.player('p1').skipTurns, 0);
});

test('mọi thẻ đều chạy được (không throw) với 4 người', () => {
  for (const c of CARDS) {
    for (let seed = 1; seed <= 5; seed++) {
      const players = P(4);
      const g = new Game({ players, seed, config: { randomFirst: false }, script: { dice: [[1, 3]], cards: [c.id] } });
      give(g, 'p1', [6, 10, 18]); give(g, 'p2', [13, 15]); give(g, 'p3', [1, 3]);
      g.act('p0', { type: 'roll' }); // ô 4 Cơ hội
      let guard = 0;
      while (g.pending && g.current.id === 'p0' && guard++ < 20) g.autoAct();
    }
  }
});

test('dừng ở đất người khác: không tự trừ tiền; ra giá thì vẫn trả thuê, chủ quyết định bán', () => {
  for (const reply of ['accept', 'reject']) {
    const g = mk(2, { dice: [[2, 4]] });
    give(g, 'p1', [6]);
    roll(g);
    assert.equal(g.pending.type, 'rent');
    assert.equal(g.player('p0').cash, 1500);
    assert.throws(() => g.act('p0', { type: 'offer', amount: 1500 }));
    g.act('p0', { type: 'offer', amount: 300 });
    assert.equal(g.pending.type, 'sellOffer');
    assert.equal(g.pending.player, 'p1');
    assert.throws(() => g.act('p0', { type: 'accept' }));
    g.act('p1', { type: reply });
    const sold = reply === 'accept';
    assert.equal(g.props[6].owner, sold ? 'p0' : 'p1');
    assert.equal(g.player('p0').cash, 1500 - 25 - (sold ? 300 : 0));
    assert.equal(g.player('p1').cash, 1500 + 25 + (sold ? 300 : 0));
  }
});

test('mỗi chồng thẻ không lặp lại cho tới khi hết, và không lẫn thẻ riêng của chồng kia', () => {
  for (const [deck, only, never] of [['chance', 'split', 'villain'], ['fortune', 'villain', 'split']]) {
    const g = mk(2);
    const seen = [];
    g.applyCard = function* (p, c) { seen.push(c.id); };
    for (let i = 0; i < CARDS.length - 2; i++) g.drawCard(g.player('p0'), deck).next();
    assert.equal(new Set(seen).size, CARDS.length - 2);
    assert.ok(seen.includes(only) && !seen.includes(never));
  }
});

test('Cướp đất: lấy trường chưa xây của người khác, không mất tiền, trường đã xây thì không chọn được', () => {
  const g = mk(2, { dice: [[1, 3]], cards: ['stealland'] });
  give(g, 'p1', [1, 3]);
  g.props[3].level = 1;
  roll(g);
  assert.equal(g.pending.type, 'choice');
  assert.deepEqual(g.pending.options.map((o) => o.meta.tile), [1]);
  g.act('p0', { type: 'choose', index: 0 });
  assert.equal(g.props[1].owner, 'p0');
  assert.equal(g.player('p0').cash, 1500);
});

test('đấu giá công khai: giá phải tăng, người dẫn không tự nâng, người bỏ không vào lại, hết giờ người dẫn thắng', () => {
  const g = mk(3, { dice: [[2, 4]] });
  roll(g);
  g.act('p0', { type: 'pass' });
  assert.throws(() => g.act('p0', { type: 'bid', amount: 5 })); // dưới giá thấp nhất
  g.act('p0', { type: 'bid', amount: 100 });
  assert.throws(() => g.act('p0', { type: 'bid', amount: 200 })); // đang dẫn
  assert.throws(() => g.act('p0', { type: 'pass' }));
  assert.throws(() => g.act('p1', { type: 'bid', amount: 100 })); // phải cao hơn ít nhất 10
  assert.throws(() => g.act('p1', { type: 'bid', amount: 9999 })); // quá tiền
  g.act('p1', { type: 'pass' });
  assert.throws(() => g.act('p1', { type: 'bid', amount: 150 })); // đã bỏ
  g.autoAct(); // hết giờ
  assert.equal(g.props[6].owner, 'p0');
  assert.equal(g.player('p0').cash, 1400);
});

test('đấu giá công khai: không ai ra giá thì hết giờ đất vẫn trống; hết người nâng được thì kết thúc ngay', () => {
  const g = mk(2, { dice: [[2, 4]] });
  roll(g);
  g.act('p0', { type: 'pass' });
  g.autoAct();
  assert.equal(g.props[6].owner, null);
  assert.notEqual(g.pending.type, 'auction');
  const h = mk(2, { dice: [[2, 4]] });
  roll(h);
  h.act('p0', { type: 'pass' });
  h.act('p0', { type: 'bid', amount: 50 });
  h.act('p1', { type: 'pass' }); // p1 bỏ, p0 dẫn => xong ngay
  assert.equal(h.props[6].owner, 'p0');
});

test('đất đang thế chấp: không thu thuê nhưng vẫn ra giá mua được, mua về vẫn thế chấp', () => {
  const g = mk(2, { dice: [[2, 4]] });
  give(g, 'p1', [6]);
  g.props[6].mortgaged = true;
  roll(g);
  assert.equal(g.pending.type, 'rent');
  assert.equal(g.pending.rent, 0);
  g.act('p0', { type: 'offer', amount: 150 });
  g.act('p1', { type: 'accept' });
  assert.equal(g.props[6].owner, 'p0');
  assert.equal(g.props[6].mortgaged, true);
  assert.equal(g.player('p0').cash, 1350);
});

test('mặc định không chia sẵn đất cho ai', () => {
  const g = new Game({ players: P(6), seed: 3 });
  for (const p of g.players) assert.equal(g.owned(p).length, 0);
});

test('người đi đầu được bốc ngẫu nhiên (không luôn là ghế 0), rồi đi theo thứ tự, vòng mới tính khi quay lại người đầu', () => {
  const firsts = new Set();
  for (let seed = 1; seed <= 60; seed++) firsts.add(new Game({ players: P(4), seed }).turnIdx);
  assert.equal(firsts.size, 4);
  const g = new Game({ players: P(3), seed: 5 });
  const f = g.turnIdx;
  assert.equal(g.firstIdx, f);
  assert.equal(g.round, 1);
  assert.equal(g.current.id, g.players[f].id);
});

test('màn thiếu tiền chỉ đưa ra lựa chọn hợp lệ (trường cùng khu đã xây thì không thế chấp được)', () => {
  const g = mk(2, { dice: [[2, 3]] }, {
    init: (x) => { x.props[1].owner = x.props[3].owner = 'p0'; x.props[1].level = 1; x.players[0].cash = 180; },
  });
  g.act('p0', { type: 'roll' });
  assert.equal(g.pending.type, 'raise');
  assert.deepEqual(g.pending.sell, [1]);
  assert.deepEqual(g.pending.mortgage, []);
});

const card = (id, dice = [1, 3], n = 3, extra = {}) => mk(n, { dice: [dice], cards: [id] }, extra); // [1,3] đưa tới ô 4 Cơ hội
const pick = (g, re) => g.act(g.pending.player, { type: 'choose', index: g.pending.options.findIndex((o) => re.test(o.label)) });

test('Người xấu: nhận 150 tr', () => {
  const g = card('villain'); roll(g);
  pick(g, /nhận 150/);
  assert.equal(g.player('p0').cash, 1650);
});

test('Người xấu: nộp 30 tr, kéo người khác tới ô bất kỳ và họ phải trả tiền ở đó', () => {
  const g = card('villain'); give(g, 'p2', [47]); roll(g);
  pick(g, /kéo P1/);
  assert.equal(g.pending.options.length, 48);
  g.act('p0', { type: 'choose', index: 47 });
  assert.equal(g.player('p0').cash, 1470);
  assert.equal(g.player('p1').pos, 47);
  assert.equal(g.pending.type, 'rent');
  assert.equal(g.pending.player, 'p1');
  assert.equal(g.pending.rent, 40);
});

test('Người xấu: không đủ 30 tr thì chỉ còn lựa chọn nhận tiền', () => {
  const g = card('villain', [1, 3], 2, { init: (x) => { x.players[0].cash = 10; } }); roll(g);
  assert.equal(g.pending.options.length, 1);
});

test('Cưa đôi tài sản: gộp tiền mặt rồi chia đôi, lẻ thì người bốc được', () => {
  const g = card('split', [1, 3], 2, { init: (x) => { x.players[0].cash = 100; x.players[1].cash = 901; } }); roll(g);
  pick(g, /P1/);
  assert.equal(g.player('p0').cash, 501);
  assert.equal(g.player('p1').cash, 500);
});

test('khu nhà giàu: người vào tự tung xúc xắc, tiền = tổng × 20/40/60/80', () => {
  for (const [i, mult] of [20, 40, 60, 80].entries()) {
    const g = mk(2, { dice: [[4, 6], [3, 2]] });
    give(g, 'p1', [10, 14, 34, 40].slice(0, i + 1));
    roll(g);
    assert.equal(g.pending.type, 'richroll');
    roll(g, 'p0');
    assert.equal(g.pending.type, 'rent');
    assert.equal(g.pending.rent, 5 * mult);
  }
});

test('Lô đề: tung xúc xắc đi tiếp, dừng ở đất người khác thì chủ đất trả tiền cho mình', () => {
  const g = mk(2, { dice: [[1, 3], [2, 3]], cards: ['lottery'] });
  give(g, 'p1', [9]); // ô 4 + 5
  roll(g);
  assert.equal(g.player('p0').pos, 9);
  assert.equal(g.player('p0').cash, 1510);
  assert.equal(g.player('p1').cash, 1490);
});

const spin = (wheel, init, n = 3) => {
  const g = mk(n, { dice: [[1, 1]], wheel: [wheel] }, { init: (x) => { x.players[0].pos = 30; init?.(x); } });
  roll(g); // tới ô 32 Vòng quay
  return g;
};

test('vòng quay Họp lớp: cả phòng tới ô được chọn, người khác trả thuê', () => {
  const g = spin('reunion', (x) => { x.props[47].owner = 'p0'; });
  g.act('p0', { type: 'choose', index: 47 });
  assert.deepEqual(g.players.map((p) => p.pos), [47, 47, 47]);
  assert.equal(g.pending.type, 'rent');
  assert.equal(g.pending.player, 'p1');
});

test('vòng quay Đảo ví, Cả lớp quay cóp, Cướp giàu chia nghèo, Bao cả phòng, Đi lùi', () => {
  const money = (x) => [1000, 500, 200].forEach((c, i) => { x.players[i].cash = c; });
  assert.deepEqual(spin('walletpass', money).players.map((p) => p.cash), [200, 1000, 500]);
  assert.ok(spin('cheatall').players.every((p) => p.inJail && p.pos === 12));
  assert.deepEqual(spin('robin', money).players.map((p) => p.cash), [800, 500, 400]);
  assert.deepEqual(spin('simp', money).players.map((p) => p.cash), [900, 550, 250]);
  const g = spin('moonwalk', (x) => { x.players[1].pos = 20; x.players[2].pos = 29; });
  assert.deepEqual(g.players.map((p) => p.pos), [32, 15, 24]);
});

const haunt = (tile) => (x) => { x.props[tile].haunted = true; };

test('đất ma: mời thầy cúng trả 1,5 lần giá và lấy đất', () => {
  const g = mk(2, { dice: [[1, 2]] }, { init: haunt(3) });
  roll(g);
  assert.equal(g.pending.type, 'exorcise');
  g.act('p0', { type: 'exorcise' });
  assert.equal(g.player('p0').cash, 1500 - 90);
  assert.deepEqual([g.props[3].owner, g.props[3].haunted], ['p0', false]);
});

test('vong bám đến hết lượt kế tiếp mới phát tác', () => {
  const g = mk(2, { dice: [[1, 2], [3, 5], [1, 3]], vong: ['debt'], cards: ['mom'] }, { init: haunt(3) });
  roll(g);
  g.act('p0', { type: 'pass' });
  assert.ok(g.player('p0').vong);
  assert.equal(g.player('p0').cash, 1500);
  roll(g); // p1 tới ô Cơ hội, bốc thẻ xong là hết lượt
  assert.equal(g.current.id, 'p0');
  roll(g); // p0 đi từ 3 tới 7
  while (g.current.id === 'p0') g.autoAct();
  assert.equal(g.player('p0').vong, null);
  assert.equal(g.pot, 100);
});

test('vong lây: đi ngang người khác thì đẩy sang được, bùa của người nhận làm vong tan', () => {
  for (const charms of [0, 1]) {
    const g = mk(2, { dice: [[2, 3]] }, { init: (x) => { x.players[0].vong = { since: 0 }; x.players[1].pos = 3; x.players[1].charms = charms; } });
    roll(g);
    assert.equal(g.pending.type, 'choice');
    g.act('p0', { type: 'choose', index: 0 });
    assert.equal(g.player('p0').vong, null);
    assert.equal(!!g.player('p1').vong, charms === 0);
    assert.equal(g.player('p1').charms, 0);
  }
});

test('mỗi loại vong làm đúng việc của nó', () => {
  const run = (id) => {
    const g = mk(2, { dice: [[2, 4]], vong: [id], cards: ['mom'] }, { init: (x) => { x.players[0].pos = 18; x.players[0].vong = { since: 0 }; } });
    roll(g);
    for (let i = 0; i < 5 && g.current.id === 'p0'; i++) g.autoAct();
    return g.player('p0');
  };
  assert.equal(run('retake').inJail, true);
  assert.equal(run('wander').pos, 19);
  assert.ok(run('omen').cash >= 1700);
});

test('đất ma từ đầu ván: 2 ô (3 ô nếu từ 5 người), mỗi khu 3 trường tối đa một ô, công khai, thầy cúng 1,25 lần', () => {
  for (const [n, want] of [[2, 2], [4, 2], [5, 3], [6, 3]]) {
    for (let seed = 1; seed <= 40; seed++) {
      const g = new Game({ players: P(n), seed });
      const hs = Object.keys(g.props).map(Number).filter((id) => g.props[id].haunted);
      assert.equal(hs.length, want);
      const groups = hs.map((id) => BOARD[id].group);
      assert.equal(new Set(groups).size, want);
      for (const id of hs) {
        assert.equal(BOARD[id].kind, 'school');
        assert.equal(GROUP_TILES[BOARD[id].group].length, 3);
        assert.equal(g.props[id].owner, null);
        assert.equal(g.exorciseCost(id), Math.ceil(BOARD[id].price * 1.25));
      }
      assert.ok(g.log.some((l) => l.includes('Ma ám từ đầu ván')));
    }
  }
  const a = new Game({ players: P(3), seed: 7 }), b = new Game({ players: P(3), seed: 7 });
  assert.deepEqual(Object.keys(a.props).filter((i) => a.props[i].haunted), Object.keys(b.props).filter((i) => b.props[i].haunted));
});

test('đất ma có sẵn: mời thầy cúng giá 1,25 lần rồi thành đất thường; đất của người phá sản vẫn 1,5 lần', () => {
  const g = mk(2, { dice: [[1, 2]] }, { init: (x) => { x.props[3].haunted = true; x.props[3].startHaunted = true; } });
  roll(g);
  assert.equal(g.pending.type, 'exorcise');
  assert.equal(g.pending.cost, 75);
  g.act('p0', { type: 'exorcise' });
  assert.deepEqual([g.props[3].owner, g.props[3].haunted, g.props[3].startHaunted], ['p0', false, false]);
  assert.equal(g.player('p0').cash, 1425);
  const h = mk(2, {}, { init: (x) => { x.props[3].haunted = true; } });
  assert.equal(h.exorciseCost(3), 90);
});

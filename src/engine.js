// Engine luật Cờ tỷ phú đại học.
//
// Thiết kế: toàn bộ luật nằm trong một generator (`main`). Mỗi khi cần người chơi quyết định,
// generator `yield` một "yêu cầu" (pending). Ngoài đời (Socket.IO) máy chủ gửi pending cho client,
// nhận action về rồi gọi `game.act(playerId, action)`. Hết giờ thì gọi `game.autoAct()`.
// Engine không biết gì về mạng, bot hay giao diện.
//
//   const g = new Game({ players: [{id:'a',name:'An'}, {id:'b',name:'Bình'}], seed: 1 });
//   g.pending  -> { type:'roll', player:'a', ... }
//   g.act('a', { type:'roll' });

import {
  BOARD, BOARD_SIZE, CARDS, CONFIG, GROUPS, GROUP_TILES, JAIL_TILE, VONG, WHEEL,
} from './data.js';
import { makeRng } from './rng.js';

class GameOver extends Error {}
export class GameError extends Error {}

const bad = (msg) => { throw new GameError(msg); };
// Làm tròn lên có xử lý sai số số thực (200*0.55 = 110.00000000000001 -> 110, không phải 111)
const cl = (x) => Math.ceil(Math.round(x * 1e6) / 1e6);
const deepMerge = (a, b) => {
  if (!b) return a;
  const out = Array.isArray(a) ? a.slice() : { ...a };
  for (const k of Object.keys(b)) {
    out[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] ? deepMerge(a[k], b[k]) : b[k];
  }
  return out;
};

export class Game {
  /**
   * @param {{players:{id:string,name:string}[], seed?:number, config?:object,
   *          simClock?:boolean, pace?:number, onEvent?:Function,
   *          script?:{dice?:number[][], cards?:string[], wheel?:string[]}, init?:(g:Game)=>void}} opts
   */
  constructor(opts) {
    const n = opts.players.length;
    if (n < 2 || n > 6) throw new Error('Cần 2-6 người chơi');
    this.cfg = deepMerge(CONFIG, opts.config);
    this.rng = makeRng(opts.seed ?? Date.now());
    this.simClock = opts.simClock ?? true; // true: tự cộng thời gian ước lượng; false: server tự gọi setClock()
    this.pace = opts.pace ?? 1;
    this.onEvent = opts.onEvent || null;
    this.script = {
      dice: [...(opts.script?.dice || [])],
      vong: [...(opts.script?.vong || [])],
      cards: [...(opts.script?.cards || [])],
      wheel: [...(opts.script?.wheel || [])],
    };

    this.players = opts.players.map((p, seat) => ({
      id: p.id, name: p.name, seat,
      cash: this.cfg.startCash, pos: 0, inJail: false, jailFails: 0, doubles: 0,
      status: 'active', // active | out
      held: { jailFree: 0, houseFree: 0, reroll: 0, discount: 0 }, heldCards: [],
      freeBus: 0, freeBusFresh: false,
      turns: 0,
      nextDiceChoiceTurn: null, // lượt mà người chơi được chọn tổng xúc xắc (thẻ Vận may trong tay)
      skipTurns: 0, // số lượt phải bỏ qua do mìn
      vong: null, // { since } khi đang bị vong nhập
      charms: 0, // bùa miễn vong
    }));
    this.props = {};
    for (const t of BOARD) {
      if (['school', 'bus', 'rich'].includes(t.kind)) {
        this.props[t.id] = { owner: null, mortgaged: false, level: 0, noRentUntilTurn: 0, haunted: false, ruins: false, startHaunted: false };
      }
    }
    this.heldIds = new Set();
    this.decks = { chance: [], fortune: [] }; // mỗi chồng: đã bốc thì không ra lại cho tới khi hết bộ
    this.pot = 0;
    this.turnIdx = 0;
    this.firstIdx = 0; // ghế đi đầu; sang vòng mới khi lượt quay lại ghế này
    this.turnNo = 0;
    this.round = 1;
    this.clock = 0; // giây chơi (không tính 3 phút chuẩn bị)
    this.speed = false;
    this.over = false;
    this.winner = null;
    this.endReason = null;
    this.chain = 0;
    this.log = [];
    this.pending = null;
    this._seq = 0;
    // Tuỳ chọn thử nghiệm: chia sẵn n tài sản ngẫu nhiên cho mỗi người khi bắt đầu (luật chơi nhanh)
    if (this.cfg.haunt.start.on) this.hauntStart(); // trước khi chia sẵn để ô ma không bị chia cho ai
    if (this.cfg.dealStart > 0) {
      const deck = this.rng.shuffle(Object.keys(this.props).map(Number).filter((id) => !this.props[id].haunted));
      for (const pl of this.players) for (let k = 0; k < this.cfg.dealStart; k++) this.props[deck.pop()].owner = pl.id;
    }
    if (this.cfg.randomFirst && this.players.length > 1) { // rng riêng để không làm lệch xúc xắc/bài của ván
      this.turnIdx = this.firstIdx = makeRng((opts.seed ?? Date.now()) ^ 0x9e3779b9).int(0, this.players.length - 1);
    }
    if (opts.init) opts.init(this); // dùng cho test: dựng sẵn thế cờ trước khi chạy
    this.gen = this.main();
    this._resume(undefined);
  }

  // ---------- Giao diện với bên ngoài ----------
  get current() { return this.players[this.turnIdx]; }
  player(id) { return this.players.find((p) => p.id === id); }
  active() { return this.players.filter((p) => p.status === 'active'); }
  roomClock() { return this.cfg.time.prepSec + this.clock; }
  setClock(sec) { this.clock = sec; }

  act(playerId, action) {
    const req = this.pending;
    if (!req) bad('Ván đã kết thúc');
    if (req.open) {
      const done = req.handle(playerId, action ?? {});
      req.rev++;
      if (done) this._resume();
    } else if (req.multi) {
      if (!req.players.includes(playerId)) bad('Không phải việc của bạn');
      if (playerId in req.answers) bad('Bạn đã chọn rồi');
      req.answers[playerId] = req.validate(playerId, action ?? {});
      req.order.push(playerId); // thứ tự bấm, dùng khi đấu giá bằng nhau
      if (Object.keys(req.answers).length === req.players.length) this._resume(req.answers);
    } else {
      if (req.player !== playerId) bad('Chưa tới lượt bạn');
      this._resume(req.validate(action ?? {}));
    }
  }

  /** Hết giờ: thay mọi người chưa chọn bằng lựa chọn mặc định an toàn. */
  autoAct() {
    const req = this.pending;
    if (!req) return;
    if (req.open) this._resume();
    else if (req.multi) {
      for (const id of req.players) if (!(id in req.answers)) req.answers[id] = req.validate(id, req.auto(id));
      this._resume(req.answers);
    } else {
      this._resume(req.validate(req.auto()));
    }
  }

  /** Bản sao an toàn để gửi cho client (không có hàm). */
  view() {
    const pend = this.pending && Object.fromEntries(
      Object.entries(this.pending).filter(([, v]) => typeof v !== 'function'));
    return {
      players: this.players.map((p) => ({ ...p, netWorth: this.netWorth(p) })),
      props: this.props, pot: this.pot, turnIdx: this.turnIdx, round: this.round,
      clock: this.clock, speed: this.speed, over: this.over, winner: this.winner,
      endReason: this.endReason, pending: pend, log: this.log.slice(-30),
    };
  }

  _resume(answer) {
    const r = this.gen.next(answer);
    if (r.done) { this.pending = null; this.over = true; } else { this.pending = r.value; }
  }

  // ---------- Tiện ích ----------
  emit(type, data = {}) {
    if (this.onEvent) this.onEvent({ type, t: this.clock, round: this.round, speed: this.speed, ...data });
  }
  say(text) { this.log.push(text); if (this.log.length > 80) this.log.shift(); }
  cost(key) { if (this.simClock) this.clock += this.cfg.cost[key] * this.pace; }

  ask(spec) { return { id: ++this._seq, ...spec }; }
  /** Pending mở: mọi người trong `players` có thể hành động bất cứ lúc nào cho tới khi handle() trả true. */
  askOpen(spec) { return { id: ++this._seq, open: true, rev: 0, ...spec }; }
  askMulti(spec) { return { id: ++this._seq, multi: true, answers: {}, order: [], ...spec }; }

  owned(p) { return Object.keys(this.props).map(Number).filter((id) => this.props[id].owner === p.id); }
  ownsGroup(pid, group) { return GROUP_TILES[group].every((id) => this.props[id].owner === pid); }
  count(pid, kind) { return BOARD.filter((t) => t.kind === kind && this.props[t.id].owner === pid).length; }
  buildCost(tid) { return GROUPS[BOARD[tid].group].cost; }
  mortgageValue(tid) { return Math.floor(BOARD[tid].price * this.cfg.mortgageRate); }
  redeemCost(tid) { return cl(BOARD[tid].price * this.cfg.redeemRate); }

  netWorth(p) {
    if (p.status !== 'active') return 0;
    let w = p.cash;
    for (const tid of this.owned(p)) {
      const st = this.props[tid];
      w += st.mortgaged ? this.mortgageValue(tid) : BOARD[tid].price;
      if (st.level > 0) w += st.level * this.buildCost(tid);
    }
    return w;
  }

  liquidationValue(p) {
    let v = 0;
    for (const tid of this.owned(p)) {
      const st = this.props[tid];
      if (!st.mortgaged) v += this.mortgageValue(tid);
      if (st.level > 0) v += Math.floor(st.level * this.buildCost(tid) * 0.5);
    }
    return v;
  }

  rentOf(tid) {
    const t = BOARD[tid];
    const st = this.props[tid];
    if (st.owner === null) return 0;
    let r = 0;
    if (t.kind === 'school') {
      const base = t.price / 10;
      r = st.level === 0
        ? base * (this.ownsGroup(st.owner, t.group) ? this.cfg.monopolyMult : 1)
        : base * this.cfg.rentMultByLevel[st.level];
    } else if (t.kind === 'bus') {
      r = this.cfg.busRent[this.count(st.owner, 'bus')];
    } else if (t.kind === 'rich') {
      // Chưa tung thì chỉ ước lượng theo mức trung bình (dùng cho bot và gợi ý).
      r = this.cfg.richMult[this.count(st.owner, 'rich')] * this.cfg.richDice * 3.5;
    }
    if (this.speed) r = cl(r * this.cfg.speed.rentMult);
    return r;
  }

  // ---------- Luật xây / thế chấp ----------
  canBuild(p, tid, ignoreCash = false) {
    const t = BOARD[tid];
    if (t.kind !== 'school') return false;
    const st = this.props[tid];
    if (st.owner !== p.id || st.level >= this.cfg.maxLevel) return false;
    const g = GROUP_TILES[t.group];
    if (!g.every((id) => this.props[id].owner === p.id && !this.props[id].mortgaged)) return false;
    if (st.level > Math.min(...g.map((id) => this.props[id].level))) return false; // xây đều
    return ignoreCash || p.cash >= this.buildCost(tid);
  }
  canSell(p, tid) {
    const t = BOARD[tid];
    const st = this.props[tid];
    if (t.kind !== 'school' || st.owner !== p.id || st.level === 0) return false;
    return st.level === Math.max(...GROUP_TILES[t.group].map((id) => this.props[id].level));
  }
  canMortgage(p, tid) {
    const t = BOARD[tid];
    const st = this.props[tid];
    if (!st || st.owner !== p.id || st.mortgaged) return false;
    if (t.kind === 'school') return GROUP_TILES[t.group].every((id) => this.props[id].level === 0);
    return true;
  }
  canRedeem(p, tid, ignoreCash = false) {
    const st = this.props[tid];
    return !!st && st.owner === p.id && st.mortgaged && (ignoreCash || p.cash >= this.redeemCost(tid));
  }
  legal(p, op, ignoreCash = false) {
    const ids = Object.keys(this.props).map(Number);
    const fn = { build: (id) => this.canBuild(p, id, ignoreCash), sell: (id) => this.canSell(p, id),
      mortgage: (id) => this.canMortgage(p, id), redeem: (id) => this.canRedeem(p, id, ignoreCash) }[op];
    return ids.filter(fn);
  }

  applyProperty(p, a) {
    const tid = a.tile;
    const st = this.props[tid];
    switch (a.type) {
      case 'build': p.cash -= this.buildCost(tid); st.level++; this.emit('build', { player: p.id, tile: tid, level: st.level }); break;
      case 'sell': p.cash += Math.floor(this.buildCost(tid) / 2); st.level--; this.emit('sell', { player: p.id, tile: tid }); break;
      case 'mortgage': p.cash += this.mortgageValue(tid); st.mortgaged = true; this.emit('mortgage', { player: p.id, tile: tid }); break;
      case 'redeem': p.cash -= this.redeemCost(tid); st.mortgaged = false; this.emit('redeem', { player: p.id, tile: tid }); break;
      default: bad('Thao tác không hợp lệ');
    }
  }

  // ---------- Dòng chạy chính ----------
  * main() {
    try {
      this.emit('start');
      if (this.cfg.dealStart > 0) this.say(`🎁 Mỗi người được chia sẵn ${this.cfg.dealStart} tài sản`);
      if (this.cfg.randomFirst && this.players.length > 1) this.say(`🎲 Bốc thăm: ${this.players[this.turnIdx].name} đi đầu`);
      while (true) {
        const p = this.players[this.turnIdx];
        if (p.status !== 'out') {
          this.checkTime();
          if (this.over) return;
          this.turnNo++;
          if (p.skipTurns > 0) {
            p.turns++;
            p.skipTurns--;
            this.say(`💣 ${p.name} giẫm phải mìn và mất lượt này!`);
            this.emit('skip_turn', { player: p.id, reason: 'landmine' });
          } else {
            yield* this.playerTurn(p);
          }
          if (this.active().length <= 1) { this.finish('last'); return; }
        }
        this.turnIdx = (this.turnIdx + 1) % this.players.length;
        if (this.turnIdx === this.firstIdx) this.round++;
      }
    } catch (e) {
      if (!(e instanceof GameOver)) throw e;
    }
  }

  checkTime() {
    const t = this.cfg.time;
    if (!this.speed && this.roomClock() >= t.speedAtSec) this.enterSpeed();
    if (this.roomClock() >= t.endAtSec) this.finish('time');
  }

  enterSpeed() {
    this.speed = true;
    this.say('⚡ CHẾ ĐỘ TĂNG TỐC: thuê +25%');
    this.emit('speed');
  }

  finish(reason) {
    if (this.over) return;
    this.over = true;
    this.endReason = reason;
    const act = this.active();
    if (reason === 'last') this.winner = act[0]?.id ?? null;
    else {
      act.sort((a, b) => this.netWorth(b) - this.netWorth(a) || b.cash - a.cash);
      this.winner = act[0].id;
    }
    this.say(`🏆 ${this.player(this.winner).name} thắng (${reason === 'last' ? 'người cuối cùng' : 'hết giờ, tổng tài sản cao nhất'})`);
    this.emit('end', { reason, winner: this.winner });
  }

  // ---------- Lượt của người chơi ----------
  * playerTurn(p) {
    p.turns++;
    p.doubles = 0;
    this.cost('turn');
    this.emit('turn', { player: p.id });
    let again = true;
    while (again && p.status === 'active') {
      again = false;
      let d = null;
      let bonus = true;
      if (p.inJail) {
        d = yield* this.jailPhase(p);
        if (p.status !== 'active' || p.inJail) break;
        if (d) bonus = false; // đổ ra đôi để thoát: đi nhưng không được đổ thêm
      }
      if (!d) {
        yield this.ask({ type: 'roll', player: p.id, validate: (a) => (a.type === 'roll' ? a : bad('Hãy đổ xúc xắc')), auto: () => ({ type: 'roll' }) });
        d = yield* this.rollDice(p, true);
        if (d.isDouble) {
          p.doubles++;
          if (p.doubles >= 3) { this.sendToJail(p, '3 lần ra đôi liên tiếp'); break; }
        } else p.doubles = 0;
      }
      yield* this.moveForward(p, d.total);
      if (p.status !== 'active' || p.inJail) break;
      if (d.isDouble && bonus) again = true;
    }
    if (p.status === 'active' && p.vong && p.vong.since < p.turns) yield* this.vongStrike(p);
    if (p.status === 'active') yield* this.managePhase(p);
    if (p.freeBus > 0) { if (p.freeBusFresh) p.freeBusFresh = false; else p.freeBus--; }
  }

  rawRoll() {
    const s = this.script.dice.shift();
    const a = s ? s[0] : this.rng.int(1, 6);
    const b = s ? s[1] : this.rng.int(1, 6);
    return { a, b, total: a + b, isDouble: a === b };
  }

  * rollDice(p, allowReroll) {
    let d;
    if (p.nextDiceChoiceTurn !== null && p.turns >= p.nextDiceChoiceTurn) {
      const ans = yield this.ask({
        type: 'diceChoice', player: p.id, min: 2, max: 12,
        validate: (a) => (a.type === 'chooseDice' && Number.isInteger(a.total) && a.total >= 2 && a.total <= 12 ? a : bad('Chọn tổng xúc xắc từ 2 đến 12')),
        auto: () => ({ type: 'chooseDice', total: 7 }),
      });
      const pairs = { 2:[1,1], 3:[1,2], 4:[1,3], 5:[1,4], 6:[1,5], 7:[1,6], 8:[2,6], 9:[3,6], 10:[4,6], 11:[5,6], 12:[6,6] };
      const [a, b] = pairs[ans.total];
      // Chọn tổng bước không kích hoạt lượt thưởng do ra đôi.
      d = { a, b, total: ans.total, isDouble: false };
      p.nextDiceChoiceTurn = null;
      this.say(`🎯 ${p.name} tự chọn xúc xắc: đi ${ans.total} ô`);
    } else {
      d = this.rawRoll();
    }
    this.cost('roll');
    this.emit('roll', { player: p.id, dice: [d.a, d.b] });
    if (allowReroll && p.held.reroll > 0) {
      const ans = yield this.ask({
        type: 'reroll', player: p.id, dice: [d.a, d.b], pos: p.pos,
        validate: (a) => (['reroll', 'keep'].includes(a.type) ? a : bad('Chọn đổ lại hoặc giữ')),
        auto: () => ({ type: 'keep' }),
      });
      if (ans.type === 'reroll') {
        this.useHeld(p, 'reroll');
        d = this.rawRoll();
        this.cost('roll');
        this.emit('roll', { player: p.id, dice: [d.a, d.b], reroll: true });
      }
    }
    return d;
  }

  useHeld(p, key) {
    p.held[key]--;
    const id = p.heldCards.find((cid) => CARDS.find((c) => c.id === cid).hold === key);
    p.heldCards.splice(p.heldCards.indexOf(id), 1);
    this.heldIds.delete(id);
    this.emit('use_card', { player: p.id, card: id });
  }

  * jailPhase(p) {
    this.cost('jail');
    const canPay = p.cash >= this.cfg.jailFee;
    const ans = yield this.ask({
      type: 'jail', player: p.id, fee: this.cfg.jailFee, fails: p.jailFails,
      canPay, hasCard: p.held.jailFree > 0,
      validate: (a) => {
        if (a.type === 'pay' && !canPay) bad('Không đủ tiền nộp phạt');
        if (a.type === 'card' && p.held.jailFree <= 0) bad('Không có thẻ');
        return ['roll', 'pay', 'card'].includes(a.type) ? a : bad('Lựa chọn không hợp lệ');
      },
      auto: () => ({ type: p.held.jailFree > 0 ? 'card' : 'roll' }),
    });
    if (ans.type === 'card') { this.useHeld(p, 'jailFree'); this.leaveJail(p); return null; }
    if (ans.type === 'pay') { yield* this.pay(p, this.cfg.jailFee, 'bank'); this.leaveJail(p); return null; }
    const d = yield* this.rollDice(p, false);
    if (d.isDouble) { this.leaveJail(p); return d; }
    p.jailFails++;
    if (p.jailFails >= this.cfg.jailMaxFails) {
      const ok = yield* this.pay(p, this.cfg.jailFee, 'bank');
      if (!ok) return null;
      this.leaveJail(p);
      return d; // bắt buộc nộp rồi đi theo số vừa đổ
    }
    return null;
  }

  leaveJail(p) { p.inJail = false; p.jailFails = 0; this.emit('leave_jail', { player: p.id }); }

  sendToJail(p, why) {
    p.pos = JAIL_TILE; p.inJail = true; p.jailFails = 0; p.doubles = 0;
    this.say(`${p.name} vào phòng thi lại (${why})`);
    this.emit('jail', { player: p.id, why });
  }

  // ---------- Di chuyển ----------
  * moveForward(p, n, { salary = true, reverse = false } = {}) {
    const from = p.pos;
    p.pos = (from + n) % BOARD_SIZE;
    if (salary && from + n >= BOARD_SIZE) { p.cash += this.cfg.salary; this.emit('salary', { player: p.id }); }
    this.emit('move', { player: p.id, from, to: p.pos });
    yield* this.passVong(p, Array.from({ length: n }, (_, i) => (from + i + 1) % BOARD_SIZE));
    yield* this.landOn(p, p.pos, { reverse });
  }
  * moveBack(p, n, o = {}) {
    const from = p.pos;
    p.pos = (from - n + BOARD_SIZE) % BOARD_SIZE;
    this.emit('move', { player: p.id, from, to: p.pos, back: true });
    yield* this.passVong(p, Array.from({ length: n }, (_, i) => (from - i - 1 + BOARD_SIZE) % BOARD_SIZE));
    yield* this.landOn(p, p.pos, o);
  }
  * moveToForward(p, tid) {
    const n = (tid - p.pos + BOARD_SIZE) % BOARD_SIZE || BOARD_SIZE;
    yield* this.moveForward(p, n);
  }

  * landOn(p, tid, o = {}) {
    if (this.chain >= 6 || p.status !== 'active') return;
    this.chain++;
    try {
      const t = BOARD[tid];
      this.cost('land');
      this.emit('land', { player: p.id, tile: tid });
      switch (t.kind) {
        case 'school': case 'bus': case 'rich': {
          const st = this.props[tid];
          if (st.haunted) yield* this.hauntedLand(p, t, o);
          else if (st.owner === null) { if (!o.rentOnly && !o.forced) yield* this.offerBuy(p, t); }
          else if (st.owner !== p.id) yield* (o.reverse ? this.payVisitor(p, t) : this.chargeRent(p, t));
          break;
        }
        case 'chance': case 'fortune': if (!o.rentOnly && !o.forced) yield* this.drawCard(p, t.kind); break;
        case 'wheel': if (!o.rentOnly && !o.forced) yield* this.spinWheel(p); break;
        case 'fee': if (!o.rentOnly) { this.emit('fee', { player: p.id, tile: tid, amount: t.amount }); yield* this.pay(p, t.amount, 'pot'); } break;
        case 'gojail': if (!o.rentOnly) this.sendToJail(p, 'Quay cóp'); break;
        default: break;
      }
    } finally { this.chain--; }
  }

  // ---------- Đất ma ám và vong ----------
  exorciseCost(tid) {
    const h = this.cfg.haunt;
    return cl(BOARD[tid].price * (this.props[tid].startHaunted ? h.start.rate : h.exorciseRate));
  }

  /** Đầu ván: vài trường bị ma ám sẵn. Chỉ chọn khu có 3 trường, mỗi khu tối đa một ô. */
  hauntStart() {
    const s = this.cfg.haunt.start;
    const count = this.players.length >= s.bigFrom ? s.countBig : s.count;
    const groups = this.rng.shuffle(Object.keys(GROUP_TILES).filter((g) => GROUP_TILES[g].length === 3)).slice(0, count);
    const tiles = groups.map((g) => this.rng.pick(GROUP_TILES[g])).sort((a, b) => a - b);
    for (const tid of tiles) Object.assign(this.props[tid], { haunted: true, startHaunted: true });
    this.say(`👻 Ma ám từ đầu ván: ${tiles.map((tid) => BOARD[tid].name).join(', ')}`);
  }

  /** Bước vào đất ma: tự đi tới thì được mời thầy cúng (nếu đủ tiền), không thì vong nhập. */
  * hauntedLand(p, t, o) {
    const cost = this.exorciseCost(t.id);
    if (!o.rentOnly && !o.forced && p.cash >= cost) {
      this.cost('buyDecision');
      const ans = yield this.ask({
        type: 'exorcise', player: p.id, tile: t.id, cost,
        validate: (a) => (['exorcise', 'pass'].includes(a.type) ? a : bad('Chọn mời thầy cúng hoặc không')),
        auto: () => ({ type: 'pass' }),
      });
      if (ans.type === 'exorcise') {
        p.cash -= cost;
        Object.assign(this.props[t.id], { owner: p.id, haunted: false, ruins: false, startHaunted: false });
        this.say(`🧧 ${p.name} mời thầy cúng ${t.name} hết ${cost} tr, đất giờ là của ${p.name}`);
        this.emit('exorcise', { player: p.id, tile: t.id, price: cost });
        return;
      }
    }
    this.possess(p, `bước vào ${t.name}`);
  }

  /** Vong nhập vào `p`. Trả về false nếu bùa đỡ được hoặc đã bị nhập sẵn. */
  possess(p, why) {
    if (p.vong) return false;
    if (p.charms > 0) {
      p.charms--;
      this.say(`🧿 Bùa của ${p.name} đỡ được vong`);
      this.emit('charm', { player: p.id });
      return false;
    }
    p.vong = { since: p.turns };
    this.say(`👻 ${p.name} bị vong nhập (${why})`);
    this.emit('possessed', { player: p.id });
    return true;
  }

  /** Đang bị vong mà đi ngang (hoặc dừng cùng ô) người khác trong lượt của mình thì được đẩy sang. */
  * passVong(p, path) {
    if (!p.vong || p !== this.current || p.status !== 'active') return;
    const met = this.others(p).filter((o) => !o.vong && path.includes(o.pos));
    if (!met.length) return;
    const opts = met.map((o) => ({ label: `👻 Đẩy vong sang ${o.name}`, meta: { kind: 'vong_pass', player: o.id } }));
    opts.push({ label: 'Giữ lại (biết đâu có lộc)', meta: { kind: 'vong_keep' } });
    const pick = yield* this.choose(p, 'Bạn đi ngang qua người khác khi đang bị vong', opts);
    if (pick.meta.kind !== 'vong_pass') return;
    const target = this.player(pick.meta.player);
    p.vong = null; // bùa của người nhận vẫn đỡ được, khi đó vong tan luôn
    this.possess(target, `${p.name} đẩy sang`);
  }

  /** Hết lượt mà chưa đẩy được thì vong phát tác. */
  * vongStrike(p) {
    p.vong = null;
    const sc = this.script.vong.shift();
    const v = sc ? VONG.find((x) => x.id === sc) : this.rng.pick(VONG);
    const c = this.cfg.haunt;
    this.say(`👻 ${v.name} phát tác trên ${p.name}: ${v.text}`);
    this.emit('vong', { player: p.id, result: v.id });
    if (v.id === 'debt') yield* this.pay(p, c.debt, 'pot');
    else if (v.id === 'retake') this.sendToJail(p, v.name);
    else if (v.id === 'wander') { if (!p.inJail) yield* this.moveBack(p, c.back); }
    else p.cash += c.omen;
  }

  // ---------- Mua, đấu giá, thuê ----------
  * offerBuy(p, t) {
    const price = t.price;
    const disc = cl(price * this.cfg.discountRate);
    const canBuy = p.cash >= price;
    const canDisc = t.kind === 'school' && p.held.discount > 0 && p.cash >= disc;
    if (canBuy || canDisc) {
      this.cost('buyDecision');
      const ans = yield this.ask({
        type: 'buy', player: p.id, tile: t.id, price, discountPrice: canDisc ? disc : null, canBuy,
        validate: (a) => {
          if (a.type === 'buy' && !canBuy) bad('Không đủ tiền');
          if (a.type === 'discount' && !canDisc) bad('Không dùng được thẻ giảm giá');
          return ['buy', 'discount', 'pass'].includes(a.type) ? a : bad('Lựa chọn không hợp lệ');
        },
        auto: () => ({ type: 'pass' }),
      });
      if (ans.type === 'buy' || ans.type === 'discount') {
        let pay = price;
        if (ans.type === 'discount') { this.useHeld(p, 'discount'); pay = disc; }
        p.cash -= pay;
        this.props[t.id].owner = p.id;
        this.say(`${p.name} mua ${t.name} giá ${pay} tr`);
        this.emit('buy', { player: p.id, tile: t.id, price: pay });
        return;
      }
    }
    yield* this.auction(t);
  }

  /**
   * Đấu giá công khai: giá tăng dần, ai cũng thấy. Mỗi lần có người ra giá, server đặt lại đồng hồ ngắn
   * (xem server.js); người đã bỏ thì không vào lại, người đang dẫn giá không tự nâng tiếp.
   * Hết giờ thì người đang dẫn giá thắng; không ai ra giá thì đất vẫn trống.
   */
  * auction(t) {
    this.cost('auction');
    const players = this.active().map((x) => x.id);
    const step = this.cfg.bidStep;
    const req = this.askOpen({
      type: 'auction', tile: t.id, players, minBid: this.cfg.minBid, step,
      bid: 0, leader: null, out: [], live: [...players], minNext: this.cfg.minBid,
      handle: (id, a) => {
        if (!players.includes(id)) bad('Không phải việc của bạn');
        if (req.out.includes(id)) bad('Bạn đã bỏ cuộc rồi');
        if (a.type === 'pass') {
          if (id === req.leader) bad('Bạn đang dẫn giá, cứ chờ là thắng');
          req.out.push(id);
        } else if (a.type === 'bid') {
          if (id === req.leader) bad('Bạn đang dẫn giá rồi');
          if (!Number.isInteger(a.amount) || a.amount < req.minNext) bad(`Giá thấp nhất lúc này là ${req.minNext} tr`);
          if (a.amount > this.player(id).cash) bad('Không đủ tiền');
          this.cost('auctionBid');
          req.bid = a.amount; req.leader = id; req.minNext = a.amount + step;
          this.emit('auction_bid', { tile: t.id, player: id, amount: a.amount });
        } else bad('Hãy ra giá hoặc bỏ cuộc');
        req.live = players.filter((x) => x !== req.leader && !req.out.includes(x) && this.player(x).cash >= req.minNext);
        return req.live.length === 0; // không còn ai nâng được thì kết thúc ngay
      },
      auto: () => {}, // hết giờ: dừng đấu giá với kết quả hiện tại
    });
    yield req;
    if (!req.leader) { this.emit('auction', { tile: t.id, sold: false }); return; }
    const winner = this.player(req.leader);
    winner.cash -= req.bid;
    this.props[t.id].owner = winner.id;
    this.say(`${winner.name} thắng đấu giá ${t.name} với ${req.bid} tr`);
    this.emit('auction', { tile: t.id, sold: true, player: winner.id, price: req.bid });
  }

  * chargeRent(p, t) {
    const st = this.props[t.id];
    const owner = this.player(st.owner);
    if (owner.status !== 'active') return;
    if (st.mortgaged) { yield* this.offerMortgaged(p, owner, t); return; } // không thu thuê nhưng vẫn mua được
    if (this.turnNo <= st.noRentUntilTurn) { this.emit('rent_blocked', { player: p.id, tile: t.id }); return; }
    if (t.kind === 'bus' && p.freeBus > 0) { this.emit('rent_free', { player: p.id, tile: t.id }); return; }
    const rent = yield* this.rentFor(p, t);
    if (rent <= 0 || p.status !== 'active') return;
    // Người dừng chân tự bấm: trả thuê, dùng thẻ miễn, hoặc trả thuê rồi ra giá mua lại đất.
    const hasCard = p.held.houseFree > 0;
    const maxOffer = p.cash - rent;
    const canOffer = st.level === 0 && maxOffer >= this.cfg.minBid;
    this.cost('buyDecision');
    const ans = yield this.ask({
      type: 'rent', player: p.id, tile: t.id, owner: owner.id, rent, hasCard, canOffer, maxOffer,
      validate: (a) => {
        if (a.type === 'pay') return a;
        if (a.type === 'use' && hasCard) return a;
        if (a.type === 'offer' && canOffer) {
          if (!Number.isInteger(a.amount) || a.amount < this.cfg.minBid) bad(`Giá thấp nhất là ${this.cfg.minBid} tr`);
          if (a.amount > maxOffer) bad('Không đủ tiền để vừa trả thuê vừa mua');
          return a;
        }
        return bad('Lựa chọn không hợp lệ');
      },
      auto: () => ({ type: hasCard ? 'use' : 'pay' }),
    });
    if (ans.type === 'use') { this.useHeld(p, 'houseFree'); this.emit('rent_free', { player: p.id, tile: t.id }); return; }
    this.say(`${p.name} trả ${rent} tr tiền thuê ${t.name} cho ${owner.name}`);
    const before = p.status;
    yield* this.pay(p, rent, owner);
    if (before === 'active') this.emit('rent', { from: p.id, to: owner.id, tile: t.id, amount: rent });
    if (ans.type === 'offer') yield* this.sellOffer(p, owner, t, ans.amount);
  }

  /** Tiền thuê thật sự của lượt này. Khu nhà giàu: người bước vào phải tung xúc xắc. */
  * rentFor(p, t) {
    if (t.kind !== 'rich') return this.rentOf(t.id);
    const mult = this.cfg.richMult[this.count(this.props[t.id].owner, 'rich')];
    yield this.ask({
      type: 'richroll', player: p.id, tile: t.id, owner: this.props[t.id].owner, mult,
      validate: (a) => (a.type === 'roll' ? a : bad('Hãy tung xúc xắc')),
      auto: () => ({ type: 'roll' }),
    });
    let values;
    if (this.cfg.richDice === 2) { const d = this.rawRoll(); values = [d.a, d.b]; }
    else values = Array.from({ length: this.cfg.richDice }, () => this.rng.int(1, 6));
    this.cost('roll');
    this.emit('roll', { player: p.id, dice: values });
    const sum = values.reduce((a, b) => a + b, 0);
    const rent = this.speed ? cl(sum * mult * this.cfg.speed.rentMult) : sum * mult;
    this.say(`🎲 ${p.name} tung ${values.join(' + ')} ở ${t.name}: ${sum} × ${mult}${this.speed ? ' (+25%)' : ''} = ${rent} tr`);
    return rent;
  }

  /** Thẻ Lô đề: đảo chiều, chủ đất trả tiền thuê cho người vừa bước vào. */
  * payVisitor(p, t) {
    const st = this.props[t.id];
    const owner = this.player(st.owner);
    if (owner.status !== 'active' || st.mortgaged || this.turnNo <= st.noRentUntilTurn) return;
    const rent = yield* this.rentFor(p, t);
    this.say(`🎯 Lô về! ${owner.name} phải trả ${p.name} ${rent} tr vì ${p.name} ghé ${t.name}`);
    this.emit('reverse_rent', { from: owner.id, to: p.id, tile: t.id, amount: rent });
    yield* this.pay(owner, rent, p);
  }

  * offerMortgaged(p, owner, t) {
    if (p.status !== 'active' || p.cash < this.cfg.minBid) return;
    this.cost('buyDecision');
    const ans = yield this.ask({
      type: 'rent', player: p.id, tile: t.id, owner: owner.id, rent: 0, mortgaged: true,
      hasCard: false, canOffer: true, maxOffer: p.cash,
      validate: (a) => {
        if (a.type === 'pay') return a;
        if (a.type !== 'offer') return bad('Lựa chọn không hợp lệ');
        if (!Number.isInteger(a.amount) || a.amount < this.cfg.minBid) bad(`Giá thấp nhất là ${this.cfg.minBid} tr`);
        if (a.amount > p.cash) bad('Không đủ tiền');
        return a;
      },
      auto: () => ({ type: 'pay' }),
    });
    if (ans.type === 'offer') yield* this.sellOffer(p, owner, t, ans.amount);
  }

  /** Chủ đất quyết định có bán theo giá được trả hay không. */
  * sellOffer(buyer, owner, t, amount) {
    const st = this.props[t.id];
    this.say(`${buyer.name} ra giá ${amount} tr mua lại ${t.name}`);
    this.cost('buyDecision');
    const ans = yield this.ask({
      type: 'sellOffer', player: owner.id, from: buyer.id, tile: t.id, amount, mortgaged: st.mortgaged,
      validate: (a) => (['accept', 'reject'].includes(a.type) ? a : bad('Chọn bán hoặc từ chối')),
      auto: () => ({ type: 'reject' }),
    });
    if (ans.type === 'reject') { this.say(`${owner.name} không bán ${t.name}`); return; }
    this.transfer(buyer, owner, amount);
    st.owner = buyer.id;
    this.say(`🤝 ${owner.name} bán ${t.name} cho ${buyer.name} giá ${amount} tr`);
    this.emit('resale', { player: buyer.id, from: owner.id, tile: t.id, price: amount });
  }

  // ---------- Thanh toán, phá sản ----------
  transfer(from, to, n) {
    from.cash -= n;
    if (to === 'pot') this.pot += n;
    else if (to !== 'bank') to.cash += n;
  }

  autoRaiseAction(p) {
    const cand = this.legal(p, 'mortgage').map((tile) => ({ tile, comp: BOARD[tile].kind === 'school' && this.ownsGroup(p.id, BOARD[tile].group) ? 1 : 0, price: BOARD[tile].price }))
      .sort((a, b) => a.comp - b.comp || a.price - b.price);
    if (cand.length) return { type: 'mortgage', tile: cand[0].tile };
    const sells = this.legal(p, 'sell').sort((a, b) => this.buildCost(a) - this.buildCost(b));
    if (sells.length) return { type: 'sell', tile: sells[0] };
    return { type: 'bankrupt' };
  }

  /** Trả `amount` cho creditor ('bank' | 'pot' | Player). Thiếu tiền thì phải bán/thế chấp, hết cách thì phá sản. */
  * pay(p, amount, creditor) {
    if (amount <= 0 || p.status !== 'active') return true;
    if (p.cash >= amount) { this.transfer(p, creditor, amount); return true; }
    if (p.cash + this.liquidationValue(p) < amount) { this.bankrupt(p, creditor); return false; }
    while (p.cash < amount) {
      this.cost('raise');
      const ans = yield this.ask({
        type: 'raise', player: p.id, need: amount, shortBy: amount - p.cash,
        sell: this.legal(p, 'sell'), mortgage: this.legal(p, 'mortgage'),
        creditor: creditor && typeof creditor === 'object' ? creditor.id : creditor,
        validate: (a) => {
          if (a.type === 'bankrupt') return a;
          if (a.type === 'mortgage' && this.canMortgage(p, a.tile)) return a;
          if (a.type === 'sell' && this.canSell(p, a.tile)) return a;
          return bad('Thao tác không hợp lệ');
        },
        auto: () => this.autoRaiseAction(p),
      });
      if (ans.type === 'bankrupt') { this.bankrupt(p, creditor); return false; }
      this.applyProperty(p, ans);
    }
    this.transfer(p, creditor, amount);
    return true;
  }

  bankrupt(p, creditor) {
    this.cost('bankrupt');
    let cash = p.cash;
    const lost = this.owned(p);
    const built = lost.filter((tid) => this.props[tid].level > 0); // thành nhà hoang
    for (const tid of lost) {
      const st = this.props[tid];
      if (st.level > 0) { cash += Math.floor(st.level * this.buildCost(tid) * 0.5); st.level = 0; }
    }
    p.cash = 0;
    const toPlayer = creditor && typeof creditor === 'object';
    if (toPlayer) creditor.cash += cash; else if (creditor === 'pot') this.pot += cash;
    for (const tid of lost) {
      Object.assign(this.props[tid], { owner: null, mortgaged: false, level: 0, noRentUntilTurn: 0, haunted: true, ruins: built.includes(tid), startHaunted: false });
    }
    if (toPlayer && creditor.status === 'active') creditor.charms++;
    p.vong = null;
    p.charms = 0;
    for (const cid of p.heldCards) this.heldIds.delete(cid);
    p.heldCards = [];
    p.held = { jailFree: 0, houseFree: 0, reroll: 0, discount: 0 };
    p.freeBus = 0;
    p.inJail = false;
    p.status = 'out';
    this.say(`💥 ${p.name} PHÁ SẢN${toPlayer ? ` (vỡ nợ cho ${creditor.name})` : ''} - bị loại`);
    this.emit('bankrupt', { player: p.id, creditor: toPlayer ? creditor.id : creditor, status: p.status, lostTiles: lost.length });
    if (this.active().length <= 1) { this.finish('last'); throw new GameOver(); }
  }

  // ---------- Quản lý tài sản cuối lượt ----------
  * managePhase(p) {
    while (p.status === 'active') {
      if (!this.legal(p, 'build').length && !this.legal(p, 'redeem').length) return;
      this.cost('manageEnter');
      const ans = yield this.ask({
        type: 'manage', player: p.id,
        build: this.legal(p, 'build'), redeem: this.legal(p, 'redeem'),
        sell: this.legal(p, 'sell'), mortgage: this.legal(p, 'mortgage'),
        validate: (a) => {
          if (a.type === 'end') return a;
          const ok = { build: () => this.canBuild(p, a.tile), sell: () => this.canSell(p, a.tile),
            mortgage: () => this.canMortgage(p, a.tile), redeem: () => this.canRedeem(p, a.tile) }[a.type];
          if (!ok || !ok()) bad('Thao tác không hợp lệ');
          return a;
        },
        auto: () => ({ type: 'end' }),
      });
      if (ans.type === 'end') return;
      this.cost('manageAction');
      this.applyProperty(p, ans);
    }
  }

  // ---------- Chọn mục tiêu ----------
  * choose(p, prompt, options) {
    if (!options.length) return null;
    this.cost('choice');
    const ans = yield this.ask({
      type: 'choice', player: p.id, prompt, options,
      validate: (a) => (a.type === 'choose' && Number.isInteger(a.index) && a.index >= 0 && a.index < options.length ? a : bad('Lựa chọn không hợp lệ')),
      auto: () => ({ type: 'choose', index: this.rng.int(0, options.length - 1) }),
    });
    return options[ans.index];
  }

  // ---------- Thẻ Cơ hội / Khí vận ----------
  * drawCard(p, deck) {
    this.cost('card');
    const sc = this.script.cards.shift();
    let id = sc;
    if (sc) this.decks[deck] = this.decks[deck].filter((x) => x !== sc);
    else {
      if (!this.decks[deck].length) {
        this.decks[deck] = this.rng.shuffle(CARDS.filter((c) => (!c.deck || c.deck === deck) && !this.heldIds.has(c.id)).map((c) => c.id));
      }
      id = this.decks[deck].pop();
      // Thẻ cầm tay nằm ở cả hai chồng: nếu đang có người giữ thì bỏ qua, bốc tiếp.
      if (this.heldIds.has(id)) return yield* this.drawCard(p, deck);
    }
    const card = CARDS.find((c) => c.id === id);
    this.say(`🃏 ${p.name} bốc thẻ: ${card.name}`);
    this.emit('card', { player: p.id, card: card.id, deck });
    yield* this.applyCard(p, card);
  }

  fizzle(p, c) { this.say(`(${c.name}: không có mục tiêu, thẻ vô hiệu)`); this.emit('fizzle', { player: p.id, card: c.id }); }

  others(p) { return this.active().filter((o) => o.id !== p.id); }

  * applyCard(p, c) {
    const money = { scholarship: 200, mom: 100, dad: 80, laundry: 50 };
    const fines = { retake: 150, water: 100, uno: 120, bus74: 50 };
    if (c.id in money) { p.cash += money[c.id]; return; }
    if (c.id in fines) { yield* this.pay(p, fines[c.id], 'bank'); return; }
    switch (c.id) {
      case 'insurance':
        yield* this.pay(p, 100, 'bank');
        for (const o of this.others(p)) yield* this.pay(o, 50, 'bank');
        return;
      case 'hometown': {
        let d = 1;
        while (BOARD[(p.pos + d) % BOARD_SIZE].kind !== 'bus') d++;
        yield* this.moveForward(p, d);
        return;
      }
      case 'enroll': p.pos = 0; p.cash += this.cfg.salary; this.emit('move', { player: p.id, to: 0, teleport: true }); return;
      case 'ceremony':
        for (const o of this.active()) {
          o.pos = 0; if (o.inJail) this.leaveJail(o);
          o.cash += this.cfg.salary;
          this.emit('move', { player: o.id, to: 0, teleport: true });
        }
        return;
      case 'exchange': yield* this.moveToForward(p, 47); return;
      case 'wrongbus': yield* this.moveBack(p, 3); return;
      case 'hurry': yield* this.moveForward(p, 5); return;
      case 'cheat': this.sendToJail(p, 'dùng phao'); return;
      case 'jailfree': case 'lodging': case 'lifesaver': case 'discount':
        p.held[c.hold]++; p.heldCards.push(c.id); this.heldIds.add(c.id); return;
      case 'birthday':
        for (const o of this.others(p)) yield* this.pay(o, 30, p);
        return;
      case 'milktea':
        for (const o of this.others(p)) { if (p.status !== 'active') return; yield* this.pay(p, 20, o); }
        return;
      case 'roommate':
        for (const o of this.others(p)) { if (p.status !== 'active') return; yield* this.pay(p, 50, o); }
        return;
      case 'borrow': {
        const opts = this.others(p).map((o) => ({ label: `Lấy 100 tr của ${o.name}`, meta: { kind: 'borrow', player: o.id } }));
        const pick = yield* this.choose(p, c.name, opts);
        if (!pick) return this.fizzle(p, c);
        this.emit('steal_cash', { from: pick.meta.player, to: p.id });
        yield* this.pay(this.player(pick.meta.player), 100, p);
        return;
      }
      case 'blackout': {
        const opts = this.targetTiles(p, (t) => t.kind === 'school').map((tid) => this.tileOption(tid, 'blackout'));
        const pick = yield* this.choose(p, c.name, opts);
        if (!pick) return this.fizzle(p, c);
        this.props[pick.meta.tile].noRentUntilTurn = this.turnNo + this.nonOut();
        this.emit('blackout', { player: p.id, tile: pick.meta.tile });
        return;
      }
      case 'reclaim': {
        const opts = this.targetTiles(p, (t) => t.kind === 'rich').map((tid) => this.tileOption(tid, 'reclaim'));
        const pick = yield* this.choose(p, c.name, opts);
        if (!pick) return this.fizzle(p, c);
        this.props[pick.meta.tile].noRentUntilTurn = this.turnNo + 2 * this.nonOut();
        this.emit('reclaim', { player: p.id, tile: pick.meta.tile });
        return;
      }
      case 'inspect': {
        const opts = this.targetTiles(p, (t) => t.kind === 'rich').map((tid) => this.tileOption(tid, 'inspect'));
        const pick = yield* this.choose(p, c.name, opts);
        if (!pick) return this.fizzle(p, c);
        this.emit('inspect', { player: p.id, tile: pick.meta.tile });
        yield* this.pay(this.player(this.props[pick.meta.tile].owner), 150, 'bank');
        return;
      }
      case 'ticket': p.freeBus = 3; p.freeBusFresh = true; return;
      case 'choose_dice':
        p.nextDiceChoiceTurn = p.turns + 1;
        this.say(`🎯 ${p.name} sẽ được tự chọn tổng xúc xắc ở lượt kế tiếp`);
        return;
      case 'landmine': {
        const targets = this.others(p).filter((o) => o.status === 'active').map((o) => ({
          player: o, distance: (o.pos - p.pos + BOARD_SIZE) % BOARD_SIZE || BOARD_SIZE,
        })).sort((a, b) => a.distance - b.distance);
        const target = targets[0]?.player;
        if (!target) return this.fizzle(p, c);
        target.skipTurns++;
        this.say(`💣 ${p.name} đặt mìn trước mặt ${target.name}; ${target.name} sẽ mất lượt kế tiếp!`);
        this.emit('mine', { player: p.id, target: target.id, tile: target.pos });
        return;
      }
      case 'stealbus': case 'stealland': {
        const kind = c.id === 'stealbus' ? 'bus' : 'school';
        const opts = this.targetTiles(p, (t) => t.kind === kind)
          .filter((tid) => this.props[tid].level === 0 && (!this.props[tid].mortgaged || p.cash >= this.redeemCost(tid)))
          .map((tid) => this.tileOption(tid, c.id));
        const pick = yield* this.choose(p, c.name, opts);
        if (!pick) return this.fizzle(p, c);
        const tid = pick.meta.tile;
        const st = this.props[tid];
        const from = st.owner;
        if (st.mortgaged) { p.cash -= this.redeemCost(tid); st.mortgaged = false; }
        st.owner = p.id;
        this.say(`🏴‍☠️ ${p.name} cướp ${BOARD[tid].name}!`);
        this.emit(c.id === 'stealbus' ? 'steal_bus' : 'steal_land', { player: p.id, from, tile: tid });
        return;
      }
      case 'swapschool': yield* this.swap(p, c, (tid) => BOARD[tid].kind === 'school' && !this.ownsGroup(this.props[tid].owner, BOARD[tid].group), 'swapschool'); return;
      case 'trip': {
        let d = 1;
        while (!['school', 'bus', 'rich'].includes(BOARD[(p.pos + d) % BOARD_SIZE].kind)) d++;
        const dest = (p.pos + d) % BOARD_SIZE;
        const opts = this.others(p).filter((o) => !o.inJail).map((o) => ({
          label: `Kéo ${o.name} đến ${BOARD[dest].name}`,
          meta: { kind: 'trip', player: o.id, dest, rent: this.props[dest].owner !== null && this.props[dest].owner !== o.id ? this.rentOf(dest) : 0 },
        }));
        const pick = yield* this.choose(p, c.name, opts);
        if (!pick) return this.fizzle(p, c);
        const v = this.player(pick.meta.player);
        v.pos = dest;
        this.emit('move', { player: v.id, to: dest, teleport: true });
        yield* this.landOn(v, dest, { rentOnly: true });
        return;
      }
      case 'lottery': {
        const d = this.rawRoll();
        this.cost('roll');
        this.emit('roll', { player: p.id, dice: [d.a, d.b] });
        this.say(`🎲 ${p.name} tung ${d.a} + ${d.b}, đi ${d.total} ô`);
        yield* this.moveForward(p, d.total, { reverse: true });
        return;
      }
      case 'split': {
        const opts = this.others(p).map((o) => ({ label: `${o.name} (đang có ${o.cash} tr)`, meta: { kind: 'split', player: o.id } }));
        const pick = yield* this.choose(p, `${c.name}: bạn đang có ${p.cash} tr, chọn người để gộp rồi chia đôi`, opts);
        if (!pick) return this.fizzle(p, c);
        const v = this.player(pick.meta.player);
        const total = p.cash + v.cash;
        v.cash = Math.floor(total / 2);
        p.cash = total - v.cash; // lẻ 1 tr thì người bốc thẻ được
        this.say(`✂️ ${p.name} cưa đôi với ${v.name}: ${p.name} còn ${p.cash} tr, ${v.name} còn ${v.cash} tr`);
        return;
      }
      case 'villain': {
        const victims = this.others(p).filter((o) => !o.inJail);
        const opts = [{ label: 'Làm người tốt: nhận 150 tr', meta: { kind: 'villain_money' } }];
        if (p.cash >= 30) for (const o of victims) opts.push({ label: `Nộp 30 tr, kéo ${o.name} đi`, meta: { kind: 'villain_drag', player: o.id } });
        const pick = yield* this.choose(p, c.name, opts);
        if (pick.meta.kind === 'villain_money') { p.cash += 150; this.say(`${p.name} nhận 150 tr`); return; }
        const v = this.player(pick.meta.player);
        const dest = yield* this.choose(p, `Kéo ${v.name} đến ô nào?`, this.tileChoices(v, 'villain_tile'));
        this.transfer(p, 'bank', 30);
        v.pos = dest.meta.tile;
        this.say(`😈 ${p.name} kéo ${v.name} đến ${BOARD[v.pos].name}`);
        this.emit('move', { player: v.id, to: v.pos, teleport: true });
        yield* this.landOn(v, v.pos, { forced: true });
        return;
      }
      case 'swappos': {
        const opts = this.others(p).filter((o) => !o.inJail).map((o) => ({ label: `Đổi chỗ với ${o.name} (ô ${o.pos})`, meta: { kind: 'swappos', player: o.id, tile: o.pos } }));
        const pick = yield* this.choose(p, c.name, opts);
        if (!pick) return this.fizzle(p, c);
        const v = this.player(pick.meta.player);
        const old = p.pos;
        p.pos = v.pos; v.pos = old;
        this.emit('move', { player: p.id, to: p.pos, teleport: true });
        this.emit('move', { player: v.id, to: v.pos, teleport: true });
        yield* this.landOn(p, p.pos);
        yield* this.landOn(v, v.pos, { rentOnly: true });
        return;
      }
      case 'subsidy': {
        const poor = this.active().sort((a, b) => this.netWorth(a) - this.netWorth(b))[0];
        poor.cash += 150;
        this.emit('subsidy', { player: poor.id });
        return;
      }
      case 'classfund':
        for (const o of this.active()) yield* this.pay(o, 40, 'pot');
        return;
      case 'cardfreeze': {
        const rich = this.active().sort((a, b) => b.cash - a.cash)[0];
        this.emit('freeze', { player: rich.id });
        yield* this.pay(rich, 120, 'pot');
        return;
      }
      default: throw new Error(`Thẻ chưa cài: ${c.id}`);
    }
  }

  /** Danh sách mọi ô để chọn; rent = số tiền người `v` dự kiến mất nếu đứng ở đó. */
  tileChoices(v, kind) {
    return BOARD.map((t) => {
      const st = this.props[t.id];
      const owner = st && st.owner !== null ? this.player(st.owner) : null;
      const rent = owner && owner.id !== v.id && !st.mortgaged ? this.rentOf(t.id) : (t.amount ?? 0);
      const note = owner ? ` (của ${owner.name})` : '';
      return { label: `${t.id}. ${t.name}${note}`, meta: { kind, tile: t.id, rent, owner: owner?.id } };
    });
  }

  nonOut() { return this.players.filter((x) => x.status !== 'out').length; }

  targetTiles(p, pred) {
    return Object.keys(this.props).map(Number).filter((tid) => {
      const st = this.props[tid];
      return st.owner !== null && st.owner !== p.id && this.player(st.owner).status === 'active' && pred(BOARD[tid]);
    });
  }
  tileOption(tid, kind) {
    const st = this.props[tid];
    return { label: `${BOARD[tid].name} (của ${this.player(st.owner).name})`, meta: { kind, tile: tid, owner: st.owner, rent: this.rentOf(tid) } };
  }

  /** Đổi tài sản: dùng cho thẻ Trao đổi trường và ô vòng quay Thâu tóm. Bên kia bắt buộc đồng ý. */
  * swap(p, c, eligible, ctx) {
    const ok = (tid) => this.props[tid].level === 0 && !this.props[tid].mortgaged && eligible(tid);
    const mine = this.owned(p).filter(ok);
    const theirs = this.targetTiles(p, () => true).filter(ok);
    if (!mine.length || !theirs.length) return this.fizzle(p, c);
    const a = yield* this.choose(p, `${c.name}: chọn tài sản của bạn để đưa đi`,
      mine.map((tid) => ({ label: BOARD[tid].name, meta: { kind: `${ctx}_own`, tile: tid } })));
    const b = yield* this.choose(p, `${c.name}: chọn tài sản muốn lấy`,
      theirs.map((tid) => ({ ...this.tileOption(tid, `${ctx}_target`), meta: { ...this.tileOption(tid, `${ctx}_target`).meta, give: a.meta.tile } })));
    const other = this.props[b.meta.tile].owner;
    this.props[a.meta.tile].owner = other;
    this.props[b.meta.tile].owner = p.id;
    this.say(`🔄 ${p.name} đổi ${BOARD[a.meta.tile].name} lấy ${BOARD[b.meta.tile].name} của ${this.player(other).name}`);
    this.emit('swap', { player: p.id, other, give: a.meta.tile, take: b.meta.tile, ctx });
  }

  // ---------- Vòng quay may mắn ----------
  * spinWheel(p) {
    this.cost('wheel');
    const sc = this.script.wheel.shift();
    const w = sc ? WHEEL.find((x) => x.id === sc) : this.rng.pick(WHEEL);
    this.say(`🎡 ${p.name} quay trúng: ${w.name}`);
    this.emit('wheel', { player: p.id, result: w.id });
    switch (w.id) {
      case 'reunion': {
        const dest = (yield* this.choose(p, 'Họp lớp: kéo cả phòng đến ô nào?', this.tileChoices(p, 'reunion'))).meta.tile;
        const all = this.active();
        for (const o of all) {
          if (o.inJail) this.leaveJail(o);
          o.pos = dest;
          this.emit('move', { player: o.id, to: dest, teleport: true });
        }
        this.say(`🎉 Họp lớp ở ${BOARD[dest].name}!`);
        // Người quay xử lý như tự bước vào (mua được nếu ô trống); người khác chỉ chịu thuê/phí.
        for (const o of [p, ...all.filter((x) => x !== p)]) {
          if (o.status === 'active') yield* this.landOn(o, dest, o === p ? {} : { forced: true });
        }
        return;
      }
      case 'walletpass': {
        const all = this.active();
        const cash = all.map((o) => o.cash);
        all.forEach((o, i) => { all[(i + 1) % all.length].cash = cash[i]; });
        return;
      }
      case 'cheatall':
        for (const o of this.active()) this.sendToJail(o, 'cả lớp quay cóp');
        return;
      case 'robin': {
        const byCash = this.active().sort((a, b) => b.cash - a.cash);
        const rich = byCash[0]; const poor = byCash[byCash.length - 1];
        if (rich.cash === poor.cash) return;
        yield* this.pay(rich, 200, poor);
        return;
      }
      case 'simp':
        for (const o of this.others(p)) { if (p.status !== 'active') return; yield* this.pay(p, 50, o); }
        return;
      case 'moonwalk':
        for (const o of this.others(p)) if (o.status === 'active' && !o.inJail) yield* this.moveBack(o, 5, { forced: true });
        return;
      case 'takeover': yield* this.swap(p, { id: 'takeover', name: 'Thâu tóm' }, () => true, 'takeover'); return;
      case 'jackpot': {
        const amt = this.pot; p.cash += amt; this.pot = 0;
        this.say(`💰 NỔ HŨ! ${p.name} ăn ${amt} tr`);
        this.emit('jackpot', { player: p.id, amount: amt });
        return;
      }
      default: throw new Error(`Ô vòng quay chưa cài: ${w.id}`);
    }
  }
}

// Bot đơn giản để mô phỏng cân bằng. Không cố chơi tối ưu, chỉ chơi "giống người chơi bình thường":
// mua khá nhiều, xây khi có đủ khu, có 3 kiểu chơi (liều / vừa / giữ tiền).
import { BOARD, GROUP_TILES, GROUPS } from './data.js';
import { makeRng } from './rng.js';

export const STYLES = {
  liều: { reserve: 80, buildReserve: 40, bidMult: 1.15 },
  vừa: { reserve: 200, buildReserve: 120, bidMult: 0.95 },
  giữ: { reserve: 350, buildReserve: 250, bidMult: 0.75 },
};

export function makeBot(styleName, seed) {
  return { styleName, style: STYLES[styleName], rng: makeRng(seed) };
}

function propValue(game, p, tid) {
  const t = BOARD[tid];
  let v = t.price;
  if (t.kind === 'school') {
    const g = GROUP_TILES[t.group];
    const mine = g.filter((id) => game.props[id].owner === p.id).length;
    if (mine === g.length - 1) v *= 1.8;
    else if (mine >= 1) v *= 1.25;
    const rivals = {};
    for (const id of g) { const o = game.props[id].owner; if (o !== null && o !== p.id) rivals[o] = (rivals[o] || 0) + 1; }
    if (Object.values(rivals).some((c) => c === g.length - 1)) v *= 1.4; // chặn đối thủ
  } else if (t.kind === 'bus') v *= 1 + 0.2 * game.count(p.id, 'bus');
  else v *= 1 + 0.15 * game.count(p.id, 'rich');
  return v;
}

function completes(game, p, tid) {
  const t = BOARD[tid];
  if (t.kind !== 'school') return false;
  const g = GROUP_TILES[t.group];
  return g.filter((id) => game.props[id].owner === p.id).length === g.length - 1;
}

function scoreOption(game, p, o) {
  const m = o.meta;
  const owner = m.owner !== undefined ? game.player(m.owner) : null;
  switch (m.kind) {
    case 'borrow': case 'split': return game.player(m.player).cash - (m.kind === 'split' ? p.cash : 0);
    case 'villain_money': return 150;
    case 'vong_pass': return game.netWorth(game.player(m.player));
    case 'vong_keep': return 0;
    case 'villain_drag': return 120 + (game.active().some((x) => x.id === p.id) ? game.netWorth(game.player(m.player)) / 40 : 0);
    case 'villain_tile': return m.owner === p.id ? m.rent + 100 : m.rent;
    case 'reunion': return m.owner === p.id ? game.rentOf(m.tile) * game.active().length : (m.owner === undefined && game.props[m.tile] ? 50 : -m.rent);
    case 'blackout': case 'reclaim': return m.rent + (owner ? game.netWorth(owner) / 50 : 0);
    case 'inspect': return 300 - (owner?.cash ?? 0) + m.rent;
    case 'stealbus': return game.count(m.owner, 'bus') * 100 + game.count(p.id, 'bus') * 60 + (game.props[m.tile].mortgaged ? -50 : 30);
    case 'stealland': return propValue(game, p, m.tile) * (completes(game, p, m.tile) ? 2 : 1) - (game.props[m.tile].mortgaged ? 50 : 0);
    case 'trip': return m.rent + game.netWorth(game.player(m.player)) / 20;
    case 'swappos': {
      const st = game.props[m.tile];
      return 0 + (st ? (st.owner === null ? 100 : st.owner === p.id ? 50 : -game.rentOf(m.tile)) : 0);
    }
    case 'swapschool_own': case 'takeover_own': return -propValue(game, p, m.tile);
    case 'swapschool_target': case 'takeover_target':
      return propValue(game, p, m.tile) * (completes(game, p, m.tile) ? 2 : 1) - propValue(game, p, m.give) * 0.5;
    case 'freebuild': return GROUPS[BOARD[m.tile].group].cost * 10 - m.level;
    default: return 0;
  }
}

/** Trả về action cho người chơi `id` theo pending hiện tại. */
export function decide(game, bot, id) {
  const pend = game.pending;
  const p = game.player(id);
  const s = bot.style;
  switch (pend.type) {
    case 'exorcise': return { type: p.cash - pend.cost >= s.reserve ? 'exorcise' : 'pass' };
    case 'roll': case 'richroll': return { type: 'roll' };
    case 'diceChoice': return { type: 'chooseDice', total: 7 };
    case 'reroll': {
      const dest = (pend.pos + pend.dice[0] + pend.dice[1]) % BOARD.length;
      const st = game.props[dest];
      const bad = (st && st.owner !== null && st.owner !== p.id && !st.mortgaged && game.rentOf(dest) >= Math.max(120, p.cash * 0.35)) || BOARD[dest].kind === 'gojail';
      return { type: bad ? 'reroll' : 'keep' };
    }
    case 'jail': {
      if (pend.hasCard) return { type: 'card' };
      const unowned = Object.values(game.props).filter((x) => x.owner === null).length;
      if (pend.canPay && unowned >= 8 && p.cash >= 300) return { type: 'pay' };
      return { type: 'roll' };
    }
    case 'buy': {
      const t = BOARD[pend.tile];
      const use = pend.discountPrice !== null && t.kind === 'school';
      const price = use ? pend.discountPrice : pend.price;
      const canAfford = use || pend.canBuy;
      const reserve = t.kind === 'school' ? s.reserve : s.reserve * 0.6;
      const want = canAfford && (completes(game, p, pend.tile) || p.cash - price >= reserve);
      return want ? { type: use ? 'discount' : 'buy' } : { type: 'pass' };
    }
    case 'auction': {
      // Mỗi bot chốt giá tối đa một lần cho mỗi cuộc đấu giá, rồi nâng từng nấc cho tới mức đó.
      if (bot.auctionFor !== pend.id) {
        const value = propValue(game, p, pend.tile) * s.bidMult * (0.55 + 0.45 * bot.rng.next());
        const cap = p.cash - (completes(game, p, pend.tile) ? 0 : s.reserve * 0.4);
        bot.auctionFor = pend.id;
        bot.auctionMax = Math.floor(Math.min(value, cap));
      }
      return pend.minNext <= bot.auctionMax ? { type: 'bid', amount: pend.minNext } : { type: 'pass' };
    }
    case 'rent': {
      if (pend.hasCard && pend.rent >= 80) return { type: 'use' };
      const amount = Math.ceil(BOARD[pend.tile].price * 1.5);
      if (pend.canOffer && completes(game, p, pend.tile) && pend.maxOffer - amount >= s.reserve) return { type: 'offer', amount };
      return { type: 'pay' };
    }
    case 'sellOffer': return { type: pend.amount >= propValue(game, p, pend.tile) * 1.4 ? 'accept' : 'reject' };
    case 'raise': return game.autoRaiseAction(p);
    case 'manage': {
      const builds = pend.build
        .filter((tid) => p.cash - game.buildCost(tid) >= s.buildReserve)
        .sort((a, b) => game.buildCost(b) - game.buildCost(a) || game.props[a].level - game.props[b].level);
      if (builds.length) return { type: 'build', tile: builds[0] };
      const red = pend.redeem.filter((tid) => p.cash - game.redeemCost(tid) >= s.reserve + 100);
      if (red.length) return { type: 'redeem', tile: red[0] };
      return { type: 'end' };
    }
    case 'choice': {
      let best = 0; let bs = -Infinity;
      pend.options.forEach((o, i) => { const sc = scoreOption(game, p, o); if (sc > bs) { bs = sc; best = i; } });
      return { type: 'choose', index: best };
    }
    default: throw new Error(`Bot chưa biết xử lý ${pend.type}`);
  }
}

/** Chạy một ván với bot cho tới khi xong. */
export function runBots(game, bots, maxSteps = 100000) {
  let steps = 0;
  while (!game.over) {
    if (++steps > maxSteps) throw new Error('Ván chạy quá dài, nghi vòng lặp');
    const pend = game.pending;
    if (pend.open) {
      // Lần lượt từng người còn nâng giá được; engine tự kết thúc khi không còn ai.
      for (const id of [...pend.live]) if (game.pending === pend && pend.live.includes(id)) game.act(id, decide(game, bots[id], id));
    } else if (pend.multi) {
      for (const id of pend.players) if (!(id in pend.answers)) game.act(id, decide(game, bots[id], id));
    } else game.act(pend.player, decide(game, bots[pend.player], pend.player));
  }
  return steps;
}

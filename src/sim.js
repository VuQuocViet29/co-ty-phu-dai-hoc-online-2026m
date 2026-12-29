// Mô phỏng hàng loạt ván bằng bot để kiểm thử cân bằng.
//   node src/sim.js --games 1000 --players 2,3,4,5,6 --pace 1 --seed 1 [--json out.json] [--md out.md]
import fs from 'node:fs';
import { BOARD, CARDS, GROUPS, GROUP_TILES, WHEEL } from './data.js';
import { Game } from './engine.js';
import { makeBot, runBots, STYLES } from './bot.js';
import { makeRng } from './rng.js';

const NAMES = ['An', 'Bình', 'Chi', 'Dũng', 'Em', 'Phúc'];
const STYLE_KEYS = Object.keys(STYLES);

const median = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const pct = (a, q) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * q))]; };
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);

export function playOne(n, seed, pace = 1, config) {
  const players = NAMES.slice(0, n).map((name, i) => ({ id: 'p' + i, name }));
  const rec = {
    n, seed, bankrupts: [], rentByTile: {}, landByTile: {}, wheel: {}, cards: {}, steals: 0,
    counterUse: {}, jackpots: [], firstMonopolyAt: null, turns: 0, speedAt: null, checkpoint: null,
    swaps: 0, rentPaid: 0, potMax: 0, freeBuilds: 0,
  };
  let g = null;
  const monopolies = () => Object.entries(GROUP_TILES).filter(([, ids]) => ids.every((id) => g.props[id].owner !== null && g.props[id].owner === g.props[ids[0]].owner));
  const checkMono = () => { if (g && rec.firstMonopolyAt === null && monopolies().length) rec.firstMonopolyAt = g.clock; };
  const onEvent = (e) => {
    switch (e.type) {
      case 'turn': rec.turns++;
        if (g && !rec.checkpoint && g.clock >= 25 * 60) {
          const act = g.active().sort((a, b) => g.netWorth(b) - g.netWorth(a));
          rec.checkpoint = Object.fromEntries(act.map((p, i) => [p.id, i + 1]));
          rec.checkpointN = act.length;
        }
        break;
      case 'land': rec.landByTile[e.tile] = (rec.landByTile[e.tile] || 0) + 1; break;
      case 'rent': rec.rentByTile[e.tile] = (rec.rentByTile[e.tile] || 0) + e.amount; rec.rentPaid += e.amount; break;
      case 'bankrupt': rec.bankrupts.push({ t: e.t, creditor: e.creditor === 'bank' || e.creditor === 'pot' ? 'bank' : 'player', tiles: e.lostTiles, speed: e.speed }); break;
      case 'wheel': rec.wheel[e.result] = (rec.wheel[e.result] || 0) + 1; break;
      case 'card': rec.cards[e.card] = (rec.cards[e.card] || 0) + 1; break;
      case 'steal_bus': rec.steals++; break;
      case 'reclaim': case 'inspect': case 'blackout': rec.counterUse[e.type] = (rec.counterUse[e.type] || 0) + 1; break;
      case 'swap': rec.swaps++; checkMono(); break;
      case 'buy': case 'auction': checkMono(); break;
      case 'jackpot': rec.jackpots.push(e.amount); break;
      case 'build': if (e.free) rec.freeBuilds++; break;
      case 'speed': rec.speedAt = e.t; break;
      default: break;
    }
    if (g) rec.potMax = Math.max(rec.potMax, g.pot);
  };
  g = new Game({ players, seed, pace, onEvent, config });
  const bots = {};
  const styles = {};
  players.forEach((p, i) => {
    styles[p.id] = STYLE_KEYS[makeRng(seed * 13 + i * 5 + 1).int(0, 2)];
    bots[p.id] = makeBot(styles[p.id], seed * 100 + i);
  });
  runBots(g, bots);
  rec.endReason = g.endReason;
  rec.minutes = (g.roomClock()) / 60;
  rec.rounds = g.round;
  rec.winner = g.winner;
  rec.winnerSeat = g.player(g.winner).seat;
  rec.winnerStyle = styles[g.winner];
  rec.styles = styles;
  rec.winnerBus = g.count(g.winner, 'bus');
  rec.winnerRich = g.count(g.winner, 'rich');
  rec.winnerMono = monopolies().filter(([, ids]) => g.props[ids[0]].owner === g.winner).length;
  rec.monoAtEnd = monopolies().length;
  rec.pot = g.pot;
  rec.winnerCheckpointRank = rec.checkpoint ? rec.checkpoint[g.winner] ?? null : null;
  rec.winnerNet = g.netWorth(g.player(g.winner));
  rec.secPerTurn = g.clock / rec.turns;
  return rec;
}

export function aggregate(recs, n) {
  const N = recs.length;
  const out = { n, games: N };
  const byEnd = recs.filter((r) => r.endReason === 'last');
  out.endLast = byEnd.length / N;
  out.minMean = mean(recs.map((r) => r.minutes));
  out.minMedian = median(recs.map((r) => r.minutes));
  out.minP90 = pct(recs.map((r) => r.minutes), 0.9);
  out.minLastMean = mean(byEnd.map((r) => r.minutes));
  out.speedShare = recs.filter((r) => r.speedAt !== null).length / N;
  out.secPerTurn = mean(recs.map((r) => r.secPerTurn));
  out.roundsMean = mean(recs.map((r) => r.rounds));

  const bk = recs.flatMap((r) => r.bankrupts);
  out.bankruptPerGame = bk.length / N;
  out.gamesWithBankrupt = recs.filter((r) => r.bankrupts.length).length / N;
  out.firstBankruptMedian = median(recs.filter((r) => r.bankrupts.length).map((r) => 3 + r.bankrupts[0].t / 60));
  out.firstBankruptMean = mean(recs.filter((r) => r.bankrupts.length).map((r) => 3 + r.bankrupts[0].t / 60));
  out.bankruptToPlayer = bk.length ? bk.filter((b) => b.creditor === 'player').length / bk.length : 0;

  // Lật kèo: người thắng đang đứng hạng mấy lúc phút 25 (chỉ tính ván còn >=3 người ở thời điểm đó)
  const cp = recs.filter((r) => r.winnerCheckpointRank && r.checkpointN >= 3);
  out.cpGames = cp.length;
  out.winnerWasFirst = cp.length ? cp.filter((r) => r.winnerCheckpointRank === 1).length / cp.length : null;
  out.winnerWasBelowMid = cp.length ? cp.filter((r) => r.winnerCheckpointRank > r.checkpointN / 2).length / cp.length : null;
  out.winnerWasLast = cp.length ? cp.filter((r) => r.winnerCheckpointRank === r.checkpointN).length / cp.length : null;
  out.cpGone = recs.filter((r) => !r.checkpoint).length / N; // ván đã xong trước phút 25

  out.seatWin = Array.from({ length: n }, (_, s) => recs.filter((r) => r.winnerSeat === s).length / N);
  out.styleWin = Object.fromEntries(STYLE_KEYS.map((k) => {
    const seats = recs.reduce((s, r) => s + Object.values(r.styles).filter((x) => x === k).length, 0);
    const wins = recs.filter((r) => r.winnerStyle === k).length;
    return [k, seats ? wins / seats : 0];
  }));

  // Tiền thuê
  const rentTotal = recs.reduce((s, r) => s + r.rentPaid, 0);
  const sumBy = (kind) => recs.reduce((s, r) => s + Object.entries(r.rentByTile).filter(([t]) => BOARD[t].kind === kind).reduce((a, [, v]) => a + v, 0), 0);
  out.rentShare = { school: sumBy('school') / rentTotal, bus: sumBy('bus') / rentTotal, rich: sumBy('rich') / rentTotal };
  out.rentPerGame = rentTotal / N;
  out.groupRoi = {};
  for (const [gk, ids] of Object.entries(GROUP_TILES)) {
    const inc = recs.reduce((s, r) => s + ids.reduce((a, id) => a + (r.rentByTile[id] || 0), 0), 0);
    const price = ids.reduce((a, id) => a + BOARD[id].price, 0);
    out.groupRoi[gk] = { rentPerGame: inc / N, price, perPrice: inc / N / price };
  }
  out.busRichPerTile = {};
  for (const t of BOARD.filter((x) => x.kind === 'bus' || x.kind === 'rich')) {
    out.busRichPerTile[t.name] = recs.reduce((s, r) => s + (r.rentByTile[t.id] || 0), 0) / N / t.price;
  }
  out.winnerBus3 = recs.filter((r) => r.winnerBus >= 3).length / N;
  out.winnerRich3 = recs.filter((r) => r.winnerRich >= 3).length / N;
  out.winnerMono = recs.filter((r) => r.winnerMono >= 1).length / N;
  out.monoAtEnd = mean(recs.map((r) => r.monoAtEnd));
  out.firstMonoMedian = median(recs.filter((r) => r.firstMonopolyAt !== null).map((r) => 3 + r.firstMonopolyAt / 60));
  out.noMono = recs.filter((r) => r.firstMonopolyAt === null).length / N;

  // Thẻ + vòng quay
  const sumKey = (field) => { const o = {}; for (const r of recs) for (const [k, v] of Object.entries(r[field])) o[k] = (o[k] || 0) + v; return o; };
  out.cardsPerGame = Object.fromEntries(Object.entries(sumKey('cards')).map(([k, v]) => [k, v / N]));
  out.wheelPerGame = Object.fromEntries(Object.entries(sumKey('wheel')).map(([k, v]) => [k, v / N]));
  out.stealsPerGame = mean(recs.map((r) => r.steals));
  out.counterUse = Object.fromEntries(Object.entries(sumKey('counterUse')).map(([k, v]) => [k, v / N]));
  out.jackpotsPerGame = mean(recs.map((r) => r.jackpots.length));
  out.jackpotMean = mean(recs.flatMap((r) => r.jackpots));
  out.jackpotMax = Math.max(0, ...recs.flatMap((r) => r.jackpots));
  out.swapsPerGame = mean(recs.map((r) => r.swaps));
  out.freeBuildsPerGame = mean(recs.map((r) => r.freeBuilds));
  out.potLeft = mean(recs.map((r) => r.pot));
  const lands = {};
  for (const r of recs) for (const [t, v] of Object.entries(r.landByTile)) lands[t] = (lands[t] || 0) + v;
  const totalLands = Object.values(lands).reduce((a, b) => a + b, 0);
  out.landShare = Object.fromEntries(Object.entries(lands).map(([t, v]) => [t, v / totalLands]));
  return out;
}

export function simulate({ n, games, seed = 1, pace = 1, config }) {
  const recs = [];
  for (let i = 0; i < games; i++) recs.push(playOne(n, seed * 100000 + i + 1, pace, config));
  return aggregate(recs, n);
}

// ---------- CLI ----------
const f1 = (x) => (x === null || x === undefined ? '-' : x.toFixed(1));
const p0 = (x) => (x === null || x === undefined ? '-' : `${(x * 100).toFixed(0)}%`);

export function renderMarkdown(results, meta) {
  const L = [];
  L.push(`# Báo cáo mô phỏng cân bằng - Cờ tỷ phú đại học`);
  L.push('');
  L.push(`${meta.games} ván bot cho mỗi cỡ phòng, pace ${meta.pace} (1.0 = ~${f1(results[0].secPerTurn)} giây/lượt), seed ${meta.seed}. Bot có 3 kiểu chơi (liều / vừa / giữ tiền) xếp ngẫu nhiên, nên số liệu chỉ để so sánh tương đối, không thay được chơi thật với bạn bè.`);
  L.push('');
  L.push('## 1. Thời lượng và phá sản');
  L.push('');
  L.push('| Số người | Ván xong vì còn 1 người | Phút TB (cả 3 phút chuẩn bị) | Trung vị | P90 | Vào chế độ tăng tốc | Có >=1 phá sản | Phá sản TB/ván | Phá sản đầu tiên (phút, trung vị) | Vỡ nợ cho người chơi (còn lại cho ngân hàng/hũ) |');
  L.push('|---|---|---|---|---|---|---|---|---|---|');
  for (const r of results) L.push(`| ${r.n} | ${p0(r.endLast)} | ${f1(r.minMean)} | ${f1(r.minMedian)} | ${f1(r.minP90)} | ${p0(r.speedShare)} | ${p0(r.gamesWithBankrupt)} | ${r.bankruptPerGame.toFixed(2)} | ${f1(r.firstBankruptMedian)} | ${p0(r.bankruptToPlayer)} |`);
  L.push('');
  L.push('## 2. Lật kèo');
  L.push('');
  L.push('| Số người | Thắng khi phút 25 đang hạng 1 | Thắng khi phút 25 đang nửa dưới | Thắng khi phút 25 đang bét | Số ván tính |');
  L.push('|---|---|---|---|---|');
  for (const r of results) L.push(`| ${r.n} | ${p0(r.winnerWasFirst)} | ${p0(r.winnerWasBelowMid)} | ${p0(r.winnerWasLast)} | ${r.cpGames} |`);
  L.push('');
  L.push('(Cột "phút 25" chỉ tính ván còn từ 3 người trở lên ở phút 25.)');
  L.push('');
  L.push('## 3. Công bằng chỗ ngồi và kiểu chơi');
  L.push('');
  L.push('| Số người | Tỉ lệ thắng theo ghế (ghế 1 đi đầu → ghế cuối) | Kỳ vọng đều | Thắng/ghế: liều | vừa | giữ tiền |');
  L.push('|---|---|---|---|---|---|');
  for (const r of results) L.push(`| ${r.n} | ${r.seatWin.map(p0).join(' / ')} | ${p0(1 / r.n)} | ${p0(r.styleWin['liều'])} | ${p0(r.styleWin['vừa'])} | ${p0(r.styleWin['giữ'])} |`);
  L.push('');
  L.push('## 4. Bến xe, khu nhà giàu và trường');
  L.push('');
  L.push('| Số người | Tiền thuê/ván (tr) | Từ trường | Từ bến xe | Từ khu nhà giàu | Người thắng có >=3 bến | Người thắng có >=3 khu nhà giàu | Người thắng có >=1 khu đủ bộ | Khu đủ bộ đầu tiên (phút, trung vị) | Ván không ai đủ bộ |');
  L.push('|---|---|---|---|---|---|---|---|---|---|');
  for (const r of results) L.push(`| ${r.n} | ${Math.round(r.rentPerGame)} | ${p0(r.rentShare.school)} | ${p0(r.rentShare.bus)} | ${p0(r.rentShare.rich)} | ${p0(r.winnerBus3)} | ${p0(r.winnerRich3)} | ${p0(r.winnerMono)} | ${f1(r.firstMonoMedian)} | ${p0(r.noMono)} |`);
  L.push('');
  const mid = results.find((r) => r.n === 4) || results[0];
  L.push(`Hiệu quả thu thuê theo khu (${mid.n} người): tiền thuê thu được mỗi ván chia cho tổng giá mua của khu. Số càng cao càng "ăn tiền".`);
  L.push('');
  L.push('| Khu | Giá mua cả khu | Thuê thu TB/ván | Thuê/giá mua |');
  L.push('|---|---|---|---|');
  for (const [k, v] of Object.entries(mid.groupRoi)) L.push(`| ${GROUPS[k].name} | ${v.price} | ${v.rentPerGame.toFixed(0)} | ${v.perPrice.toFixed(2)} |`);
  const bus = Object.entries(mid.busRichPerTile);
  L.push('');
  L.push('| Bến xe / khu nhà giàu | Thuê/giá mua |');
  L.push('|---|---|');
  for (const [k, v] of bus) L.push(`| ${k} | ${v.toFixed(2)} |`);
  L.push('');
  L.push('## 5. Thẻ, vòng quay và hũ');
  L.push('');
  L.push('| Số người | Bến bị cướp/ván | Thu hồi mặt bằng/ván | Thanh tra/ván | Hũ nổ/ván | Hũ trung bình lúc nổ (tr) | Hũ lớn nhất (tr) | Thâu tóm + Đổi trường/ván | Xây miễn phí/ván |');
  L.push('|---|---|---|---|---|---|---|---|---|');
  for (const r of results) L.push(`| ${r.n} | ${r.stealsPerGame.toFixed(2)} | ${(r.counterUse.reclaim || 0).toFixed(2)} | ${(r.counterUse.inspect || 0).toFixed(2)} | ${r.jackpotsPerGame.toFixed(2)} | ${Math.round(r.jackpotMean)} | ${r.jackpotMax} | ${r.swapsPerGame.toFixed(2)} | ${r.freeBuildsPerGame.toFixed(2)} |`);
  L.push('');
  L.push(`Tần suất ô vòng quay (${mid.n} người, số lần/ván): ` + WHEEL.map((w) => `${w.name} ${(mid.wheelPerGame[w.id] || 0).toFixed(2)}`).join(', ') + '.');
  L.push('');
  L.push(`Tần suất bốc thẻ (${mid.n} người, số lần/ván, thẻ có dấu * là thẻ bổ sung thêm):`);
  L.push('');
  L.push('| Thẻ | Lần/ván |');
  L.push('|---|---|');
  for (const c of CARDS) L.push(`| ${c.name}${c.extra ? ' *' : ''} | ${(mid.cardsPerGame[c.id] || 0).toFixed(2)} |`);
  L.push('');
  return L.join('\n');
}

function main() {
  const args = process.argv.slice(2);
  const get = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : d; };
  const games = Number(get('games', 500));
  const sizes = String(get('players', '2,3,4,5,6')).split(',').map(Number);
  const pace = Number(get('pace', 1));
  const seed = Number(get('seed', 1));
  const results = sizes.map((n) => { const t = Date.now(); const r = simulate({ n, games, seed, pace }); console.error(`n=${n} xong ${((Date.now() - t) / 1000).toFixed(1)}s`); return r; });
  const md = renderMarkdown(results, { games, pace, seed });
  if (get('md')) fs.writeFileSync(get('md'), md);
  if (get('json')) fs.writeFileSync(get('json'), JSON.stringify(results, null, 1));
  if (!get('md')) console.log(md);
}

if (process.argv[1] && process.argv[1].endsWith('sim.js')) main();

// So sánh nhanh các phương án chỉnh kinh tế game (tiền khởi đầu, lương, tốc độ lượt)
//   node src/variants.js [--games 400] [--players 4,6]
import { simulate } from './sim.js';

export const VARIANTS = [
  { name: 'A. Đúng bản thiết kế (1500 tr, lương 200, ~23 giây/lượt)', config: { dealStart: 0 }, pace: 1 },
  { name: 'B. Luật giữ nguyên, lượt nhanh (~16 giây/lượt)', config: { dealStart: 0 }, pace: 0.7 },
  { name: 'C. Khởi đầu 1000 tr, lương 150', config: { dealStart: 0, startCash: 1000, salary: 150 }, pace: 1 },
  { name: 'D. Khởi đầu 1000 tr, lương 150, lượt nhanh', config: { dealStart: 0, startCash: 1000, salary: 150 }, pace: 0.7 },
  { name: 'E. Chia sẵn 3 tài sản/người, còn lại như A (đang dùng)', config: { dealStart: 3 }, pace: 1 },
  { name: 'F. Chia sẵn 3 tài sản/người + lượt nhanh', config: { dealStart: 3 }, pace: 0.7 },
  { name: 'G. Chia sẵn 3 tài sản + 1000 tr, lương 150 + lượt nhanh', config: { dealStart: 3, startCash: 1000, salary: 150 }, pace: 0.7 },
];

const p0 = (x) => (x === null || x === undefined ? '-' : `${(x * 100).toFixed(0)}%`);
const f1 = (x) => (x === null || x === undefined ? '-' : x.toFixed(1));

export function runVariants({ games, sizes, variants = VARIANTS }) {
  const rows = [];
  for (const n of sizes) {
    for (const v of variants) {
      const r = simulate({ n, games, seed: 7, pace: v.pace, config: v.config });
      rows.push({ n, v, r });
    }
  }
  return rows;
}

export function renderVariants(rows) {
  const L = [];
  L.push('| Số người | Phương án | Có >=1 phá sản | Phá sản TB/ván | Phá sản đầu tiên (phút) | Ván xong vì còn 1 người | Phút TB | Vào tăng tốc | Thắng từ nửa dưới (phút 25) |');
  L.push('|---|---|---|---|---|---|---|---|---|');
  for (const { n, v, r } of rows) {
    L.push(`| ${n} | ${v.name} | ${p0(r.gamesWithBankrupt)} | ${r.bankruptPerGame.toFixed(2)} | ${f1(r.firstBankruptMedian)} | ${p0(r.endLast)} | ${f1(r.minMean)} | ${p0(r.speedShare)} | ${p0(r.winnerWasBelowMid)} |`);
  }
  return L.join('\n');
}

if (process.argv[1] && process.argv[1].endsWith('variants.js')) {
  const args = process.argv.slice(2);
  const get = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : d; };
  const rows = runVariants({ games: Number(get('games', 400)), sizes: String(get('players', '4,6')).split(',').map(Number) });
  console.log(renderVariants(rows));
}

// In nhật ký một ván bot để đọc thử cho vui: node src/demo.js [số người] [seed]
import { Game } from './engine.js';
import { makeBot, runBots, STYLES } from './bot.js';

const n = Number(process.argv[2] || 4);
const seed = Number(process.argv[3] || 5);
const names = ['An', 'Bình', 'Chi', 'Dũng', 'Em', 'Phúc'];
const players = names.slice(0, n).map((name, i) => ({ id: 'p' + i, name }));
const lines = [];
const g = new Game({ players, seed, onEvent: () => {} });
const origSay = g.say.bind(g);
g.say = (t) => { lines.push(`[${(g.roomClock() / 60).toFixed(1)}p] ${t}`); origSay(t); };
const bots = {};
players.forEach((p, i) => { bots[p.id] = makeBot(Object.keys(STYLES)[(seed + i) % 3], seed * 10 + i); });
runBots(g, bots);
console.log(lines.join('\n'));

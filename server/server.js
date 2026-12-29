// Máy chủ phòng chơi: không dùng thư viện ngoài.
// Client gửi lệnh bằng POST /api/*, máy chủ đẩy trạng thái về bằng Server-Sent Events.
import http from 'node:http';
import { gzipSync } from 'node:zlib';
import { readFile } from 'node:fs/promises';
import { randomInt, randomUUID } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Game, GameError } from '../src/engine.js';
import { BOARD, GROUPS, CARDS, WHEEL, VONG, CONFIG } from '../src/data.js';

// Thời gian (giây): đổ xúc xắc 20, bước cần suy nghĩ 45; hết giờ thì engine tự chọn.
const AUCTION_STEP_MS = 15_000; // mỗi lần có người ra giá, còn 15 giây
const AUCTION_MAX_MS = 60_000; // tổng thời gian tối đa của một cuộc đấu giá
const TIMEOUT = { exorcise: 30, richroll: 20, roll: 20, reroll: 45, jail: 45, buy: 45, auction: 15, rent: 45, sellOffer: 45, raise: 45, manage: 45, choice: 45 };
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // bỏ ký tự dễ nhầm
const MAX_ROOMS = 200;
// Sự kiện được gửi cho client để diễn hiệu ứng.
const FX_EVENTS = new Set(['roll', 'move', 'card', 'wheel', 'jackpot', 'vong']);
const ONLINE_MS = 8000;
const IDLE_MS = 2 * 60 * 60 * 1000;
const PUBLIC = new URL('../public/', import.meta.url);
// Chỉ phục vụ đúng các file trong danh sách này (không đọc đường dẫn tuỳ ý từ URL).
const ASSETS = new Set(['/board3d.js', '/origami.js', '/vendor/three.module.min.js', '/vendor/three.core.min.js', '/vendor/OrbitControls.js']);

export const rooms = new Map();

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const fail = (msg, status = 400) => { throw new HttpError(status, msg); };

const cleanName = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, 20) || fail('Nhập tên đã nhé');

// Quân đại diện (mô hình 3D ở public/origami.js): mỗi người một con, chọn được trong phòng chờ trước khi bắt đầu.
export const AVATARS = ['🐭', '🐮', '🐯', '🐱', '🐲', '🐍', '🐴', '🐐', '🐵', '🐔', '🐶', '🐷', '🏹', '🦄', '🔥', '🧝', '🧜']; // 12 con giáp + 5 Huyền Thoại Sử Thi
function freeAvatar(room) {
  const free = AVATARS.filter((a) => !room.players.some((p) => p.avatar === a));
  return free[randomInt(free.length)];
}
function newPlayer(name, room) { return { id: randomUUID().slice(0, 8), token: randomUUID(), name, avatar: room ? freeAvatar(room) : AVATARS[0], streams: new Set(), seen: 0 }; }

function newCode() {
  let code;
  do code = Array.from({ length: 5 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join('');
  while (rooms.has(code));
  return code;
}

function findRoom(code) {
  return rooms.get(String(code ?? '').trim().toUpperCase()) || fail('Không tìm thấy phòng', 404);
}
function auth(room, token) {
  return room.players.find((p) => p.token === token) || fail('Phiên không hợp lệ', 401);
}

function snapshot(room, me) {
  const out = {
    code: room.code, me: me.id, host: room.players[0].id,
    members: room.players.map((p) => ({ id: p.id, name: p.name, avatar: p.avatar, online: p.streams.size > 0 || Date.now() - p.seen < ONLINE_MS })),
    game: null,
  };
  if (!room.game) return out;
  const v = room.game.view();
  v.players = v.players.map((p) => ({ ...p, avatar: room.players.find((x) => x.id === p.id)?.avatar }));
  // Không lộ giá đấu của người khác.
  if (v.pending?.multi) {
    const { answers, ...rest } = v.pending;
    v.pending = { ...rest, answered: Object.keys(answers) };
  }
  out.game = v;
  out.dice = room.dice;
  out.events = room.events;
  out.remainMs = room.deadline ? Math.max(0, room.deadline - Date.now()) : 0;
  return out;
}

function send(room, player, res) {
  res.write(`data: ${JSON.stringify(snapshot(room, player))}\n\n`);
}
function broadcast(room) {
  for (const p of room.players) for (const res of p.streams) send(room, p, res);
}

const syncClock = (room) => room.game.setClock((Date.now() - room.startedAt) / 1000);

/** Hẹn giờ cho pending hiện tại. Chỉ đặt lại khi sang quyết định mới (đấu giá không bị reset). */
function schedule(room) {
  const pend = room.game.pending;
  const key = pend ? (pend.open ? `${pend.id}:${pend.rev}` : pend.id) : null;
  if (pend && room.timerFor === key) return;
  clearTimeout(room.timer);
  room.timer = null;
  room.deadline = null;
  room.timerFor = key;
  if (!pend) return;
  let ms = (TIMEOUT[pend.type] ?? 45) * 1000;
  if (pend.open) {
    // Đấu giá công khai: mỗi lần ra giá đặt lại 15 giây, nhưng cả cuộc không quá 60 giây.
    if (room.openFor !== pend.id) { room.openFor = pend.id; room.openStart = Date.now(); }
    ms = Math.max(1000, Math.min(AUCTION_STEP_MS, room.openStart + AUCTION_MAX_MS - Date.now()));
  }
  room.deadline = Date.now() + ms;
  room.timer = setTimeout(() => {
    try {
      syncClock(room);
      room.game.autoAct();
      schedule(room);
      broadcast(room);
    } catch (e) { console.error(`[${room.code}] autoAct`, e); }
  }, ms);
}

function startGame(room) {
  room.dice = null;
  room.events = [];
  room.startedAt = Date.now();
  room.timerFor = null;
  room.game = new Game({
    players: room.players.map((p) => ({ id: p.id, name: p.name })),
    seed: randomInt(2 ** 31),
    simClock: false,
    onEvent: (e) => {
      if (e.type === 'roll') room.dice = { player: e.player, dice: e.dice };
      if (!FX_EVENTS.has(e.type)) return;
      room.events.push({ ...e, seq: ++room.seq });
      if (room.events.length > 40) room.events.shift();
    },
  });
  schedule(room);
}

const api = {
  create({ name }) {
    if (rooms.size >= MAX_ROOMS) fail('Máy chủ đang đầy, thử lại sau', 503);
    const room = { code: newCode(), players: [], game: null, timer: null, seq: 0, events: [], touched: Date.now() };
    const player = newPlayer(cleanName(name), room);
    room.players.push(player);
    rooms.set(room.code, room);
    return { code: room.code, token: player.token };
  },
  join({ code, name }) {
    const room = findRoom(code);
    const n = cleanName(name);
    if (room.game) fail('Phòng đã bắt đầu chơi');
    if (room.players.length >= 6) fail('Phòng đủ 6 người rồi');
    if (room.players.some((p) => p.name.toLowerCase() === n.toLowerCase())) fail('Tên này đã có người dùng');
    const player = newPlayer(n, room);
    room.players.push(player);
    broadcast(room);
    return { code: room.code, token: player.token };
  },
  pick({ code, token, avatar }) {
    const room = findRoom(code);
    const me = auth(room, token);
    if (room.game && !room.game.over) fail('Ván đã bắt đầu, không đổi quân được nữa');
    if (!AVATARS.includes(avatar)) fail('Quân này không có trong danh sách');
    const owner = room.players.find((p) => p.avatar === avatar);
    if (owner && owner !== me) fail(`${owner.name} đã chọn quân này rồi`);
    me.avatar = avatar;
    broadcast(room);
    return {};
  },
  start({ code, token }) {
    const room = findRoom(code);
    const me = auth(room, token);
    if (me !== room.players[0]) fail('Chỉ chủ phòng được bắt đầu', 403);
    if (room.game && !room.game.over) fail('Ván đang chơi');
    if (room.players.length < 2) fail('Cần ít nhất 2 người');
    startGame(room);
    broadcast(room);
    return {};
  },
  act({ code, token, pendingId, action }) {
    const room = findRoom(code);
    const me = auth(room, token);
    if (!room.game) fail('Ván chưa bắt đầu');
    if (room.game.pending?.id !== pendingId) fail('Lượt này đã qua rồi', 409);
    const a = { ...action };
    if ('tile' in a && !(Number.isInteger(a.tile) && a.tile >= 0 && a.tile < BOARD.length)) fail('Ô không hợp lệ');
    syncClock(room);
    room.game.act(me.id, a);
    schedule(room);
    broadcast(room);
    return {};
  },
};

async function readBody(req) {
  let s = '';
  for await (const chunk of req) {
    s += chunk;
    if (s.length > 10_000) fail('Dữ liệu quá lớn', 413);
  }
  try { return JSON.parse(s || '{}') ?? {}; } catch { return fail('JSON lỗi'); }
}

const json = (res, status, body) => {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
};

async function handle(req, res) {
  const url = new URL(req.url, 'http://x');
  if (req.method === 'GET' && url.pathname === '/') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    return res.end(await readFile(new URL('index.html', PUBLIC)));
  }
  if (req.method === 'GET' && ASSETS.has(url.pathname)) {
    const file = await readFile(new URL('.' + url.pathname, PUBLIC));
    const gzip = /\bgzip\b/.test(req.headers['accept-encoding'] ?? ''); // thư viện 3D khá nặng, nén khi gửi
    res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-cache', ...(gzip && { 'content-encoding': 'gzip' }) });
    return res.end(gzip ? gzipSync(file) : file);
  }
  if (req.method === 'GET' && url.pathname === '/api/board') {
    return json(res, 200, { board: BOARD, groups: GROUPS, cards: CARDS.map(({ id, name, text }) => ({ id, name, text })), wheel: WHEEL, vong: VONG, config: CONFIG, avatars: AVATARS });
  }
  // Dự phòng cho đường truyền không hỗ trợ SSE (ví dụ Cloudflare Quick Tunnel): client hỏi định kỳ.
  if (req.method === 'GET' && url.pathname === '/api/state') {
    const room = findRoom(url.searchParams.get('code'));
    const me = auth(room, url.searchParams.get('token'));
    me.seen = room.touched = Date.now();
    return json(res, 200, snapshot(room, me));
  }
  if (req.method === 'GET' && url.pathname === '/api/events') {
    const room = findRoom(url.searchParams.get('code'));
    const me = auth(room, url.searchParams.get('token'));
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', 'x-accel-buffering': 'no' });
    me.streams.add(res);
    const ping = setInterval(() => { room.touched = Date.now(); res.write(': ping\n\n'); }, 20_000);
    req.on('close', () => { clearInterval(ping); me.streams.delete(res); broadcast(room); });
    return broadcast(room);
  }
  const name = url.pathname.replace('/api/', '');
  if (req.method === 'POST' && Object.hasOwn(api, name)) {
    const body = await readBody(req);
    const out = api[name](body);
    const room = rooms.get(out.code ?? String(body.code).toUpperCase());
    if (room) room.touched = Date.now();
    return json(res, 200, out);
  }
  return json(res, 404, { error: 'Không có trang này' });
}

export function createServer() {
  return http.createServer((req, res) => {
    handle(req, res).catch((e) => {
      const status = e.status ?? 400;
      if (!(e instanceof HttpError) && !(e instanceof GameError)) console.error(e);
      if (!res.headersSent) json(res, status, { error: e instanceof HttpError || e instanceof GameError ? e.message : 'Thao tác không hợp lệ' });
      else res.end();
    });
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT || 3000);
  createServer().listen(port, () => console.log(`Mở http://localhost:${port}`));
  setInterval(() => {
    for (const [code, room] of rooms) {
      if (Date.now() - room.touched > IDLE_MS) { clearTimeout(room.timer); rooms.delete(code); }
    }
  }, 10 * 60 * 1000).unref();
}

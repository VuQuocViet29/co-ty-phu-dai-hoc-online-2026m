import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer, rooms } from '../server/server.js';

test('tạo phòng, vào phòng, chơi lượt đầu, chặn người sai lượt', async () => {
  const server = createServer().listen(0);
  const base = `http://localhost:${server.address().port}/api/`;
  const post = async (p, body) => {
    const r = await fetch(base + p, { method: 'POST', body: JSON.stringify(body) });
    return { status: r.status, ...(await r.json()) };
  };
  const a = await post('create', { name: 'An' });
  const b = await post('join', { code: a.code.toLowerCase(), name: 'Bình' });
  assert.equal(b.code, a.code);
  assert.equal((await post('join', { code: a.code, name: 'an' })).status, 400);
  assert.equal((await post('start', { code: a.code, token: b.token })).status, 403);
  assert.equal((await post('start', { code: a.code, token: a.token })).status, 200);
  assert.equal((await post('join', { code: a.code, name: 'Chi' })).status, 400);

  const room = rooms.get(a.code);
  const pendingId = room.game.pending.id;
  const roll = { type: 'roll' };
  const mine = room.game.current.id === room.players[0].id ? a : b; // người được bốc đi đầu
  const other = mine === a ? b : a;
  assert.equal((await post('act', { code: a.code, token: other.token, pendingId, action: roll })).status, 400);
  assert.equal((await post('act', { code: a.code, token: 'x', pendingId, action: roll })).status, 401);
  assert.equal((await post('act', { code: a.code, token: mine.token, pendingId, action: roll })).status, 200);
  assert.equal((await post('act', { code: a.code, token: mine.token, pendingId, action: roll })).status, 409);

  clearTimeout(room.timer);
  server.closeAllConnections();
  server.close();
});

test('phục vụ file 3D, không đọc file ngoài danh sách', async () => {
  const server = createServer().listen(0);
  const base = `http://localhost:${server.address().port}`;
  for (const path of ['/board3d.js', '/origami.js', '/vendor/three.module.min.js', '/vendor/three.core.min.js', '/vendor/OrbitControls.js']) {
    const r = await fetch(base + path);
    assert.equal(r.status, 200, path);
    assert.match(r.headers.get('content-type'), /javascript/);
    await r.arrayBuffer();
  }
  assert.equal((await fetch(base + '/vendor/../../server/server.js')).status, 404);
  server.closeAllConnections();
  server.close();
});

test('chọn quân đại diện trong phòng chờ: không trùng, khoá khi vào ván, hiện trong ván', async () => {
  const server = createServer().listen(0);
  const base = `http://localhost:${server.address().port}/api/`;
  const post = async (p, body) => {
    const r = await fetch(base + p, { method: 'POST', body: JSON.stringify(body) });
    return { status: r.status, ...(await r.json()) };
  };
  const a = await post('create', { name: 'An' });
  const b = await post('join', { code: a.code, name: 'Bình' });
  const room = rooms.get(a.code);
  assert.notEqual(room.players[0].avatar, room.players[1].avatar); // tự cấp quân khác nhau
  assert.equal((await post('pick', { code: a.code, token: a.token, avatar: '🐯' })).status, 200);
  assert.equal(room.players[0].avatar, '🐯');
  assert.equal((await post('pick', { code: a.code, token: b.token, avatar: '🐯' })).status, 400); // trùng
  assert.equal((await post('pick', { code: a.code, token: b.token, avatar: '💩' })).status, 400); // không có trong danh sách
  assert.equal((await post('pick', { code: a.code, token: 'x', avatar: '🐱' })).status, 401);
  assert.equal((await post('pick', { code: a.code, token: a.token, avatar: '🐯' })).status, 200); // chọn lại quân của mình
  assert.equal((await post('pick', { code: a.code, token: b.token, avatar: '🐲' })).status, 200);
  const players = Array.from({ length: 4 }, (_, i) => post('join', { code: a.code, name: 'N' + i }));
  assert.equal((await Promise.all(players)).every((x) => x.status === 200), true);
  assert.equal(new Set(room.players.map((p) => p.avatar)).size, 6); // đủ 6 người vẫn không trùng
  assert.equal((await post('start', { code: a.code, token: a.token })).status, 200);
  assert.equal((await post('pick', { code: a.code, token: b.token, avatar: '🐱' })).status, 400); // đã vào ván
  assert.deepEqual(room.game.view().players.map((p) => p.id), room.players.map((p) => p.id));
  clearTimeout(room.timer);
  server.closeAllConnections();
  server.close();
});


test('5 nhân vật Huyền Thoại Sử Thi có thể chọn riêng trong phòng chờ', async () => {
  const server = createServer().listen(0);
  const base = `http://localhost:${server.address().port}/api/`;
  const post = async (p, body) => {
    const r = await fetch(base + p, { method: 'POST', body: JSON.stringify(body) });
    return { status: r.status, ...(await r.json()) };
  };
  const board = await (await fetch(base + 'board')).json();
  const legends = ['🏹', '🦄', '🔥', '🧝', '🧜'];
  assert.equal(board.avatars.length, 17);
  for (const avatar of legends) assert.ok(board.avatars.includes(avatar));
  const room = await post('create', { name: 'Người chơi huyền thoại' });
  assert.equal((await post('pick', { code: room.code, token: room.token, avatar: '🏹' })).status, 200);
  assert.equal((await post('pick', { code: room.code, token: room.token, avatar: '🦄' })).status, 200);
  assert.equal((await post('pick', { code: room.code, token: room.token, avatar: '🔥' })).status, 200);
  assert.equal((await post('pick', { code: room.code, token: room.token, avatar: '🧝' })).status, 200);
  assert.equal((await post('pick', { code: room.code, token: room.token, avatar: '🧜' })).status, 200);
  assert.equal(rooms.get(room.code).players[0].avatar, '🧜');
  clearTimeout(rooms.get(room.code).timer);
  server.closeAllConnections();
  server.close();
});

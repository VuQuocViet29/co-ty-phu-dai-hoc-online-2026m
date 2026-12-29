// Bàn cờ 3D (Three.js). Chỉ lo phần hình: luật, nút bấm và kết nối vẫn nằm ở index.html.
import * as THREE from 'three';
import { OrbitControls } from './vendor/OrbitControls.js';
import { buildAnimal } from './origami.js';

const PAPER = '#fffaf0', INK = '#17261f';
const UP = new THREE.Vector3(0, 1, 0);
const TOP = 0.32; // độ cao mặt ô

export function createBoard3D(box, info, { colors, icons, short, cell, onTile, calm }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); // ném lỗi nếu máy không có WebGL
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  box.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.5, 120);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x4a6b5a, 1.7));
  const sun = new THREE.DirectionalLight(0xfff2d8, 1.5);
  sun.position.set(-7, 14, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 40 });
  sun.shadow.bias = -0.0005;
  scene.add(sun);

  // ---------- Tiện ích ----------
  const mats = new Map();
  const mat = (color) => {
    if (!mats.has(color)) mats.set(color, new THREE.MeshStandardMaterial({ color, roughness: 0.65 }));
    return mats.get(color);
  };
  function mesh(geo, color, x = 0, y = 0, z = 0, parent = scene) {
    const m = new THREE.Mesh(geo, typeof color === 'object' ? color : mat(color));
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  const cube = (w, h, d, color, x, y, z, parent) => mesh(new THREE.BoxGeometry(w, h, d), color, x, y, z, parent);
  const cyl = (rt, rb, h, color, x, y, z, parent, seg = 20) => mesh(new THREE.CylinderGeometry(rt, rb, h, seg), color, x, y, z, parent);
  function canvasTex(w, h, draw) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    tex.redraw = (...a) => { g.clearRect(0, 0, w, h); draw(g, w, h, ...a); tex.needsUpdate = true; };
    tex.redraw();
    return tex;
  }
  const font = (size, weight = 800) => `${weight} ${size}px 'Be Vietnam Pro', system-ui, sans-serif`;

  // ---------- Chuyển động ----------
  const tweens = new Set();
  /** fn(k) với k từ 0 đến 1. Vẫn kết thúc đúng hạn khi tab bị ẩn (không có khung hình). */
  function tween(ms, fn) {
    if (calm) { fn(1); return Promise.resolve(); }
    return new Promise((done) => {
      const t = { t0: performance.now(), ms, fn };
      t.end = () => { if (!tweens.delete(t)) return; fn(1); done(); };
      tweens.add(t);
      setTimeout(t.end, ms + 80);
    });
  }

  // ---------- Bàn và ô ----------
  cube(14.5, 0.4, 14.5, '#06241b', 0, 0, 0);
  cube(14.9, 0.2, 14.9, '#7a5230', 0, -0.22, 0);
  const coord = (n) => (n === 1 ? 0.75 : n === 13 ? 13.25 : n) - 7; // lưới 1.5 + 11×1 + 1.5
  const span = (n) => (n === 1 || n === 13 ? 1.5 : 1);
  const tiles = info.board.map((t) => {
    const [r, c] = cell(t.id);
    const w = span(c), d = span(r), x = coord(c), z = coord(r);
    const tex = canvasTex(Math.round(w * 220), Math.round(d * 220), (g, W, H, owner = null, mortgaged = false, haunted = false) => {
      g.fillStyle = PAPER; g.fillRect(0, 0, W, H);
      if (owner !== null) { g.globalAlpha = 0.24; g.fillStyle = colors[owner]; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
      if (haunted) { g.fillStyle = '#b9a2e3'; g.fillRect(0, 0, W, H); }
      const band = t.group ? H * 0.2 : 0;
      if (band) { g.fillStyle = info.groups[t.group].color; g.fillRect(0, 0, W, band); }
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = INK;
      const name = short[t.id]?.[0] ?? t.name;
      const lines = [];
      g.font = font(38);
      for (const word of name.split(' ')) {
        const last = lines[lines.length - 1];
        if (last && g.measureText(`${last} ${word}`).width <= W - 16) lines[lines.length - 1] = `${last} ${word}`;
        else lines.push(word);
      }
      const size = Math.min(38, ...lines.map((l) => (38 * (W - 14)) / g.measureText(l).width));
      const icon = icons[t.kind];
      const price = t.price ? `${t.price} tr` : t.amount ? `-${t.amount} tr` : '';
      let y = band + (H - band) * (icon ? 0.3 : 0.4);
      if (icon) { g.font = font(Math.min(66, H * 0.24)); g.fillText(icon, W / 2, y); y += Math.min(62, H * 0.22); }
      g.font = font(size);
      lines.forEach((l, i) => g.fillText(l, W / 2, y + i * size * 1.12));
      if (price) { g.font = font(28, 600); g.fillStyle = '#4d5c53'; g.fillText(price, W / 2, H - 30); }
      if (owner !== null) { g.fillStyle = colors[owner]; g.fillRect(0, H - 15, W, 15); }
      if (haunted) { g.font = font(46); g.fillText('👻', W - 34, H - 62); }
      if (mortgaged) {
        g.fillStyle = '#0008'; g.fillRect(0, 0, W, H);
        g.font = font(70); g.fillText('🔒', W / 2, H / 2);
      }
    });
    const side = mat('#d8cfb8');
    const top = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 });
    const m = new THREE.Mesh(new THREE.BoxGeometry(w - 0.06, 0.14, d - 0.06), [side, side, top, side, side, side]);
    m.position.set(x, TOP - 0.07, z);
    m.receiveShadow = true;
    m.userData.tile = t.id;
    scene.add(m);
    const deco = new THREE.Group(); // nhà cửa nằm ở mép trong/mép trên của ô
    deco.position.set(x, TOP, z);
    scene.add(deco);
    const props = new THREE.Group(); // mô hình nhỏ, nép sau chữ
    props.scale.setScalar(0.72);
    props.position.z = -d * 0.14;
    deco.add(props);
    decorate(t, props, d);
    return { m, tex, top, x, z, w, d, deco, key: '', houses: null, level: 0 };
  });

  // Vật trang trí cố định cho ô đặc biệt (đặt nổi phía sau chữ).
  function decorate(t, g, d) {
    const back = -d / 2 + 0.17;
    if (t.kind === 'bus') {
      cube(0.54, 0.2, 0.22, '#f08c00', 0, 0.16, back, g);
      cube(0.46, 0.08, 0.235, '#bfe6ff', 0, 0.2, back, g);
      for (const x of [-0.17, 0.17]) cyl(0.06, 0.06, 0.25, '#222', x, 0.06, back, g).rotation.x = Math.PI / 2;
    } else if (t.kind === 'rich') {
      for (const [x, h] of [[-0.22, 0.42], [0, 0.66], [0.22, 0.32]]) {
        cube(0.17, h, 0.17, '#9fc3d8', x, h / 2, back, g);
        cube(0.19, 0.04, 0.19, '#c9a227', x, h + 0.02, back, g);
      }
    } else if (t.kind === 'jail') {
      for (let i = 0; i < 6; i++) cyl(0.022, 0.022, 0.5, '#555', -0.4 + i * 0.16, 0.25, back, g, 8);
      cube(0.94, 0.06, 0.08, '#444', 0, 0.5, back, g);
    } else if (t.kind === 'go') {
      for (const x of [-0.45, 0.45]) cyl(0.05, 0.05, 0.75, '#c92a2a', x, 0.37, back, g);
      cube(1.05, 0.2, 0.08, '#ffc940', 0, 0.78, back, g);
    } else if (t.kind === 'rest') { // nhà ở quê và cây
      cube(0.42, 0.26, 0.26, PAPER, -0.18, 0.13, back, g);
      mesh(new THREE.ConeGeometry(0.36, 0.22, 4), '#b5432f', -0.18, 0.37, back, g).rotation.y = Math.PI / 4;
      cube(0.09, 0.15, 0.02, '#5c3b22', -0.18, 0.075, back + 0.135, g);
      tree(0.36, back + 0.05, 0.9, g);
    }
  }
  function tree(x, z, s, parent) {
    cyl(0.05 * s, 0.07 * s, 0.25 * s, '#7a5230', x, 0.12 * s, z, parent, 8);
    mesh(new THREE.IcosahedronGeometry(0.22 * s, 1), '#2f9e44', x, 0.4 * s, z, parent);
  }

  // ---------- Giữa bàn ----------
  const felt = canvasTex(1024, 1024, (g, W, H, status = '') => {
    const grd = g.createRadialGradient(W / 2, H / 2, 60, W / 2, H / 2, W * 0.72);
    grd.addColorStop(0, '#1b8061'); grd.addColorStop(1, '#0f4c3a');
    g.fillStyle = grd; g.fillRect(0, 0, W, H);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#ffc940'; g.font = font(66); g.fillText('CỜ TỶ PHÚ ĐẠI HỌC', W / 2, H * 0.53);
    g.fillStyle = '#fff'; g.font = font(36, 600); g.fillText(status, W / 2, H * 0.6);
  });
  const floor = mesh(new THREE.PlaneGeometry(10.94, 10.94), new THREE.MeshStandardMaterial({ map: felt, roughness: 0.95 }), 0, 0.205, 0);
  floor.rotation.x = -Math.PI / 2;
  floor.castShadow = false;

  // Toà nhà chính của trường
  const hall = new THREE.Group();
  hall.position.set(0, 0.21, -2.7);
  scene.add(hall);
  cube(4.4, 0.16, 1.9, '#d8cfb8', 0, 0.08, 0.1, hall);
  cube(3.8, 1.1, 1.2, '#f2c879', 0, 0.71, -0.1, hall);
  for (let i = 0; i < 6; i++) cyl(0.09, 0.09, 1.1, PAPER, -1.5 + i * 0.6, 0.71, 0.66, hall);
  cube(3.5, 0.14, 0.5, PAPER, 0, 1.33, 0.6, hall);
  cube(4.0, 0.14, 1.5, '#b5432f', 0, 1.33, -0.1, hall);
  cube(0.9, 0.95, 0.9, '#f2c879', 0, 1.85, -0.15, hall);
  mesh(new THREE.ConeGeometry(0.75, 0.6, 4), '#b5432f', 0, 2.62, -0.15, hall).rotation.y = Math.PI / 4;
  const clock = cyl(0.25, 0.25, 0.04, PAPER, 0, 1.92, 0.32, hall);
  clock.rotation.x = Math.PI / 2;
  cube(0.03, 0.17, 0.02, INK, 0, 1.99, 0.35, hall);
  cube(0.12, 0.03, 0.02, INK, 0.05, 1.92, 0.35, hall);
  cube(0.5, 0.55, 0.02, '#5c3b22', 0, 0.43, 0.51, hall);
  for (const [x, z, s] of [[-3, -3.2, 1.7], [-3.6, -2, 1.2], [3, -3.2, 1.7], [3.6, -2, 1.2], [-4.4, -4.3, 1.4], [4.4, -4.3, 1.4]]) tree(x, z + 0, s, raised());
  function raised() { const g = new THREE.Group(); g.position.y = 0.2; scene.add(g); return g; }

  // Hũ tiền
  const jar = new THREE.Group();
  jar.position.set(-3.7, 0.21, 1.9);
  scene.add(jar);
  const glass = new THREE.MeshStandardMaterial({ color: '#bfe6ff', transparent: true, opacity: 0.35, roughness: 0.1, depthWrite: false });
  cyl(0.55, 0.45, 0.9, glass, 0, 0.45, 0, jar).castShadow = false;
  mesh(new THREE.TorusGeometry(0.55, 0.05, 10, 32), '#b9812f', 0, 0.9, 0, jar).rotation.x = Math.PI / 2; // vành hũ hở để thấy xu
  const coins = Array.from({ length: 24 }, (_, i) => cyl(0.17, 0.17, 0.05, '#ffc940',
    Math.cos(i * 2.4) * 0.2, 0.05 + i * 0.033, Math.sin(i * 2.4) * 0.2, jar, 14));

  // ---------- Xúc xắc ----------
  const PIPS = [[], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];
  const FACES = [2, 5, 1, 6, 3, 4]; // thứ tự mặt của BoxGeometry: +x -x +y -y +z -z
  const NORMALS = { 2: [1, 0, 0], 5: [-1, 0, 0], 1: [0, 1, 0], 6: [0, -1, 0], 3: [0, 0, 1], 4: [0, 0, -1] };
  const dieMats = FACES.map((v) => new THREE.MeshStandardMaterial({ roughness: 0.35, map: canvasTex(128, 128, (g) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 128);
    g.strokeStyle = '#c9c2b0'; g.lineWidth = 6; g.strokeRect(0, 0, 128, 128);
    g.fillStyle = v === 1 ? '#e5484d' : INK;
    for (const i of PIPS[v]) { g.beginPath(); g.arc(30 + (i % 3) * 34, 30 + Math.floor(i / 3) * 34, v === 1 ? 17 : 12, 0, 7); g.fill(); }
  }) }));
  const dice = [-0.8, 0.8].map((x) => mesh(new THREE.BoxGeometry(0.85, 0.85, 0.85), mat('#fff'), x, 0.64, 2.9));
  dice.forEach((die) => { die.material = dieMats; });
  const faceUp = (v, yaw) => new THREE.Quaternion().setFromAxisAngle(UP, yaw)
    .multiply(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(...NORMALS[v]), UP));
  function setDice(values) { dice.forEach((die, i) => die.quaternion.copy(faceUp(values[i], i ? -0.2 : 0.25))); }
  function roll(values) {
    const plan = dice.map((die, i) => ({
      die, x: die.position.x, end: faceUp(values[i], i ? -0.2 : 0.25),
      axis: new THREE.Vector3(Math.random() + 0.4, Math.random() - 0.5, Math.random() + 0.3).normalize(),
    }));
    return tween(1000, (k) => {
      const rest = (1 - k) ** 2;
      for (const p of plan) {
        p.die.quaternion.setFromAxisAngle(p.axis, rest * Math.PI * 7).multiply(p.end);
        p.die.position.y = 0.64 + Math.abs(Math.sin(k * Math.PI * 3)) * 2.4 * (1 - k);
        p.die.position.x = p.x + rest * (p.x > 0 ? 0.9 : -0.9);
      }
      if (k === 1) for (const p of plan) p.die.position.set(p.x, 0.64, 2.9);
    });
  }

  // ---------- Quân cờ ----------
  const tokens = new Map();
  const TAG_Y = 1.08;
  const SIZE = 1.2, CROWDED = 0.9; // đứng một mình thì to, chung ô thì thu nhỏ cho đỡ đè nhau
  /** Góc quay để con vật nhìn về phía camera (dù người chơi xoay bàn kiểu gì). */
  const camYaw = (g) => Math.atan2(camera.position.x - g.position.x, camera.position.z - g.position.z);
  /** Trộn hai góc theo đường ngắn nhất. */
  const mixYaw = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
  function makeToken(p) {
    const g = new THREE.Group(); // vị trí trên bàn
    const color = colors[p.seat];
    cyl(0.21, 0.24, 0.05, color, 0, 0.025, 0, g, 6); // đế giấy màu của người chơi
    const pet = new THREE.Group(); // xoay, nhún, nhảy
    pet.position.y = 0.05;
    const model = buildAnimal(p.avatar);
    pet.add(model);
    g.add(pet);
    const tag = new THREE.Sprite(new THREE.SpriteMaterial({ depthTest: false, map: canvasTex(256, 72, (c) => {
      const name = [...p.name].length > 9 ? `${[...p.name].slice(0, 8).join('')}…` : p.name;
      c.font = font(36);
      const w = Math.min(248, c.measureText(name).width + 36);
      c.fillStyle = color; c.beginPath(); c.roundRect((256 - w) / 2, 8, w, 56, 28); c.fill();
      c.lineWidth = 5; c.strokeStyle = '#fff'; c.stroke();
      c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(name, 128, 38);
    }) }));
    tag.scale.set(0.8, 0.225, 1);
    tag.position.y = TAG_Y;
    tag.renderOrder = 5;
    g.add(tag);
    g.scale.setScalar(SIZE);
    scene.add(g);
    const tk = { g, pet, model, tag, moving: false, avatar: p.avatar };
    tokens.set(p.id, tk);
    return tk;
  }
  const spot = (tile, slot = 0, count = 1) => {
    const s = tiles[tile];
    const cols = count > 4 ? 3 : Math.min(count, 2);
    const dx = ((slot % cols) - (cols - 1) / 2) * (cols === 3 ? 0.32 : 0.44);
    const dz = count > 2 ? (slot < cols ? -0.22 : 0.3) : 0.12;
    return new THREE.Vector3(s.x + dx, TOP, s.z + dz);
  };
  const hop = (tk, to, ms, height) => {
    const from = tk.g.position.clone();
    if (from.distanceToSquared(to) > 0.001) tk.pet.rotation.y = mixYaw(Math.atan2(to.x - from.x, to.z - from.z), camYaw(tk.g), 0.4); // ngoái mặt về camera
    return tween(ms, (k) => {
      tk.g.position.lerpVectors(from, to, k);
      tk.g.position.y += Math.sin(k * Math.PI) * height;
      const squash = k < 0.15 || k > 0.85 ? -0.14 : Math.sin(k * Math.PI) * 0.14;
      const sy = k === 1 ? 1 : 1 + squash;
      tk.pet.scale.set(1 / Math.sqrt(sy), sy, 1 / Math.sqrt(sy));
    });
  };
  const ring = mesh(new THREE.TorusGeometry(0.36, 0.05, 10, 32), new THREE.MeshBasicMaterial({ color: '#ffc940' }));
  ring.rotation.x = Math.PI / 2;
  ring.castShadow = ring.receiveShadow = false;
  ring.visible = false;
  let turnId = null;

  /** Đi từng ô (from → to), hoặc bay thẳng nếu dịch chuyển. onStep để phát tiếng. */
  async function walk(id, from, to, { back, teleport }, onStep) {
    const tk = tokens.get(id);
    if (!tk) return;
    tk.model.userData.setHappy(true); // nhảy thì cười tít mắt
    tk.moving = true;
    if (startFollow(tk)) await tween(300, () => {}); // chờ camera kịp quay tới rồi mới nhảy
    const dir = back ? -1 : 1;
    const steps = ((to - from) * dir + 48) % 48;
    if (teleport || steps > 14) await hop(tk, spot(to), 700, 3);
    else {
      for (let i = 1; i <= steps; i++) {
        onStep(i);
        await hop(tk, spot((from + dir * i + 48) % 48), 250, 0.55);
      }
    }
    tk.moving = false;
    tk.model.userData.setHappy(false);
    if (follow?.tk === tk) follow.until = performance.now() + HOLD_MS;
  }

  function flash(id) {
    const s = tiles[id];
    s.top.emissive.set('#ffc940');
    tween(800, (k) => {
      s.top.emissiveIntensity = Math.sin(k * Math.PI) * 0.6;
      s.m.position.y = TOP - 0.07 + Math.sin(k * Math.PI) * 0.12;
    });
  }

  // ---------- Nhà cửa ----------
  function houses(s, level, color) {
    if (s.houses) { s.deco.remove(s.houses); s.houses.traverse((o) => o.geometry?.dispose()); s.houses = null; }
    if (!level) return;
    const g = new THREE.Group();
    g.position.z = -s.d / 2 + 0.17;
    if (level === 5) { // Làng đại học
      cube(0.7, 0.32, 0.24, '#f2c879', 0, 0.16, 0, g);
      cube(0.2, 0.62, 0.22, '#f2c879', 0, 0.31, 0.01, g);
      mesh(new THREE.ConeGeometry(0.2, 0.22, 4), '#b5432f', 0, 0.73, 0.01, g).rotation.y = Math.PI / 4;
      cyl(0.012, 0.012, 0.3, INK, 0, 0.98, 0.01, g, 6);
      cube(0.2, 0.12, 0.02, color, 0.11, 1.06, 0.01, g);
      for (const x of [-0.25, 0.25]) cube(0.26, 0.05, 0.28, '#b5432f', x, 0.35, 0, g);
    } else {
      for (let i = 0; i < level; i++) {
        const x = (i - (level - 1) / 2) * Math.min(0.23, (s.w - 0.2) / 4);
        cube(0.17, 0.17, 0.17, PAPER, x, 0.085, 0, g);
        mesh(new THREE.ConeGeometry(0.16, 0.15, 4), color, x, 0.245, 0, g).rotation.y = Math.PI / 4;
      }
    }
    s.deco.add(g);
    s.houses = g;
    if (level > s.level) tween(500, (k) => { g.scale.y = 1 + Math.sin(k * Math.PI) * 0.6 - (1 - k) ** 3; });
  }

  /** Nhà hoang trên đất ma ám: tường xám, mái sập. */
  function ruin(s) {
    const g = new THREE.Group();
    g.position.z = -s.d / 2 + 0.2;
    cube(0.4, 0.2, 0.22, '#6d6a75', 0, 0.1, 0, g);
    const roof = cube(0.34, 0.05, 0.27, '#3d3450', -0.07, 0.25, 0, g);
    roof.rotation.z = 0.4;
    cube(0.08, 0.11, 0.02, '#17121f', 0.05, 0.055, 0.115, g);
    cube(0.07, 0.17, 0.07, '#5d5866', 0.24, 0.085, 0.02, g).rotation.z = -0.35;
    s.deco.add(g);
    s.houses = g;
  }

  // ---------- Đồng bộ với trạng thái ván ----------
  let lastGame = null;
  function sync(game) {
    lastGame = game;
    const seat = new Map(game.players.map((p) => [p.id, p.seat]));
    for (const [id, st] of Object.entries(game.props)) {
      const s = tiles[id];
      const owner = st.owner ? seat.get(st.owner) : null;
      const key = `${owner}:${st.mortgaged}:${st.level}:${st.haunted}:${st.ruins}`;
      if (key === s.key) continue;
      s.tex.redraw(owner, st.mortgaged, st.haunted);
      houses(s, st.level, owner === null ? '#b5432f' : colors[owner]);
      if (st.ruins) ruin(s);
      s.level = st.level;
      s.key = key;
    }
    const active = game.players.filter((p) => p.status === 'active');
    turnId = game.over ? null : game.players[game.turnIdx].id;
    for (const p of game.players) {
      let tk = tokens.get(p.id);
      if (tk && tk.avatar !== p.avatar) { scene.remove(tk.g); tk = null; }
      tk ??= makeToken(p);
      tk.g.visible = p.status === 'active';
      if (!tk.vong) { // đốm ma bay quanh quân đang bị vong
        tk.vong = mesh(new THREE.SphereGeometry(0.11, 16, 12), new THREE.MeshBasicMaterial({ color: '#c9a7ff', transparent: true, opacity: 0.85 }), 0.26, 0.78, 0, tk.g);
        tk.vong.castShadow = false;
      }
      tk.vong.visible = !!p.vong;
      const mates = active.filter((q) => q.pos === p.pos);
      if (!tk.moving) {
        tk.g.position.copy(spot(p.pos, mates.indexOf(p), mates.length));
        tk.g.scale.setScalar(mates.length > 1 ? CROWDED : SIZE);
      }
    }
    coins.forEach((c, i) => { c.visible = i < Math.ceil(game.pot / 50); });
    felt.redraw(`Vòng ${game.round} · Hũ ${game.pot} tr${game.speed ? ' · ⚡ TĂNG TỐC' : ''}`);
  }
  /** Ván mới: xoá quân cũ. */
  function reset() {
    for (const { g } of tokens.values()) scene.remove(g);
    tokens.clear();
  }

  // ---------- Camera ----------
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.minDistance = 7;
  controls.maxDistance = 60;
  controls.maxPolarAngle = 1.2;
  renderer.domElement.style.touchAction = 'pan-y'; // vuốt dọc vẫn cuộn được trang trên điện thoại
  let moved = false;
  controls.addEventListener('start', () => { moved = true; });

  // ---------- Camera bám quân ----------
  // Giữ nguyên hướng nhìn (chữ trên ô không bị xoay), chỉ trượt tới quân đang đi và lại gần,
  // đi xong dừng một nhịp rồi lùi về đúng góc người chơi đang để trước đó.
  const HOLD_MS = 1400;
  let follow = null; // { tk, until }
  let home = null; // góc nhìn trước khi bám
  let followOn = true;
  const goal = new THREE.Vector3(), eye = new THREE.Vector3();
  function startFollow(tk) {
    if (!followOn || calm || !box.clientWidth) return false;
    home ??= { pos: camera.position.clone(), target: controls.target.clone() };
    follow = { tk, until: Infinity };
    return true;
  }
  /** Người chơi tự xoay/phóng thì nhường quyền cho họ, không kéo camera về nữa. */
  function cancelFollow() { follow = null; home = null; }
  function setFollow(on) {
    followOn = on;
    if (on || !home) return;
    camera.position.copy(home.pos);
    controls.target.copy(home.target);
    cancelFollow();
    controls.update();
  }
  function moveCamera(now, dt) {
    if (!home) return;
    if (follow && now > follow.until) follow = null;
    const full = home.pos.distanceTo(home.target);
    if (follow) {
      const p = follow.tk.g.position;
      goal.set(p.x * 0.92, 0, p.z * 0.92);
      eye.subVectors(home.pos, home.target);
      eye.y *= 0.45; // hạ thấp một chút để thấy mặt con đang nhảy
      eye.setLength(Math.min(full, Math.max(7, full * 0.4))).add(goal);
    } else {
      goal.copy(home.target);
      eye.copy(home.pos);
    }
    const k = 1 - Math.exp(-dt / 220); // mượt như nhau dù máy chạy 30 hay 120 khung/giây
    controls.target.lerp(goal, k);
    camera.position.lerp(eye, k);
    if (!follow && camera.position.distanceTo(eye) < 0.03) {
      camera.position.copy(eye);
      controls.target.copy(goal);
      home = null;
    }
  }
  renderer.domElement.addEventListener('wheel', cancelFollow, { passive: true });
  const touches = new Map();
  renderer.domElement.addEventListener('pointerdown', (e) => { touches.set(e.pointerId, [e.clientX, e.clientY]); });
  renderer.domElement.addEventListener('pointermove', (e) => {
    const at = touches.get(e.pointerId);
    if (at && Math.hypot(e.clientX - at[0], e.clientY - at[1]) > 6) cancelFollow();
  });
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, (e) => touches.delete(e.pointerId));

  function resetView() {
    moved = false;
    cancelFollow();
    const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const polar = camera.aspect < 1.15 ? 0.4 : 0.58; // màn hẹp nhìn từ trên xuống cho dễ đọc
    const dist = Math.max(7.6 / (t * camera.aspect), 6.3 / t) + (camera.aspect < 1.15 ? 1.2 : 2.4);
    controls.target.set(0, 0, 0.55);
    camera.position.set(0, Math.cos(polar) * dist, Math.sin(polar) * dist + 0.55);
    controls.update();
  }
  new ResizeObserver(() => {
    const w = box.clientWidth, h = box.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (!moved) resetView();
  }).observe(box);

  // Bấm (không kéo) vào ô để xem thông tin.
  const ray = new THREE.Raycaster();
  let downAt = null;
  renderer.domElement.addEventListener('pointerdown', (e) => { downAt = [e.clientX, e.clientY]; });
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 6) return;
    const r = renderer.domElement.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
    const hit = ray.intersectObjects(tiles.map((s) => s.m))[0];
    if (hit) onTile(hit.object.userData.tile);
  });

  let last = performance.now();
  renderer.setAnimationLoop(() => {
    const now = performance.now();
    const dt = Math.min(100, now - last);
    last = now;
    if (!box.clientWidth) return; // đang ở chế độ 2D
    for (const t of [...tweens]) {
      const k = Math.min(1, (performance.now() - t.t0) / t.ms);
      if (k < 1) t.fn(k); else t.end();
    }
    const cur = tokens.get(turnId);
    ring.visible = !!cur?.g.visible;
    if (ring.visible) {
      ring.position.set(cur.g.position.x, TOP + 0.04, cur.g.position.z);
      if (!calm) ring.scale.setScalar(1 + Math.sin(now / 250) * 0.1);
    }
    for (const [id, tk] of tokens) {
      if (tk.moving) continue;
      tk.pet.rotation.y = mixYaw(tk.pet.rotation.y, camYaw(tk.g) + 0.35, calm ? 1 : 0.12); // hơi nghiêng cho thấy cả dáng
      if (calm) continue;
      const up = id === turnId ? Math.abs(Math.sin(now / 210)) : 0;
      const breathe = id === turnId ? (up < 0.25 ? -0.1 * (1 - up * 4) : 0) : Math.sin(now / 600 + tk.g.position.x) * 0.025;
      tk.pet.position.y = 0.05 + up * 0.16;
      tk.pet.scale.set(1 - breathe / 2, 1 + breathe, 1 - breathe / 2);
      tk.tag.position.y = TAG_Y + up * 0.16;
    }
    moveCamera(now, dt);
    controls.update();
    renderer.render(scene, camera);
  });
  setDice([1, 1]);
  document.fonts.ready.then(() => { // vẽ lại chữ sau khi font tải xong
    for (const s of tiles) s.key = '';
    tiles.forEach((s) => s.tex.redraw());
    felt.redraw();
    if (lastGame) sync(lastGame);
  });

  return { sync, reset, walk, roll, setDice, flash, resetView, setFollow, camera, controls };
}

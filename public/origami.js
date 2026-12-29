// 12 con giáp gấp giấy. Mỗi khối là một "bao lồi" ít mặt, hoa văn được cắt thẳng theo nếp nên viền sắc.
// Con vật quay mặt về +z, chân ở y = 0, cao khoảng 0,8. Sửa con nào thì sửa đúng hàm của con đó.
import * as THREE from 'three';

export const ZODIAC = ['🐭', '🐮', '🐯', '🐱', '🐲', '🐍', '🐴', '🐐', '🐵', '🐔', '🐶', '🐷'];

const WHITE = '#fffdf7', CREAM = '#ffeccb', INK = '#1d1718', PINK = '#ff93a8', SOFT = '#ffc2cc', RED = '#e23b3b', GOLD = '#ffc233', ORANGE = '#f8921e', DARK = '#47291d';
const V = (x, y, z) => new THREE.Vector3(x, y, z);

const mats = new Map();
function paper(color) {
  if (!mats.has(color)) mats.set(color, new THREE.MeshStandardMaterial({ color, roughness: 0.85, flatShading: true, side: THREE.DoubleSide, emissive: color, emissiveIntensity: [WHITE, CREAM, '#fbf5ea', '#ffd9ab'].includes(color) ? 0.34 : 0.15 }));
  return mats.get(color);
}
const glossy = new THREE.MeshStandardMaterial({ color: INK, roughness: 0.25 });
const shine = new THREE.MeshBasicMaterial({ color: '#ffffff' });

// ---------- Hình học ----------
/** Bao lồi của một nhóm điểm → danh sách tam giác quay mặt ra ngoài. */
function hullTris(raw) {
  // xê dịch cực nhỏ để không có 4 điểm đồng phẳng
  const pts = raw.map((p, i) => V(p[0] + Math.sin(i * 12.9898) * 2e-4, p[1] + Math.sin(i * 78.233) * 2e-4, p[2] + Math.sin(i * 37.719) * 2e-4));
  const tris = [], n = new THREE.Vector3(), t = new THREE.Vector3(), u = new THREE.Vector3();
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) for (let k = j + 1; k < pts.length; k++) {
    n.subVectors(pts[j], pts[i]).cross(u.subVectors(pts[k], pts[i]));
    let pos = 0, neg = 0;
    for (let m = 0; m < pts.length && !(pos && neg); m++) {
      if (m === i || m === j || m === k) continue;
      if (n.dot(t.subVectors(pts[m], pts[i])) > 0) pos++; else neg++;
    }
    if (!(pos && neg)) tris.push(pos ? [pts[i], pts[k], pts[j]] : [pts[i], pts[j], pts[k]]);
  }
  return tris;
}
/** Cắt một đa giác phẳng bởi mặt n·p = d. */
function split(poly, [nx, ny, nz, d]) {
  const inside = [], outside = [];
  const dist = (p) => nx * p.x + ny * p.y + nz * p.z - d;
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length], da = dist(a), db = dist(b);
    (da <= 0 ? inside : outside).push(a);
    if ((da <= 0) !== (db <= 0)) { const c = a.clone().lerp(b, da / (da - db)); inside.push(c); outside.push(c); }
  });
  return [inside, outside];
}
const AXES = { x: 0, y: 1, z: 2 };
/** Vùng hoa văn: đa giác lồi nhìn theo một trục ('xy' = nhìn từ trước, 'zy' = nhìn ngang), có thể giới hạn thêm [trục, dấu, mốc]. */
function region(color, view, poly, limit) {
  const [a, b] = [AXES[view[0]], AXES[view[1]]];
  let area = 0;
  poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length]; area += p[0] * q[1] - q[0] * p[1]; });
  const planes = poly.map((p, i) => {
    const q = poly[(i + 1) % poly.length], s = Math.sign(area), pl = [0, 0, 0, 0];
    pl[a] = s * (q[1] - p[1]); pl[b] = -s * (q[0] - p[0]); pl[3] = pl[a] * p[0] + pl[b] * p[1];
    return pl;
  });
  if (limit) { const [axis, sign, at] = limit, pl = [0, 0, 0, -sign * at]; pl[AXES[axis]] = -sign; planes.push(pl); }
  return { color, planes };
}
const both = (color, view, poly, limit) => [region(color, view, poly, limit), region(color, view, poly.map(([u, v]) => [-u, v]), limit)];

function meshes(tris, base, regions = []) {
  let faces = tris.map((p) => ({ p, c: base }));
  for (const r of regions) {
    const next = [];
    for (const f of faces) {
      let rest = f.p;
      for (const plane of r.planes) {
        const [i, o] = split(rest, plane);
        if (o.length > 2) next.push({ p: o, c: f.c });
        rest = i;
        if (rest.length < 3) break;
      }
      if (rest.length > 2) next.push({ p: rest, c: r.color });
    }
    faces = next;
  }
  const byColor = new Map();
  for (const { p, c } of faces) {
    const list = byColor.get(c) ?? byColor.set(c, []).get(c);
    for (let i = 1; i + 1 < p.length; i++) list.push(p[0].x, p[0].y, p[0].z, p[i].x, p[i].y, p[i].z, p[i + 1].x, p[i + 1].y, p[i + 1].z);
  }
  return [...byColor].map(([color, list]) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(list, 3));
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, paper(color));
    m.castShadow = true;
    return m;
  });
}
/** Các vòng [y, rx, rz, z] → đám điểm cho bao lồi. */
const rings = (list, n = 10, cx = 0) => list.flatMap(([y, rx, rz, z = 0]) => Array.from({ length: n }, (_, i) => {
  const a = (i / n) * Math.PI * 2;
  return [cx + Math.sin(a) * rx, y, z + Math.cos(a) * rz];
}));
const ball = (x, y, z, rx, ry, rz, n = 8) => rings([[y - ry, rx * 0.45, rz * 0.45, z], [y - ry * 0.55, rx * 0.87, rz * 0.87, z], [y, rx, rz, z], [y + ry * 0.55, rx * 0.87, rz * 0.87, z], [y + ry, rx * 0.45, rz * 0.45, z]], n, x);

function animal() {
  const g = new THREE.Group();
  const open = new THREE.Group(), happy = new THREE.Group();
  happy.visible = false;
  g.add(open, happy);
  g.userData.setHappy = (on) => { happy.visible = on; open.visible = !on; };

  const tris = (list, color, regions) => { g.add(...meshes(list, color, regions)); return list; };
  const hull = (points, color, regions) => tris(hullTris(points), color, regions);
  /** Ống ít cạnh chạy qua các điểm, bán kính thay đổi dần: chân, đuôi, sừng, râu, thân rắn. */
  const tube = (path, radii, color, sides = 6, regions) => {
    const curve = new THREE.CatmullRomCurve3(path.map((p) => V(...p)));
    const steps = Math.max(2, (path.length - 1) * 4);
    const radius = (t) => { const k = t * (radii.length - 1), i = Math.min(Math.floor(k), radii.length - 2); return radii[i] + (radii[i + 1] - radii[i]) * (k - i); };
    const frames = curve.computeFrenetFrames(steps, false);
    const loops = Array.from({ length: steps + 1 }, (_, i) => {
      const c = curve.getPointAt(i / steps), r = radius(i / steps);
      return Array.from({ length: sides }, (_, s) => {
        const a = (s / sides) * Math.PI * 2;
        return c.clone().addScaledVector(frames.normals[i], Math.cos(a) * r).addScaledVector(frames.binormals[i], Math.sin(a) * r);
      });
    });
    const out = [];
    for (let i = 0; i < steps; i++) for (let s = 0; s < sides; s++) {
      const t = (s + 1) % sides;
      out.push([loops[i][s], loops[i][t], loops[i + 1][t]], [loops[i][s], loops[i + 1][t], loops[i + 1][s]]);
    }
    for (let s = 1; s + 1 < sides; s++) out.push([loops[0][0], loops[0][s + 1], loops[0][s]], [loops[steps][0], loops[steps][s], loops[steps][s + 1]]);
    return tris(out, color, regions);
  };

  // điểm trên bề mặt phía trước của một khối, để dán mắt mũi vào đúng chỗ
  const ray = new THREE.Ray(V(0, 0, 0), V(0, 0, -1)), hit = new THREE.Vector3(), tri = new THREE.Triangle();
  const front = (surfaces, x, y) => {
    let best = null;
    ray.origin.set(x, y, 2);
    for (const [a, b, c] of surfaces.flat()) {
      if (!ray.intersectTriangle(a, b, c, false, hit) || (best && hit.z <= best.p.z)) continue;
      const n = tri.set(a, b, c).getNormal(new THREE.Vector3());
      best = { p: hit.clone(), n: n.z < 0 ? n.negate() : n };
    }
    return best ?? { p: V(x, y, 0.2), n: V(0, 0, 1) };
  };
  const stick = (parent, geo, material, surfaces, x, y, lift = 0.004) => {
    const { p, n } = front(surfaces, x, y);
    const m = new THREE.Mesh(geo, material);
    m.position.copy(p).addScaledVector(n, lift);
    m.quaternion.setFromUnitVectors(V(0, 0, 1), n);
    parent.add(m);
    return m;
  };
  const line = (surfaces, pts, color = INK, r = 0.006) => tube(pts.map(([x, y]) => { const { p, n } = front(surfaces, x, y); return p.addScaledVector(n, 0.005).toArray(); }), [r, r], color, 4);

  /** Mắt to long lanh, má hồng; kèm bộ mắt cười ^^ để dùng lúc nhảy. */
  const face = (surfaces, y, dx = 0.1, size = 1, cheek = true) => {
    for (const s of [-1, 1]) {
      const eye = stick(open, new THREE.SphereGeometry(0.043 * size, 16, 12), glossy, surfaces, s * dx, y);
      eye.scale.set(1, 1.18, 0.45);
      for (const [ox, oy, r] of [[0.014, 0.021, 0.014], [-0.015, -0.017, 0.007]]) {
        const dot = new THREE.Mesh(new THREE.SphereGeometry(r * size, 8, 6), shine);
        dot.position.copy(eye.position).add(V(ox * size, oy * size, 0.022 * size));
        open.add(dot);
      }
      stick(happy, new THREE.TorusGeometry(0.036 * size, 0.011 * size, 5, 12, Math.PI), glossy, surfaces, s * dx, y - 0.012, 0.008);
      if (cheek) stick(g, new THREE.CircleGeometry(0.035, 10), paper(PINK), surfaces, s * (dx + 0.05), y - 0.075).scale.set(1.2, 0.75, 1);
    }
  };
  /** Mũi tam giác và miệng chữ ω. */
  const snoot = (surfaces, y, color = PINK, mouth = true) => {
    const { p } = front(surfaces, 0, y);
    hull([[-0.026, y + 0.014, p.z], [0.026, y + 0.014, p.z], [0, y - 0.016, p.z + 0.006], [0, y + 0.004, p.z + 0.024]], color);
    if (mouth) for (const s of [-1, 1]) line(surfaces, [[0, y - 0.014], [0, y - 0.032], [s * 0.022, y - 0.047], [s * 0.043, y - 0.033]], INK, 0.0045);
  };

  /** Đầu to: trán tròn, má phính, cằm nhỏ. */
  const head = (color, regions, { y = 0.52, z = 0.05, w = 0.235, h = 0.2, d = 0.19, tuft = 1.08 } = {}) => hull([...[-1, 1].map((s) => [s * w * tuft, y - h * 0.55, z]), ...rings([
    [y + h, w * 0.42, d * 0.42, z - 0.01],
    [y + h * 0.66, w * 0.82, d * 0.8, z],
    [y + h * 0.08, w * 0.96, d, z],
    [y - h * 0.42, w * 1.08, d * 0.94, z],
    [y - h * 0.9, w * 0.55, d * 0.66, z + 0.01],
  ], 10)], color, regions);

  /** Tai nhọn: khối tháp có lòng tai màu khác. */
  const ear = (s, [x, y, z], [tx, ty, tz], w, outer, inner) => {
    hull([[s * (x - w), y, z + 0.03], [s * (x + w), y - 0.03, z + 0.01], [s * x, y - 0.01, z - 0.07], [s * tx, ty, tz]], outer);
    if (inner) hull([[s * (x - w * 0.55), y + 0.015, z + 0.045], [s * (x + w * 0.55), y - 0.005, z + 0.03], [s * x, y, z], [s * (x + (tx - x) * 0.72), y + (ty - y) * 0.72, z + (tz - z) * 0.72 + 0.024]], inner);
  };

  /** Khăn đỏ và chuông vàng. */
  const collar = (y = 0.33, z = 0.03, r = 0.125, bell = true) => {
    const loop = Array.from({ length: 11 }, (_, i) => { const a = (i / 10) * Math.PI * 2; return [Math.sin(a) * r, y - Math.cos(a) * 0.025, z + Math.cos(a) * r * 0.95]; });
    tube(loop, [0.026, 0.026], RED, 5);
    const fz = z + r * 0.95;
    hull([[-0.075, y - 0.02, fz - 0.005], [0.075, y - 0.02, fz - 0.005], [0, y - 0.095, fz + 0.015], [0, y - 0.02, fz + 0.022]], RED);
    if (!bell) return;
    hull(ball(0, y - 0.072, fz + 0.045, 0.047, 0.047, 0.04), GOLD);
    tube([[-0.026, y - 0.083, fz + 0.086], [0.026, y - 0.083, fz + 0.086]], [0.007, 0.007], DARK, 4);
    tube([[0, y - 0.085, fz + 0.087], [0, y - 0.108, fz + 0.075]], [0.007, 0.007], DARK, 4);
  };

  /** Thân ngồi: hai chân trước thẳng, hai đùi sau phình, bàn chân nhô ra. */
  const sit = (color, { paw = color, chest, regions = [], leg = color } = {}) => {
    hull(rings([[0.02, 0.13, 0.14, -0.07], [0.12, 0.165, 0.165, -0.07], [0.25, 0.135, 0.125, -0.03], [0.38, 0.085, 0.085, 0.02]], 10), color,
      [...(chest ? [region(chest, 'xy', [[0, 0], [0.085, 0.2], [0.07, 0.4], [-0.07, 0.4], [-0.085, 0.2]], ['z', 1, -0.02])] : []), ...regions]);
    for (const s of [-1, 1]) {
      tube([[s * 0.062, 0.27, 0.05], [s * 0.066, 0.13, 0.1], [s * 0.068, 0.035, 0.115]], [0.05, 0.043, 0.043], leg);
      hull(ball(s * 0.069, 0.032, 0.135, 0.053, 0.032, 0.062), paw);
      hull(ball(s * 0.135, 0.11, -0.065, 0.072, 0.105, 0.115), color, regions);
      hull(ball(s * 0.165, 0.03, 0.045, 0.05, 0.03, 0.08), paw);
    }
  };

  /** Thân đứng bốn chân. */
  const stand = (color, hoof, { leg = color, legPaint } = {}) => {
    hull(ball(0, 0.255, -0.085, 0.145, 0.115, 0.185, 10), color);
    for (const s of [-1, 1]) for (const z of [0.05, -0.2]) {
      tube([[s * 0.09, 0.24, z], [s * 0.1, 0.1, z + 0.005], [s * 0.102, 0.06, z + 0.008]], [0.058, 0.043, 0.042], leg, 6, legPaint);
      tube([[s * 0.102, 0.065, z + 0.008], [s * 0.104, 0, z + 0.012]], [0.044, 0.05], hoof);
    }
    hull(rings([[0.22, 0.09, 0.09, 0], [0.4, 0.075, 0.075, 0.05]], 8), color);
  };

  /** Dựng các mảnh vào một nhóm riêng (nét mặt lúc đứng hoặc lúc nhảy). */
  const into = (group, build) => { const from = g.children.length; build(); group.add(...g.children.slice(from)); };

  return { g, open, happy, into, stick, hull, tube, front, line, face, snoot, head, ear, collar, sit, stand };
}

const MAKE = {
  '🐭'(a) { // Tý: chuột xám, tai tròn to, ôm đồng xu vàng
    const c = '#c9c5d6';
    a.sit(c, { paw: SOFT, chest: WHITE });
    const h = a.head(c, [region(WHITE, 'xy', [[-0.13, 0.33], [-0.11, 0.45], [0, 0.485], [0.11, 0.45], [0.13, 0.33]], ['z', 1, 0.08])]);
    for (const s of [-1, 1]) {
      const disc = (r, z) => Array.from({ length: 8 }, (_, i) => { const t = (i / 8) * Math.PI * 2 + 0.39; return [s * 0.205 + Math.cos(t) * r, 0.72 + Math.sin(t) * r, z]; });
      a.hull([...disc(0.125, 0.015), ...disc(0.105, 0.065)], c);
      a.hull([...disc(0.08, 0.062), ...disc(0.06, 0.077)], PINK);
    }
    a.face([h], 0.52, 0.1);
    a.snoot([h], 0.455);
    a.hull([...Array.from({ length: 8 }, (_, i) => { const t = (i / 8) * Math.PI * 2; return [Math.cos(t) * 0.07, 0.2 + Math.sin(t) * 0.07, 0.19]; }), [0, 0.2, 0.225]], GOLD);
    a.line([[[V(-1, -1, 0.228), V(1, -1, 0.228), V(0, 1, 0.228)]]], [[0, 0.235], [0, 0.165]], '#c98a0c', 0.007);
    for (const s of [-1, 1]) a.hull(ball(s * 0.07, 0.19, 0.19, 0.035, 0.03, 0.035), SOFT);
    a.tube([[0, 0.05, -0.2], [-0.19, 0.04, -0.17], [-0.29, 0.09, -0.03], [-0.27, 0.22, 0.02]], [0.026, 0.02, 0.012], PINK, 5);
  },
  '🐮'(a) { // Sửu: trâu nâu sẫm, mõm kem, sừng ngà
    const c = '#553a31';
    a.stand(c, INK);
    const at = { y: 0.52, z: 0.09, w: 0.215, h: 0.185, d: 0.17 };
    const h = a.head(c, [], at);
    const muzzle = a.hull(rings([[0.36, 0.085, 0.05, 0.24], [0.41, 0.14, 0.085, 0.23], [0.475, 0.115, 0.075, 0.225]], 10), CREAM);
    for (const s of [-1, 1]) {
      a.line([muzzle], [[s * 0.052, 0.435], [s * 0.052, 0.415]], DARK, 0.014);
      a.tube([[s * 0.11, 0.66, 0.08], [s * 0.22, 0.69, 0.08], [s * 0.265, 0.79, 0.09]], [0.048, 0.033, 0.004], CREAM);
      a.hull([[s * 0.18, 0.6, 0.08], [s * 0.19, 0.54, 0.08], [s * 0.2, 0.57, 0.02], [s * 0.35, 0.555, 0.09]], c);
      a.hull([[s * 0.21, 0.59, 0.095], [s * 0.21, 0.555, 0.095], [s * 0.22, 0.57, 0.07], [s * 0.31, 0.56, 0.105]], SOFT);
    }
    a.face([h, muzzle], 0.54, 0.11);
    a.line([muzzle], [[-0.04, 0.39], [0, 0.38], [0.04, 0.39]]);
    a.collar(0.335, 0.085, 0.11);
    a.tube([[0, 0.3, -0.26], [-0.1, 0.25, -0.33], [-0.16, 0.13, -0.32]], [0.02, 0.014], c, 5);
    a.hull(ball(-0.165, 0.11, -0.32, 0.035, 0.055, 0.035), INK);
  },
  '🐯'(a) { // Dần: chúa sơn lâm — trán chữ 王, mắt xếch hổ phách, nanh trắng, lúc nhảy thì gầm
    const c = '#f5841a', black = '#241712', amber = '#ffd21f';
    const bands = [0.09, 0.19, 0.29].flatMap((y) => both(black, 'zy', [[-0.32, y + 0.065], [-0.32, y - 0.005], [0.01, y + 0.015]], ['x', 1, 0.07]));
    // ức nở, vai rộng
    a.hull(rings([[0.02, 0.14, 0.14, -0.09], [0.14, 0.18, 0.17, -0.08], [0.29, 0.185, 0.14, -0.02], [0.42, 0.11, 0.1, 0.02]], 10), c,
      [...bands, region(CREAM, 'xy', [[-0.04, 0], [0.04, 0], [0.11, 0.3], [0.09, 0.45], [-0.09, 0.45], [-0.11, 0.3]], ['z', 1, -0.02])]);
    // hai chân trước to, có vuốt
    for (const s of [-1, 1]) {
      a.tube([[s * 0.11, 0.3, 0.05], [s * 0.115, 0.15, 0.11], [s * 0.115, 0.04, 0.12]], [0.075, 0.056, 0.062], c, 6,
        [0.11, 0.18].map((y) => region(black, 'xy', [[-0.3, y], [0.3, y], [0.3, y + 0.022], [-0.3, y + 0.022]])));
      a.hull(ball(s * 0.117, 0.042, 0.145, 0.072, 0.042, 0.08), c);
      for (const dx of [-0.038, 0, 0.038]) a.hull([[s * 0.117 + dx - 0.014, 0.035, 0.21], [s * 0.117 + dx + 0.014, 0.035, 0.21], [s * 0.117 + dx, 0.055, 0.21], [s * 0.117 + dx, 0.008, 0.25]], WHITE);
      a.hull(ball(s * 0.16, 0.13, -0.09, 0.08, 0.12, 0.13), c, bands);
      a.hull(ball(s * 0.2, 0.033, 0.02, 0.058, 0.033, 0.09), c);
    }
    // lông ức tua tủa thay cho khăn
    for (const [x, y, len] of [[-0.085, 0.36, 0.09], [-0.04, 0.34, 0.12], [0.01, 0.335, 0.14], [0.06, 0.345, 0.115], [0.095, 0.365, 0.08]])
      a.hull([[x - 0.038, y + 0.02, 0.11], [x + 0.038, y + 0.02, 0.11], [x, y + 0.02, 0.07], [x * 1.15, y - len, 0.165]], CREAM);

    const h = a.head(c, [
      region(CREAM, 'xy', [[-0.22, 0.33], [-0.17, 0.45], [-0.06, 0.5], [0.06, 0.5], [0.17, 0.45], [0.22, 0.33]], ['z', 1, 0.07]),
      ...[[0.066, 0.697, 0.718], [0.048, 0.658, 0.678], [0.072, 0.618, 0.64]].map(([w, lo, hi]) => region(black, 'xy', [[-w, lo], [w, lo], [w, hi], [-w, hi]], ['z', 1, 0.05])),
      region(black, 'xy', [[-0.012, 0.62], [0.012, 0.62], [0.012, 0.715], [-0.012, 0.715]], ['z', 1, 0.05]),
      ...both(black, 'xy', [[0.1, 0.73], [0.145, 0.71], [0.105, 0.645]], ['z', 1, 0.03]),
      ...[0.47, 0.545].flatMap((y) => both(black, 'xy', [[0.34, y + 0.045], [0.34, y - 0.012], [0.175, y - 0.005]], ['z', 1, -0.08])),
    ], { y: 0.52, z: 0.06, w: 0.24, h: 0.2, d: 0.19, tuft: 1.3 });
    // bờm má nhọn
    for (const s of [-1, 1]) for (const [y, x, color] of [[0.5, 0.37, c], [0.43, 0.35, CREAM], [0.37, 0.28, c]])
      a.hull([[s * 0.19, y + 0.06, 0.08], [s * 0.19, y - 0.04, 0.08], [s * 0.17, y, 0], [s * x, y - 0.045, 0.05]], color);
    for (const s of [-1, 1]) {
      a.ear(s, [0.15, 0.665, 0.04], [0.225, 0.815, 0.02], 0.08, c, CREAM);
      a.hull([[s * 0.197, 0.758, 0.052], [s * 0.237, 0.758, 0.028], [s * 0.21, 0.76, 0.01], [s * 0.228, 0.822, 0.022]], black);
    }

    // mắt xếch, mí mày chúc xuống giữa
    const flat = (points, s) => new THREE.ShapeGeometry(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x * s, y))));
    for (const s of [-1, 1]) {
      const put = (points, color, lift) => a.stick(a.g, flat(points, s), paper(color), [h], s * 0.105, 0.55, lift);
      put([[-0.056, -0.004], [-0.024, 0.022], [0.06, 0.05], [0.042, -0.016], [0.006, -0.038], [-0.032, -0.03]], black, 0.008);
      put([[-0.044, -0.006], [-0.018, 0.014], [0.048, 0.036], [0.032, -0.01], [0.004, -0.028], [-0.026, -0.022]], amber, 0.011);
      put([[-0.008, 0.02], [0.012, 0.02], [0.016, -0.006], [0.002, -0.028], [-0.012, -0.006]], black, 0.014);
      put([[0.006, 0.01], [0.022, 0.014], [0.016, -0.002]], WHITE, 0.017);
      put([[-0.07, 0.008], [-0.066, 0.036], [0.072, 0.092], [0.068, 0.058]], black, 0.019);
    }

    // mõm bạnh, mũi đen, nanh
    const muzzle = a.hull(rings([[0.385, 0.08, 0.05, 0.23], [0.43, 0.135, 0.085, 0.22], [0.485, 0.09, 0.065, 0.215]], 10), CREAM);
    a.hull([[-0.045, 0.488, 0.295], [0.045, 0.488, 0.295], [0, 0.448, 0.31], [0, 0.475, 0.33]], black);
    for (const s of [-1, 1]) {
      a.line([muzzle], [[0, 0.452], [0, 0.428], [s * 0.04, 0.412], [s * 0.085, 0.42]], black, 0.007);
      for (const [x, y] of [[0.06, 0.45], [0.085, 0.435]]) a.line([muzzle], [[s * x, y], [s * (x + 0.008), y - 0.002]], black, 0.006);
      a.tube([[s * 0.1, 0.44, 0.27], [s * 0.32, 0.46, 0.2]], [0.0045, 0.002], WHITE, 4);
      a.tube([[s * 0.1, 0.415, 0.27], [s * 0.31, 0.4, 0.2]], [0.0045, 0.002], WHITE, 4);
    }
    const fang = (s, x, y, len, z) => a.hull([[s * (x - 0.017), y, z], [s * (x + 0.017), y, z], [s * x, y, z - 0.025], [s * x, y + len, z + 0.012]], WHITE);
    a.into(a.open, () => { for (const s of [-1, 1]) fang(s, 0.05, 0.415, -0.055, 0.3); });
    a.into(a.happy, () => { // gầm
      a.hull([[-0.08, 0.42, 0.285], [0.08, 0.42, 0.285], [-0.05, 0.325, 0.28], [0.05, 0.325, 0.28], [-0.05, 0.4, 0.22], [0.05, 0.4, 0.22]], '#8d1f2b');
      a.hull([[-0.038, 0.33, 0.29], [0.038, 0.33, 0.29], [0, 0.362, 0.292], [0, 0.34, 0.27]], PINK);
      for (const s of [-1, 1]) { fang(s, 0.052, 0.418, -0.062, 0.296); fang(s, 0.038, 0.33, 0.042, 0.295); }
      a.hull(rings([[0.29, 0.04, 0.03, 0.24], [0.325, 0.085, 0.055, 0.235]], 10), CREAM);
    });

    a.tube([[-0.02, 0.06, -0.22], [-0.24, 0.05, -0.22], [-0.37, 0.16, -0.13], [-0.34, 0.32, -0.11], [-0.38, 0.43, -0.09]], [0.045, 0.046, 0.04, 0.032], c, 6,
      [region(black, 'xy', [[-0.6, 0.36], [0, 0.36], [0, 0.6], [-0.6, 0.6]]), ...[0.13, 0.22, 0.29].map((y) => region(black, 'xy', [[-0.6, y], [-0.25, y], [-0.25, y + 0.028], [-0.6, y + 0.028]]))]);
  },
  '🐱'(a) { // Mão: mèo tam thể ôm cá
    const or = '#f7a23c', br = '#6a4a3e';
    a.sit(WHITE, { regions: [region(or, 'zy', [[-0.3, 0.1], [-0.1, 0.1], [-0.06, 0.3], [-0.3, 0.3]], ['x', -1, 0])] });
    const h = a.head(WHITE, [
      region(or, 'xy', [[-0.3, 0.52], [-0.14, 0.555], [-0.02, 0.75], [-0.3, 0.75]]),
      region(br, 'xy', [[0.3, 0.55], [0.13, 0.6], [0.035, 0.75], [0.3, 0.75]]),
    ], { tuft: 1.3 });
    a.ear(-1, [0.13, 0.66, 0.05], [0.2, 0.86, 0.04], 0.09, or, SOFT);
    a.ear(1, [0.13, 0.66, 0.05], [0.2, 0.86, 0.04], 0.09, br, SOFT);
    a.face([h], 0.525, 0.105);
    a.snoot([h], 0.455);
    for (const s of [-1, 1]) for (const [y, dy] of [[0.455, 0.02], [0.425, -0.012]]) a.tube([[s * 0.17, y, 0.21], [s * 0.3, y + dy, 0.17]], [0.0045, 0.002], '#8d7f76', 4);
    a.collar();
    const fish = '#6cc4e8';
    a.hull([[-0.09, 0.15, 0.21], [-0.03, 0.19, 0.22], [-0.03, 0.11, 0.22], [0.06, 0.15, 0.22], [-0.02, 0.15, 0.25], [-0.02, 0.15, 0.19]], fish);
    a.hull([[0.05, 0.15, 0.22], [0.115, 0.195, 0.215], [0.115, 0.105, 0.215], [0.09, 0.15, 0.23]], '#3a9bd0');
    a.hull(ball(-0.05, 0.165, 0.248, 0.009, 0.009, 0.006), INK);
    a.tube([[0, 0.05, -0.2], [-0.19, 0.05, -0.19], [-0.28, 0.16, -0.1], [-0.24, 0.3, -0.07], [-0.3, 0.37, -0.05]], [0.038, 0.038, 0.028], or, 6,
      [region(br, 'xy', [[-0.5, 0.29], [0, 0.29], [0, 0.5], [-0.5, 0.5]])]);
  },
  '🐲'(a) { // Thìn: rồng ngọc, gạc vàng, râu vàng, bờm lửa
    const c = '#27c2b4', fire = '#ff7d3c';
    a.sit(c, { chest: CREAM });
    for (const y of [0.11, 0.18]) a.tube([[-0.055, y, 0.098], [0, y - 0.008, 0.11], [0.055, y, 0.098]], [0.005, 0.005], '#e2c58e', 4);
    const h = a.head(c, [], { y: 0.53, w: 0.205, h: 0.18, d: 0.17 });
    const snout = a.hull(rings([[0.4, 0.085, 0.07, 0.21], [0.45, 0.125, 0.11, 0.21], [0.505, 0.085, 0.07, 0.21]], 10), c);
    for (const s of [-1, 1]) {
      a.tube([[s * 0.09, 0.68, 0.04], [s * 0.14, 0.8, 0.01], [s * 0.2, 0.9, -0.01]], [0.034, 0.024, 0.004], GOLD, 5);
      a.tube([[s * 0.13, 0.78, 0.015], [s * 0.22, 0.8, 0.03]], [0.022, 0.004], GOLD, 5);
      a.tube([[s * 0.09, 0.45, 0.3], [s * 0.2, 0.43, 0.28], [s * 0.29, 0.49, 0.22], [s * 0.27, 0.55, 0.2]], [0.014, 0.011, 0.003], GOLD, 5);
      a.ear(s, [0.19, 0.62, 0], [0.33, 0.69, -0.05], 0.05, c, fire);
      for (const [y, len] of [[0.52, 0.13], [0.42, 0.1]]) a.hull([[s * 0.19, y + 0.05, -0.01], [s * 0.19, y - 0.04, -0.01], [s * 0.15, y, -0.06], [s * (0.19 + len), y - 0.035, -0.07]], fire);
      a.line([snout], [[s * 0.04, 0.475], [s * 0.04, 0.462]], INK, 0.01);
    }
    a.face([h, snout], 0.565, 0.11);
    a.line([snout], [[-0.07, 0.43], [-0.02, 0.412], [0.02, 0.412], [0.07, 0.43]]);
    for (const [y, z] of [[0.72, -0.05], [0.63, -0.15], [0.3, -0.17], [0.18, -0.24]]) a.hull([[-0.025, y - 0.05, z + 0.05], [0.025, y - 0.05, z + 0.05], [0, y + 0.02, z + 0.05], [0, y + 0.04, z - 0.04]], fire);
    a.collar(0.34, 0.035, 0.12);
    a.tube([[0, 0.07, -0.2], [-0.2, 0.06, -0.2], [-0.31, 0.1, -0.08], [-0.31, 0.2, -0.04]], [0.065, 0.048, 0.022], c);
    for (const [x, y] of [[-0.39, 0.3], [-0.31, 0.35], [-0.24, 0.29]]) a.hull([[-0.35, 0.2, -0.04], [-0.27, 0.2, -0.04], [-0.31, 0.18, -0.08], [x, y, -0.03]], fire);
  },
  '🐍'(a) { // Tỵ: rắn xanh cuộn tròn
    const c = '#86cf45', belly = '#f1f2a0';
    const coil = Array.from({ length: 19 }, (_, i) => { const t = (i / 18) * Math.PI * 3.9, k = i / 18; return [-Math.sin(t + 2.2) * (0.235 - k * 0.11), 0.062 + k * 0.14, -Math.cos(t + 2.2) * (0.215 - k * 0.1) - 0.04]; });
    a.tube(coil, [0.03, 0.062, 0.07, 0.072, 0.07], c, 6);
    a.tube([coil.at(-1), [0, 0.3, -0.03], [0, 0.4, 0.04]], [0.07, 0.068, 0.072], c, 8, [region(belly, 'xy', [[-0.045, 0.17], [0.045, 0.17], [0.045, 0.45], [-0.045, 0.45]], ['z', 1, -0.02])]);
    const h = a.head(c, [region(belly, 'xy', [[-0.2, 0.3], [-0.17, 0.445], [0, 0.47], [0.17, 0.445], [0.2, 0.3]], ['z', 1, 0.03])], { y: 0.52, z: 0.06, w: 0.195, h: 0.155, d: 0.165 });
    a.face([h], 0.54, 0.095);
    for (const s of [-1, 1]) {
      a.line([h], [[0, 0.45], [s * 0.04, 0.445], [s * 0.075, 0.46]]);
      a.line([h], [[s * 0.022, 0.505], [s * 0.022, 0.495]], DARK, 0.006);
      a.tube([[0, 0.443, 0.21], [0.005, 0.415, 0.26], [s * 0.035, 0.39, 0.295]], [0.011, 0.01, 0.003], RED, 4);
    }
    a.collar(0.355, 0.035, 0.1);
  },
  '🐴'(a) { // Ngọ: ngựa nâu, bờm đen, mõm kem
    const c = '#b9682f', mane = '#3f241b';
    a.stand(c, INK, { leg: c, legPaint: [region(mane, 'xy', [[-0.3, -0.1], [0.3, -0.1], [0.3, 0.13], [-0.3, 0.13]])] });
    const h = a.head(c, [region(CREAM, 'xy', [[-0.02, 0.72], [0.02, 0.72], [0.055, 0.45], [-0.055, 0.45]], ['z', 1, 0.15])], { y: 0.53, z: 0.09, w: 0.18, h: 0.19, d: 0.165 });
    const muzzle = a.hull(rings([[0.36, 0.075, 0.065, 0.26], [0.415, 0.115, 0.105, 0.25], [0.485, 0.085, 0.085, 0.225]], 10), CREAM);
    for (const s of [-1, 1]) {
      a.ear(s, [0.1, 0.69, 0.08], [0.15, 0.86, 0.07], 0.06, c, SOFT);
      a.line([muzzle], [[s * 0.042, 0.43], [s * 0.042, 0.41]], DARK, 0.011);
    }
    a.face([h, muzzle], 0.565, 0.092);
    a.line([muzzle], [[-0.035, 0.385], [0, 0.377], [0.035, 0.385]]);
    a.hull([[-0.06, 0.72, 0.12], [0.06, 0.72, 0.12], [0, 0.76, 0.06], [-0.07, 0.65, 0.25]], mane);
    for (let i = 0; i < 5; i++) {
      const y = 0.74 - i * 0.095, z = 0.03 - Math.min(i, 2) * 0.07 - Math.max(i - 2, 0) * 0.01;
      a.hull([[-0.035, y, z + 0.04], [0.035, y, z + 0.04], [0, y - 0.11, z], [0, y + 0.04, z - 0.085]], mane);
    }
    a.collar(0.34, 0.085, 0.11);
    a.tube([[0, 0.31, -0.25], [-0.08, 0.28, -0.35], [-0.13, 0.13, -0.35]], [0.035, 0.065, 0.008], mane, 5);
  },
  '🐐'(a) { // Mùi: dê trắng, sừng cuộn
    const c = '#fbf5ea', horn = '#e3ab55';
    a.stand(c, '#8a5a36');
    const h = a.head(c, [], { y: 0.52, z: 0.09, w: 0.19, h: 0.185, d: 0.17 });
    const muzzle = a.hull(rings([[0.385, 0.06, 0.05, 0.22], [0.43, 0.095, 0.08, 0.215], [0.475, 0.07, 0.06, 0.21]], 10), CREAM);
    for (const s of [-1, 1]) {
      a.tube([[s * 0.085, 0.69, 0.08], [s * 0.13, 0.82, 0.04], [s * 0.21, 0.82, -0.02], [s * 0.27, 0.72, -0.01], [s * 0.25, 0.65, 0.05]], [0.045, 0.04, 0.03, 0.018, 0.005], horn, 6);
      a.hull([[s * 0.17, 0.58, 0.08], [s * 0.18, 0.51, 0.08], [s * 0.18, 0.55, 0.02], [s * 0.35, 0.46, 0.11]], c);
      a.hull([[s * 0.2, 0.56, 0.095], [s * 0.2, 0.52, 0.095], [s * 0.21, 0.54, 0.06], [s * 0.31, 0.48, 0.12]], SOFT);
    }
    a.face([h, muzzle], 0.545, 0.095);
    a.snoot([h, muzzle], 0.445);
    a.collar(0.34, 0.085, 0.105);
    a.hull([[-0.035, 0.39, 0.23], [0.035, 0.39, 0.23], [0, 0.39, 0.19], [0, 0.31, 0.27]], c);
    a.hull([[-0.04, 0.31, -0.25], [0.04, 0.31, -0.25], [0, 0.27, -0.23], [-0.03, 0.42, -0.33]], c);
  },
  '🐵'(a) { // Thân: khỉ nâu, mặt kem hình tim, đuôi xoắn
    const c = '#a7632f', skin = '#ffd9ab';
    a.sit(c, { paw: skin, chest: skin });
    const lobe = [[0.005, 0.44], [0.005, 0.6], [0.05, 0.645], [0.13, 0.63], [0.175, 0.55], [0.155, 0.44]];
    const h = a.head(c, [...both(skin, 'xy', lobe, ['z', 1, 0.07]), region(skin, 'xy', [[-0.17, 0.49], [0.17, 0.49], [0.14, 0.33], [-0.14, 0.33]], ['z', 1, 0.07])]);
    for (const s of [-1, 1]) {
      const disc = (r, z) => Array.from({ length: 7 }, (_, i) => { const t = (i / 7) * Math.PI * 2; return [s * 0.265 + Math.cos(t) * r, 0.53 + Math.sin(t) * r, z]; });
      a.hull([...disc(0.095, 0.01), ...disc(0.08, 0.06)], c);
      a.hull([...disc(0.06, 0.057), ...disc(0.045, 0.072)], skin);
    }
    a.hull([[-0.06, 0.71, 0.03], [0.06, 0.71, 0.03], [0, 0.71, -0.05], [0.05, 0.8, 0.07]], c);
    a.face([h], 0.54, 0.085);
    a.snoot([h], 0.465, DARK);
    a.collar();
    a.tube([[0, 0.06, -0.2], [-0.2, 0.08, -0.2], [-0.32, 0.18, -0.08], [-0.3, 0.3, -0.05], [-0.22, 0.28, -0.05], [-0.24, 0.21, -0.05]], [0.033, 0.028, 0.02], c, 6);
  },
  '🐔'(a) { // Dậu: gà trống, mào đỏ, đuôi nhiều màu
    const leg = '#ffab1f';
    a.hull(rings([[0.1, 0.085, 0.08, -0.02], [0.17, 0.165, 0.15, -0.03], [0.27, 0.165, 0.14, -0.02], [0.39, 0.09, 0.09, 0.02]], 10), WHITE);
    const h = a.head(WHITE, [], { y: 0.52, z: 0.05, w: 0.195, h: 0.19, d: 0.17 });
    for (const s of [-1, 1]) {
      a.tube([[s * 0.075, 0.13, -0.01], [s * 0.08, 0.015, -0.01]], [0.02, 0.018], leg, 5);
      for (const dx of [-0.055, 0, 0.055]) a.tube([[s * 0.08, 0.016, -0.01], [s * 0.08 + dx, 0.012, 0.085]], [0.018, 0.006], leg, 4);
      a.hull([[s * 0.145, 0.31, 0.07], [s * 0.15, 0.18, 0.02], [s * 0.2, 0.25, -0.02], [s * 0.19, 0.18, -0.19], [s * 0.12, 0.3, -0.13]], '#f6ead8');
    }
    for (const [z, tip, tz] of [[0.11, 0.8, 0.15], [0.03, 0.87, 0.04], [-0.06, 0.81, -0.11]]) a.hull([[-0.035, 0.66, z + 0.055], [0.035, 0.66, z + 0.055], [-0.035, 0.66, z - 0.055], [0.035, 0.66, z - 0.055], [0, tip - 0.02, z + 0.04], [0, tip, tz]], RED);
    a.face([h], 0.54, 0.095);
    a.hull([[-0.06, 0.485, 0.205], [0.06, 0.485, 0.205], [0, 0.525, 0.2], [0, 0.45, 0.2], [0, 0.465, 0.33]], leg);
    a.hull([[-0.035, 0.45, 0.205], [0.035, 0.45, 0.205], [0, 0.45, 0.17], [0, 0.36, 0.25]], RED);
    a.collar(0.355, 0.025, 0.11);
    const feather = (color, tip, bend) => a.tube([[0, 0.25, -0.14], bend, tip], [0.03, 0.055, 0.003], color, 4);
    feather('#1f6fd1', [-0.3, 0.48, -0.3], [-0.14, 0.45, -0.29]);
    feather('#16a5a0', [-0.14, 0.62, -0.33], [-0.05, 0.47, -0.31]);
    feather('#2b4ea8', [-0.38, 0.28, -0.24], [-0.2, 0.35, -0.29]);
    feather(RED, [0.05, 0.54, -0.34], [0.03, 0.41, -0.28]);
  },
  '🐶'(a) { // Tuất: cún vàng tai cụp, sống mũi trắng
    const c = '#eda348', ear = '#a95f27';
    a.sit(c, { paw: WHITE, chest: WHITE });
    const h = a.head(c, [
      region(WHITE, 'xy', [[-0.022, 0.73], [0.022, 0.73], [0.065, 0.49], [-0.065, 0.49]], ['z', 1, 0.05]),
      region(WHITE, 'xy', [[-0.17, 0.33], [-0.12, 0.46], [0, 0.5], [0.12, 0.46], [0.17, 0.33]], ['z', 1, 0.07]),
    ]);
    const muzzle = a.hull(rings([[0.39, 0.065, 0.05, 0.2], [0.43, 0.11, 0.085, 0.195], [0.48, 0.075, 0.06, 0.19]], 10), WHITE);
    for (const s of [-1, 1]) a.hull([[s * 0.11, 0.69, 0.1], [s * 0.14, 0.67, -0.03], [s * 0.24, 0.66, 0.06], [s * 0.32, 0.46, 0.11], [s * 0.26, 0.44, 0.02], [s * 0.215, 0.55, 0.13]], ear);
    a.face([h, muzzle], 0.545, 0.105);
    a.snoot([h, muzzle], 0.455, INK);
    a.collar();
    a.tube([[0, 0.09, -0.21], [-0.16, 0.12, -0.24], [-0.23, 0.26, -0.18]], [0.04, 0.035, 0.008], c, 6, [region(WHITE, 'xy', [[-0.5, 0.2], [0, 0.2], [0, 0.4], [-0.5, 0.4]])]);
  },
  '🐷'(a) { // Hợi: lợn hồng
    const c = '#ff9fb4', d = '#f2718f';
    a.sit(c, { paw: d });
    const h = a.head(c, [], { y: 0.52, w: 0.235, h: 0.195, d: 0.19 });
    const disc = (r, z) => Array.from({ length: 8 }, (_, i) => { const t = (i / 8) * Math.PI * 2 + 0.39; return [Math.cos(t) * r * 1.25, 0.455 + Math.sin(t) * r, z]; });
    a.hull([...disc(0.075, 0.2), ...disc(0.064, 0.285)], d);
    const nose = [[[V(-1, -0.5, 0.286), V(1, -0.5, 0.286), V(0, 2, 0.286)]]];
    for (const s of [-1, 1]) {
      a.line(nose[0], [[s * 0.032, 0.475], [s * 0.032, 0.438]], '#8c2f4c', 0.013);
      a.ear(s, [0.135, 0.66, 0.06], [0.245, 0.8, 0.1], 0.085, c, d);
    }
    a.face([h], 0.55, 0.115);
    a.collar();
    a.tube([[-0.05, 0.11, -0.22], [-0.2, 0.12, -0.24], [-0.27, 0.19, -0.2], [-0.22, 0.24, -0.19], [-0.19, 0.18, -0.19], [-0.25, 0.13, -0.18], [-0.32, 0.19, -0.16]], [0.02, 0.018, 0.01], d, 5);
  },
  '🏹'(a) { // Nhân Mã: chiến binh nhân mã, cung thủ tinh tú
    const c = '#9a603c', gold = '#f5bd4e', cream = '#ffe8c2';
    a.stand(c, '#593522', { leg: '#8a4e32' });
    const h = a.head('#9b603e', [], { y: 0.57, z: 0.09, w: 0.19, h: 0.18, d: 0.16 });
    a.face([h], 0.58, 0.09, 0.9); a.snoot([h], 0.49, cream);
    a.hull([[-0.16,0.36,0.0],[0.16,0.36,0.0],[0.13,0.58,0.0],[-0.13,0.58,0.0],[-0.1,0.68,-0.02],[0.1,0.68,-0.02]], cream);
    for (const s of [-1,1]) a.tube([[s*0.12,0.57,0.02],[s*0.22,0.48,0.12],[s*0.28,0.56,0.2]], [0.055,0.045,0.035], c, 6);
    a.tube([[0.23,0.4,0.12],[0.32,0.57,0.12],[0.28,0.77,0.12]], [0.012,0.012,0.012], gold, 5);
    a.tube([[0.25,0.58,0.12],[0.42,0.58,0.12]], [0.009,0.009], cream, 5);
    a.tube([[-0.08,0.72,-0.08],[-0.18,0.83,-0.1],[-0.05,0.87,-0.1],[0.08,0.8,-0.08]], [0.035,0.025,0.01], '#d58b42', 5);
    a.collar(0.34,0.08,0.12,false);
  },
  '🦄'(a) { // Kỳ Lân: ngựa pha lê với sừng và bờm tím
    MAKE['🐴'](a);
    a.tube([[0,0.69,0.18],[0,0.83,0.22],[0.015,0.98,0.24]], [0.065,0.04,0.002], '#f6d77b', 5);
    for (let i=0;i<5;i++) a.tube([[-0.18+i*0.08,0.76,-0.02],[-0.22+i*0.09,0.86,-0.08],[-0.12+i*0.07,0.91,-0.08]], [0.045,0.03,0.002], ['#b99aff','#d6c4ff','#8e78dc'][i%3], 5);
    for (let i=0;i<3;i++) a.hull([[0.18+i*0.035,0.24,-0.05],[0.29+i*0.035,0.32,-0.08],[0.22+i*0.035,0.4,-0.04],[0.14+i*0.035,0.32,-0.02]], '#c8b4ff');
  },
  '🔥'(a) { // Phượng Hoàng: chim lửa với cánh xếp tầng
    MAKE['🐔'](a);
    for (const s of [-1,1]) {
      for (let i=0;i<4;i++) a.hull([[s*0.12,0.48-i*0.045,-0.03],[s*(0.34+i*0.035),0.58-i*0.035,-0.04],[s*(0.43+i*0.025),0.78-i*0.035,-0.02],[s*0.22,0.68-i*0.03,0.02]], ['#ffcf55','#ff9a35','#f45b35','#d83c42'][i]);
      a.tube([[s*0.08,0.22,-0.16],[s*0.2,0.12,-0.25],[s*0.28,0.2,-0.3]], [0.025,0.018,0.002], '#f4a33a', 5);
    }
    a.tube([[0,0.68,-0.12],[0,0.86,-0.15],[0.08,0.96,-0.12]], [0.055,0.035,0.002], '#ffcc4d', 5);
    a.tube([[-0.12,0.08,-0.22],[0,0.02,-0.34],[0.14,0.08,-0.29],[0.24,0.18,-0.25]], [0.035,0.025,0.002], '#e94a35', 5);
  },
  '🧝'(a) { // Yêu Tinh: pháp sư rừng tai nhọn, áo choàng tím và trượng phép
    a.sit('#46305f', { paw:'#a98bd1', chest:'#d8c6f4' });
    const h = a.head('#e5b9a4', [], { y:0.58, z:0.08, w:0.205, h:0.19, d:0.17 });
    a.ear(-1,[-0.18,0.62,0.04],[-0.42,0.76,0.0],0.1,'#e5b9a4','#b875a8');
    a.ear(1,[0.18,0.62,0.04],[0.42,0.76,0.0],0.1,'#e5b9a4','#b875a8');
    a.face([h],0.59,0.1,0.95); a.snoot([h],0.49,'#c77b8d');
    a.hull([[-0.2,0.65,-0.02],[-0.13,0.82,-0.03],[0.04,0.88,-0.04],[0.2,0.72,-0.02],[0.13,0.67,0.02]], '#342347');
    a.tube([[0.28,0.04,-0.02],[0.31,0.35,-0.02],[0.29,0.68,-0.02]], [0.018,0.018,0.018], '#8b5b3e', 5);
    a.hull([[0.22,0.68,-0.02],[0.29,0.78,-0.02],[0.36,0.68,-0.02],[0.29,0.62,-0.02]], '#bd8cff');
    a.collar(0.34,0.08,0.12,false);
  },
  '🧜'(a) { // Tiên Cá: thân người nhỏ và đuôi cá uốn sóng
    const skin = '#f2c5b5', sea = '#28b8c5', light = '#8ce7e7';
    a.hull(rings([[0.12,0.13,0.12,-0.08],[0.25,0.15,0.14,-0.04],[0.38,0.1,0.1,0.02],[0.48,0.08,0.08,0.04]],10), sea);
    a.tube([[0,0.16,-0.12],[0.13,0.08,-0.2],[0.23,0.13,-0.28],[0.18,0.25,-0.3]], [0.095,0.075,0.05,0.018], sea, 7);
    a.hull([[0.16,0.25,-0.29],[0.32,0.31,-0.3],[0.42,0.22,-0.3],[0.27,0.18,-0.29]], light);
    a.hull([[-0.1,0.28,0.04],[0.1,0.28,0.04],[0.13,0.48,0.03],[-0.13,0.48,0.03]], skin);
    const h = a.head('#f2c5b5', [], { y:0.63, z:0.07, w:0.205, h:0.19, d:0.17 });
    a.face([h],0.63,0.1,0.95); a.snoot([h],0.53,'#d58a9a');
    for (let i=0;i<4;i++) a.tube([[-0.16+i*0.08,0.74,-0.05],[-0.22+i*0.08,0.85,-0.1],[-0.1+i*0.08,0.91,-0.1]], [0.04,0.03,0.002], ['#168cae','#25b8c5','#72dce0'][i%3],5);
    a.hull([[-0.12,0.43,0.12],[0,0.48,0.14],[0.12,0.43,0.12],[0,0.37,0.14]], '#e7c5f5');
  },
};

/** Gộp các mảnh cùng chất liệu thành một, cho máy yếu đỡ phải vẽ hàng chục lần mỗi con. */
function merge(group) {
  const byMaterial = new Map();
  for (const m of group.children.filter((c) => c.isMesh)) {
    m.updateMatrix();
    const geo = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrix);
    const bucket = byMaterial.get(m.material) ?? byMaterial.set(m.material, { position: [], normal: [] }).get(m.material);
    for (const name of ['position', 'normal']) for (const v of geo.attributes[name].array) bucket[name].push(v);
    group.remove(m);
  }
  for (const [material, data] of byMaterial) {
    const geo = new THREE.BufferGeometry();
    for (const name of ['position', 'normal']) geo.setAttribute(name, new THREE.Float32BufferAttribute(data[name], 3));
    const m = new THREE.Mesh(geo, material);
    m.castShadow = true;
    group.add(m);
  }
}

const built = new Map(); // bao lồi tốn công tính: mỗi con chỉ dựng một lần rồi nhân bản
export function buildAnimal(avatar) {
  const key = MAKE[avatar] ? avatar : '🐱';
  if (!built.has(key)) { const a = animal(); MAKE[key](a); a.g.children.forEach((c) => c.isGroup && merge(c)); merge(a.g); built.set(key, a.g); }
  const source = built.get(key);
  const g = source.clone(true);
  // hai nhóm mắt là hai con đầu tiên của nhóm gốc
  const [open, happy] = g.children;
  g.userData = { setHappy: (on) => { happy.visible = on; open.visible = !on; } };
  return g;
}

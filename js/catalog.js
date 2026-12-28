const matCache = {};
const mat = (c, rough = 0.85, metal = 0) => matCache[c + rough + metal] ??= new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal });
const shadeCache = {};
const shade = (c, f = 'linen') => shadeCache[c + f] ??= (() => {
  const m = fin(f, c).clone(); m.side = THREE.DoubleSide; m.emissive = new THREE.Color(c); m.emissiveMap = m.map; m.emissiveIntensity = 0.12; return m;
})();
// Main and second material of an item: its own choice, or the usual one for that kind of furniture.
const A = i => fin(i.f ?? CATALOG[i.t].f, i.c), B = i => fin(i.f2 ?? CATALOG[i.t].f2, i.c2);

const add = (g, geo, m, x, y, z) => {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x / 100, y / 100, z / 100);
  o.castShadow = o.receiveShadow = true;
  g.add(o);
  return o;
};
const box = (g, x, y, z, w, h, d, m, round = 0) => {
  w = Math.max(w, 0.5); h = Math.max(h, 0.5); d = Math.max(d, 0.5);
  const r = Math.min(round, w / 2.1, h / 2.1, d / 2.1) / 100;
  const geo = r ? new THREE.RoundedBoxGeometry(w / 100, h / 100, d / 100, r > 0.03 ? 4 : 2, r) : new THREE.BoxGeometry(w / 100, h / 100, d / 100);
  return add(g, skin(geo), m, x, y + h / 2, z);
};
const cyl = (g, x, y, z, r1, r2, h, m, n = 28) => add(g, skin(new THREE.CylinderGeometry(r1 / 100, r2 / 100, h / 100, n), true), m, x, y + h / 2, z);
// Elliptical disc or drum, w by d
const disc = (g, x, y, z, w, d, h, m, taper = 1, n = 48) => add(g, skin(new THREE.CylinderGeometry(0.5, 0.5 * taper, h / 100, n).scale(w / 100, 1, d / 100), true), m, x, y + h / 2, z);
// Soft-edged round cushion or seat
const puck = (g, x, y, z, w, d, h, m, r = 4) => {
  r = Math.min(r, h / 2); const pts = [[0, 0]]; for (let k = 0; k <= 5; k++) { const a = k / 5 * Math.PI / 2; pts.push([1 - (r - Math.sin(a) * r) / (w / 2), r - Math.cos(a) * r]); }
  for (let k = 0; k <= 5; k++) { const a = k / 5 * Math.PI / 2; pts.push([1 - (r - Math.cos(a) * r) / (w / 2), h - r + Math.sin(a) * r]); } pts.push([0, h + 0.6]);
  const geo = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1] / 100)), 40).scale(w / 200, 1, d / 200);
  return add(g, skin(geo), m, x, y, z);
};
const leg = (g, x, z, h, m, t = 4, splay = [0, 0], y = 0) => { const o = cyl(g, x + splay[0] * h / 2, y, z + splay[1] * h / 2, t * 0.55, t * 0.36, h, m, 14); o.rotation.set(-splay[1], 0, splay[0]); return o; };
const legs = (g, w, d, h, m, t = 4, inset = 5, splay = 0) => { for (const a of [-1, 1]) for (const b of [-1, 1]) leg(g, a * (w / 2 - inset), b * (d / 2 - inset), h, m, t, [a * splay, b * splay]); };
const posts = (g, w, d, h, m, t = 4, inset = 5) => { for (const a of [-1, 1]) for (const b of [-1, 1]) box(g, a * (w / 2 - inset), 0, b * (d / 2 - inset), t, h, t, m, 0.6); };
const pillow = (g, x, y, z, s, m, tilt = -0.35, turn = 0) => {
  const n = 16, P = [], U = [], T = s * 0.21, at = (a, b, f) => { const u = a / n * 2 - 1, v = b / n * 2 - 1, k = ((1 - Math.abs(u) ** 2.3) * (1 - Math.abs(v) ** 2.3)) ** 0.62; return [u * s / 2 * (1 - 0.1 * (1 - v * v)), v * s / 2 * (1 - 0.1 * (1 - u * u)), f * T * k]; };
  for (const f of [1, -1]) for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) { const q = [[a, b], [a + 1, b], [a + 1, b + 1], [a, b + 1]], w = f > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]; for (const k of w) { const p = at(...q[k], f); P.push(p[0] / 100, p[1] / 100, p[2] / 100); U.push(p[1] / 100, p[0] / 100); } }
  let geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  // smooth shading from the shape itself
  const N = new Float32Array(P.length), acc = new Map(), p = geo.attributes.position, A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), key = k => p.getX(k).toFixed(4) + p.getY(k).toFixed(4) + p.getZ(k).toFixed(4);
  for (let k = 0; k < p.count; k += 3) { A.fromBufferAttribute(p, k); B.fromBufferAttribute(p, k + 1); C.fromBufferAttribute(p, k + 2); const nn = B.sub(A).cross(C.sub(A)).clone(); for (let j = 0; j < 3; j++) { const q = key(k + j); acc.has(q) ? acc.get(q).add(nn) : acc.set(q, nn.clone()); } }
  const front = n * n * 6; for (let k = 0; k < p.count; k++) { const q = acc.get(key(k)).clone().normalize(); if (q.lengthSq() < 0.5 || Math.abs(p.getZ(k)) < 1e-5) q.add(C.set(0, 0, k < front ? 0.6 : -0.6)).normalize(); q.toArray(N, k * 3); }
  geo.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  const o = add(g, geo, m, x, y + s * 0.47, z); o.rotation.set(tilt, turn, 0, 'YXZ'); return o;
};
// Upholstery cushion: rounded edges and a gently crowned top, so it looks filled rather than cut from a block
const cushion = (g, x, y, z, w, h, d, m, r = 5, crown = 2) => {
  r = Math.min(r, h / 2.05, w / 2.05, d / 2.05); const geo = new THREE.BoxGeometry(w, h, d, 14, 6, 10), p = geo.attributes.position, n = geo.attributes.normal, v = new THREE.Vector3(), q = new THREE.Vector3(), H = [w, h, d].map(k => k / 2 - r);
  for (let k = 0; k < p.count; k++) {
    v.fromBufferAttribute(p, k); q.set(...['x', 'y', 'z'].map((a, j) => Math.max(-H[j], Math.min(H[j], v[a])))); const e = v.clone().sub(q); if (e.lengthSq() < 1e-6) e.fromBufferAttribute(n, k); e.normalize(); q.addScaledVector(e, r);
    const a = 1 - (2 * v.x / w) ** 2, b = 1 - (2 * v.z / d) ** 2, c = 1 - (2 * v.y / h) ** 2; q.y += e.y * crown * a * b; q.z += e.z * crown * a * c;
    p.setXYZ(k, q.x / 100, q.y / 100, q.z / 100); n.setXYZ(k, e.x, e.y, e.z);
  }
  return add(g, skin(geo), m, x, y + h / 2, z);
};
// Piping along the front and top edges of a cushion
const piping = (g, x, y, z, w, d, m) => { for (const [a, b, c, e] of [[0, d / 2 - 1, w - 5, 0], [0, -d / 2 + 1, w - 5, 0], [w / 2 - 1, 0, d - 5, 1], [-w / 2 + 1, 0, d - 5, 1]]) { const o = cyl(g, x + a, 0, z + b, 0.45, 0.45, c, m, 6); o.position.y = y / 100; e ? o.rotation.x = Math.PI / 2 : o.rotation.z = Math.PI / 2; } };
const books = (g, x, y, z, n = 3) => { ['#8c5a3c', '#e8dfce', '#5f6b5a', '#33414c'].slice(0, n).forEach((c, k) => { box(g, x, y + k * 3, z, 25 - k * 2, 2.8, 18 - k, fin('paint', c), 0.3).rotation.y = k * 0.16; }); };
const bowl = (g, x, y, z, m) => add(g, skin(new THREE.LatheGeometry([[0, 0], [4, 0], [8, 2.5], [11, 6.5], [10.4, 6.6], [7.4, 3.2], [3.6, 1], [0, 0.9]].map(p => new THREE.Vector2(p[0] / 100, p[1] / 100)), 32), true), m, x, y, z);
const vessel = (g, x, y, z, h, m, w = h * 0.55) => add(g, skin(new THREE.LatheGeometry([[0, 0], [0.55, 0], [0.86, 0.14], [1, 0.36], [0.9, 0.6], [0.5, 0.8], [0.36, 0.9], [0.45, 1], [0.36, 0.99], [0.27, 0.88]].map(p => new THREE.Vector2(p[0] * w / 200, p[1] * h / 100)).reduce((all, p, k, src) => k ? all : [...new THREE.SplineCurve(src.slice(1)).getPoints(34).map(q => new THREE.Vector2(Math.max(0.0005, q.x), q.y))], []), 36), true), m, x, y, z);

// Join many copies of one small shape into a single mesh, with a slight colour change from copy to copy.
function scatter(g, geo, m, list) {
  geo = geo.index ? geo.toNonIndexed() : geo;
  const n = geo.attributes.position.count, P = new Float32Array(n * list.length * 3), N = new Float32Array(P.length), C = new Float32Array(P.length), U = new Float32Array(n * list.length * 2);
  const v = new THREE.Vector3(), nm = new THREE.Matrix3();
  list.forEach(({ m: M, k }, q) => {
    nm.getNormalMatrix(M);
    for (let i = 0; i < n; i++) {
      const o = (q * n + i) * 3;
      v.fromBufferAttribute(geo.attributes.position, i).applyMatrix4(M).toArray(P, o); v.fromBufferAttribute(geo.attributes.normal, i).applyMatrix3(nm).normalize().toArray(N, o);
      C[o] = k * (k > 1 ? 1.06 : 1); C[o + 1] = k; C[o + 2] = k * 0.92; U[(q * n + i) * 2] = geo.attributes.uv.getX(i); U[(q * n + i) * 2 + 1] = geo.attributes.uv.getY(i);
    }
  });
  const out = new THREE.BufferGeometry();
  for (const [a, b, s] of [['position', P, 3], ['normal', N, 3], ['color', C, 3], ['uv', U, 2]]) out.setAttribute(a, new THREE.BufferAttribute(b, s));
  return add(g, out, m, 0, 0, 0);
}
const leafMat = c => matCache['leaf' + c] ??= new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, side: THREE.DoubleSide, vertexColors: true });
// A leaf from its stem at the origin along +x, 1 long, folded along the rib and drooping at the tip
const leafShape = (wide, droop, seg = 6) => {
  const geo = new THREE.PlaneGeometry(1, 1, seg, 2), p = geo.attributes.position;
  for (let k = 0; k < p.count; k++) { const u = p.getX(k) + 0.5, s = p.getY(k) * 2, w = Math.sin(Math.PI * u ** 0.75) * wide; p.setXYZ(k, u, -droop * u * u + Math.abs(s) * w * 0.35, s * w); }
  geo.computeVertexNormals(); return geo;
};
const place = (x, y, z, yaw, lift, s, roll = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(roll, -yaw, lift, 'YZX')), new THREE.Vector3(s, s, s));
const potOf = (g, i, pr, ph) => { disc(g, 0, 0, 0, pr * 2, pr * 2, ph, B(i), 0.78, 32); disc(g, 0, ph - 2.5, 0, pr * 1.82, pr * 1.82, 2.7, mat('#3b2c20', 1)); };

// Joinery: every bar runs from one named point to another, so parts always meet. Points are [x, y, z] in cm.
const UP = new THREE.Vector3(0, 1, 0), pt3 = a => new THREE.Vector3(a[0] / 100, a[1] / 100, a[2] / 100);
const mix3 = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t), atY = (a, b, y) => mix3(a, b, (y - a[1]) / (b[1] - a[1]));
const rod = (g, a, b, ra, rb, m, n = 16) => {
  const p = pt3(a), q = pt3(b), o = add(g, skin(new THREE.CylinderGeometry(rb / 100, ra / 100, p.distanceTo(q), n), true), m, 0, 0, 0);
  o.position.copy(p).add(q).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(UP, q.sub(p).normalize()); return o;
};
const joint = (g, a, r, m) => add(g, skin(new THREE.SphereGeometry(r / 100, 16, 12)), m, ...a);
// A flat or bent slat through a row of points. up is the direction of its height; edges are eased.
const slat = (g, pts, up, thick, height, m, seg = 18) => {
  const c = pts.length > 2 ? new THREE.CatmullRomCurve3(pts.map(pt3)) : new THREE.LineCurve3(pt3(pts[0]), pt3(pts[1])), u = new THREE.Vector3(...up).normalize(), H = height / 200, T = thick / 200, e = Math.min(H, T) * 0.45, len = c.getLength();
  if (pts.length < 3) seg = 1;
  const prof = [[T - e, H], [T, H - e], [T, e - H], [T - e, -H], [e - T, -H], [-T, e - H], [-T, H - e], [e - T, H]], rows = [];
  for (let k = 0; k <= seg; k++) { const p = c.getPointAt(k / seg), t = c.getTangentAt(k / seg), n = new THREE.Vector3().crossVectors(t, u).normalize(), w = new THREE.Vector3().crossVectors(n, t).normalize(); rows.push({ p, at: prof.map(([a, b]) => p.clone().addScaledVector(n, a).addScaledVector(w, b)) }); }
  const P = [], N = [], U = [], v = new THREE.Vector3(), w = new THREE.Vector3(), tri = (a, b, d, out, uv) => { v.subVectors(b, a).cross(w.subVectors(d, a)).normalize(); const f = v.dot(out) < 0; if (f) v.negate(); for (const [q, z] of f ? [[a, uv[0]], [d, uv[2]], [b, uv[1]]] : [[a, uv[0]], [b, uv[1]], [d, uv[2]]]) { P.push(q.x, q.y, q.z); N.push(v.x, v.y, v.z); U.push(...z); } };
  for (let k = 0; k < seg; k++) for (let j = 0; j < 8; j++) { const a = rows[k].at[j], b = rows[k + 1].at[j], d = rows[k + 1].at[(j + 1) % 8], f = rows[k].at[(j + 1) % 8], out = a.clone().add(d).multiplyScalar(0.5).sub(rows[k].p.clone().add(rows[k + 1].p).multiplyScalar(0.5)), x0 = k / seg * len, x1 = (k + 1) / seg * len, y0 = j * 0.02, y1 = y0 + 0.02; tri(a, b, d, out, [[x0, y0], [x1, y0], [x1, y1]]); tri(a, d, f, out, [[x0, y0], [x1, y1], [x0, y1]]); }
  for (const [k, q] of [[0, 1], [seg, seg - 1]]) { const out = rows[k].p.clone().sub(rows[q].p); for (let j = 1; j < 7; j++) tri(rows[k].at[0], rows[k].at[j], rows[k].at[j + 1], out, [[0, 0], [0.02, 0], [0.02, 0.02]]); }
  const geo = new THREE.BufferGeometry(); for (const [k, d, z] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2]]) geo.setAttribute(k, new THREE.Float32BufferAttribute(d, z));
  return add(g, geo, m, 0, 0, 0);
};
const pipe = (g, pts, radius, m, seg = 40) => {
  const c = new THREE.CatmullRomCurve3(pts.map(pt3)), geo = new THREE.TubeGeometry(c, seg, radius / 100, 12), u = geo.attributes.uv, L = c.getLength(); for (let k = 0; k < u.count; k++) u.setXY(k, u.getX(k) * L, u.getY(k) * radius * 0.063);
  for (const p of [pts[0], pts[pts.length - 1]]) joint(g, p, radius, m);
  return add(g, geo, m, 0, 0, 0);
};
// An upholstered or woven shell curving round the back of a seat: round ends, sides lower than the back.
const shellTop = (o, a) => { const q = Math.abs(a) / o.a; return o.y1 - o.drop * q * q * (3 - 2 * q); };
const wrap = (g, o, m) => {
  const R1 = o.w / 200, R0 = R1 - o.th / 100, rm = (R0 + R1) / 2, t = o.th / 200, c = Math.PI / 2, s = new THREE.Shape(), bev = Math.min(o.bev ?? 3, o.th / 2.2) / 100, sh = bev;
  s.absarc(0, 0, R1 - sh, c - o.a, c + o.a, false); s.absarc(rm * Math.cos(c + o.a), rm * Math.sin(c + o.a), t - sh, c + o.a, c + o.a + Math.PI, false); s.absarc(0, 0, R0 + sh, c + o.a, c - o.a, true); s.absarc(rm * Math.cos(c - o.a), rm * Math.sin(c - o.a), t - sh, c - o.a + Math.PI, c - o.a + 2 * Math.PI, false);
  const h = (o.y1 - o.y0) / 100, geo = new THREE.ExtrudeGeometry(s, { depth: h - 2 * bev, steps: 6, bevelEnabled: true, bevelSize: bev, bevelThickness: bev, bevelSegments: 5, curveSegments: 40 }).rotateX(-Math.PI / 2).translate(0, bev, 0), p = geo.attributes.position;
  for (let k = 0; k < p.count; k++) { const a = Math.atan2(p.getX(k), -p.getZ(k)), y = p.getY(k); p.setY(k, y * (shellTop(o, Math.max(-o.a, Math.min(o.a, a))) - o.y0) / (o.y1 - o.y0)); }
  geo.scale(1, 1, o.d / o.w); geo.computeVertexNormals(); return add(g, skin(geo), m, 0, o.y0, 0);
};
const taperPost = (g, x, z, h, m, t) => { const geo = new THREE.CylinderGeometry(t * 0.0072, t * 0.0048, h / 100, 4, 1).rotateY(Math.PI / 4); const o = add(g, skin(geo.toNonIndexed()), m, x, h / 2, z); o.geometry.computeVertexNormals(); };
const top4 = (g, i, t = 4) => {
  if (i.fine) { // knife-edge top on tapered legs
    box(g, 0, i.h - 2.6, 0, i.w, 2.6, i.d, A(i), 0.9); box(g, 0, i.h - 9, 0, i.w - 26, 6.4, i.d - 22, B(i), 0.5); for (const a of [-1, 1]) for (const b of [-1, 1]) taperPost(g, a * (i.w / 2 - 9), b * (i.d / 2 - 8), i.h - 2.6, B(i), i.h > 60 ? 8 : 5.5); styled(g, i); return;
  }
  box(g, 0, i.h - t, 0, i.w, t, i.d, A(i), 0.8); if (i.h > 60) box(g, 0, i.h - t - 7, 0, i.w - 18, 7, i.d - 18, B(i)); posts(g, i.w, i.d, i.h - t, B(i), i.h > 60 ? 6 : 4, i.h > 60 ? 7 : 5); styled(g, i); };
// Styling on a table top: books, a vase and a bowl
const ball = (g, x, y, z, r, m) => add(g, new THREE.SphereGeometry(r / 100, 20, 14), m, x, y + r, z);
const candle = (g, x, y, z, h, holder) => { if (holder) { cyl(g, x, y, z, 1.4, 4, 2, holder, 20); cyl(g, x, y + 2, z, 1.1, 1.1, h * 0.45, holder, 12); y += 2 + h * 0.45; h *= 0.55; } cyl(g, x, y, z, holder ? 1 : 3.4, holder ? 1 : 3.4, h, mat('#efe6d2', 0.6), 18); cyl(g, x, y + h, z, 0.15, 0.15, 1, mat('#2b2420'), 5); };
const DECOR = {
  zen: ['Bowl and branch', (g, y, w, d, c) => { bowl(g, -w * 0.16, y, d * 0.06, fin('ceramic', c)); vessel(g, w * 0.2, y, -d * 0.08, 17, fin('ceramic', '#e4dac9'), 13); twigs(g, w * 0.2, y + 14, -d * 0.08, 30, '#7c8069'); }],
  cosy: ['Tray, candles and books', (g, y, w, d, c) => { const t = Math.min(34, d * 0.62); disc(g, -w * 0.15, y, 0, t, t, 1.8, fin('wood', '#8a6a48')); candle(g, -w * 0.15 - t * 0.2, y + 1.8, t * 0.1, 9); candle(g, -w * 0.15 + t * 0.1, y + 1.8, -t * 0.2, 13); vessel(g, -w * 0.15 + t * 0.16, y + 1.8, t * 0.2, 9, fin('ceramic', c), 8); if (w > 60) books(g, w * 0.24, y, d * 0.05, 2); }],
  clay: ['Jug and lemons', (g, y, w, d, c) => { const m = fin('ceramic', c), k = Math.min(1, w / 80); vessel(g, w * 0.22, y, -d * 0.1, 25 * k, m, 16 * k); bowl(g, -w * 0.12, y, d * 0.06, fin('ceramic', '#ece3d2')); for (const [a, b, e] of [[-4, 1, 3], [3, 1, 2], [0, 1, -4], [0, 5, 1]]) ball(g, -w * 0.12 + a, y + b + 0.6, d * 0.06 + e, 3.1, mat('#dcae33', 0.55)).scale.x = 1.25; }],
  sculpt: ['Books and sculpture', (g, y, w, d, c) => { box(g, -w * 0.12, y, 0, 30, 3, 22, fin('linen', '#d8cdbb'), 0.4); box(g, -w * 0.12, y + 3, 0, 27, 2.6, 20, fin('linen', '#5a4234'), 0.4).rotation.y = 0.12; const o = add(g, new THREE.TorusGeometry(0.052, 0.02, 16, 36), fin('stone', '#d9ccb6'), -w * 0.12, y + 12.6, 0); o.rotation.y = 0.5; bowl(g, w * 0.24, y, d * 0.1, fin('ceramic', c)); }],
  classic: ['Books, brass and roses', (g, y, w, d, c) => { const br = fin('metal', '#a98a52'); books(g, -w * 0.24, y, d * 0.06, 4); candle(g, w * 0.3, y, -d * 0.16, 26, br); candle(g, w * 0.3 + 9, y, -d * 0.04, 21, br); vessel(g, w * 0.04, y, -d * 0.05, 15, fin('ceramic', c), 13); const R = rand(6); for (let k = 0; k < 15; k++) { const a = k * 2.4, q = Math.sqrt(k / 15) * 9; ball(g, w * 0.04 + Math.cos(a) * q, y + 21 - q * 0.45 + R() * 2, -d * 0.05 + Math.sin(a) * q, 2.4 + R() * 0.9, fin('paint', ['#e8d3c4', '#c98f80', '#f1e8da'][k % 3])); } twigs(g, w * 0.04, y + 9, -d * 0.05, 13, '#5f6f4e'); }],
  kitchen: ['Board, fruit and oil', (g, y, w, d, c) => { box(g, -w * 0.18, y, 0, 40, 2.4, 26, fin('wood', '#9a7148'), 1.2).rotation.y = 0.18; bowl(g, w * 0.2, y, 0, fin('ceramic', c)); for (const [a, e, q] of [[-4, 2, '#b5562f'], [3, 3, '#c9973a'], [0, -4, '#8c9a4a'], [4, -2, '#b5562f']]) ball(g, w * 0.2 + a, y + 2, e, 3.4, mat(q, 0.5)); cyl(g, -w * 0.18 - 8, y + 2.4, -4, 2.8, 2.8, 15, mat('#4c5a34', 0.15), 18); cyl(g, -w * 0.18 - 8, y + 17.4, -4, 1, 1.8, 6, mat('#4c5a34', 0.15), 14); box(g, -w * 0.18 + 7, y + 2.4, 2, 17, 8, 9, fin('linen', '#b98652'), 3.8); }],
  bath: ['Towels and soap', (g, y, w, d, c) => { const t = fin('wool', c); for (const [a, b] of [[-5, 0], [5, 0], [0, 8]]) { const o = cyl(g, a, 0, 0, 4.8, 4.8, Math.min(28, d * 0.9), t, 18); o.position.y = (y + 4.8 + b) / 100; o.rotation.x = Math.PI / 2; } }]
};
const styled = (g, i, y = i.h) => {
  if (!i.dec) return;
  if (DECOR[i.ds]) return DECOR[i.ds][1](g, y, i.w, i.d, i.dec);
  const s = Math.min(1, i.w / 90), clay = fin('ceramic', i.dec);
  if (i.t === 'table' || i.t === 'pedestal') { vessel(g, 0, y, 0, 26, clay); twigs(g, 0, y + 20, 0, 34, '#7d8a5c'); for (const k of [-1, 1]) { cyl(g, k * 32, y, 0, 3, 4, 9, clay); cyl(g, k * 32, y + 9, 0, 1.1, 1.1, 18, mat('#efe6d2', 0.6)); } return; }
  books(g, -i.w * 0.2, y, i.d * 0.04, 3); vessel(g, i.w * 0.22, y, -i.d * 0.08, 20 * s + 4, clay);
  if (i.w > 85) bowl(g, i.w * 0.03, y, i.d * 0.2, clay);
};
const twigs = (g, x, y, z, h, c) => {
  const list = [], R = rand(3 + Math.round(h));
  for (let k = 0; k < 7; k++) {
    const a = k * 2.4, lean = 0.18 + R() * 0.3, o = cyl(g, x + Math.cos(a) * lean * h / 2, y, z + Math.sin(a) * lean * h / 2, 0.18, 0.35, h, mat('#6b5238'), 6); o.rotation.set(Math.sin(a) * lean, 0, -Math.cos(a) * lean);
    for (let j = 0; j < 9; j++) { const t = 0.35 + j / 14, X = Math.cos(a) * lean * h * t, Z = Math.sin(a) * lean * h * t; list.push({ m: place((x + X) / 100, (y + h * t) / 100, (z + Z) / 100, a + j * 2.4, 0.5, h * 0.0022, R()), k: 0.8 + R() * 0.45 }); }
  }
  scatter(g, leafShape(0.2, 0.15, 3), leafMat(c), list);
};
const cabinet = (g, i, cols, rows, base = 0, knob = 0) => {
  const a = A(i), b = B(i);
  box(g, 0, base, 0, i.w, i.h - base, i.d - 1.6, a, 0.6);
  if (base > 7) legs(g, i.w, i.d, base, b, 5, 7); else if (base) box(g, 0, 0, 0, i.w - 7, base, i.d - 8, b);
  const cw = i.w / cols, ch = (i.h - base) / rows;
  for (let q = 0; q < cols; q++) for (let k = 0; k < rows; k++) {
    const x = -i.w / 2 + cw * (q + 0.5), y = base + ch * k + 1.2;
    const F = i.fr;
    if (F === 'slat') { for (let q = 0, n = Math.floor((cw - 1.6) / 2.6); q < n; q++) box(g, x - cw / 2 + 0.8 + (q + 0.5) * (cw - 1.6) / n, y, i.d / 2 - 0.6, 1.7, ch - 2.4, 2, a); continue; }
    box(g, x, y, i.d / 2 - 0.6, cw - 1.2, ch - 2.4, 1.8, a, 0.4);
    if (F === 'shaker' || F === 'cane') { const e = Math.min(6, ch * 0.16, cw * 0.14); if (F === 'cane') box(g, x, y + e, i.d / 2 + 0.2, cw - 1.2 - e * 2, ch - 2.4 - e * 2, 0.8, fin('rattan', '#d3b382')); for (const s of [-1, 1]) { box(g, x + s * (cw / 2 - 0.6 - e / 2), y, i.d / 2 + 0.6, e, ch - 2.4, 1.4, a, 0.2); box(g, x, s > 0 ? y + ch - 2.4 - e : y, i.d / 2 + 0.6, cw - 1.2 - e * 2, e, 1.4, a, 0.2); } }
    if (knob) for (const s of cw > 70 ? [-1, 1] : [0]) { const o = cyl(g, x + s * cw * (rows > 1 ? 0.28 : 0.4), y + ch / 2 - 2, i.d / 2 + 2, 1.3, 1, 2.4, i.kn ? fin('metal', i.kn) : b, 14); o.rotation.x = Math.PI / 2; }
  }
};
// Sofa shapes: soft (as before), slim (thin arms on tall legs), low (timber platform), slip (loose cover to the floor), rolled (turned arms, buttoned back)
const SOFAS = { soft: ['Soft'], slim: ['Slim'], low: ['Low platform'], slip: ['Loose cover'], rolled: ['Rolled arm'] };
const couch = (g, i, w, x, arms = [1, 1]) => {
  if (i.t === 'armchair' && !i.v) return club(g, i);
  const v = SOFAS[i.v] ? i.v : 'soft', f = A(i), b = B(i), low = v === 'low', slip = v === 'slip', rolled = v === 'rolled', chester = rolled;
  const seat = Math.min(46, i.h * 0.53), arm = i.arm ?? { slim: 9, low: 12, slip: 15, rolled: 15 }[v] ?? 15, foot = { slim: 17, low: 14, slip: 2.5, rolled: 13 }[v] ?? 12, armH = { slim: i.h * 0.7, low: i.h * 0.74, slip: i.h * 0.72, rolled: i.h * 0.8 }[v] ?? i.h * 0.68;
  if (low) { box(g, x, 8, 0, w, 6, i.d, b, 0.8); legs(g, i.w, i.d, 8, b, 6, 12); } else if (slip) box(g, x, 0, 0, w - 8, 3, i.d - 8, mat('#2a2521', 1)); else legs(g, i.w, i.d, foot, b, chester ? 7 : 4.5, 7, v === 'slim' ? 0.1 : 0);
  const base = seat - 13 - foot;
  if (base > 2) box(g, x, foot, 0, w - (low ? 4 : 1), base, i.d - (low ? 4 : 2), f, slip ? 1.2 : 2.5);
  cushion(g, x, foot + 1, -i.d / 2 + 8, w - 1, (chester ? armH : i.h - 6) - foot - 1, 15, f, slip ? 5 : 4, 0.6);
  [[-1, arms[0]], [1, arms[1]]].forEach(([s, on]) => {
    if (!on) return; const X = x + s * (w / 2 - arm / 2);
    if (rolled) { box(g, X, foot, 1, arm - 3, armH - foot - 8, i.d - 3, f, 3); const o = cyl(g, X + s * 1.2, 0, 1, arm * 0.58, arm * 0.58, i.d - 3, f, 32); o.position.y = (armH - arm * 0.58) / 100; o.rotation.x = Math.PI / 2; const e = cyl(g, X + s * 1.2, 0, i.d / 2 - 0.4, 1.3, 1.3, 1.4, b, 14); e.position.y = o.position.y; e.rotation.x = Math.PI / 2; }
    else cushion(g, X, foot, 0.5, arm, armH - foot, i.d - 1, f, Math.min(arm / 2.1, slip ? 6 : 4), slip ? 1.2 : 0.4);
  });
  const inner = w - arm * (arms[0] + arms[1]), n = Math.max(1, Math.round(inner / (low ? 105 : 84))), x0 = x - w / 2 + arms[0] * arm;
  if (chester) { // buttoned inside back leaning into the roll, which runs round all three sides at one height
    const R = 8.7, y = armH - R, zb = -i.d / 2 + R + 0.5, xe = w / 2 - arm / 2 + 1.2;
    rod(g, [x - xe, y, zb], [x + xe, y, zb], R, R, f, 32); for (const s of [-1, 1]) joint(g, [x + s * xe, y, zb], R, f);
    const back = new THREE.Group(); back.position.set(x / 100, (seat - 1) / 100, (-i.d / 2 + 24) / 100); back.rotation.x = -0.16; g.add(back); const bh = armH - seat - 3;
    cushion(back, 0, 0, 0, inner + 2, bh, 14, f, 6, 1.5);
    const m = Math.round(inner / 18); for (const k of [0, 1]) for (let q = 0; q < m - k; q++) joint(back, [(q + 0.5 + k * 0.5 - m / 2) * inner / m, bh * (0.34 + k * 0.34), 7.6 + 1.2 * (1 - (2 * (q + 0.5 + k / 2) / m - 1) ** 2)], 1, f);
  }
  for (let k = 0; k < n; k++) {
    const cx = x0 + inner / n * (k + 0.5), cw = inner / n;
    cushion(g, cx, seat - 13, 10, cw - 0.8, 15, i.d - 20, f, slip ? 6 : 4.5, 2.2); if (slip || rolled) piping(g, cx, seat + 1.6, 10, cw - 3, i.d - 23, f);
    if (!chester) { const o = cushion(g, cx, seat, -i.d / 2 + 25, cw - 2, i.h - seat + (slip ? 2 : 0), 17, f, 7.5, 3.5); o.rotation.x = -0.15 - (slip ? (k % 2) * 0.03 : 0); }
  }
  const cu = i.cu ?? [], back = chester ? 40 : 41;
  cu.forEach((c, k) => {
    const left = k % 2 === 0, j = k >> 1, s = c[2] ?? 48 - j * 7, px = (left ? -1 : 1) * (inner / 2 - s * 0.48 - j * 24);
    pillow(g, x + (cu.length === 1 ? 0 : px), seat + 1, -i.d / 2 + back + j * 9, s, fin(c[1] ?? 'linen', c[0]), -0.32, (left ? 1 : -1) * (0.16 + j * 0.12));
  });
  if (i.th) throwOver(g, x + (w / 2 - arm / 2) * (i.thl ? -1 : 1), foot, 4, arm, armH - foot, fin('wool', i.th), rolled);
};
// Traditional armchair: high upholstered back, rolled arms, loose seat cushion, short turned legs
const club = (g, i) => {
  const f = A(i), b = B(i), W = i.w, D = i.d, H = i.h, aw = 13, ay = H * 0.62, R = 7.6, xa = W / 2 - 8.2, zf = D / 2 - 3;
  for (const s of [-1, 1]) for (const z of [-1, 1]) rod(g, [s * (W / 2 - 10), 13, z * (D / 2 - 11)], [s * (W / 2 - 9), 0, z * (D / 2 - 9)], 2.6, 1.6, b);
  box(g, 0, 12, 0, W - 12, 20, D - 8, f, 2);
  for (const s of [-1, 1]) { box(g, s * xa, 12, 0, aw, ay - R - 10, D - 7, f, 3); rod(g, [s * (xa + 0.8), ay - R, -D / 2 + 9], [s * (xa + 0.8), ay - R, zf], R, R, f, 32); joint(g, [s * (xa + 0.8), ay - R, -D / 2 + 9], R, f); const o = add(g, new THREE.TorusGeometry((R - 0.5) / 100, 0.005, 8, 32), f, s * (xa + 0.8), ay - R, zf); o.castShadow = false; }
  const back = new THREE.Group(); back.position.set(0, 0.14, (-D / 2 + 13) / 100); back.rotation.x = -0.13; g.add(back);
  cushion(back, 0, 0, 0, W - 11, H - 14, 15, f, 6.5, 0.6); cushion(back, 0, 30, 11, W - 31, H - 50, 11, f, 5, 2.4);
  cushion(g, 0, 31, 7, W - 30, 14, D - 28, f, 4.5, 2.2); piping(g, 0, 44, 7, W - 33, D - 31, f);
  (i.cu ?? []).forEach(c => pillow(g, 0, 45, -D / 2 + 37, 40, fin(c[1] ?? 'linen', c[0]), -0.3));
};
const throwOver = (g, x, y, z, w, h, m) => {
  const pts = [], out = w / 2 + 1.4, top = y + h + 1.2;
  for (let k = 0; k <= 8; k++) pts.push([-out - Math.sin(k) * 0.4, top - h * 0.62 * (1 - k / 8) - 4]);
  for (let k = 0; k <= 8; k++) { const a = Math.PI * (1 - k / 8); pts.push([Math.cos(a) * out, top - 4 + Math.sin(a) * 5]); }
  for (let k = 0; k <= 8; k++) pts.push([out + Math.sin(k) * 0.4, top - 4 - h * 0.45 * k / 8]);
  const geo = new THREE.PlaneGeometry(0.44, 1, 20, pts.length - 1), p = geo.attributes.position;
  for (let k = 0; k < p.count; k++) { const [a, b] = pts[Math.floor(k / 21)], q = p.getX(k), fold = Math.sin(q * 60) * 0.5; p.setXYZ(k, (a + Math.sign(a) * Math.abs(fold)) / 100, b / 100 + fold * 0.002, q); }
  geo.computeVertexNormals(); const u = geo.attributes.uv; for (let k = 0; k < u.count; k++) u.setXY(k, u.getX(k) * 0.44, u.getY(k) * h * 0.016);
  const two = m.clone(); two.side = THREE.DoubleSide; add(g, geo, two, x, 0, z);
};
const cord = (g, i, from) => cyl(g, 0, from, 0, 0.35, 0.35, Math.max(1, i.h - from), mat('#2b2927'), 8);
const rosette = (g, i) => cyl(g, 0, i.h - 2.5, 0, 5, 5, 2.5, B(i));

const CATALOG = {
  sofa: { n: 'Sofa', cat: 'Seating', w: 220, d: 92, h: 84, c: '#d8ccb8', c2: '#6b3f28', f: 'linen', f2: 'wood', v: SOFAS, make: (g, i) => couch(g, i, i.w, 0) },
  lsofa: {
    n: 'Corner sofa', cat: 'Seating', w: 290, d: 170, h: 84, c: '#d8ccb8', c2: '#6b3f28', f: 'linen', f2: 'wood', flip: true, v: SOFAS,
    make: (g, i) => {
      const s = i.m ? -1 : 1, depth = Math.min(95, i.d), main = new THREE.Group(), f = A(i), cw = Math.min(100, i.w / 2);
      couch(main, { ...i, d: depth }, i.w, 0);
      main.position.z = -(i.d - depth) / 200;
      g.add(main);
      const x = s * (i.w / 2 - cw / 2), len = i.d - depth + 12;
      const slip = i.v === 'slip', seat = Math.min(46, i.h * 0.53), y0 = slip ? 2.5 : 12;
      box(g, x, y0, i.d / 2 - len / 2, cw - 1, seat - 13 - y0, len, f, slip ? 1.2 : 2.5);
      cushion(g, x, seat - 13, i.d / 2 - len / 2, cw, 15, len, f, slip ? 6 : 4.5, 2); if (slip) piping(g, x, seat + 1.6, i.d / 2 - len / 2, cw - 3, len - 3, f);
      else if (i.v === 'low') { box(g, x, 8, i.d / 2 - len / 2, cw, 6, len, B(i), 0.8); for (const q of [-1, 1]) leg(g, x + q * (cw / 2 - 12), i.d / 2 - 12, 8, B(i), 6); }
      else for (const q of [-1, 1]) leg(g, x + q * (cw / 2 - 8), i.d / 2 - 9, 12, B(i), 4.5);
    }
  },
  curved: {
    n: 'Curved sofa', cat: 'Seating', w: 260, d: 125, h: 74, c: '#e9e2d6', c2: '#3a2a22', f: 'boucle', f2: 'wood',
    make: (g, i) => {
      const deep = Math.min(82, i.d * 0.72), sag = Math.max(12, i.d - deep), w2 = i.w / 2 - 4, R = (w2 * w2 + sag * sag) / (2 * sag), al = Math.asin(Math.min(1, w2 / R)), zc = -i.d / 2 + R + 3, f = A(i);
      const ring = (r0, r1, y, h, bev, a = al) => {
        const s = new THREE.Shape(); s.absarc(0, -zc / 100, (r1 - bev) / 100, Math.PI / 2 - a, Math.PI / 2 + a, false); s.absarc(0, -zc / 100, (r0 + bev) / 100, Math.PI / 2 + a, Math.PI / 2 - a, true); s.closePath();
        const geo = new THREE.ExtrudeGeometry(s, { depth: (h - bev * 2) / 100, bevelEnabled: true, bevelSize: bev / 100, bevelThickness: bev / 100, bevelSegments: 5, curveSegments: 36 }).rotateX(-Math.PI / 2);
        add(g, skin(geo), f, 0, y + bev, 0);
      };
      ring(R - deep + 7, R - 7, 0, 8, 1, al * 0.93); ring(R - deep, R, 6, 24, 5); ring(R - deep + 1, R - 15, 28, 16, 7); ring(R - 24, R, 20, i.h - 20, 10);
      (i.cu ?? []).forEach((c, k) => { const a = (k % 2 ? 1 : -1) * (al * 0.72 - (k >> 1) * 0.2), r = R - 38; pillow(g, Math.sin(a) * r, 44, zc - Math.cos(a) * r, 46 - (k >> 1) * 6, fin(c[1] ?? 'linen', c[0]), -0.35, -a); });
    }
  },
  armchair: { n: 'Armchair', cat: 'Seating', w: 85, d: 85, h: 88, c: '#e3d2b0', c2: '#4a3226', f: 'linen', f2: 'wood', make: (g, i) => couch(g, i, i.w, 0) },
  lounge: {
    n: 'Wood lounge chair', cat: 'Seating', w: 74, d: 80, h: 78, c: '#c9b79c', c2: '#8a5a34', f: 'linen', f2: 'wood',
    make: (g, i) => {
      const m = B(i), x = i.w / 2 - 3.5, F = i.d / 2, H = i.h, side = [];
      for (const s of [-1, 1]) {
        const ff = [s * x, 0, F - 7], ft = [s * x, 54, F - 10], rf = [s * x, 0, -F + 6], rt = [s * x, 51, -F + 13]; rod(g, ff, ft, 1.5, 2, m); rod(g, rf, rt, 1.5, 2, m);
        slat(g, [[s * x, 55, F - 4], [s * x, 54.5, 0], [s * x, 51.8, -F + 7]], [0, 1, 0], 6.5, 2.6, m); slat(g, [atY(ff, ft, 32), atY(rf, rt, 25)], [0, 1, 0], 2.6, 6, m); side.push([atY(ff, ft, 32), atY(rf, rt, 25)]);
      }
      const on = t => side.map(([a, b]) => mix3(a, b, t)), [fl, fr] = on(0), [bl, br] = on(0.78); slat(g, [fl, fr], [0, 1, 0], 2.6, 6, m); slat(g, [bl, br], [0, 1, 0], 2.6, 5, m); slat(g, on(1), [0, 1, 0], 2.6, 5, m);
      const lean = 13, top = [0, H - 3, bl[2] - lean], X = i.w / 2 - 11, up = [0, H, -lean * H / (H - bl[1])];
      for (const q of [-1, -0.6, -0.2, 0.2, 0.6, 1]) rod(g, [q * X, bl[1], bl[2]], [q * X, top[1], top[2]], Math.abs(q) === 1 ? 1.7 : 0.9, Math.abs(q) === 1 ? 1.5 : 0.9, m);
      slat(g, [[-X - 3, top[1], top[2]], [X + 3, top[1], top[2]]], up, 2.8, 6, m);
      const seat = new THREE.Group(); seat.position.set(0, 0.325, 0.02); seat.rotation.x = -0.09; g.add(seat); cushion(seat, 0, 0, 4, i.w - 14, 13, i.d - 25, A(i), 4.5, 2);
      const back = new THREE.Group(); back.position.set(0, 0.42, (bl[2] + 6) / 100); back.rotation.x = -Math.atan2(lean, H - 3 - bl[1]); g.add(back); cushion(back, 0, 0, 0, i.w - 15, H - 40, 12, A(i), 5, 2);
      (i.cu ?? []).forEach(c => pillow(g, 0, 46, bl[2] + 17, 38, fin(c[1] ?? 'linen', c[0]), -0.35));
    }
  },
  tub: {
    n: 'Tub chair', cat: 'Seating', w: 80, d: 78, h: 74, c: '#e9e2d6', c2: '#3a2a22', f: 'boucle', f2: 'wood',
    make: (g, i) => {
      const f = A(i), w = i.w, d = i.d; disc(g, 0, 0, 0, w * 0.62, d * 0.62, 7, B(i)); puck(g, 0, 7, 0, w - 8, d - 8, 24, f, 5);
      wrap(g, { w, d, th: 12, a: 2.1, y0: 8, y1: i.h, drop: 15, bev: 5 }, f); puck(g, 0, 30, 3, w - 23, d - 20, 15, f, 6.5);
      (i.cu ?? []).forEach(c => pillow(g, 0, 44, -d / 2 + 22, 38, fin(c[1] ?? 'linen', c[0]), -0.3));
    }
  },
  wicker: {
    n: 'Rattan armchair', cat: 'Seating', w: 74, d: 74, h: 80, c: '#b88a55', c2: '#efe7d8', f: 'rattan', f2: 'linen',
    make: (g, i) => {
      const o = { w: i.w, d: i.d, th: 2.6, a: 1.95, y0: 25, y1: i.h, drop: 22, bev: 1 }, pole = fin('wood', '#9c7040'), k = i.d / i.w, R = i.w / 2 - 1.3, on = (a, y) => [Math.sin(a) * R, y, -Math.cos(a) * R * k];
      disc(g, 0, 23, 0, i.w - 3, i.d - 3, 8, A(i), 0.96); wrap(g, o, A(i)); puck(g, 0, 30.5, 1, i.w - 9, i.d - 9, 13, B(i), 5.5);
      const rim = [on(-o.a, 28)]; for (let q = 0; q <= 18; q++) { const a = -o.a + q / 9 * o.a; rim.push(on(a, shellTop(o, a) - 0.4)); } rim.push(on(o.a, 28)); pipe(g, rim, 1.9, pole, 80);
      for (const a of [0.75, 2.4, 3.88, 5.53]) rod(g, [Math.sin(a) * R * 0.86, 0, Math.cos(a) * R * k * 0.86], [Math.sin(a) * R * 0.7, 25, Math.cos(a) * R * k * 0.7], 1.4, 2, pole);
      (i.cu ?? []).forEach(c => pillow(g, 0, 43, -i.d / 2 + 16, 38, fin(c[1] ?? 'linen', c[0]), -0.28));
    }
  },
  ottoman: { n: 'Ottoman', cat: 'Seating', w: 78, d: 90, h: 42, c: '#d5cfc3', c2: '#8a8378', f: 'linen', f2: 'linen', make: (g, i) => { box(g, 0, 0, 0, i.w - 8, 3, i.d - 8, mat('#2a2521', 1)); box(g, 0, 2, 0, i.w - 1, i.h - 14, i.d - 1, A(i), 2.5); cushion(g, 0, i.h - 16, 0, i.w, 15, i.d, A(i), 5, 1.4); piping(g, 0, i.h - 2.6, 0, i.w - 4, i.d - 4, A(i)); } },
  pouf: { n: 'Round pouf', cat: 'Seating', w: 60, d: 60, h: 40, c: '#e6ddce', c2: '#e6ddce', f: 'boucle', f2: 'boucle', make: (g, i) => puck(g, 0, 0, 0, i.w, i.d, i.h, A(i), 9) },
  daybed: {
    n: 'Daybed', cat: 'Seating', w: 190, d: 82, h: 58, c: '#ddd2c0', c2: '#8d6d4b', f: 'linen', f2: 'wood',
    make: (g, i) => {
      const w = B(i); box(g, 0, 18, 0, i.w, 6, i.d, w, 0.8); legs(g, i.w, i.d, 18, w, 6, 10); cushion(g, 0, 24, 0, i.w - 4, 15, i.d - 4, A(i), 4, 1); piping(g, 0, 38.2, 0, i.w - 8, i.d - 8, A(i));
      for (let k = 0; k < 9; k++) box(g, (k - 4) * (i.w - 20) / 9, 24, -i.d / 2 + 2, 2, i.h - 28, 1.6, w, 0.4); box(g, 0, i.h - 5, -i.d / 2 + 2, i.w - 8, 5, 3, w, 1.2);
      for (const [k, c] of (i.cu ?? []).entries()) pillow(g, (k % 2 ? 1 : -1) * (i.w / 2 - 30 - (k >> 1) * 26), 38, -i.d / 2 + 16 + (k >> 1) * 8, 46 - (k >> 1) * 7, fin(c[1] ?? 'linen', c[0]), -0.3, k % 2 ? -0.15 : 0.15);
    }
  },
  bench: { n: 'Bench', cat: 'Seating', w: 120, d: 38, h: 45, c: '#b98a5c', c2: '#b98a5c', f: 'wood', f2: 'wood', make: (g, i) => { for (let k = 0; k < 5; k++) box(g, 0, i.h - 4, (k - 2) * i.d / 5, i.w, 4, i.d / 5 - 1.2, A(i), 0.6); for (const s of [-1, 1]) { box(g, s * (i.w / 2 - 12), i.h - 8, 0, 4, 4, i.d - 4, B(i)); for (const q of [-1, 1]) leg(g, s * (i.w / 2 - 12), q * (i.d / 2 - 6), i.h - 8, B(i), 4.5, [s * 0.08, 0]); } if (i.pad) { cushion(g, 0, i.h, 0, i.w - 2, 7, i.d - 1, fin('linen', i.pad), 3, 0.8); piping(g, 0, i.h + 6.4, 0, i.w - 5, i.d - 4, fin('linen', i.pad)); } (i.cu ?? []).forEach((c, k) => pillow(g, (k - (i.cu.length - 1) / 2) * i.w * 0.36, i.h + 7, -i.d * 0.2, 42, fin(c[1] ?? 'linen', c[0]), -0.25, 0.15 - k * 0.2)); styled(g, i); } },
  chair: {
    n: 'Dining chair', cat: 'Seating', w: 45, d: 52, h: 90, c: '#cfc3ae', c2: '#8a7a64', f: 'linen', f2: 'wood', v: { straight: ['Straight back'], curve: ['Curved back'] },
    make: (g, i) => {
      const f = A(i), m = B(i), W = i.w, D = i.d;
      if (i.v !== 'curve') {
        for (const s of [-1, 1]) { rod(g, [s * (W / 2 - 3.5), 0, D / 2 - 4], [s * (W / 2 - 4), 42, D / 2 - 5], 1.5, 2.3, m); rod(g, [s * (W / 2 - 3.5), 0, -D / 2 + 1], [s * (W / 2 - 4), 42, -D / 2 + 5], 1.5, 2.3, m); }
        cushion(g, 0, 39, 1.5, W, 10, D - 5, f, 3, 1.2); const back = new THREE.Group(); back.position.set(0, 0.39, (-D / 2 + 6) / 100); back.rotation.x = -0.1; g.add(back); cushion(back, 0, 0, 0, W - 0.5, i.h - 39, 7, f, 3, 0.7); return;
      }
      for (const a of [0.72, 2.42, 3.86, 5.56]) rod(g, [Math.sin(a) * W * 0.43, 0, Math.cos(a) * D * 0.43], [Math.sin(a) * W * 0.3, 41, Math.cos(a) * D * 0.3], 1.4, 2.3, m);
      puck(g, 0, 38, 0, W - 3, D - 3, 11, f, 5); wrap(g, { w: W, d: D, th: 6, a: 1.3, y0: 43, y1: i.h, drop: 7, bev: 2.8 }, f);
    }
  },
  woodchair: {
    n: 'Woven-seat chair', cat: 'Seating', w: 52, d: 50, h: 77, c: '#d2bd94', c2: '#b98a5c', f: 'jute', f2: 'wood', v: { ring: ['Round arm rail'], spindle: ['Spindle back'], ladder: ['Ladder back'], cross: ['Cross back'] },
    make: (g, i) => {
      const m = B(i), v = i.v ?? 'ring', W = i.w, F = i.d / 2, H = i.h, S = 45, two = f => [-1, 1].map(f);
      if (v === 'ring') { // one bent rail carried by all four legs
        const X = W / 2 - 2.5, zf = F - 11, on = t => [Math.cos(t) * X, 66 + (H - 68) * Math.sin(t), zf - Math.sin(t) * (zf + F - 2.5)], arc = Array.from({ length: 17 }, (_, k) => on(Math.PI * k / 16));
        pipe(g, arc, 1.6, m, 60);
        const front = two(s => [[s * (W / 2 - 4), 0, F - 4], on(s > 0 ? 0 : Math.PI)]), rear = two(s => [[s * (W / 2 - 9), 0, -F + 4], on(s > 0 ? 0.95 : Math.PI - 0.95)]);
        for (const [a, b] of [...front, ...rear]) rod(g, a, b, 1.5, 1.6, m);
        const at = (l, y) => atY(l[0], l[1], y), c = [at(front[0], S - 3), at(front[1], S - 3), at(rear[1], S - 3), at(rear[0], S - 3)]; c.forEach((p, k) => rod(g, p, c[(k + 1) % 4], 1.5, 1.5, m));
        const zr = c[2][2], zc = (c[0][2] + zr) / 2; cushion(g, 0, S - 4.6, zc, c[1][0] * 2 - 1, 5.4, c[0][2] - zr, A(i), 2.2, 0.3);
        for (const t of [1.38, Math.PI / 2, Math.PI - 1.38]) { const p = on(t); rod(g, [p[0] * 0.8, S - 3, zr], p, 0.8, 0.8, m); }
        for (const l of [0, 1]) rod(g, at(front[l], 22), at(rear[l], 22), 0.9, 0.9, m); rod(g, mix3(at(front[0], 22), at(rear[0], 22), 0.5), mix3(at(front[1], 22), at(rear[1], 22), 0.5), 0.9, 0.9, m); return;
      }
      if (v === 'spindle') { // solid seat, legs and spindles all driven into it
        const X = W / 2 - 3, top = u => [u * X, H - 3.5, -F + 1 + 5 * u * u], foot = u => [u * (X - 5), S - 2, -F + 6 + 3 * u * u];
        cushion(g, 0, S - 4.6, 1, W - 3, 4.8, i.d - 4, m, 2.3, -0.4); if (i.pad) puck(g, 0, S - 0.2, 2, W - 10, i.d - 11, 3.4, fin('linen', i.pad), 1.6);
        const L = [-1, 1].flatMap(s => [-1, 1].map(q => [[s * (W / 2 - 2.5), 0, q * (F - 2.5)], [s * (W / 2 - 9.5), S - 3, q * (F - 8.5)]])); for (const [a, b] of L) rod(g, a, b, 1.3, 1.9, m);
        const at = (k, y) => atY(L[k][0], L[k][1], y); rod(g, at(0, 20), at(1, 20), 0.9, 0.9, m); rod(g, at(2, 20), at(3, 20), 0.9, 0.9, m); rod(g, mix3(at(0, 20), at(1, 20), 0.5), mix3(at(2, 20), at(3, 20), 0.5), 0.9, 0.9, m);
        slat(g, [-1, -0.5, 0, 0.5, 1].map(top), [0, 1, -0.12], 2.2, 6.5, m); for (const u of [-0.9, -0.54, -0.18, 0.18, 0.54, 0.9]) rod(g, foot(u), top(u), Math.abs(u) > 0.8 ? 1.4 : 0.8, Math.abs(u) > 0.8 ? 1.2 : 0.7, m); return;
      }
      // ladder and cross back: the rear legs run on up to carry the back
      const zb = -F + 8, xb = W / 2 - 4, rear = two(s => [[s * xb, 0, zb - 3], [s * xb, S - 2, zb], [s * (xb - 0.5), H, zb - 9]]), front = two(s => [[s * (W / 2 - 3.5), 0, F - 4], [s * (W / 2 - 3.5), S + 0.6, F - 4]]);
      for (const [a, b, c] of rear) { rod(g, a, b, 1.5, 1.9, m); joint(g, b, 1.9, m); rod(g, b, c, 1.9, 1.4, m); joint(g, c, 1.4, m); } for (const [a, b] of front) { rod(g, a, b, 1.4, 1.9, m); joint(g, b, 1.9, m); }
      const lo = (l, y) => atY(l[0], l[1], y), hi = (l, y) => atY(l[1], l[2], y), ring = [lo(front[0], S - 4), lo(front[1], S - 4), lo(rear[1], S - 4), lo(rear[0], S - 4)]; ring.forEach((p, k) => rod(g, p, ring[(k + 1) % 4], 1.5, 1.5, m));
      cushion(g, 0, S - 5.4, (F - 4 + zb) / 2, W - 5, 6, F - 4 - zb + 1, A(i), 2.4, 0.3);
      for (const y of [16, 27]) rod(g, lo(front[0], y), lo(front[1], y), 0.95, 0.95, m); for (const l of [0, 1]) for (const y of [19, 30]) rod(g, lo(front[l], y), lo(rear[l], y), 0.95, 0.95, m); rod(g, lo(rear[0], 22), lo(rear[1], 22), 0.95, 0.95, m);
      const bent = (y, h, bow) => { const a = hi(rear[0], y), b = hi(rear[1], y); slat(g, [a, [a[0] / 2, y, a[2] - bow * 0.75], [0, y, a[2] - bow], [b[0] / 2, y, b[2] - bow * 0.75], b], [0, 1, -0.2], 1.7, h, m); };
      bent(H - 4, 7, 3.5);
      if (v === 'ladder') { bent(H - 17, 5.5, 3.5); bent(H - 29, 5.5, 3.5); }
      else { bent(S + 9, 3.2, 2.5); const a = y => hi(rear[0], y), b = y => hi(rear[1], y); for (const [p, q] of [[a(S + 9), b(H - 6)], [b(S + 9), a(H - 6)]]) { const c = mix3(p, q, 0.5); slat(g, [p, mix3(p, [c[0], c[1], c[2] - 3], 0.55), [c[0], c[1], c[2] - 3], mix3([c[0], c[1], c[2] - 3], q, 0.45), q], [0, 0.3, -1], 2.4, 1.3, m); } }
    }
  },
  stool: {
    n: 'Bar stool', cat: 'Seating', w: 40, d: 40, h: 68, c: '#d8ccb8', c2: '#3a3532', f: 'linen', f2: 'wood',
    make: (g, i) => {
      const m = B(i), L = [0, 1, 2, 3].map(k => { const a = Math.PI / 4 + k * Math.PI / 2, p = (r, y) => [Math.cos(a) * i.w * r, y, Math.sin(a) * i.d * r]; return [p(0.47, 0), p(0.3, i.h - 5)]; });
      for (const [a, b] of L) rod(g, a, b, 1.4, 1.9, m); L.forEach((l, k) => { const n = L[(k + 1) % 4], y = k % 2 ? 24 : 30; rod(g, atY(...l, y), atY(...n, y), 1, 1, m); });
      disc(g, 0, i.h - 7, 0, i.w * 0.9, i.d * 0.9, 2.4, m); puck(g, 0, i.h - 5, 0, i.w, i.d, 6, A(i), 2.8);
    }
  },
  table: { n: 'Dining table', cat: 'Tables', w: 200, d: 95, h: 75, c: '#b98a5c', c2: '#b98a5c', f: 'wood', f2: 'wood', make: (g, i) => top4(g, i) },
  pedestal: { n: 'Oval table', cat: 'Tables', w: 230, d: 110, h: 75, c: '#8a5230', c2: '#8a5230', f: 'wood', f2: 'wood', make: (g, i) => { disc(g, 0, i.h - 3.5, 0, i.w, i.d, 3.5, A(i), 0.97, 64); for (const s of i.w > 150 ? [-1, 1] : [0]) disc(g, s * i.w * 0.21, 0, 0, i.d * 0.42, i.d * 0.42, i.h - 3.5, B(i), 1.15); styled(g, i); } },
  round: { n: 'Round table', cat: 'Tables', w: 90, d: 90, h: 45, c: '#8a5230', c2: '#6b3f28', f: 'wood', f2: 'wood', make: (g, i) => { disc(g, 0, i.h - 3, 0, i.w, i.d, 3, A(i), 0.97); for (let k = 0; k < (i.w > 60 ? 4 : 3); k++) { const a = Math.PI / 4 + k * 2 * Math.PI / (i.w > 60 ? 4 : 3); rod(g, [Math.cos(a) * i.w * 0.45, 0, Math.sin(a) * i.d * 0.45], [Math.cos(a) * i.w * 0.36, i.h - 2.5, Math.sin(a) * i.d * 0.36], 1.4, 2.2, B(i)); } styled(g, i); } },
  drum: { n: 'Drum table', cat: 'Tables', w: 80, d: 80, h: 36, c: '#d9ccb6', c2: '#d9ccb6', f: 'stone', f2: 'stone', make: (g, i) => { disc(g, 0, 0, 0, i.w * 0.94, i.d * 0.94, i.h - 4, B(i), 1, 64); disc(g, 0, i.h - 4, 0, i.w, i.d, 4, A(i), 1, 64); styled(g, i); } },
  coffee: { n: 'Coffee table', cat: 'Tables', w: 110, d: 60, h: 40, c: '#8a5230', c2: '#6b3f28', f: 'wood', f2: 'wood', make: (g, i) => { top4(g, i); if (i.w > 80) box(g, 0, 10, 0, i.w - (i.fine ? 18 : 11), 2, i.d - (i.fine ? 16 : 11), B(i)); } },
  side: { n: 'Side table', cat: 'Tables', w: 48, d: 48, h: 56, c: '#8a5230', c2: '#6b3f28', f: 'wood', f2: 'wood', make: (g, i) => top4(g, i, 3) },
  desk: { n: 'Desk', cat: 'Tables', w: 140, d: 65, h: 74, c: '#c8a67c', c2: '#3a3532', f: 'wood', f2: 'paint', make: (g, i) => top4(g, i, 3) },
  halfmoon: {
    n: 'Half-moon console', cat: 'Tables', w: 85, d: 42, h: 76, c: '#5a3626', c2: '#5a3626', f: 'wood', f2: 'wood',
    make: (g, i) => {
      for (const [y, h, k] of [[i.h - 3, 3, 1], [i.h - 13, 10, 0.92]]) add(g, skin(new THREE.CylinderGeometry(0.5, 0.5, h / 100, 32, 1, false, -Math.PI / 2, Math.PI).scale(i.w / 100 * k, 1, i.d / 50 * k), true), A(i), 0, y + h / 2, -i.d / 2);
      for (const [x, z] of [[-0.4, -0.4], [0.4, -0.4], [0, 0.3]]) leg(g, x * i.w, z * i.d, i.h - 12, A(i), 5);
    }
  },
  tvbench: { n: 'TV bench', cat: 'Storage', w: 180, d: 42, h: 50, c: '#b98c62', c2: '#a9adb0', f: 'wood', f2: 'metal', make: (g, i) => { cabinet(g, i, Math.max(1, Math.round(i.w / 60)), 1, 12); styled(g, i); } },
  sideboard: { n: 'Sideboard', cat: 'Storage', w: 160, d: 45, h: 78, c: '#b98a5c', c2: '#3a3532', f: 'wood', f2: 'wood', make: (g, i) => { cabinet(g, i, Math.max(2, Math.round(i.w / 52)), 1, 16, 1); styled(g, i); } },
  dresser: { n: 'Chest of drawers', cat: 'Storage', w: 110, d: 50, h: 85, c: '#6f452b', c2: '#4a2d1c', f: 'wood', f2: 'wood', make: (g, i) => { cabinet(g, i, 1, 4, 4, 1); box(g, 0, i.h - 3, 0, i.w + 3, 3, i.d + 3, A(i), 1); styled(g, i); } },
  chest: { n: 'Wooden chest', cat: 'Storage', w: 130, d: 52, h: 62, c: '#4a2c20', c2: '#331d15', f: 'wood', f2: 'wood', make: (g, i) => { cabinet(g, i, 3, 1); for (const k of [-1, 0, 1]) { const o = box(g, k * i.w / 3, i.h / 2 - 10, i.d / 2, 17, 17, 2, B(i), 0.8); o.rotation.z = Math.PI / 4; } box(g, 0, 0, 0, i.w + 3, 7, i.d + 3, B(i), 1); box(g, 0, i.h - 5, 0, i.w + 4, 5, i.d + 4, B(i), 1.4); styled(g, i); } },
  vitrine: {
    n: 'Glass cabinet', cat: 'Storage', w: 240, d: 40, h: 192, c: '#b98c62', c2: '#3d3a36', f: 'wood', f2: 'paint',
    make: (g, i) => { cabinet(g, i, 4, 3); for (let k = 0; k < 4; k++) { const x = (k - 1.5) * i.w / 4; box(g, x, i.h * 0.72, i.d / 2 + 0.6, i.w / 4 - 16, i.h * 0.22, 1, mat(i.c2, 0.06, 0.2)); vessel(g, x, i.h * 0.725, i.d / 2 + 1.2, 13, mat('#c9c6bd', 0.4), 12).scale.z = 0.08; } }
  },
  bookcase: {
    n: 'Bookcase', cat: 'Storage', w: 100, d: 32, h: 200, c: '#d9c3a0', c2: '#8f8478', f: 'wood', f2: 'paint',
    make: (g, i) => {
      const n = Math.max(2, Math.round(i.h / 38)), R = rand(Math.round(i.w + i.h)), cs = [i.c2, '#b9a48a', '#e4dccd', '#6a5848', '#8b9484', '#a96f4c'];
      box(g, 0, 0, -i.d / 2 + 1, i.w, i.h, 2, A(i));
      for (const s of [-1, 1]) box(g, s * (i.w / 2 - 1.5), 0, 0, 3, i.h, i.d, A(i));
      for (let k = 0; k <= n; k++) {
        const y = k * (i.h - 3) / n; box(g, 0, y, 0, i.w - 5.6, 3, i.d - 0.6, A(i)); if (k === n) break;
        const s = k % 2 ? 1 : -1, H = (i.h - 3) / n; for (let q = 0, x = 0; x < i.w * 0.5 && q < 14; q++) { const w = 2.4 + R() * 2.6; box(g, s * (i.w / 2 - 5 - x), y + 3, -2, w, Math.min(H - 6, 19 + R() * 9), i.d * 0.6, mat(cs[Math.floor(R() * 6)], 0.8)); x += w + 0.2; }
        k % 3 === 1 ? books(g, -s * i.w * 0.24, y + 3, 0, 3) : vessel(g, -s * i.w * 0.25, y + 3, 0, Math.min(H - 8, 20), fin('ceramic', i.c2));
      }
    }
  },
  library: {
    n: 'Library wall', cat: 'Storage', w: 250, d: 36, h: 232, c: '#8f6a45', c2: '#8f6a45', f: 'wood', f2: 'wood',
    make: (g, i) => {
      const m = A(i), b = B(i), W = i.w, D = i.d, H = i.h, base = 46, top = H - 5, bk = i.bk ?? ['#7a4a38', '#d9cdb8', '#4f5f58', '#a98a5c', '#33414c', '#b9a48a', '#8c7a66', '#e8e0d0'], mats = bk.map(c => mat(c, 0.82)), R = rand(Math.round(W * 3 + i.x + i.z));
      // bays: a wide opening in the middle when a TV goes in
      const tv = i.tv ? Math.min(150, W - 90) : 0, sideW = (W - tv) / 2, n = Math.max(1, Math.round((tv ? sideW : W) / 80)), bays = [];
      if (tv) { for (const s of [-1, 1]) for (let k = 0; k < n; k++) bays.push([s * (tv / 2 + (k + 0.5) * sideW / n), sideW / n, 0]); bays.push([0, tv, 1]); } else for (let k = 0; k < n; k++) bays.push([-W / 2 + (k + 0.5) * W / n, W / n, 0]);
      box(g, 0, 0, 0.5, W - 4, 7, D - 5, b); box(g, 0, 7, 0, W, base - 7, D - 2, m, 0.4); box(g, 0, base, 0.6, W + 2, 3, D + 1, m, 0.5); box(g, 0, top, 0.6, W + 2, 5, D + 1, m, 0.6); box(g, 0, base, -D / 2 + 1, W, top - base, 1.6, m);
      const y0 = base + 3, rows = 5, gap = (top - y0) / rows, edges = new Set();
      for (const [x, w, isTv] of bays) {
        for (const e of [x - w / 2, x + w / 2]) edges.add(Math.round(e * 10) / 10);
        const doors = Math.max(1, Math.round(w / 46)); for (let k = 0; k < doors; k++) { const dw = w / doors, X = x - w / 2 + (k + 0.5) * dw; box(g, X, 9, D / 2 - 0.6, dw - 1, base - 11, 1.8, m, 0.4); box(g, X, 14, D / 2 + 0.5, dw - 11, base - 21, 0.7, m, 0.3); joint(g, [X + (k % 2 ? -1 : 1) * (dw / 2 - 5), base - 9, D / 2 + 1.6], 1.1, fin('metal', i.kn ?? '#8a7350')); }
        for (let k = isTv ? 4 : 1; k < rows; k++) box(g, x, y0 + k * gap - 1.2, 0, w - 2, 2.4, D - 3, m);
        for (let k = isTv ? 4 : 0; k < rows; k++) {
          const y = y0 + k * gap + (k ? 1.2 : 0), room = gap - 4, L = x - w / 2 + 2.6, end = x + w / 2 - 2.6, kind = Math.floor(R() * 5), stop = kind === 0 ? L + (end - L) * 0.42 : kind === 1 ? L + (end - L) * 0.62 : kind === 2 ? end - 14 : end - 3; let q = L;
          let run = 0, c = 0; while (q < stop) { if (!run) { run = 2 + Math.floor(R() * 5); c = Math.floor(R() * mats.length); } run--; const t = 2 + R() * 3.2, h = Math.min(room, 19 + R() * 9), d = 15 + R() * 6; if (q + t > stop + 2) break; box(g, q + t / 2, y, D / 2 - 6 - d / 2, t, h, d, mats[R() < 0.75 ? c : Math.floor(R() * mats.length)]); q += t + 0.15; }
          const mid = (q + end) / 2, left = end - q; if (left > 34) { if (kind === 0) { vessel(g, left > 48 ? q + 12 : mid, y, 2, Math.min(room, 24), fin('ceramic', i.pot ?? '#d9cdb8')); if (left > 48) books(g, end - 15, y, 3, 2); } else { books(g, Math.min(mid, end - 14), y, 3, 3); joint(g, [Math.min(mid, end - 14), y + 13, 3], 4, fin('stone', '#d9ccb6')); } } else if (left > 13) vessel(g, mid, y, 2, Math.min(room, 17), fin('ceramic', i.pot ?? '#d9cdb8'), 11);
        }
      }
      for (const e of edges) box(g, Math.max(-W / 2 + 1.2, Math.min(W / 2 - 1.2, e)), base + 3, 0, 2.4, top - base - 3, D - 1.6, m);
      if (tv) { const tw = Math.min(145, tv - 12), th = tw * 0.572, y = y0 + (4 * gap - th) / 2; box(g, 0, y, -D / 2 + 6, tw, th, 4, mat('#17181a', 0.5), 0.8); box(g, 0, y + 1.2, -D / 2 + 8.2, tw - 2, th - 2.4, 0.5, mat('#0b0c0e', 0.12)); }
    }
  },
  wardrobe: { n: 'Wardrobe', cat: 'Bedroom', w: 150, d: 60, h: 220, c: '#ece8e0', c2: '#ece8e0', f: 'paint', f2: 'paint', make: (g, i) => cabinet(g, i, Math.max(1, Math.round(i.w / 55)), 1, 4, 1) },
  shelf: { n: 'Wall shelf', cat: 'Storage', w: 90, d: 22, h: 24, y: 140, c: '#b98a5c', c2: '#5b564e', f: 'wood', f2: 'paint', make: (g, i) => { box(g, 0, 0, 0, i.w, 3, i.d, A(i), 0.6); books(g, -i.w * 0.22, 3, 0, 3); vessel(g, i.w * 0.25, 3, 0, Math.max(i.h - 6, 5), fin('ceramic', '#ddd4c4')); } },
  basket: { n: 'Basket', cat: 'Storage', w: 42, d: 42, h: 40, c: '#a97f4d', c2: '#c9bda8', f: 'rattan', f2: 'wool', make: (g, i) => { disc(g, 0, 0, 0, i.w, i.d, i.h * 0.82, A(i), 0.84); puck(g, 0, i.h * 0.72, 0, i.w * 0.84, i.d * 0.84, i.h * 0.26, B(i), 5); } },
  rug: { n: 'Rug', cat: 'Textiles', w: 240, d: 170, h: 2, c: '#ddd0bb', c2: '#cbbba2', f: 'wool', p: RUGS, make: (g, i) => { const o = add(g, new THREE.BoxGeometry(i.w / 100, 0.018, i.d / 100), rugMat(i), 0, 0.9, 0); o.castShadow = false; } },
  roundrug: { n: 'Round rug', cat: 'Textiles', w: 200, d: 200, h: 2, c: '#ddd0bb', c2: '#cbbba2', f: 'jute', f2: 'jute', make: (g, i) => { disc(g, 0, 0, 0, i.w, i.d, 1.4, B(i), 1, 64); disc(g, 0, 0.6, 0, i.w * 0.92, i.d * 0.92, 1.4, A(i), 1, 64); } },
  runner: { n: 'Striped runner', cat: 'Textiles', w: 250, d: 70, h: 2, c: '#d8cfc0', c2: '#8d7f78', f: 'wool', p: RUGS, make: (g, i) => { const o = add(g, new THREE.BoxGeometry(i.w / 100, 0.016, i.d / 100), rugMat({ p: 'stripe', ...i }), 0, 0.8, 0); o.castShadow = false; } },
  curtain: {
    n: 'Curtain', cat: 'Textiles', w: 80, d: 12, h: 240, c: '#e9e2d6', c2: '#8a7a64', f: 'linen', f2: 'metal',
    make: (g, i) => {
      const n = Math.max(3, Math.round(i.w / 11)), geo = new THREE.PlaneGeometry(i.w / 100, (i.h - 4) / 100, n * 10, 6), p = geo.attributes.position;
      for (let k = 0; k < p.count; k++) { const u = p.getX(k) / i.w * 100 + 0.5, v = p.getY(k) / i.h * 100 + 0.5; p.setZ(k, Math.sin(u * n * 6.283 + Math.sin(u * 9) * 0.7) * i.d / 230 * (0.75 + 0.25 * (1 - v)) + Math.sin(u * n * 12.6) * 0.004 * (1 - v)); }
      geo.computeVertexNormals(); const q = geo.attributes.uv; for (let k = 0; k < q.count; k++) q.setXY(k, q.getX(k) * i.w / 60, q.getY(k) * i.h / 100);
      const sheer = i.f === 'sheer', m = sheer ? new THREE.MeshStandardMaterial({ color: i.c, transparent: true, opacity: 0.42, roughness: 1, depthWrite: false, emissive: i.c, emissiveIntensity: 0.12 }) : A(i).clone(); m.side = THREE.DoubleSide; const cl = add(g, geo, m, 0, (i.h - 4) / 2, 0); if (sheer) cl.castShadow = false;
      // A pair of curtains shares one rod, drawn with the first of them
      if (i.rod !== 0) { const [len, x] = i.rod ?? [i.w + 8, 0]; const o = cyl(g, x, 0, 0, 1.2, 1.2, len, B(i), 12); o.position.y = (i.h - 2) / 100; o.rotation.z = Math.PI / 2; for (const s of [-1, 1]) add(g, new THREE.SphereGeometry(0.022, 14, 10), B(i), x + s * len / 2, i.h - 2, 0); }
    }
  },
  floorlamp: { n: 'Floor lamp', cat: 'Lighting', w: 42, d: 42, h: 160, c: '#efe4cf', c2: '#2e2a28', f: 'linen', f2: 'metal', lamp: 0.85, make: (g, i) => { cyl(g, 0, 0, 0, 14, 14, 2, B(i)); cyl(g, 0, 0, 0, 1.2, 1.2, i.h - 20, B(i)); hood(g, 0, i.h - 28, 0, i.w * 0.36, i.w / 2, 28, shade(i.c)); } },
  tripod: {
    n: 'Tripod lamp', cat: 'Lighting', w: 55, d: 55, h: 155, c: '#efe4cf', c2: '#8a5a34', f: 'linen', f2: 'wood', lamp: 0.85,
    make: (g, i) => {
      const y = i.h - 27, m = B(i), L = [0.5, 2.6, 4.7].map(a => [[Math.cos(a) * i.w * 0.46, 0, Math.sin(a) * i.d * 0.46], [Math.cos(a) * 2.6, y, Math.sin(a) * 2.6]]);
      for (const [a, b] of L) rod(g, a, b, 1.2, 1.8, m); disc(g, 0, y - 2, 0, 9, 9, 4, fin('metal', '#8a7350')); L.forEach((l, k) => rod(g, atY(...l, 42), atY(...L[(k + 1) % 3], 42), 0.5, 0.5, fin('metal', '#8a7350')));
      cyl(g, 0, y, 0, 0.8, 0.8, 9, fin('metal', '#8a7350'), 10); hood(g, 0, i.h - 28, 0, i.w * 0.38, i.w * 0.5, 28, shade(i.c));
    }
  },
  arc: {
    n: 'Arc lamp', cat: 'Lighting', w: 130, d: 34, h: 195, c: '#c9a26a', c2: '#b08d57', f: 'metal', f2: 'metal', lamp: 0.75, lampX: 0.36,
    make: (g, i) => {
      const x0 = -i.w / 2 + 16, x1 = i.w / 2 - 18, V = (x, y) => new THREE.Vector3(x / 100, y / 100, 0); puck(g, x0, 0, 0, 32, 32, 7, fin('marble', '#e9e6e0'), 1);
      add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(x0, 5), V(x0, i.h * 0.55), V(x0 + 14, i.h * 0.86), V(x0 + i.w * 0.35, i.h - 1), V(x1 - 8, i.h * 0.93), V(x1, i.h * 0.73 + 14)]), 48, 0.011, 10), B(i), 0, 0, 0);
      const d = add(g, new THREE.SphereGeometry(0.17, 32, 14, 0, 7, 0, 1.6), shade(i.c, 'metal'), x1, i.h * 0.73, 0); d.scale.y = 0.85; add(g, new THREE.SphereGeometry(0.05, 16, 12), glowBulb(), x1, i.h * 0.74, 0);
    }
  },
  tablelamp: { n: 'Table lamp', cat: 'Lighting', w: 32, d: 32, h: 55, y: 75, c: '#efe4cf', c2: '#2e2a28', f: 'linen', f2: 'metal', lamp: 0.8, make: (g, i) => { if ((i.f2 ?? 'metal') === 'metal') { cyl(g, 0, 0, 0, 8, 9, 2, B(i)); cyl(g, 0, 0, 0, 1, 1, i.h - 12, B(i)); } else { vessel(g, 0, 0, 0, i.h - 20, B(i), i.w * 0.62); cyl(g, 0, i.h - 22, 0, 0.8, 0.8, 10, mat('#b08d57', 0.4, 0.7)); } hood(g, 0, i.h - 21, 0, i.w * 0.32, i.w / 2, 21, shade(i.c)); } },
  pendant: {
    n: 'Pendant lamp', cat: 'Lighting', w: 50, d: 50, h: 100, y: 165, c: '#c9a26a', c2: '#2e2a28', f: 'linen', f2: 'metal', lamp: 0.1, v: { cone: ['Cone'], dome: ['Dome'], drum: ['Drum'], bell: ['Bell'], disc: ['Wide disc'] },
    make: (g, i) => {
      const v = i.v ?? 'cone', H = Math.min({ dome: i.w * 0.5, drum: i.w * 0.44, bell: i.w * 0.62, disc: i.w * 0.26 }[v] ?? 28, i.h * 0.7), m = shade(i.c, i.f), R = i.w / 2; cord(g, i, H); rosette(g, i);
      if (v === 'cone') hood(g, 0, 0, 0, i.w * (i.f === 'rattan' ? 0.2 : 0.12), R, H, m);
      else if (v === 'drum') { hood(g, 0, 0, 0, R * 0.94, R, H, m); disc(g, 0, 1, 0, R * 1.9, R * 1.9, 0.5, shade('#fbf3e2', 'paint')); for (const a of [0, 2.1, 4.2]) rod(g, [0, H - 1, 0], [Math.cos(a) * R * 0.94, H - 1, Math.sin(a) * R * 0.94], 0.3, 0.3, B(i), 6); cyl(g, 0, H - 2, 0, 1, 1, 4, B(i), 10); }
      else { const P = { dome: [[1, 0], [0.99, 0.2], [0.9, 0.5], [0.7, 0.78], [0.4, 0.95], [0.08, 1]], bell: [[1, 0], [0.86, 0.12], [0.76, 0.32], [0.66, 0.6], [0.45, 0.84], [0.1, 1]], disc: [[1, 0], [0.98, 0.12], [0.7, 0.42], [0.36, 0.62], [0.24, 0.8], [0.08, 1]] }[v]; add(g, skin(new THREE.LatheGeometry(new THREE.SplineCurve(P.map(p => new THREE.Vector2(p[0] * R / 100, p[1] * H / 100))).getPoints(20), 48), true), m, 0, 0, 0); cyl(g, 0, H - 2, 0, 1.6, 2.6, 5, B(i), 18); }
      add(g, new THREE.SphereGeometry(0.045, 16, 12), glowBulb(), 0, H * 0.4, 0);
    }
  },
  lantern: {
    n: 'Paper lantern', cat: 'Lighting', w: 55, d: 55, h: 100, y: 165, c: '#f4ead6', c2: '#2e2a28', f: 'paint', f2: 'metal', lamp: 0.2,
    make: (g, i) => { const H = Math.min(i.w * 0.8, i.h - 6), pts = []; for (let k = 0; k <= 72; k++) { const a = k / 72 * Math.PI; pts.push(new THREE.Vector2(Math.max(0.05, Math.sin(a) ** 0.8 * i.w / 200 * (1 - Math.abs(Math.sin(k * Math.PI / 6)) * 0.018)), (1 - Math.cos(a)) / 2 * H / 100)); } cord(g, i, H); rosette(g, i); add(g, new THREE.LatheGeometry(pts, 48), shade(i.c, 'paint'), 0, 0, 0); }
  },
  linear: { n: 'Long pendant', cat: 'Lighting', w: 140, d: 8, h: 105, y: 160, c: '#f6ead2', c2: '#2b2522', f: 'paint', f2: 'metal', lamp: 0.1, make: (g, i) => { box(g, 0, 2, 0, i.w, 5, i.d, B(i), 1); box(g, 0, 0.6, 0, i.w - 4, 2, i.d - 2, shade(i.c, 'paint')); for (const s of [-1, 1]) cyl(g, s * i.w * 0.36, 7, 0, 0.25, 0.25, i.h - 7, B(i), 8); box(g, 0, i.h - 2, 0, i.w * 0.8, 2, 5, B(i)); } },
  globes: {
    n: 'Globe chandelier', cat: 'Lighting', w: 85, d: 85, h: 95, y: 165, c: '#f7ecd8', c2: '#b08d57', f: 'paint', f2: 'metal', lamp: 0.2,
    make: (g, i) => { const y = Math.min(22, i.h * 0.4); cyl(g, 0, y - 6, 0, 1, 1, i.h - y + 6, B(i), 12); cyl(g, 0, y - 6, 0, 3, 3, 12, B(i), 18); rosette(g, i); for (let k = 0; k < 6; k++) { const a = k * 1.0472, up = k % 2 ? 5 : -5, L = i.w / 2 - 8, o = cyl(g, Math.cos(a) * L / 2, 0, Math.sin(a) * L / 2, 0.6, 0.6, L, B(i), 8); o.position.y = (y + up / 2) / 100; o.rotation.set(0, -a, Math.PI / 2 + up / L * 0.6, 'YXZ'); add(g, new THREE.SphereGeometry(0.075, 24, 16), shade(i.c, 'paint'), Math.cos(a) * L, y + up, Math.sin(a) * L); } }
  },
  styling: { n: 'Table styling', cat: 'Decor', w: 60, d: 35, h: 28, y: 92, c: '#d8cbb8', c2: '#d8cbb8', f: 'ceramic', p: DECOR, make: (g, i) => (DECOR[i.p] ?? DECOR.cosy)[1](g, 0, i.w, i.d, i.c) },
  screen: { n: 'Slatted screen', cat: 'Decor', w: 110, d: 6, h: 200, c: '#8d6d4b', c2: '#8d6d4b', f: 'wood', f2: 'wood', make: (g, i) => { const n = Math.round(i.w / 5.5); for (let k = 0; k < n; k++) box(g, (k + 0.5 - n / 2) * i.w / n, 2, 0, 2.4, i.h - 4, 4, A(i), 0.3); for (const y of [0, i.h - 3]) box(g, 0, y, 0, i.w, 3, i.d, B(i), 0.4); } },
  door: {
    n: 'Door', cat: 'Doors', w: 90, d: 8, h: 215, c: '#e9e8e4', c2: '#8f9294', f: 'paint', f2: 'metal', g: GLASS, k: null, p: null,
    make: (g, i) => buildDoor(g, i)
  },
  tv: { n: 'TV', cat: 'Decor', w: 123, d: 8, h: 75, y: 90, c: '#17181a', c2: '#17181a', f: 'paint', f2: 'paint', make: (g, i) => { box(g, 0, 0, 0, i.w, i.h, i.d, mat(i.c, 0.5), 1); box(g, 0, 1.5, i.d / 2, i.w - 2.4, i.h - 3, 0.6, mat('#0b0c0e', 0.12)); } },
  frame: { n: 'Picture or art TV', cat: 'Decor', w: 125, d: 5, h: 73, y: 130, c: '#b98a5c', c2: '#f4f0e8', f: 'wood', f2: 'paint', p: ART, make: (g, i) => { const m = Math.min(9, i.w * 0.09), t = 2.4; for (const s of [-1, 1]) { box(g, s * (i.w / 2 - t / 2), 0, 0, t, i.h, i.d, A(i), 0.3); box(g, 0, s > 0 ? i.h - t : 0, 0, i.w, t, i.d, A(i), 0.3); } box(g, 0, 1, -0.6, i.w - 3, i.h - 2, i.d - 2, B(i)); add(g, new THREE.PlaneGeometry((i.w - m * 2) / 100, (i.h - m * 2) / 100), artMat(i.p, i.w - m * 2, i.h - m * 2), 0, i.h / 2, i.d / 2 - 1.4); } },
  mirror: { n: 'Round mirror', cat: 'Decor', w: 80, d: 4, h: 80, y: 110, c: '#b98a5c', c2: '#dfe7ea', f: 'wood', f2: 'metal', make: (g, i) => { for (const [k, m, z] of [[1, A(i), 0], [0.93, mat(i.c2, 0.04, 0.95), 1]]) { const o = add(g, new THREE.CylinderGeometry(0.5, 0.5, i.d / 100, 48), m, 0, i.h / 2, z); o.rotation.x = Math.PI / 2; o.scale.set(i.w / 100 * k, 1, i.h / 100 * k); } } },
  plant: {
    n: 'Plant', cat: 'Decor', w: 80, d: 80, h: 160, c: '#4f7340', c2: '#d6cdbf', f: 'paint', f2: 'ceramic',
    make: (g, i) => {
      const ph = Math.min(34, i.h * 0.27), pr = Math.min(i.w * 0.26, 21), R = rand(Math.round(i.x + i.h) + 9), list = [], H = i.h - ph;
      potOf(g, i, pr, ph);
      for (const [a, s] of [[0, 1], [2.2, 0.8], [4.3, 0.62]]) {
        const lean = 0.07 + R() * 0.05; const o = cyl(g, Math.cos(a) * lean * H * s / 2, ph - 3, Math.sin(a) * lean * H * s / 2, 0.8, 1.6, H * s * 0.92, mat('#6b5238'), 8); o.rotation.set(Math.sin(a) * lean, 0, -Math.cos(a) * lean);
        const n = Math.round(9 + H * s / 9);
        for (let k = 0; k < n; k++) { const t = 0.22 + 0.76 * k / n, y = ph + H * s * t * 0.9, L = Math.min(i.w * 0.44, 34) * (1.08 - t * 0.42) * (0.8 + R() * 0.35); list.push({ m: place(Math.cos(a) * lean * H * s * t / 100, y / 100, Math.sin(a) * lean * H * s * t / 100, k * 2.4 + a, 0.35 + t * 0.6 + R() * 0.25, L / 100, (R() - 0.5) * 0.5), k: 0.72 + R() * 0.6 }); }
      }
      scatter(g, leafShape(0.33, 0.28), leafMat(i.c), list);
    }
  },
  olive: {
    n: 'Olive tree', cat: 'Decor', w: 90, d: 90, h: 190, c: '#83906a', c2: '#b9694a', f: 'paint', f2: 'ceramic',
    make: (g, i) => {
      const ph = Math.min(42, i.h * 0.24), R = rand(Math.round(i.x) + 5), list = [], crown = ph + (i.h - ph) * 0.62, bark = fin('wood', '#8b7a66');
      potOf(g, i, Math.min(24, i.w * 0.27), ph); leg(g, 0, 0, crown - ph, bark, 4, [0.05, 0.02], ph - 3);
      for (let k = 0; k < 44; k++) { const a = k * 2.4, e = Math.acos(1 - 1.5 * (k + 0.5) / 44), r = 0.55 + R() * 0.42, sx = Math.sin(e) * Math.cos(a) * i.w / 2 * r, sy = Math.cos(e) * (i.h - crown) * r, sz = Math.sin(e) * Math.sin(a) * i.d / 2 * r;
        for (let j = 0; j < 13; j++) list.push({ m: place((sx + (R() - 0.5) * 17) / 100, (crown + sy + (R() - 0.5) * 15) / 100, (sz + (R() - 0.5) * 17) / 100, R() * 6.28, R() * 1.8 - 0.6, 0.055 + R() * 0.035, R() * 2), k: 0.65 + R() * 0.75 }); if (k % 4 === 0) { const o = cyl(g, sx / 2, crown - 6, sz / 2, 0.4, 0.9, Math.max(12, sy + 10), bark, 6); o.rotation.set(sz / 90, 0, -sx / 90); } }
      scatter(g, leafShape(0.15, 0.08, 2), leafMat(i.c), list);
    }
  },
  snake: { n: 'Snake plant', cat: 'Decor', w: 40, d: 40, h: 85, c: '#5d7a4c', c2: '#d6cdbf', f: 'paint', f2: 'ceramic', make: (g, i) => { const ph = i.h * 0.32, R = rand(4), list = []; potOf(g, i, i.w * 0.42, ph); for (let k = 0; k < 15; k++) { const a = k * 2.4; list.push({ m: place(Math.cos(a) * 0.05, ph / 100 - 0.02, Math.sin(a) * 0.05, a, 1.3 + R() * 0.2, (i.h - ph) / 100 * (0.65 + R() * 0.38), R()), k: 0.7 + R() * 0.6 }); } scatter(g, leafShape(0.085, 0.04), leafMat(i.c), list); } },
  branches: { n: 'Vase with branches', cat: 'Decor', w: 50, d: 50, h: 120, c: '#8b8a5e', c2: '#d9cfc0', f: 'paint', f2: 'ceramic', make: (g, i) => { const v = Math.min(48, i.h * 0.4); vessel(g, 0, 0, 0, v, B(i), Math.min(i.w * 0.7, v * 0.72)); twigs(g, 0, v * 0.85, 0, i.h - v, i.c); } },
  bed: {
    n: 'Bed', cat: 'Bedroom', w: 165, d: 212, h: 105, c: '#e8e2d8', c2: '#9a7a58', f: 'linen', f2: 'wood',
    make: (g, i) => {
      const W = i.w, D = i.d, wood = B(i), sheet = fin('linen', '#f4f0e8'), duvet = A(i), z0 = -D / 2, two = W > 120;
      box(g, 0, 14, z0 + 3, W, i.h - 14, 6, wood, 1.5); for (const s of [-1, 1]) box(g, s * (W / 2 - 2), 16, 4, 4, 16, D - 8, wood, 1); box(g, 0, 16, D / 2 - 2, W, 16, 4, wood, 1); box(g, 0, 18, 3, W - 8, 8, D - 12, wood);
      for (const a of [-1, 1]) for (const b of [-1, 1]) box(g, a * (W / 2 - 7), 0, b * (D / 2 - 10), 6, 17, 6, wood, 0.6);
      cushion(g, 0, 26, 3, W - 7, 22, D - 13, sheet, 6, 1);
      cushion(g, 0, 42, D * 0.13, W + 5, 14, D * 0.72, duvet, 6, 3); cushion(g, 0, 50, -D * 0.2, W + 4, 8, D * 0.14, sheet, 4, 2);
      for (const x of two ? [-W / 4, W / 4] : [0]) { pillow(g, x, 50, z0 + 24, two ? W * 0.43 : W * 0.7, sheet, -0.75); pillow(g, x, 50, z0 + 38, two ? W * 0.36 : W * 0.55, duvet, -0.6); }
      if (i.th) cushion(g, 0, 43, D * 0.32, W + 7, 14.6, D * 0.24, fin('wool', i.th), 6, 3.4);
    }
  },
  fridge: { n: 'Fridge', cat: 'Other', w: 60, d: 65, h: 185, c: '#eeeeec', c2: '#d8d8d4', f: 'paint', f2: 'paint', make: (g, i) => { box(g, 0, 0, 0, i.w, i.h, i.d, mat(i.c, 0.35), 1); box(g, -i.w / 2 + 7, i.h * 0.45, i.d / 2 + 2, 3, 32, 4, mat(i.c2, 0.4)); } },
  freezer: { n: 'Chest freezer', cat: 'Other', w: 112, d: 70, h: 88, c: '#eeeeec', c2: '#dcd8cc', f: 'paint', f2: 'paint', make: (g, i) => { box(g, 0, 0, 0, i.w, i.h - 9, i.d - 2, mat(i.c, 0.35), 1); box(g, 0, i.h - 8, 0, i.w, 8, i.d, mat(i.c, 0.35), 3); box(g, 0, i.h - 12, i.d / 2 + 1, 24, 3, 4, mat(i.c2, 0.4)); } },
  block: { n: 'Plain box', cat: 'Other', w: 100, d: 50, h: 80, c: '#b9b4ab', c2: '#b9b4ab', f: 'paint', f2: 'paint', make: (g, i) => box(g, 0, 0, 0, i.w, i.h, i.d, A(i), 1) }
};
// ---------- Things that belong to the home: kitchen, bathroom, stairs, fireplace. Placed on the floor plan, not in a layout.
const lathe = (g, pts, m, x, y, z, k = 1) => add(g, new THREE.LatheGeometry(new THREE.SplineCurve(pts.map(p => new THREE.Vector2(p[0] / 100, p[1] / 100))).getPoints(44).map(p => new THREE.Vector2(Math.max(0.0004, p.x), p.y)), 40).scale(1, 1, k), m, x, y, z);
const bowlOf = (g, x, y, z) => { lathe(g, [[0, 0], [9, 0], [16.5, 2.4], [20.4, 8], [19.8, 12.6], [18.9, 13], [18, 11.6], [17.4, 7], [12, 3.4], [0, 2.6]], M.ceramic, x, y, z); disc(g, x, y + 2.5, z, 4, 4, 0.7, M.steel); };
const spout = (g, x, y, z) => { cyl(g, x, y, z, 1.3, 1.5, 24, M.steel, 14); const o = add(g, new THREE.TorusGeometry(0.075, 0.012, 8, 16, Math.PI), M.steel, x, y + 24, z + 7.5); o.rotation.y = Math.PI / 2; };
// carcass with fronts every 60 cm or so, a dark plinth and a worktop
const run = (g, i, y0, y1, d, z = 0, top = 1) => {
  const m = upright(i.c), n = Math.max(1, Math.round(i.w / 60)), w = i.w / n;
  if (!y0) box(g, 0, 0, z - 2, i.w - 1, 9, d - 7, mat('#2b2a29', 0.8)); const a = y0 || 9; box(g, 0, a, z - 1, i.w, y1 - a, d - 2.4, m);
  for (let k = 0; k < n; k++) box(g, -i.w / 2 + (k + 0.5) * w, a + 0.4, z + d / 2 - 1.4, w - 0.5, y1 - a - (top ? 3 : 0.8), 1.9, m, 0.3);
  if (top) box(g, 0, y1, z, i.w + 0.4, 4, d + 1, fin('stone', i.c2), 0.5);
  return m;
};
const FIXED = {
  units: { n: 'Kitchen units', cat: 'Kitchen', w: 180, d: 60, h: 92, c: '#cfc8bc', c2: '#eeedea', make: (g, i) => { run(g, i, 0, i.h - 4, i.d - 1); } },
  sinkunit: { n: 'Sink', cat: 'Kitchen', w: 80, d: 60, h: 92, c: '#cfc8bc', c2: '#eeedea', make: (g, i) => { run(g, i, 0, i.h - 4, i.d - 1); box(g, 0, i.h - 0.3, 3, Math.min(54, i.w - 12), 0.7, 40, M.steel, 0.3); box(g, 0, i.h, 3, Math.min(48, i.w - 18), 0.5, 34, mat('#5d6163', 0.35, 0.5), 0.2); spout(g, 0, i.h, -i.d / 2 + 7); } },
  hobunit: { n: 'Hob and oven', cat: 'Kitchen', w: 60, d: 60, h: 92, c: '#cfc8bc', c2: '#eeedea', make: (g, i) => { run(g, i, 0, i.h - 4, i.d - 1); box(g, 0, i.h, 1, i.w - 5, 0.7, 50, M.black, 0.2); for (const [x, z, r] of [[-14, -12, 9], [14, -12, 7], [-14, 13, 7], [14, 13, 9]]) disc(g, x, i.h + 0.65, z + 1, r * 2, r * 2, 0.12, mat('#3a3c40', 0.4)); box(g, 0, 16, i.d / 2 - 0.4, i.w - 3, 62, 1.6, M.black, 0.4); box(g, 0, 70, i.d / 2 + 2, i.w - 14, 1.6, 1.6, M.steel, 0.5); } },
  tallunit: { n: 'Tall unit or fridge', cat: 'Kitchen', w: 60, d: 62, h: 215, c: '#cfc8bc', c2: '#8f9294', make: (g, i) => { run(g, i, 0, i.h, i.d - 1, 0, 0); box(g, 0, i.h * 0.4, i.d / 2 + 0.3, i.w - 0.4, 0.5, 0.8, M.black); for (const [y, h] of [[i.h * 0.44, 40], [i.h * 0.2, 28]]) box(g, i.w / 2 - 5, y, i.d / 2 + 2, 1.4, h, 1.4, M.steel, 0.5); } },
  wallunit: { n: 'Wall cupboards', cat: 'Kitchen', w: 120, d: 35, h: 72, y: 145, c: '#cfc8bc', c2: '#eeedea', make: (g, i) => { run(g, i, 0.01, i.h, i.d, 0, 0); } },
  islandunit: { n: 'Kitchen island', cat: 'Kitchen', w: 180, d: 90, h: 92, c: '#cfc8bc', c2: '#eeedea', make: (g, i) => { run(g, i, 0, i.h - 4, i.d - 28, -13); box(g, 0, i.h - 4, 0, i.w + 4, 4, i.d, fin('stone', i.c2), 0.5); } },
  washer: { n: 'Washing machine', cat: 'Kitchen', w: 60, d: 60, h: 85, c: '#f2f2f0', c2: '#3a3f44', make: (g, i) => { box(g, 0, 0, 0, i.w, i.h, i.d - 2, mat(i.c, 0.35), 1); const o = add(g, new THREE.TorusGeometry(0.17, 0.025, 12, 40), M.steel, 0, i.h * 0.48, i.d / 2 - 0.5), q = add(g, new THREE.CircleGeometry(0.16, 40), mat(i.c2, 0.1), 0, i.h * 0.48, i.d / 2); box(g, 0, i.h - 11, i.d / 2 - 1, i.w - 4, 7, 0.8, mat('#dcdedd', 0.4)); } },
  toilet: { n: 'Toilet', cat: 'Bathroom', w: 38, d: 56, h: 82, c: '#fbfbfa', c2: '#fbfbfa', make: (g, i) => { const z = -i.d / 2; lathe(g, [[0, 0], [9, 0.5], [13.5, 6], [17, 15], [18.4, 21], [17.6, 21.8], [0, 21.8]], M.ceramic, 0, 20, z + 30, 1.32); box(g, 0, 24, z + 7, 32, 17, 14, M.ceramic, 3); disc(g, 0, 41.6, z + 30, 37, 48, 1.8, M.ceramic); disc(g, 0, 43.2, z + 31, 23, 31, 0.5, mat('#c9d2d2', 0.15)); box(g, 0, 0, z + 1.5, 46, i.h + 30, 3, M.white); box(g, 0, 98, z + 3.4, 20, 13, 1, M.steel, 0.3); } },
  basin: { n: 'Basin', cat: 'Bathroom', w: 80, d: 48, h: 86, c: '#a98560', c2: '#eeedea', make: (g, i) => { const n = i.w > 105 ? 2 : 1; box(g, 0, 42, 0, i.w - 1, i.h - 46, i.d - 2, fin('front', i.c), 0.6); box(g, 0, 58, i.d / 2 - 0.6, i.w - 2, 0.8, 1, mat('#2b2a29')); box(g, 0, i.h - 4, 0, i.w, 4, i.d, fin('stone', i.c2), 0.5); for (let k = 0; k < n; k++) { const x = (k - (n - 1) / 2) * i.w / 2; bowlOf(g, x, i.h - 1, 2); spout(g, x, i.h, -i.d / 2 + 5); } } },
  shower: { n: 'Shower', cat: 'Bathroom', w: 90, d: 90, h: 205, c: '#fbfbfa', c2: '#8f9294', make: (g, i) => { box(g, 0, 0, 0, i.w, 3, i.d, M.ceramic, 1); const s = i.m ? -1 : 1, p = box(g, s * (i.w / 2 - 0.5), 3, 0, 0.8, i.h - 6, i.d, M.glass); p.castShadow = false; box(g, s * (i.w / 2 - 0.5), i.h - 4, 0, 2, 3, i.d, M.steel); box(g, 0, 100, -i.d / 2 + 2, 26, 4, 5, M.steel, 1); cyl(g, 10, 104, -i.d / 2 + 5, 0.9, 0.9, 96, M.steel, 12); const o = cyl(g, 10, 199, -i.d / 2 + 5, 0.9, 0.9, 30, M.steel, 12); o.rotation.x = Math.PI / 2; o.position.set(0.1, 2, (-i.d / 2 + 20) / 100); disc(g, 10, 196, -i.d / 2 + 34, 24, 24, 1.2, M.steel); } },
  bath: { n: 'Bath', cat: 'Bathroom', w: 170, d: 75, h: 58, c: '#fbfbfa', c2: '#8f9294', make: (g, i) => { const t = 6; for (const [x, z, w, d] of [[0, -i.d / 2 + t / 2, i.w, t], [0, i.d / 2 - t / 2, i.w, t], [-i.w / 2 + t / 2, 0, t, i.d], [i.w / 2 - t / 2, 0, t, i.d]]) box(g, x, 0, z, w, i.h, d, M.ceramic, 2); box(g, 0, 0, 0, i.w - 8, 16, i.d - 8, M.ceramic, 1); box(g, -i.w / 2 + 3, i.h, 0, 4, 9, 14, M.steel, 1); box(g, -i.w / 2 + 9, i.h + 5, 0, 14, 2.4, 3, M.steel, 1); } },
  fireplace: { n: 'Fireplace', cat: 'Living', w: 140, d: 40, h: 260, c: '#f1efeb', c2: '#3a3632', make: (g, i) => { const H = HOUSE.ceilingCm, m = fin('plaster', i.c), w = Math.min(92, i.w - 34), z = i.d / 2; box(g, 0, 0, -1, i.w, 42, i.d - 2, m); box(g, 0, 98, -1, i.w, H - 98, i.d - 2, m); for (const s of [-1, 1]) box(g, s * (i.w + w) / 4, 42, -1, (i.w - w) / 2, 56, i.d - 2, m); box(g, 0, 42, -i.d / 4, w, 56, 4, mat('#120f0d', 0.8)); const q = add(g, new THREE.PlaneGeometry((w - 6) / 100, 0.5), fireMat, 0, 70, z - 9); q.castShadow = false; for (const [x, y, a, b] of [[0, 40, w + 6, 3], [0, 97, w + 6, 3]]) box(g, x, y, z - 1.5, a, b, 4, mat(i.c2, 0.5), 0.3); for (const s of [-1, 1]) box(g, s * (w / 2 + 1.5), 42, z - 1.5, 3, 56, 4, mat(i.c2, 0.5), 0.3); } },
  stairs: { n: 'Stairs', cat: 'Other', w: 90, d: 300, h: 260, c: '#f1efeb', c2: '#94887b', make: (g, i) => { const H = HOUSE.ceilingCm, n = Math.max(3, Math.round(H / 18.5)), t = i.d / n; for (let k = 0; k < n; k++) { const y = (k + 1) * H / n, z = i.d / 2 - (k + 0.5) * t, low = Math.max(0, y - 34); box(g, 0, low, z, i.w, y - low - 3, t + 0.4, M.white); box(g, 0, y - 3, z + 1.4, i.w, 3, t + 2.6, fin('wood', i.c2), 0.4); } } },
  radiator: { n: 'Radiator', cat: 'Other', w: 100, d: 10, h: 60, y: 12, c: '#f4f4f2', c2: '#f4f4f2', make: (g, i) => { const n = Math.round(i.w / 6), m = mat(i.c, 0.4); for (let k = 0; k < n; k++) box(g, (k + 0.5 - n / 2) * i.w / n, 0, 0, i.w / n - 1.4, i.h, i.d - 3, m, 1); box(g, 0, 4, -1, i.w - 2, i.h - 8, 3, m); } },
  column: { n: 'Column or chimney', cat: 'Other', w: 35, d: 35, h: 260, c: '#f1efeb', c2: '#f1efeb', make: (g, i) => { box(g, 0, 0, 0, i.w, HOUSE.ceilingCm, i.d, fin('plaster', i.c)); } }
};
for (const [t, c] of Object.entries(FIXED)) CATALOG[t] = { f: 'paint', f2: 'paint', ...c, fixed: 1, hide: 1 };

const hood = (g, x, y, z, r1, r2, h, m) => { const o = add(g, skin(new THREE.CylinderGeometry(r1 / 100, r2 / 100, h / 100, 36, 1, true), true), m, x, y + h / 2, z); add(g, new THREE.SphereGeometry(0.035, 12, 10), glowBulb(), x, y + h * 0.5, z); return o; };
const glowBulb = () => shadeCache.bulb ??= new THREE.MeshStandardMaterial({ color: '#fff3dc', emissive: '#ffdca8', emissiveIntensity: 0.3 });

// ---------- Doors
const GLAZING = { solid: ['Solid, no glass'], plain: ['One pane'], rail: ['One crossbar'], bars: ['Three crossbars'], grid: ['Small panes'], lattice: ['Fine lattice'], arch: ['Arched pane'] };
const OPENING = { slide: 'Slides along the wall', bypass: 'Slides inside the opening', double: 'Pair of hinged doors', hinge: 'Hinged door' };
CATALOG.door.p = GLAZING; CATALOG.door.k = OPENING;
function buildDoor(root, i) {
  const g = new THREE.Group(), kind = OPENING[i.k] ? i.k : 'hinge', open = (i.o ?? 0) / 100, m = A(i), hm = B(i), gl = glassMat(GLASS[i.g] ? i.g : 'frosted'), t = i.ft ?? 4, H = i.h, W = i.w, ceil = HOUSE.ceilingCm;
  root.add(g); if (i.m) g.scale.x = -1;
  // lining around the opening, and a plain panel from the door head up to the ceiling
  for (const s of [-1, 1]) box(g, s * (W / 2 - 1), 0, 0, 2, H, i.d + 3, m, 0.3);
  box(g, 0, H - 2, 0, W, 2, i.d + 3, m, 0.3);
  if (!i.fit && i.y < 1 && ceil - H < 80 && ceil - H > 2) box(g, 0, H, 0, W, ceil - H - 0.3, Math.max(4, i.d - 1), fin('plaster', '#f1efeb'));
  // one leaf, hung from its left edge
  const leaf = (lw, handle = 1) => {
    const L = new THREE.Group(), lh = H - 4, th = 3.6, p = GLAZING[i.p] ? i.p : 'plain';
    if (p === 'solid') {
      box(L, lw / 2, 0, 0, lw, lh, th, m, 0.4); const e = Math.min(12, lw * 0.16); if (lw > 40) for (const s of [-1, 1]) for (const [a, b] of [[12, lh * 0.4], [lh * 0.4 + 11, lh - 12]]) for (const [x, y, w, h] of [[lw / 2, a, lw - e * 2, 1.4], [lw / 2, b - 1.4, lw - e * 2, 1.4], [e + 0.7, a, 1.4, b - a], [lw - e - 0.7, a, 1.4, b - a]]) box(L, x, y, s * th / 2, w, h, 1, m, 0.2);
    } else { const pane = box(L, lw / 2, t * 0.6, 0, lw - t * 1.2, lh - t * 1.2, 0.9, gl); pane.castShadow = false; pane.renderOrder = 3; }
    if (p === 'solid') { /* nothing to glaze */ } else if (p === 'arch') {
      const s = new THREE.Shape([[0, 0], [lw, 0], [lw, lh], [0, lh]].map(q => new THREE.Vector2(q[0] / 100, q[1] / 100))), a = t * 1.5, r = (lw - 2 * a) / 2, h = new THREE.Path(), top = (lh - a - r) / 100;
      h.moveTo(a / 100, a * 1.6 / 100); h.lineTo(a / 100, top); h.absarc(lw / 200, top, r / 100, Math.PI, 0, true); h.lineTo((lw - a) / 100, a * 1.6 / 100); h.closePath(); s.holes.push(h);
      const o = add(L, skin(new THREE.ExtrudeGeometry(s, { depth: th / 100, bevelEnabled: false, curveSegments: 24 })), m, 0, 0, -th / 2); o.castShadow = true; box(L, lw / 2, 92, 0, lw - 2 * a, 2.6, 2.4, m, 0.3);
    } else {
      for (const x of [t / 2, lw - t / 2]) box(L, x, 0, 0, t, lh, th, m, 0.3);
      box(L, lw / 2, 0, 0, lw - t * 2, t * 1.5, th, m, 0.3); box(L, lw / 2, lh - t, 0, lw - t * 2, t, th, m, 0.3);
      const bx = Math.max(1, t * 0.42), row = y => box(L, lw / 2, y, 0, lw - t * 2, bx, 2.4, m), col = x => box(L, x, t, 0, bx, lh - t * 2, 2.4, m);
      if (p === 'rail') row(94); if (p === 'bars') for (const k of [1, 2, 3]) row(lh * k / 4); if (lw < 30) { for (let k = 1; k < 5; k++) if (p === 'grid' || p === 'lattice') row(lh * k / 5); } else if (p === 'grid') { for (let k = 1; k < 5; k++) row(lh * k / 5); const n = Math.max(2, Math.round(lw / 32)); for (let k = 1; k < n; k++) col(lw * k / n); }
      if (p === 'lattice' && lw >= 30) { const n = Math.max(3, Math.round(lw / 17)); for (let k = 1; k < n; k++) col(lw * k / n); for (let k = 1; k < 8; k++) row(lh * k / 8); }
    }
    if (handle) for (const s of [-1, 1]) { const x = handle > 0 ? lw - t * 0.5 : t * 0.5, hh = kind === 'hinge' || kind === 'double' ? 26 : 46; box(L, x, 104 - hh / 2, s * (th / 2 + (kind === 'slide' ? 1 : 2.6)), 1.6, hh, kind === 'slide' ? 1 : 1.6, hm, 0.5); if (kind !== 'slide') for (const q of [-1, 1]) box(L, x, 103 + q * (hh / 2 - 3), s * (th / 2 + 1), 1.2, 1.2, 2, hm); }
    g.add(L); L.position.y = 0.01; return L;
  };
  const at = (L, x, z = 0) => L.position.set((x - W / 2) / 100, 0.01, z / 100);
  if (kind === 'slide') {
    const n = W > 110 ? 2 : 1, lw = (W + 4 * n) / n, z = i.d / 2 + 4;
    for (let k = 0; k < n; k++) at(leaf(lw, k === n - 1 ? 1 : 0), -2 + k * (lw - 4) + open * (-lw + 6 - k * (lw - 4)) * 1, z + k * 4.6);
    box(g, -lw / 2 + 1, H - 1, z + 1, W + lw, 4, 8, i.rail ? hm : m, 0.4);
  } else if (kind === 'bypass') {
    const lw = W / 2; at(leaf(lw, 0), 0, -2.2); at(leaf(lw + 3, -1), (lw - 3) * (1 - open) + 2 * open, 2.4); box(g, 0, H - 5, 0, W - 4, 3, 9, m, 0.3);
  } else if (kind === 'double') {
    const lw = W / 2 - 2; const a = leaf(lw), b = leaf(lw); at(a, 2); a.rotation.y = open * 1.52; b.scale.x = -1; at(b, W - 2); b.rotation.y = -open * 1.52;
  } else {
    const side = W > 95 ? W - 84 : 0, lw = W - side - 3, a = leaf(lw); at(a, 1.8); a.rotation.y = open * 1.5;
    if (side) at(leaf(side, 0), W - side - 1);
  }
}

const canvas = document.getElementById('view');
THREE.ColorManagement.legacyMode = false;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false; // redrawn only when something moves, see stale()
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const stale = () => { renderer.shadowMap.needsUpdate = true; };
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene();
// The model of one home. loadHouse() clears the last one and builds the next; lights, sky and materials are shared.

const random = rand;
const sized = (px, py, metres, draw) => {
  const c = document.createElement('canvas'); c.width = px; c.height = py;
  draw(c.getContext('2d'), px, py, random(77));
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / metres[0], 1 / metres[1]); t.anisotropy = 8;
  return t;
};
// Floorboards: 20 cm wide, 160 cm long, each cut from a different piece of the same drawn timber, with bevelled joints.
function boards() {
  const S = TEX * 4, w = finishMaps('wood'), T = TEX, tone = w.map.image.data, R = random(77), cols = 16, m = 3.2, d = new Uint8Array(S * S * 4), h = new Float32Array(S * S), sum = [0, 0, 0], blot = fbm(161, 16, 6, 4);
  const plank = Array.from({ length: cols }, () => ({ off: R(), a: [0, 1].map(() => ({ u: R() * T, v: R() * T, k: 0.8 + R() * 0.3, warm: (R() - 0.5) * 0.09 })) }));
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const c = x * cols / S | 0, p = plank[c], along = fract(y / S + p.off) * 2, q = p.a[along | 0], ex = fract(x * cols / S) * 20, ey = fract(along) * 160;
    const u = Math.floor(q.u + y / S * m / 1.5 * T) % T, v = Math.floor(q.v + x / S * m / 0.45 * T) % T, i = y * S + x;
    const edge = Math.min(ex, 20 - ex, ey, 160 - ey), gap = smooth(0, 0.35, edge), g = 0.35 + 0.65 * tone[(v * T + u) * 4 + 1] / 255 / w.mean[1], t = clamp01(g * q.k * (0.72 + blot(x / S, y / S) * 0.5) * (0.35 + 0.65 * gap) * 0.62);
    h[i] = gap * 1.4 + w.h[v * T + u] * 0.35;
    [t * (1 + q.warm), t, t * (1 - q.warm)].forEach((e, k) => { d[i * 4 + k] = Math.min(255, e * 255); sum[k] += e; }); d[i * 4 + 3] = 255;
  }
  return { map: dataTex(d, S, [m, m]), normalMap: dataTex(normalFrom(h, S, 0.9), S, [m, m]), mean: sum.map(e => e / (S * S)) };
}
const plankMaps = boards();
const floorColour = (c, hex) => { c.set(hex); c.setRGB(c.r / plankMaps.mean[0], c.g / plankMaps.mean[1], c.b / plankMaps.mean[2]); return c; };
// Large stone tiles: cloudy concrete, each tile a shade apart, with recessed grout.
function tiles(base, cm, grout = 0.55) {
  const S = TEX * 2, w = finishMaps('concrete'), T = TEX, tone = w.map.image.data, R = random(31), m = cm / 50, d = new Uint8Array(S * S * 4), h = new Float32Array(S * S), k4 = [0, 1, 2, 3].map(() => ({ u: R() * T | 0, v: R() * T | 0, k: 0.93 + R() * 0.12 })), sum = [0, 0, 0];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const a = x * 2 / S | 0, b = y * 2 / S | 0, q = k4[b * 2 + a], ex = fract(x * 2 / S) * cm, ey = fract(y * 2 / S) * cm, e = Math.min(ex, cm - ex, ey, cm - ey), gap = smooth(0.12, 0.38, e), i = y * S + x;
    const j = ((Math.floor(y / S * m / 1.6 * T) + q.v) % T) * T + (Math.floor(x / S * m / 1.6 * T) + q.u) % T; h[i] = gap * 1.6 + w.h[j] * 0.3;
    for (let k = 0; k < 3; k++) { const c = clamp01(tone[j * 4 + k] / 255 / w.mean[k] * q.k * 0.7) * (gap + (1 - gap) * grout); d[i * 4 + k] = c * 255; sum[k] += c; } d[i * 4 + 3] = 255;
  }
  const o = new THREE.MeshStandardMaterial({ map: dataTex(d, S, [m, m]), normalMap: dataTex(normalFrom(h, S, 0.8), S, [m, m]), roughness: 0.55 }); o.color.set(base); o.color.setRGB(o.color.r / sum[0] * S * S, o.color.g / sum[1] * S * S, o.color.b / sum[2] * S * S);
  return o;
}
// Kitchen fronts: the drawn timber turned upright
const upright = c => {
  const m = fin('front', c).clone();
  for (const k of ['map', 'normalMap']) { m[k] = m[k].clone(); m[k].rotation = Math.PI / 2; m[k].repeat.set(1 / 1.5, 1 / 0.6); m[k].needsUpdate = true; }
  m.color.lerp(new THREE.Color(c), 0.35); m.roughness = 0.6; return m;
};
const FLOORS = { greyoak: ['Grey oak', '#94887b'], lightoak: ['Light oak', '#cfb48e'], honey: ['Honey oak', '#b98650'], walnut: ['Dark walnut', '#6d4c36'], white: ['Whitewashed', '#d9d3c9'] };
const WHITE = '#f1efeb';
const M = {
  tile: tiles('#a19b92', 80, 1.25), terrace: tiles('#b4b5b3', 60),
  marble: fin('marble', '#ecebe8'), grain: upright('#cfc8bc'), wood: new THREE.MeshStandardMaterial({ map: plankMaps.map, normalMap: plankMaps.normalMap, roughness: 0.52 }),
  out: mat('#e9e6df'), top: mat('#30383b'), over: mat('#9cc3cf'), white: mat('#f5f4f1'), frame: mat('#f2f2f0', 0.5), stone: mat('#eeedea', 0.22),
  black: mat('#15161a', 0.25), steel: mat('#8f9294', 0.35, 0.5), metal: mat('#6d6258', 0.5, 0.3), ceramic: mat('#fbfbfa', 0.2),
  glass: new THREE.MeshStandardMaterial({ color: '#bcd6dc', transparent: true, opacity: 0.16, roughness: 0.05, depthWrite: false }),
  ceiling: new THREE.MeshStandardMaterial({ color: '#f4f2ee', emissive: '#f4efe6', roughness: 1 })
};
floorColour(M.wood.color, FLOORS.greyoak[1]);
const wallMaps = finishMaps('plaster');
const wallColour = (c, hex) => { c.set(hex); return c.multiplyScalar(1 / wallMaps.mean[1]); };
// Painted plaster, a touch darker where it meets the floor and ceiling, as real corners are.
const ceilAt = { value: 2.6 }, paints = {};
function paintMat() {
  const m = new THREE.MeshStandardMaterial({ map: wallMaps.map, normalMap: wallMaps.normal, roughness: 0.93 });
  wallColour(m.color, WHITE);
  m.onBeforeCompile = s => {
    s.uniforms.ceilAt = ceilAt;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vUp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvUp = (modelMatrix * vec4(position, 1.0)).y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vUp;\nuniform float ceilAt;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 1.0 - 0.2 * exp(-vUp * 9.0) - 0.16 * exp(-max(ceilAt - vUp, 0.0) * 7.0);');
  };
  return m;
}
const matOf = n => typeof n === 'object' ? mat(n.c, n.rough ?? 0.85, n.metal ?? 0) : n.startsWith('paint:') ? paints[n.slice(6)] ?? M.white : M[n] ?? M.white;

function solid(parent, r, y0, y1, m) {
  const [x0, z0, x1, z1] = r.map(v => v / 100), a = y0 / 100, b = y1 / 100;
  const geo = new THREE.BoxGeometry(x1 - x0, b - a, z1 - z0).translate((x0 + x1) / 2, (a + b) / 2, (z0 + z1) / 2);
  const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    if (Math.abs(n.getX(i)) > 0.5) uv.setXY(i, p.getZ(i), p.getY(i));
    else if (Math.abs(n.getY(i)) > 0.5) uv.setXY(i, p.getX(i), p.getZ(i));
    else uv.setXY(i, p.getX(i), p.getY(i));
  }
  const o = new THREE.Mesh(geo, m);
  o.castShadow = o.receiveShadow = true;
  parent.add(o);
  return o;
}

const shell = new THREE.Group(), fixed = new THREE.Group(), overhead = new THREE.Group(), furniture = new THREE.Group(), outside = new THREE.Group();
scene.add(shell, fixed, overhead, furniture, outside);
let outer = [];

function buildWall(w) {
  const g = new THREE.Group(), t = w.t / 2, CEIL = HOUSE.ceilingCm; shell.add(g);
  g.position.set(w.a[0] / 100, 0, w.a[1] / 100); g.rotation.y = Math.atan2(-w.u[1], w.u[0]);
  if (w.out) outer.push({ g, w, n: new THREE.Vector2(...w.out), c: new THREE.Vector2((w.a[0] + w.b[0]) / 200, (w.a[1] + w.b[1]) / 200) });
  for (const p of wallPieces(w, HOUSE)) solid(g, [p.a, -t, p.b, t], p.y0, p.y1, p.mats.map(matOf));
  for (const o of w.open ?? []) {
    const a = o.at - o.w / 2, b = o.at + o.w / 2, lo = o.y0, hi = Math.min(o.y1, CEIL - 1);
    if (o.k === 'door' || o.k === 'gap') { // plain white lining
      if (o.k === 'gap') { for (const x of [[a, a + 1.5], [b - 1.5, b]]) solid(g, [x[0], -t - 0.4, x[1], t + 0.4], 0, hi, M.frame); solid(g, [a, -t - 0.4, b, t + 0.4], hi - 1.5, hi, M.frame); }
      continue;
    }
    const n = panes(o), bar = (p, q, y0, y1, d = 3) => solid(g, [p, -d, q, d], y0, y1, M.frame);
    bar(a, b, lo, lo + 6); bar(a, b, hi - 6, hi);
    for (let k = 0; k <= n; k++) { const p = a + (b - a) * k / n; bar(Math.max(a, p - 4), Math.min(b, p + 4), lo, hi); }
    const pane = solid(g, [a, -0.5, b, 0.5], lo + 6, hi - 6, M.glass); pane.castShadow = false; pane.userData.through = true;
    if (lo > 20 && w.out) { const s = w.out[0] * w.n[0] + w.out[1] * w.n[1] > 0 ? -1 : 1; solid(g, [a - 3, s > 0 ? 0 : -t - 4, b + 3, s > 0 ? t + 4 : 0], lo - 2.5, lo, M.frame); } // window board on the room side
  }
}
// Flat floor or ceiling with any outline
function plate(parent, poly, y0, y1, m) {
  const s = new THREE.Shape(poly.map(p => new THREE.Vector2(p[0] / 100, -p[1] / 100)));
  const geo = new THREE.ExtrudeGeometry(s, { depth: (y1 - y0) / 100, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, y0 / 100, 0);
  const p = geo.attributes.position, uv = geo.attributes.uv; for (let k = 0; k < p.count; k++) uv.setXY(k, p.getX(k), p.getZ(k));
  const o = new THREE.Mesh(geo, m); o.castShadow = o.receiveShadow = true; parent.add(o); return o;
}
const FLOOR_MAT = { wood: M.wood, tile: M.tile, terrace: M.terrace, carpet: fin('wool', '#cfc8bd') };
const slab = (pts, z0, z1, m) => {
  const s = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0] / 100, p[1] / 100)));
  const o = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: (z1 - z0) / 100, bevelEnabled: false }).translate(0, 0, z0 / 100), m);
  o.castShadow = o.receiveShadow = true; fixed.add(o);
};
const fx = (r, y0, y1, m) => solid(fixed, r, y0, y1, m);
const wellRemoved = o => { o.traverse(q => { if (q.geometry && q.geometry !== poolGeo) q.geometry.dispose(); }); o.clear(); };

// Parts of a home that was modelled by hand, stored in its file as plain numbers
const PART = {
  box: p => { const o = fx(p.r, p.y0, p.y1, matOf(p.m)); if (p.m === 'glass') { o.castShadow = false; o.userData.through = true; } },
  prism: p => slab(p.pts, p.z0, p.z1, matOf(p.m)),
  tap: p => { const g = new THREE.Group(); fixed.add(g); cyl(g, p.x, 92, p.z, 1.4, 1.6, 26, M.steel); const o = add(g, new THREE.TorusGeometry(0.08, 0.013, 8, 16, Math.PI), M.steel, p.x + p.dx * 8, 118, p.z + p.dz * 8); if (p.dz) o.rotation.y = Math.PI / 2; },
  basin: p => bowlOf(fixed, p.x, p.y, p.z),
  toilet: p => { const g = new THREE.Group(); fixed.add(g); CATALOG.toilet.make(g, { d: 56, h: 82 }); g.position.set(p.x / 100, 0, (p.wall + p.s * 28) / 100); if (p.s < 0) g.rotation.y = Math.PI; },
  mirror: p => { const o = add(fixed, new THREE.CylinderGeometry(0.5, 0.5, 0.03, 40), mat('#dfe7ea', 0.05, 0.6), p.x, p.y, p.z); o.rotation.z = Math.PI / 2; o.scale.set(1.2, 1, 0.8); },
  fire: p => { const o = new THREE.Mesh(new THREE.PlaneGeometry(p.w / 100, p.h / 100), fireMat); o.rotation.y = p.r * Math.PI / 180; o.position.set(p.x / 100, p.y / 100, p.z / 100); fixed.add(o); }
};

function loadHouse(H) {
  HOUSE = H; ceilAt.value = H.ceilingCm / 100;
  for (const g of [shell, fixed, overhead]) wellRemoved(g);
  outer = [];
  for (const k of Object.keys(paints)) { paints[k].dispose(); delete paints[k]; }
  for (const r of H.rooms) paints[r.id] = paintMat();
  H.walls.forEach(buildWall);
  const C = H.custom, ground = o => { o.castShadow = false; o.userData.ground = true; };
  if (C?.floors) for (const f of C.floors) ground(solid(shell, f.r, f.y - 4, f.y, matOf(f.m)));
  else {
    for (const r of H.rooms) for (const p of r.polys) ground(plate(shell, p, -4, 0, FLOOR_MAT[r.floor] ?? M.wood));
    // the strip under each doorway, which reaches past the rooms on outside walls
    for (const w of H.walls) for (const o of w.open ?? []) if (!o.y0) ground(plate(shell, boxPoly(...o0(w, o), o.w, w.t, facing(w.n)), -4, -0.15, M.wood));
  }
  if (C?.ceiling) solid(overhead, C.ceiling, H.ceilingCm, H.ceilingCm + 10, M.ceiling);
  else for (const r of H.rooms) if (r.k !== 'outdoor') for (const p of r.polys) plate(overhead, p, H.ceilingCm, H.ceilingCm + 10, M.ceiling);
  for (const b of C?.beams ?? []) solid(overhead, b, H.ceilingCm - 25, H.ceilingCm, M.ceiling);
  for (const p of C?.parts ?? []) PART[p.k]?.(p);
  for (const i of H.fixed) { const g = new THREE.Group(); CATALOG[i.t].make(g, i); if (i.m && i.t !== 'shower') g.scale.x = -1; join(g); g.position.set(i.x / 100, i.y / 100, i.z / 100); g.rotation.y = i.r * Math.PI / 180; fixed.add(g); }
  const f = C?.parts?.find(p => p.k === 'fire') ?? H.fixed.find(i => i.t === 'fireplace');
  fireLight.visible = !!f; if (f) { const q = toWorld(f.x, f.z, f.r, 0, f.t ? f.d / 2 + 40 : 50); fireLight.position.set(q[0] / 100, 0.75, q[1] / 100); }
  bulbs.forEach(b => scene.remove(b));
  bulbs = H.bulbs.map(([x, z]) => { const l = new THREE.PointLight('#ffe0b5', 0, 7, 1.4); l.position.set(x / 100, 2.2, z / 100); scene.add(l); return l; });
  const [cx, cz] = H.centre.map(v => v / 100), R = Math.max(7, H.size / 200 * 1.35 + 1);
  outside.position.set(cx, 0, cz); bushes.scale.set(Math.max(1, R / 11), 1, Math.max(1, R / 11));
  Object.assign(sun.shadow.camera, { left: -R, right: R, top: R, bottom: -R }); sun.shadow.camera.updateProjectionMatrix(); sun.target.position.set(cx, 0, cz);
  fillA.position.set(-3, 1, 1.5); fillB.position.set(2, 0.6, -4);
  shadeFloor(H);
}
const o0 = (w, o) => along(w.a, w.u, o.at);

// The fire: logs and flames behind the glass, and the warm light it throws into the room
const flames = canvasTex(640, 400, (x, w, h) => {
  const R = rand(12); x.fillStyle = '#0e0a08'; x.fillRect(0, 0, w, h);
  let g = x.createRadialGradient(w / 2, h, 10, w / 2, h * 0.95, w * 0.52); g.addColorStop(0, 'rgba(255,150,50,.95)'); g.addColorStop(0.45, 'rgba(190,60,15,.5)'); g.addColorStop(1, 'rgba(40,10,4,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h);
  x.globalCompositeOperation = 'lighter';
  for (let k = 0; k < 60; k++) {
    const u = (R() + R() + R()) / 3, cx = w * (0.08 + u * 0.84), tall = h * (0.28 + R() * 0.5) * (1 - Math.abs(u - 0.5) * 1.3), b = 14 + R() * 26, lean = (R() - 0.5) * 60, y = h * 0.9;
    g = x.createLinearGradient(0, y, 0, y - tall); g.addColorStop(0, 'rgba(255,190,90,.42)'); g.addColorStop(0.4, 'rgba(255,120,30,.3)'); g.addColorStop(1, 'rgba(170,30,5,0)'); x.fillStyle = g;
    x.beginPath(); x.moveTo(cx - b, y); x.bezierCurveTo(cx - b * 1.3, y - tall * 0.45, cx + lean * 0.4 - b * 0.3, y - tall * 0.6, cx + lean, y - tall); x.bezierCurveTo(cx + lean * 0.5 + b * 0.5, y - tall * 0.55, cx + b * 1.3, y - tall * 0.4, cx + b, y); x.fill();
  }
  x.globalCompositeOperation = 'source-over'; x.lineCap = 'round';
  for (const [a, b, c, d, t] of [[0.16, 0.92, 0.6, 0.86, 44], [0.42, 0.88, 0.86, 0.93, 46], [0.3, 0.8, 0.7, 0.82, 36]]) { x.strokeStyle = '#1c100a'; x.lineWidth = t; x.beginPath(); x.moveTo(a * w, b * h); x.lineTo(c * w, d * h); x.stroke(); x.strokeStyle = 'rgba(255,110,30,.75)'; x.lineWidth = 3; for (let k = 0; k < 9; k++) { const q = R(), X = (a + (c - a) * q) * w, Y = (b + (d - b) * q) * h + (R() - 0.5) * t * 0.7; x.beginPath(); x.moveTo(X, Y); x.lineTo(X + 14 + R() * 26, Y + (R() - 0.5) * 5); x.stroke(); } }
  for (let k = 0; k < 50; k++) { x.fillStyle = `rgba(255,${150 + R() * 80 | 0},70,${R() * 0.8})`; x.fillRect(R() * w, h * (0.15 + R() * 0.7), 1.5, 1.5 + R() * 2); }
});
const fireMat = new THREE.MeshBasicMaterial({ map: flames, toneMapped: false });
const fireLight = new THREE.PointLight('#ff9850', 0, 4.6, 1.5); scene.add(fireLight);
const ground = add(outside, new THREE.CircleGeometry(60, 48), fin('grass', '#7d8c5e'), 0, -12, 0);
{ const u = ground.geometry.attributes.uv; for (let k = 0; k < u.count; k++) u.setXY(k, u.getX(k) * 120, u.getY(k) * 120); }
ground.rotation.x = -Math.PI / 2; ground.castShadow = false;
const bushes = new THREE.Group(); outside.add(bushes);
{
  // Olive and oak scrub: clouds of small leaf cards, lighter on top
  const R = random(5), kinds = ['#76835a', '#8b9674', '#5f7048'].map(c => leafMat(c)), lists = [[], [], []], leaf = new THREE.PlaneGeometry(1, 0.6);
  for (let k = 0; k < 72; k++) {
    const turn = R() * 6.283, far = 1350 + R() * 1300, x = Math.cos(turn) * far, z = Math.sin(turn) * far, s = 60 + R() * 120, L = lists[k % 3], tall = 0.9 + R() * 0.7;
    for (let j = 0; j < 560; j++) { const a = R() * 6.283, e = Math.acos(1 - R()), r = s * (0.82 + R() * 0.24); L.push({ m: place((x + Math.cos(a) * Math.sin(e) * r) / 100, (Math.cos(e) * r * tall) / 100 - 0.1, (z + Math.sin(a) * Math.sin(e) * r) / 100, R() * 6.28, R() * 2 - 0.5, s * 0.0011, R() * 3), k: 0.45 + Math.cos(e) * 0.55 + R() * 0.25 }); }
    const core = add(bushes, new THREE.SphereGeometry(s / 100 * 0.9, 12, 8), mat('#465236', 1), x, -10, z); core.scale.y = tall; core.castShadow = false;
  }
  lists.forEach((l, k) => { scatter(bushes, leaf, kinds[k], l).castShadow = false; });
}
const SKY = {
  day: { fire: 0.3, top: '#7fb0d6', low: '#e6eef0', hill: '#8a9c86', near: '#66775a', cloud: '255,255,255', sun: ['#ffefd4', 2.5], pos: [-7, 12, 9], hemi: ['#fffaf2', '#ecdfce', 0.42], env: ['#eeeee9', '#dccdb9', 0.72], fill: 0.24, bulb: 0, lamp: 0, glow: 0.12, ceil: 0.24, exp: 0.8, clear: '#d6e4e8' },
  sunset: { fire: 0.75, top: '#8ba3bd', low: '#ffc263', hill: '#7b7460', near: '#4f5640', cloud: '255,205,150', sun: ['#ffb468', 2.6], pos: [-6, 4.6, 13], hemi: ['#ffeeda', '#d8c0a6', 0.52], env: ['#ffdcae', '#bb9c7c', 0.62], fill: 0.2, bulb: 0.14, lamp: 0.7, glow: 0.8, ceil: 0.06, exp: 0.78, clear: '#ecd2b2' },
  night: { fire: 1.5, top: '#0d1626', low: '#25354a', hill: '#161f28', near: '#0e1510', cloud: '60,78,104', sun: ['#9fb8e0', 0.1], pos: [6, 12, -4], hemi: ['#8ea2c4', '#51473f', 0.12], env: ['#39465c', '#4a3a2c', 0.22], fill: 0.03, bulb: 0.42, lamp: 1.5, glow: 1.5, ceil: 0, exp: 1.05, clear: '#1b2632' }
};
const skyMesh = add(outside, new THREE.CylinderGeometry(55, 55, 40, 48, 1, true), new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false }), 0, 800, 0);
skyMesh.castShadow = skyMesh.receiveShadow = false;
skyMesh.material.toneMapped = false;
const skyMap = s => {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 1024;
  const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 700), R = random(19); g.addColorStop(0, s.top); g.addColorStop(1, s.low);
  x.fillStyle = g; x.fillRect(0, 0, 2048, 1024);
  for (let k = 0; k < 260; k++) { const Y = 330 + R() * 300, r = 40 + R() * 150; x.fillStyle = `rgba(${s.cloud},${0.03 + R() * 0.05})`; for (const o of [0, -2048, 2048]) { x.beginPath(); x.ellipse(R() * 6 + k * 8 + o, Y, r, r * 0.09, 0, 0, 7); x.fill(); } }
  const far = new THREE.Color(s.low), near = new THREE.Color(s.near), hill = new THREE.Color(s.hill);
  [[640, 20, 5, hill.clone().lerp(far, 0.55), 1], [664, 16, 7, hill.clone().lerp(far, 0.25), 3], [690, 12, 11, hill.clone().lerp(near, 0.5), 6], [716, 8, 13, near, 11]].forEach(([y, a, f, col, tree], k) => {
    x.fillStyle = '#' + col.getHexString(); x.beginPath(); x.moveTo(0, 1024);
    for (let q = 0; q <= 2048; q += 3) { const t = q / 2048 * 6.2832; x.lineTo(q, y + Math.sin(t * f + k) * a * 0.6 + Math.sin(t * (f * 2 + 1) + k * 3) * a * 0.4 - R() * tree); }
    x.lineTo(2048, 1024); x.fill();
  });
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t;
};
// Soft reflections: a small studio with a bright window side, baked once for each time of day.
const pmrem = new THREE.PMREMGenerator(renderer), envs = {};
const envFor = name => envs[name] ??= (() => {
  const [sky, floor, k] = SKY[name].env, s = new THREE.Scene(), c = document.createElement('canvas'); c.width = 8; c.height = 128;
  const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, '#fff'); g.addColorStop(0.5, sky); g.addColorStop(0.62, floor); g.addColorStop(1, shadeOf(floor, 0.6)); x.fillStyle = g; x.fillRect(0, 0, 8, 128);
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding;
  s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 24, 16), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, color: new THREE.Color().setScalar(k * 0.62), toneMapped: false })));
  for (const [px, pz] of [[-1, 7], [-7, -2]]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(5, 3), new THREE.MeshBasicMaterial({ color: new THREE.Color(sky).multiplyScalar(k * 3), side: THREE.DoubleSide, toneMapped: false })); w.position.set(px, 1.6, pz); w.lookAt(0, 0, 0); s.add(w); }
  return pmrem.fromScene(s, 0.03).texture;
})();
const hemi = new THREE.HemisphereLight(), sun = new THREE.DirectionalLight(), fillA = new THREE.DirectionalLight(), fillB = new THREE.DirectionalLight();
sun.castShadow = true; sun.shadow.mapSize.set(TEX * 8, TEX * 8); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.025; sun.shadow.radius = 2.5;
Object.assign(sun.shadow.camera, { near: 1, far: 60 });
scene.add(hemi, sun, sun.target, fillA, fillB);
let bulbs = [];
const lampLights = Array.from({ length: 6 }, () => { const l = new THREE.PointLight('#ffc98a', 0, 4.5, 1.5); scene.add(l); return l; });

scene.background = new THREE.Color();
function setLight(name) {
  const s = SKY[name];
  sun.color.set(s.sun[0]); sun.intensity = s.sun[1]; sun.position.set(sun.target.position.x + s.pos[0], s.pos[1], sun.target.position.z + s.pos[2]);
  hemi.color.set(s.hemi[0]); hemi.groundColor.set(s.hemi[1]); hemi.intensity = s.hemi[2];
  fillA.intensity = s.fill; fillB.intensity = s.fill * 0.6;
  fireLight.intensity = s.fire; fireMat.color.setScalar(name === 'day' ? 0.85 : 1);
  bulbs.forEach(b => { b.intensity = s.bulb; b.visible = s.bulb > 0; });
  lampLights.forEach(l => l.userData.on = s.lamp);
  for (const m of Object.values(shadeCache)) m.emissiveIntensity = s.glow;
  for (const k of ['frosted', 'reeded']) glassMat(k).emissiveIntensity = name === 'night' ? 0.01 : 0.05;
  M.ceiling.emissiveIntensity = s.ceil; scene.environment = envFor(name); renderer.toneMappingExposure = s.exp; stale();
  if (s.map) { skyMesh.material.map = s.map; scene.background.set(s.clear); return; }
  skyMesh.material.map = s.map = skyMap(s); skyMesh.material.needsUpdate = true;
  scene.background.set(s.clear);
}
let floorName = 'greyoak';
function setFloor(name) {
  if (name === floorName || !FLOORS[name]) return;
  floorColour(M.wood.color, FLOORS[name][1]); floorName = name;
}
const setPaint = paint => { for (const r of HOUSE.rooms) wallColour(paints[r.id].color, HEX.test(paint[r.id]) ? paint[r.id] : WHITE); };
const HEX = /^#[0-9a-f]{6}$/i;

// Darkening where walls and cabinets meet the floor
const dusk = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false })); dusk.renderOrder = 1; scene.add(dusk);
function shadeFloor(H) {
  const [x0, z0, x1, z1] = H.box, k = Math.min(0.5, 2000 / H.size), W = Math.ceil((x1 - x0) * k), D = Math.ceil((z1 - z0) * k), off = W + 400;
  const path = (x, p, dx = 0) => { x.moveTo((p[0][0] - x0) * k + dx, (p[0][1] - z0) * k); p.slice(1).forEach(q => x.lineTo((q[0] - x0) * k + dx, (q[1] - z0) * k)); x.closePath(); };
  dusk.material.map?.dispose();
  const t = sized(W, D, [1, 1], x => {
    x.beginPath(); for (const r of H.rooms) for (const p of r.polys) path(x, p); x.clip();
    x.shadowOffsetX = off; x.shadowColor = 'rgba(30,20,12,.62)'; x.fillStyle = '#000';
    for (const b of [9, 26]) { x.shadowBlur = b; for (const o of H.obstacles) if (!o.y0) { x.beginPath(); path(x, o.p, -off); x.fill(); } }
  });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; dusk.material.map = t; dusk.material.needsUpdate = true;
  dusk.scale.set((x1 - x0) / 100, 1, (z1 - z0) / 100); dusk.position.set((x0 + x1) / 200, 0.008, (z0 + z1) / 200);
}
// A soft pool of shade under every piece that stands on the floor
const contacts = new THREE.Group(); scene.add(contacts);
const poolMap = sized(128, 128, [1, 1], x => { x.shadowOffsetX = 500; x.shadowBlur = 24; x.shadowColor = '#000'; x.fillStyle = '#000'; x.fillRect(26 - 500, 26, 76, 76); });
const pools = [0.34, 0.6].map(o => new THREE.MeshBasicMaterial({ map: poolMap, color: '#1a120b', opacity: o, transparent: true, depthWrite: false, toneMapped: false }));
const poolGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), LEGGY = ['chair', 'woodchair', 'stool', 'table', 'round', 'coffee', 'side', 'desk', 'halfmoon', 'lounge', 'bench', 'floorlamp', 'tripod', 'arc', 'plant', 'olive'];

// An item is built from many small parts; join the ones that share a material so the whole house draws quickly.
function join(g) {
  g.updateMatrixWorld(true);
  const sets = new Map();
  g.traverse(o => { if (o.isMesh && !o.material.transparent && !o.material.transmission && !o.geometry.attributes.color) { const k = o.material.uuid + o.castShadow; sets.has(k) ? sets.get(k).push(o) : sets.set(k, [o]); } });
  const v = new THREE.Vector3(), nm = new THREE.Matrix3();
  for (const list of sets.values()) {
    if (list.length < 2) continue;
    const parts = list.map(o => o.geometry.index ? o.geometry.toNonIndexed() : o.geometry), n = parts.reduce((s, p) => s + p.attributes.position.count, 0), P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2);
    let at = 0;
    list.forEach((o, k) => {
      const a = parts[k].attributes, c = a.position.count, flip = o.matrixWorld.determinant() < 0; nm.getNormalMatrix(o.matrixWorld);
      for (let j = 0; j < c; j++) { const s = flip && j % 3 ? j + (j % 3 === 1 ? 1 : -1) : j; v.fromBufferAttribute(a.position, s).applyMatrix4(o.matrixWorld).toArray(P, (at + j) * 3); v.fromBufferAttribute(a.normal, s).applyMatrix3(nm).normalize().toArray(N, (at + j) * 3); U[(at + j) * 2] = a.uv.getX(s); U[(at + j) * 2 + 1] = a.uv.getY(s); }
      at += c; o.parent.remove(o); o.geometry.dispose();
    });
    const geo = new THREE.BufferGeometry(); for (const [k, d, s] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2]]) geo.setAttribute(k, new THREE.BufferAttribute(d, s));
    const m = new THREE.Mesh(geo, list[0].material); m.castShadow = list[0].castShadow; m.receiveShadow = true; g.add(m);
  }
}
function buildItem(i) {
  const g = new THREE.Group();
  CATALOG[i.t].make(g, i);
  join(g);
  if (i.y < 1 && i.h > 5 && i.t !== 'curtain' && i.t !== 'door') {
    const p = g.userData.pool = new THREE.Mesh(poolGeo, pools[LEGGY.includes(i.t) ? 0 : 1]), k = i.t === 'plant' || i.t === 'olive' ? 0.6 : 1; p.scale.set(i.w * k / 100 * 1.5, 1, i.d * k / 100 * 1.5); p.renderOrder = 2;
    if (i.t === 'lsofa') { // an L of shade, so the open corner stays light
      const d = Math.min(95, i.d), cw = Math.min(100, i.w / 2), q = p.clone(); p.scale.set(1, 1, 1); p.material = new THREE.MeshBasicMaterial({ visible: false });
      for (const [m, w, e, x, z] of [[p.clone(), i.w, d, 0, -(i.d - d) / 2], [q, cw, i.d - d, (i.m ? -1 : 1) * (i.w - cw) / 2, d / 2]]) { m.material = pools[1]; m.scale.set(w / 100 * 1.4, 1, e / 100 * 1.4); m.position.set(x / 100, 0, z / 100); p.add(m); }
    } contacts.add(p);
  }
  placeItem(g, i);
  g.userData.id = i.id;
  return g;
}
function dropItem(g) { furniture.remove(g); if (g.userData.pool) contacts.remove(g.userData.pool); g.traverse(o => o.geometry?.dispose()); stale(); }
function placeItem(g, i) {
  g.position.set(i.x / 100, i.y / 100, i.z / 100);
  g.rotation.y = i.r * Math.PI / 180;
  const p = g.userData.pool; if (p) { p.position.set(i.x / 100, 0.021, i.z / 100); p.rotation.y = g.rotation.y; }
  stale();
}
function setLamps(items) {
  // Ceiling lamps use the bulbs that are already there, so floor and table lamps get the extra lights first.
  const up = i => i.y > 140, on = items.filter(i => CATALOG[i.t].lamp).sort((a, b) => up(a) - up(b));
  lampLights.forEach((l, k) => {
    const i = on[k];
    l.intensity = i ? l.userData.on ?? 0 : 0; l.visible = l.intensity > 0;
    if (i) { const c = CATALOG[i.t], a = i.r * Math.PI / 180, o = (c.lampX ?? 0) * i.w; l.position.set((i.x + Math.cos(a) * o) / 100, (i.y + i.h * c.lamp) / 100, (i.z - Math.sin(a) * o) / 100); }
  });
}

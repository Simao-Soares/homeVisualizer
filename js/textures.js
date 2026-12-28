// Procedural materials. Every texture is drawn here in real-world scale (metres), so a weave stays a weave on any size of sofa.
const TEX = matchMedia('(pointer: coarse)').matches ? 256 : 512;
const rand = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const fract = n => n - Math.floor(n), clamp01 = n => n < 0 ? 0 : n > 1 ? 1 : n;
const smooth = (a, b, x) => { x = clamp01((x - a) / (b - a)); return x * x * (3 - 2 * x); };

// Value noise on an nx by ny lattice that wraps, so textures tile without a seam.
function noise(seed, nx, ny) {
  const R = rand(seed), g = Float32Array.from({ length: nx * ny }, R);
  return (u, v) => {
    const x = fract(u) * nx, y = fract(v) * ny, a = Math.floor(x) % nx, b = Math.floor(y) % ny, a1 = (a + 1) % nx, b1 = (b + 1) % ny;
    let fx = x - Math.floor(x), fy = y - Math.floor(y); fx *= fx * (3 - 2 * fx); fy *= fy * (3 - 2 * fy);
    const p = g[b * nx + a], q = g[b * nx + a1], r = g[b1 * nx + a], s = g[b1 * nx + a1];
    return p + (q - p) * fx + (r - p + (p - q - r + s) * fx) * fy;
  };
}
function fbm(seed, nx, ny, oct = 4) {
  const n = Array.from({ length: oct }, (_, k) => noise(seed + k * 101, nx << k, ny << k)), total = 2 - 2 ** (1 - oct);
  return (u, v) => { let s = 0, a = 1; for (const f of n) { s += f(u, v) * a; a /= 2; } return s / total; };
}
// Rounded bumps scattered at random: wool loops, tufts, plaster.
function bumps(S, count, r0, r1, seed) {
  const h = new Float32Array(S * S), R = rand(seed);
  for (let k = 0; k < count; k++) {
    const cx = R() * S, cy = R() * S, r = (r0 + R() * (r1 - r0)) * S, top = 0.55 + R() * 0.45;
    for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) {
      const d = ((x - cx) ** 2 + (y - cy) ** 2) / (r * r);
      if (d < 1) { const q = ((y + S) % S) * S + (x + S) % S, z = Math.sqrt(1 - d) * top; if (z > h[q]) h[q] = z; }
    }
  }
  return h;
}
function cells(seed, n) {
  const R = rand(seed), p = Float32Array.from({ length: n * n * 2 }, R);
  return (u, v) => {
    const x = fract(u) * n, y = fract(v) * n, a = Math.floor(x), b = Math.floor(y); let d1 = 9, d2 = 9;
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
      const q = (((b + j + n) % n) * n + (a + i + n) % n) * 2, d = Math.hypot(a + i + p[q] - x, b + j + p[q + 1] - y);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
    }
    return d2 - d1;
  };
}

// Each finish: label, tile size in metres, roughness, bump strength, and make(S) -> (u,v,x,y) => [height, tone, red shift]
const FINISH = {
  linen: { n: 'Linen', size: [0.36, 0.36], rough: 0.95, bump: 0.9, make: S => {
    const N = 90, R = rand(3), wa = Float32Array.from({ length: N }, R), we = Float32Array.from({ length: N }, R), slub = noise(5, 9, N), slub2 = noise(6, N, 9), big = fbm(8, 3, 3, 3);
    return (u, v) => { const a = u * N, b = v * N, i = a | 0, j = b | 0, over = (i + j) & 1, ca = Math.sin((a - i) * Math.PI), cb = Math.sin((b - j) * Math.PI);
      const h = over ? cb * (0.55 + 0.45 * ca) : ca * (0.55 + 0.45 * cb), th = over ? we[j] * 0.6 + slub(u, v) * 0.7 : wa[i] * 0.6 + slub2(u, v) * 0.7;
      return [h * (0.7 + th * 0.4), 0.6 + h * 0.2 + th * 0.17 + big(u, v) * 0.08, 0]; };
  } },
  ticking: { n: 'Striped linen', size: [0.36, 0.36], rough: 0.95, bump: 0.9, make: S => {
    const w = FINISH.linen.make(S); return (u, v) => { const [h, t] = w(u, v), q = fract(v * 6), on = (q < 0.2 || (q > 0.32 && q < 0.37) || (q > 0.83 && q < 0.88)); return [h, on ? t * 0.5 : t * 1.12, 0]; };
  } },
  sheer: { n: 'Sheer (curtains)', like: 'linen' },
  boucle: { n: 'Bouclé', size: [0.34, 0.34], rough: 1, bump: 2.2, make: S => {
    const h = bumps(S, 2600, 0.011, 0.024, 11), big = fbm(12, 4, 4, 3);
    return (u, v, x, y) => { const q = h[y * S + x]; return [q, 0.74 + q * 0.12 + big(u, v) * 0.08, 0]; };
  } },
  velvet: { n: 'Velvet', size: [0.7, 0.7], rough: 0.72, bump: 0.25, sheen: 0.55, make: () => {
    const big = fbm(21, 4, 3, 4), fine = noise(22, 128, 200);
    return (u, v) => { const b = big(u, v), f = fine(u, v); return [f * 0.5 + b * 0.5, 0.74 + smooth(0.25, 0.75, b) * 0.09 + f * 0.08, 0]; };
  } },
  leather: { n: 'Leather', size: [0.3, 0.3], rough: 0.5, bump: 0.7, make: () => {
    const c = cells(31, 34), wear = fbm(32, 3, 3, 4), crease = fbm(33, 5, 14, 3);
    return (u, v) => { const e = smooth(0, 0.3, c(u, v)), w = wear(u, v), k = smooth(0.02, 0, Math.abs(crease(u, v) - 0.5)); return [e * 0.8 - k * 0.5, 0.62 + e * 0.1 + w * 0.26 - k * 0.12, 0.06]; };
  } },
  wood: { n: 'Wood', size: [1.5, 0.45], rough: 0.55, bump: 0.35, make: () => {
    const warp = fbm(41, 2, 3, 3), fibre = noise(42, 10, 230), fibre2 = noise(43, 26, 120), pore = noise(44, 34, 256), band = fbm(45, 2, 5, 3);
    return (u, v) => { const r = 0.5 + 0.5 * Math.sin((v * 11 + warp(u, v) * 5.5) * 6.2832), f = fibre(u, v), p = pore(u, v) > 0.8 ? 1 : 0;
      const t = 0.5 + r * r * 0.13 + f * 0.13 + fibre2(u, v) * 0.08 + band(u, v) * 0.2 - p * 0.09; return [f * 0.5 - p * 0.6 + r * 0.2, t, 0.07]; };
  } },
  rattan: { n: 'Rattan', size: [0.24, 0.24], rough: 0.6, bump: 1.8, make: () => {
    const N = 16, R = rand(51), w = Float32Array.from({ length: N * N }, R), fib = noise(52, 200, 200);
    return (u, v) => { const a = u * N, b = v * N, i = a | 0, j = b | 0, over = (i + j) & 1, x = a - i - 0.5, y = b - j - 0.5;
      const across = over ? y : x, along = over ? x : y, h = Math.sqrt(Math.max(0, 1 - (across * 2.15) ** 2)) * (0.62 + 0.38 * Math.cos(along * 3.1));
      return [h, 0.24 + h * 0.52 + w[j * N + i] * 0.16 + fib(u, v) * 0.08, 0.14]; };
  } },
  jute: { n: 'Jute', size: [0.4, 0.4], rough: 1, bump: 1.8, make: () => {
    const N = 20, R = rand(61), w = Float32Array.from({ length: N }, R), fib = noise(62, 160, 160), big = fbm(63, 4, 4, 3);
    return (u, v) => { const b = v * N, j = b | 0, y = b - j - 0.5, tw = Math.abs(Math.sin((u * 18 + (j & 1 ? y : -y) * 1.3) * 3.14159)), h = Math.sqrt(Math.max(0, 1 - 4 * y * y)) * (0.45 + 0.55 * tw);
      return [h, 0.34 + h * 0.34 + w[j] * 0.12 + fib(u, v) * 0.14 + big(u, v) * 0.1, 0.1]; };
  } },
  wool: { n: 'Wool pile', size: [0.4, 0.4], rough: 1, bump: 1.7, make: S => {
    const h = bumps(S, 5200, 0.006, 0.014, 71), big = fbm(72, 4, 4, 4);
    return (u, v, x, y) => { const q = h[y * S + x]; return [q, 0.66 + q * 0.18 + big(u, v) * 0.12, 0]; };
  } },
  stone: { n: 'Travertine', size: [0.9, 0.9], rough: 0.5, bump: 0.5, make: () => {
    const lay = fbm(81, 2, 9, 5), cloud = fbm(82, 3, 3, 4), pit = fbm(83, 18, 90, 3);
    return (u, v) => { const l = lay(u, v), p = smooth(0.7, 0.78, pit(u, v)); return [-p, 0.62 + l * 0.26 + cloud(u, v) * 0.12 - p * 0.12, 0.08]; };
  } },
  marble: { n: 'Marble', size: [1.6, 1.6], rough: 0.22, bump: 0, make: () => {
    const w = fbm(91, 3, 1, 5), w2 = fbm(92, 5, 2, 4), c = fbm(93, 2, 2, 3);
    return (u, v) => { const a = Math.abs(w(u + v, v) - 0.5), b = Math.abs(w2(u + v, v) - 0.52); return [0, 0.93 - smooth(0.05, 0, a) * 0.13 - smooth(0.014, 0, a) * 0.12 - smooth(0.012, 0, b) * 0.1 - (1 - c(u, v)) * 0.09, -0.03]; };
  } },
  ceramic: { n: 'Ceramic', size: [0.5, 0.5], rough: 0.42, bump: 0.25, make: () => {
    const c = fbm(101, 5, 9, 4), s = noise(102, 150, 150);
    return (u, v) => [c(u, v), 0.8 + c(u, v) * 0.16 - (s(u, v) > 0.9 ? 0.22 : 0), 0.02];
  } },
  metal: { n: 'Metal', size: [0.5, 0.5], rough: 0.34, metal: 0.85, bump: 0.05, make: () => {
    const b = noise(111, 6, 256), c = fbm(112, 4, 4, 3); return (u, v) => [b(u, v), 0.82 + b(u, v) * 0.08 + c(u, v) * 0.08, 0];
  } },
  paint: { n: 'Painted', size: [0.5, 0.5], rough: 0.5, bump: 0.12, make: () => {
    const b = noise(121, 90, 90), c = fbm(122, 3, 3, 3); return (u, v) => [b(u, v), 0.93 + c(u, v) * 0.06, 0];
  } },
  plaster: { size: [1.6, 1.6], rough: 0.95, bump: 0.35, make: () => {
    const c = fbm(131, 5, 6, 5), f = noise(132, 170, 170); return (u, v) => { const h = c(u, v); return [h * 1.6 + f(u, v) * 0.12, 0.945 + h * 0.05, 0]; };
  } },
  concrete: { size: [1.6, 1.6], rough: 0.6, bump: 0.35, make: () => {
    const c = fbm(141, 3, 3, 6), f = fbm(142, 24, 24, 3), s = noise(143, 230, 230); return (u, v) => { const h = c(u, v); return [f(u, v) + h, 0.68 + h * 0.22 + f(u, v) * 0.1 - (s(u, v) > 0.94 ? 0.07 : 0), 0.02]; };
  } },
  grass: { size: [3, 3], rough: 1, bump: 1.5, make: S => {
    const h = bumps(S, 9000, 0.003, 0.008, 151), c = fbm(152, 4, 4, 5); return (u, v, x, y) => { const q = h[y * S + x]; return [q, 0.3 + q * 0.35 + c(u, v) * 0.35, 0.05]; };
  } }
};

FINISH.front = { ...FINISH.wood, n: null, bump: 0.15, make: () => { const w = FINISH.wood.make(), cloud = fbm(171, 2, 5, 4); return (u, v) => { const [h, t, r] = w(u, v); return [h, 0.62 + t * 0.22 + cloud(u, v) * 0.12, r]; }; } };

const dataTex = (data, S, size) => {
  const t = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / size[0], 1 / size[1]);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
};
function normalFrom(h, S, k) {
  const d = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const q = y * S + x, dx = (h[y * S + (x + 1) % S] - h[y * S + (x + S - 1) % S]) * k, dy = (h[((y + 1) % S) * S + x] - h[((y + S - 1) % S) * S + x]) * k, l = 1 / Math.sqrt(dx * dx + dy * dy + 1);
    d[q * 4] = 127.5 - dx * l * 127.5; d[q * 4 + 1] = 127.5 - dy * l * 127.5; d[q * 4 + 2] = 127.5 + l * 127.5; d[q * 4 + 3] = 255;
  }
  return d;
}
const maps = {};
function finishMaps(kind) {
  if (maps[kind]) return maps[kind];
  const f = FINISH[kind], S = TEX, px = f.make(S), h = new Float32Array(S * S), d = new Uint8Array(S * S * 4), mean = [0, 0, 0];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const q = y * S + x, [a, t, red] = px(x / S, y / S, x, y), deep = (1 - t) * red;
    h[q] = a;
    [t + deep * 0.6, t, t - deep].forEach((c, k) => { c = clamp01(c) ** 1.6; d[q * 4 + k] = c * 255; mean[k] += c; });
    d[q * 4 + 3] = 255;
  }
  return maps[kind] = { h, mean: mean.map(m => m / (S * S)), map: dataTex(d, S, f.size), normal: f.bump ? dataTex(normalFrom(h, S, f.bump * S / 512), S, f.size) : null };
}
const finishCache = {};
function fin(kind, color) {
  kind = FINISH[kind]?.like ?? kind; if (!FINISH[kind]) kind = 'paint';
  return finishCache[kind + color] ??= (() => {
    const f = FINISH[kind], m = finishMaps(kind), c = new THREE.Color(color);
    // The map darkens the colour, so lift it back: the picked colour stays the colour you see.
    // Strong warm colours turn neon under bright light, so calm the deeper ones slightly.
    const lum = c.r * 0.3 + c.g * 0.59 + c.b * 0.11, deep = 1 - smooth(0.2, 0.6, lum); c.lerp(new THREE.Color(lum, lum, lum), 0.2 * deep).multiplyScalar(1 - 0.2 * deep);
    c.setRGB(c.r / m.mean[0], c.g / m.mean[1], c.b / m.mean[2]);
    const o = { map: m.map, normalMap: m.normal, roughness: f.rough, metalness: f.metal ?? 0 };
    const q = f.sheen ? new THREE.MeshPhysicalMaterial({ ...o, sheen: f.sheen, sheenRoughness: 0.4, sheenColor: new THREE.Color(color).lerp(new THREE.Color('#fff'), 0.35) }) : new THREE.MeshStandardMaterial(o);
    q.color.copy(c);
    return q;
  })();
}

// Texture coordinates in metres, with the grain running along the longest side of each part.
let skinSeed = 1;
function skin(geo, round = false) {
  if (geo.index) geo = geo.toNonIndexed();
  geo.computeBoundingBox();
  const p = geo.attributes.position, n = geo.attributes.normal, old = geo.attributes.uv, uv = new Float32Array(p.count * 2), s = geo.boundingBox.getSize(new THREE.Vector3()).toArray();
  const ou = fract(++skinSeed * 0.618) * 3, ov = fract(skinSeed * 0.414) * 3, long = s.indexOf(Math.max(...s)), P = p.array, N = n.array, girth = (s[0] + s[2]) * 1.57;
  for (let i = 0; i < p.count; i += 3) {
    const sum = [0, 1, 2].map(k => Math.abs(N[i * 3 + k] + N[i * 3 + 3 + k] + N[i * 3 + 6 + k]));
    if (round && sum[1] < 2.2) { for (let j = i; j < i + 3; j++) { uv[j * 2] = old.getY(j) * s[1] + ou; uv[j * 2 + 1] = old.getX(j) * girth + ov; } continue; }
    const ax = sum.indexOf(Math.max(...sum)), a = ax === long ? (s[(ax + 1) % 3] > s[(ax + 2) % 3] ? (ax + 1) % 3 : (ax + 2) % 3) : long, b = 3 - ax - a;
    for (let j = i; j < i + 3; j++) { uv[j * 2] = P[j * 3 + a] + ou; uv[j * 2 + 1] = P[j * 3 + b] + ov; }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

// Drawn rugs and pictures
const canvasTex = (w, h, draw) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8; return t;
};
const shadeOf = (hex, k) => { const c = new THREE.Color(hex).convertLinearToSRGB(); return `rgb(${[c.r, c.g, c.b].map(v => Math.round(Math.min(1, v * k) * 255)).join()})`; };
const RUGS = {
  border: ['Border', (x, w, h, a, b) => { x.fillStyle = b; x.fillRect(0, 0, w, h); x.fillStyle = a; x.fillRect(14, 14, w - 28, h - 28); }],
  plain: ['Plain', (x, w, h, a) => { x.fillStyle = a; x.fillRect(0, 0, w, h); }],
  berber: ['Berber diamonds', (x, w, h, a, b) => {
    const R = rand(7), s = 84; x.fillStyle = a; x.fillRect(0, 0, w, h); x.strokeStyle = b; x.lineWidth = 5; x.lineJoin = 'round';
    for (const d of [1, -1]) for (let k = -h - s; k < w + h + s; k += s) { x.beginPath(); for (let y = 0; y <= h; y += 8) x.lineTo(k + d * y * 0.62 + (d < 0 ? h * 0.62 : 0) + (R() - 0.5) * 5, y); x.stroke(); }
  }],
  stripe: ['Stripes', (x, w, h, a, b) => { x.fillStyle = a; x.fillRect(0, 0, w, h); x.fillStyle = b; for (let q = 16; q < w - 8; q += 44) { x.fillRect(q, 0, 7, h); x.fillRect(q + 13, 0, 3, h); } }],
  checks: ['Soft checks', (x, w, h, a, b) => { x.fillStyle = a; x.fillRect(0, 0, w, h); const n = Math.round(w / 66), m = Math.round(h / 66); x.fillStyle = b; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) if ((i + j) % 2) x.fillRect(i * w / n, j * h / m, w / n + 0.5, h / m + 0.5); }],
  bands: ['Woven bands', (x, w, h, a, b) => {
    x.fillStyle = a; x.fillRect(0, 0, w, h); const mix = shadeOf(b, 0.72);
    for (const [y, t, c] of [[0.05, 0.018, b], [0.085, 0.006, mix], [0.11, 0.035, mix], [0.16, 0.006, b], [0.33, 0.006, b], [0.35, 0.014, mix], [0.38, 0.006, b]]) for (const Y of [y, 1 - y - t]) { x.fillStyle = c; x.fillRect(0, Y * h, w, t * h); }
    x.fillStyle = b; for (const Y of [0.235, 0.765, 0.5]) for (let q = 10; q < w; q += 34) { x.beginPath(); x.moveTo(q, Y * h); x.lineTo(q + 12, Y * h - 13); x.lineTo(q + 24, Y * h); x.lineTo(q + 12, Y * h + 13); x.fill(); }
  }],
  carved: ['Carved curves', (x, w, h, a, b) => {
    x.fillStyle = a; x.fillRect(0, 0, w, h); x.lineCap = 'round';
    for (const [c, o, l] of [[b, 0, 7], [shadeOf(a, 1.05), 5, 4]]) { x.strokeStyle = c; x.lineWidth = l; for (const [cx, cy, n] of [[0.18, 0.2, 7], [0.88, 0.62, 8], [0.3, 1.02, 6]]) for (let k = 1; k < n; k++) { x.beginPath(); for (let t = 0; t <= 6.32; t += 0.08) { const R = k * w * 0.062 * (1 + 0.12 * Math.sin(t * 3 + k * 0.2)); x.lineTo(cx * w + Math.cos(t) * R + o, cy * h + Math.sin(t) * R * 1.1 + o); } x.stroke(); } }
  }],
  arcs: ['Arches', (x, w, h, a, b) => {
    x.fillStyle = a; x.fillRect(0, 0, w, h); const s = w / Math.max(2, Math.round(w / 130));
    for (let y = s / 2; y < h + s / 2; y += s / 2 + 6) for (let i = 0; i * s < w; i++) for (const [r, c] of [[0.47, b], [0.36, a], [0.25, b], [0.13, a]]) { x.fillStyle = c; x.beginPath(); x.arc((i + 0.5) * s, y, r * s, Math.PI, 0); x.fill(); }
  }],
  medallion: ['Persian', (x, w, h, a, b) => {
    const R = rand(17), gold = '#c2a06a', ink = '#26303c', cream = '#e2d3b4', cx = w / 2, cy = h / 2;
    const flower = (X, Y, s, c, d) => { x.fillStyle = c; for (let k = 0; k < 6; k++) { x.beginPath(); x.ellipse(X + Math.cos(k * 1.047) * s * 0.55, Y + Math.sin(k * 1.047) * s * 0.55, s * 0.42, s * 0.26, k * 1.047, 0, 7); x.fill(); } x.fillStyle = d; x.beginPath(); x.arc(X, Y, s * 0.26, 0, 7); x.fill(); };
    x.fillStyle = cream; x.fillRect(0, 0, w, h); x.fillStyle = b; x.fillRect(7, 7, w - 14, h - 14); x.fillStyle = gold; x.fillRect(50, 50, w - 100, h - 100); x.fillStyle = a; x.fillRect(55, 55, w - 110, h - 110);
    const nx = Math.round((w - 28) / 21), ny = Math.round((h - 28) / 21);
    for (let i = 0; i <= nx; i++) for (const Y of [29, h - 29]) flower(29 + i * (w - 58) / nx, Y, 8, i % 2 ? gold : a, cream);
    for (let i = 1; i < ny; i++) for (const X of [29, w - 29]) flower(X, 29 + i * (h - 58) / ny, 8, i % 2 ? gold : a, cream);
    x.save(); x.beginPath(); x.rect(58, 58, w - 116, h - 116); x.clip(); x.lineWidth = 1.6;
    for (let k = 0; k < w * h / 2600; k++) { const X = 60 + R() * (w - 120), Y = 60 + R() * (h - 120), r0 = 7 + R() * 9, a0 = R() * 6.3; x.strokeStyle = k % 2 ? 'rgba(194,160,106,.6)' : 'rgba(125,138,120,.7)'; x.beginPath(); x.arc(X, Y, r0, a0, a0 + 3.6); x.stroke(); x.beginPath(); x.arc(X + Math.cos(a0) * r0 * 1.9, Y + Math.sin(a0) * r0 * 1.9, r0 * 0.9, a0 + 3.14, a0 + 6); x.stroke(); }
    for (let k = 0; k < w * h / 620; k++) flower(60 + R() * (w - 120), 60 + R() * (h - 120), 1.8 + R() * 2.8, [gold, cream, b, '#7d8a78', '#a9785c'][k % 5], ink); x.restore();
    const lobe = (rx, ry, c) => { x.fillStyle = c; x.beginPath(); for (let t = 0; t <= 6.3; t += 0.03) { const q = 1 + 0.09 * Math.cos(t * 16); x.lineTo(cx + Math.cos(t) * rx * q, cy + Math.sin(t) * ry * q); } x.fill(); };
    const m = Math.min(w, h); lobe(m * 0.31, m * 0.36, gold); lobe(m * 0.3, m * 0.35, b); lobe(m * 0.21, m * 0.25, cream); lobe(m * 0.2, m * 0.24, a); lobe(m * 0.13, m * 0.16, b); lobe(m * 0.12, m * 0.15, gold); lobe(m * 0.075, m * 0.095, a); for (let k = 0; k < 8; k++) flower(cx + Math.cos(k * 0.7854) * m * 0.098, cy + Math.sin(k * 0.7854) * m * 0.122, 5, cream, b); flower(cx, cy, 13, cream, b);
    for (let k = 0; k < 12; k++) flower(cx + Math.cos(k * 0.5236) * m * 0.25, cy + Math.sin(k * 0.5236) * m * 0.3, 8, k % 2 ? cream : gold, ink);
  }]
};
const rugCache = {};
const rugMat = i => {
  const p = RUGS[i.p] ? i.p : 'border', f = i.f ?? 'wool', key = [p, f, i.c, i.c2, i.w, i.d].join();
  return rugCache[key] ??= (() => {
    const m = finishMaps(f), w = Math.max(32, Math.min(1024, Math.round(i.w * 2))), h = Math.max(32, Math.min(1024, Math.round(i.d * 2)));
    const map = canvasTex(w, h, x => {
      RUGS[p][1](x, w, h, i.c, i.c2);
      const R = rand(9); for (let k = 0; k < h; k += 2) { x.fillStyle = `rgba(${R() > 0.5 ? '255,250,240' : '40,30,20'},${R() * 0.07})`; x.fillRect(0, k, w, 2); }
      const N = noise(77, 251, 251), N2 = fbm(78, 9, 9, 3), grit = (a, b) => (N(a / 500, b / 500) + N2(a / 900, b / 900)) * 0.9; const im = x.getImageData(0, 0, w, h), d = im.data;
      for (let y = 0; y < h; y++) for (let X = 0; X < w; X++) { const q = (y * w + X) * 4, g = 0.8 + 0.2 * grit(X, y); d[q] *= g; d[q + 1] *= g; d[q + 2] *= g; }
      x.putImageData(im, 0, 0);
    });
    const n = m.normal.clone(); n.needsUpdate = true;
    const mm = new THREE.MeshStandardMaterial({ map, normalMap: n, roughness: 1 });
    // One texture transform serves both maps, so tile the pile relief inside the shader.
    mm.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace(/texture2D\( normalMap, vUv \)/g, `texture2D( normalMap, vUv * vec2(${(i.w / 100 / FINISH[f].size[0]).toFixed(3)}, ${(i.d / 100 / FINISH[f].size[1]).toFixed(3)}) )`)); };
    mm.customProgramCacheKey = () => key;
    return mm;
  })();
};

const speck = (x, w, h, k = 0.05) => { const R = rand(23); for (let q = 0; q < w * h / 26; q++) { x.fillStyle = `rgba(${R() > 0.5 ? '255,250,235' : '45,35,25'},${R() * k})`; x.fillRect(R() * w, R() * h, 1 + R() * 3, 1 + R() * 2); } };
const ART = {
  landscape: ['Landscape', (x, w, h) => {
    const R = rand(5), g = x.createLinearGradient(0, 0, 0, h * 0.5); g.addColorStop(0, '#b9b6a4'); g.addColorStop(0.6, '#e6cf9f'); g.addColorStop(1, '#f0d9a8'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    for (let k = 0; k < 130; k++) { x.fillStyle = `rgba(${['250,236,205', '176,168,150', '236,200,150'][k % 3]},.16)`; x.beginPath(); x.ellipse(R() * w, R() * h * 0.36, 30 + R() * 90, 5 + R() * 14, 0, 0, 7); x.fill(); }
    [['#93a09c', 0.42, 18, 90], ['#7f8a66', 0.52, 26, 130], ['#b9974a', 0.62, 22, 100], ['#6f6d38', 0.74, 30, 170], ['#a07f3c', 0.86, 16, 120]].forEach(([c, y, a, p], k) => {
      const at = q => y * h + Math.sin(q / p + k * 2) * a; x.fillStyle = c; x.beginPath(); x.moveTo(0, h); for (let q = 0; q <= w; q += 6) x.lineTo(q, at(q)); x.lineTo(w, h); x.fill();
      for (let s = 0; s < 420; s++) { const q = R() * w, Y = at(q) + R() * h * 0.16; x.strokeStyle = shadeOf(c, 0.75 + R() * 0.55); x.globalAlpha = 0.4; x.lineWidth = 2 + R() * 3; x.beginPath(); x.moveTo(q, Y); x.lineTo(q + 8 + R() * 20, Y + Math.cos(q / p + k * 2) * 6); x.stroke(); }
      x.globalAlpha = 1;
      if (k) for (let s = 0; s < 16; s++) { const q = R() * w, Y = at(q); for (let z = 0; z < 9; z++) { x.fillStyle = shadeOf('#46502f', 0.7 + R() * 0.7); x.beginPath(); x.arc(q + (R() - 0.5) * 20, Y - R() * 16, 3 + R() * 6, 0, 7); x.fill(); } }
    });
  }],
  brush: ['Ink circle', (x, w, h) => {
    x.fillStyle = '#ece5d8'; x.fillRect(0, 0, w, h); const R = rand(8), r = Math.min(w, h) * 0.3;
    for (let k = 0; k < 90; k++) { const o = (R() - 0.5) * r * 0.24, a0 = -1.3 + R() * 0.25; x.strokeStyle = `rgba(38,35,32,${0.1 + R() * 0.3})`; x.lineWidth = 1 + R() * 4; x.beginPath(); x.arc(w / 2 + (R() - 0.5) * 3, h / 2, r + o, a0, a0 + 5.1 + R() * 0.8); x.stroke(); }
  }],
  shapes: ['Bold shapes', (x, w, h) => {
    x.fillStyle = '#e9ddc6'; x.fillRect(0, 0, w, h); const m = Math.min(w, h), D = (c, X, Y, r, a = 0, b = 7) => { x.fillStyle = c; x.beginPath(); x.arc(X * w, Y * h, r * m, a, b); x.fill(); };
    D('#c8872e', 0.3, 0.36, 0.26); D('#1f5c66', 0.62, 0.74, 0.3, Math.PI, 0); D('#a4502c', 0.62, 0.74, 0.17, Math.PI, 0); D('#5c6b3d', 0.76, 0.3, 0.15); x.fillStyle = '#3a2a22'; x.fillRect(w * 0.12, h * 0.74, w * 0.76, h * 0.018); D('#3a2a22', 0.3, 0.74, 0.12, 0, Math.PI);
  }],
  botanical: ['Botanical', (x, w, h) => {
    x.fillStyle = '#f1ece0'; x.fillRect(0, 0, w, h); const R = rand(12);
    for (const [bx, lean] of [[0.42, -0.12], [0.55, 0.14]]) for (let k = 0; k < 13; k++) { const t = k / 13, X = w * (bx + lean * t), Y = h * (0.9 - t * 0.72); for (const s of [-1, 1]) { x.save(); x.translate(X, Y); x.rotate(s * (0.8 - t * 0.4) + lean); x.fillStyle = shadeOf('#76836a', 0.75 + R() * 0.5); x.globalAlpha = 0.85; x.beginPath(); x.ellipse(0, -h * 0.075 * (1.2 - t * 0.6), w * 0.018, h * 0.075 * (1.2 - t * 0.6), 0, 0, 7); x.fill(); x.restore(); } }
  }],
  abstract: ['Soft abstract', (x, w, h) => {
    x.fillStyle = '#dcd0be'; x.fillRect(0, 0, w, h); const R = rand(31);
    for (const [c, X, Y, W, H] of [['#c2ab8f', 0.3, 0.55, 0.42, 0.62], ['#8d7560', 0.62, 0.4, 0.36, 0.5], ['#efe7da', 0.48, 0.24, 0.5, 0.26], ['#3a322c', 0.7, 0.72, 0.2, 0.24]]) for (let k = 0; k < 70; k++) { x.globalAlpha = 0.09; x.fillStyle = shadeOf(c, 0.92 + R() * 0.16); x.beginPath(); x.ellipse(w * (X + (R() - 0.5) * 0.06), h * (Y + (R() - 0.5) * 0.06), w * W / 2 * (0.8 + R() * 0.3), h * H / 2 * (0.8 + R() * 0.3), R(), 0, 7); x.fill(); }
    x.globalAlpha = 1;
  }],
  ridges: ['Misty ridges', (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#e9e1d3'); g.addColorStop(1, '#d9cdb9'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.fillStyle = '#b98768'; x.beginPath(); x.arc(w * 0.68, h * 0.27, Math.min(w, h) * 0.075, 0, 7); x.fill();
    ['#cabfae', '#aaa595', '#80806f', '#54574c', '#33352f'].forEach((c, k) => { const y = h * (0.42 + k * 0.115), R = rand(40 + k); x.fillStyle = c; x.beginPath(); x.moveTo(0, h); let o = 0; for (let q = 0; q <= w; q += 5) { o += (R() - 0.5) * 5; o *= 0.96; x.lineTo(q, y + Math.sin(q / w * 5 + k * 1.9) * h * 0.055 + Math.sin(q / w * 13 + k) * h * 0.018 + o); } x.lineTo(w, h); x.fill(); const m = x.createLinearGradient(0, y, 0, y + h * 0.2); m.addColorStop(0, 'rgba(230,220,204,0)'); m.addColorStop(1, 'rgba(230,220,204,.5)'); x.fillStyle = m; x.fillRect(0, y, w, h * 0.2); });
  }],
  vessels: ['Still life', (x, w, h) => {
    x.fillStyle = '#ded1bb'; x.fillRect(0, 0, w, h); x.fillStyle = '#b79f80'; x.fillRect(0, h * 0.66, w, h * 0.34); const s = Math.min(w, h * 1.1), base = h * 0.76;
    const pot = (cx, W, H, c, neck = 0.4) => { const X = w / 2 + cx * s, g = x.createLinearGradient(X - W * s / 2, 0, X + W * s / 2, 0); g.addColorStop(0, shadeOf(c, 1.18)); g.addColorStop(0.5, c); g.addColorStop(1, shadeOf(c, 0.62)); x.fillStyle = 'rgba(60,42,28,.22)'; x.beginPath(); x.ellipse(X + W * s * 0.4, base, W * s * 0.8, H * s * 0.06, 0, 0, 7); x.fill(); x.fillStyle = g; x.beginPath(); x.moveTo(X - W * s * 0.26, base); x.bezierCurveTo(X - W * s * 0.75, base - H * s * 0.4, X - W * s * 0.45, base - H * s * 0.75, X - W * s * neck / 2, base - H * s * 0.82); x.lineTo(X - W * s * neck * 0.6, base - H * s); x.lineTo(X + W * s * neck * 0.6, base - H * s); x.lineTo(X + W * s * neck / 2, base - H * s * 0.82); x.bezierCurveTo(X + W * s * 0.45, base - H * s * 0.75, X + W * s * 0.75, base - H * s * 0.4, X + W * s * 0.26, base); x.fill(); };
    pot(-0.2, 0.22, 0.46, '#8b5a42'); pot(0.03, 0.28, 0.3, '#e9dfcd', 0.5); pot(0.24, 0.16, 0.38, '#4a4f45', 0.3);
  }],
  tiles: ['Azulejo tiles', (x, w, h) => {
    const n = Math.max(3, Math.round(w / 130)), s = w / n; x.fillStyle = '#f1ede2'; x.fillRect(0, 0, w, h); const R = rand(3);
    for (let j = 0; j * s < h; j++) for (let i = 0; i < n; i++) { x.save(); x.translate((i + 0.5) * s, (j + 0.5) * s); x.fillStyle = shadeOf('#34577f', 0.85 + R() * 0.4); for (let k = 0; k < 4; k++) { x.rotate(Math.PI / 2); x.beginPath(); x.ellipse(0, -s * 0.23, s * 0.085, s * 0.19, 0, 0, 7); x.fill(); x.beginPath(); x.moveTo(s * 0.5, s * 0.5); x.arc(s * 0.5, s * 0.5, s * 0.24, Math.PI, Math.PI * 1.5); x.fill(); } x.fillStyle = '#c9974a'; x.beginPath(); x.arc(0, 0, s * 0.07, 0, 7); x.fill(); x.restore(); }
    x.strokeStyle = 'rgba(120,112,98,.5)'; x.lineWidth = 1.5; for (let k = 0; k <= Math.max(n, h / s); k++) { x.strokeRect(-1, k * s, w + 2, 0.1); x.strokeRect(k * s, -1, 0.1, h + 2); }
  }],
  sea: ['Atlantic', (x, w, h) => {
    const R = rand(44), g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#e9e4d6'); g.addColorStop(0.44, '#d5dad4'); g.addColorStop(0.45, '#6d8f98'); g.addColorStop(0.78, '#a9bdb9'); g.addColorStop(0.82, '#e4d8bf'); g.addColorStop(1, '#d6c39f'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    for (let k = 0; k < 600; k++) { const Y = 0.46 + R() * 0.36; x.strokeStyle = `rgba(${R() > 0.45 ? '240,243,238' : '70,104,114'},${0.12 + R() * 0.3})`; x.lineWidth = 1 + (Y - 0.4) * 7; const X = R() * w; x.beginPath(); x.moveTo(X, Y * h); x.quadraticCurveTo(X + 20, Y * h - 4, X + 30 + R() * 60, Y * h); x.stroke(); }
  }]
};
const artCache = {};
const artMat = (k, w, h) => {
  if (!ART[k]) k = 'landscape';
  const W = 640, H = Math.max(120, Math.min(1100, Math.round(640 * h / w)));
  return artCache[k + H] ??= new THREE.MeshStandardMaterial({ map: canvasTex(W, H, x => { ART[k][1](x, W, H); speck(x, W, H); }), roughness: 0.85 });
};

// Glass for doors. Frosted lets light and soft colour through but no shapes; reeded blurs in stripes; clear is clear.
const GLASS = { frosted: 'Frosted', reeded: 'Reeded', clear: 'Clear' };
const glassCache = {};
const glassMat = k => glassCache[k] ??= (() => {
  if (k === 'clear') return new THREE.MeshStandardMaterial({ color: '#c6dade', transparent: true, opacity: 0.16, roughness: 0.04, depthWrite: false });
  const S = 256, h = new Float32Array(S * S), n = noise(181, 120, 120);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) h[y * S + x] = k === 'reeded' ? Math.abs(Math.sin(x / S * Math.PI * 16)) * 5 : n(x / S, y / S) * 0.7;
  const relief = dataTex(normalFrom(h, S, 1), S, [0.4, 0.4]);
  // Real blur of whatever stands behind the glass; phones get the lighter version below.
  if (TEX > 256) return new THREE.MeshPhysicalMaterial({ color: k === 'reeded' ? '#e4eeec' : '#eef4f2', transmission: k === 'reeded' ? 0.95 : 0.86, roughness: k === 'reeded' ? 0.3 : 0.5, thickness: 0.01, ior: 1.45, normalMap: relief, emissive: '#e8f0ee', emissiveIntensity: 0.05 });
  return new THREE.MeshStandardMaterial({ color: k === 'reeded' ? '#d9e4e3' : '#e6eeec', normalMap: relief, transparent: true, opacity: k === 'reeded' ? 0.72 : 0.9, roughness: k === 'reeded' ? 0.16 : 0.42, emissive: '#e8f0ee', emissiveIntensity: 0.12 });
})();

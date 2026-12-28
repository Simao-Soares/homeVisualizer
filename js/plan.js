// Floor plan geometry. Lengths are in cm, x runs east and z runs south. No drawing happens here.
// A home is stored as centre lines of walls with openings in them; rooms are found from the walls.
let HOUSE = null; // the home on screen, worked out by derive()

const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], dot = (a, b) => a[0] * b[0] + a[1] * b[1], cross = (a, b) => a[0] * b[1] - a[1] * b[0];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), along = (a, u, s) => [a[0] + u[0] * s, a[1] + u[1] * s];
const unit = (a, b) => { const l = dist(a, b) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
const area2 = p => p.reduce((s, a, k) => s + cross(a, p[(k + 1) % p.length]), 0) / 2;
const nearestOn = (p, a, b) => { const l = dist(a, b), u = unit(a, b), s = Math.max(0, Math.min(l, dot(sub(p, a), u))), q = along(a, u, s); return { s, q, d: dist(p, q) }; };
const inPoly = (p, poly) => {
  let odd = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if (a[1] > p[1] !== b[1] > p[1] && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) odd = !odd; }
  return odd;
};
const inRoom = (p, r) => r.polys.some(q => inPoly(p, q));
const roomAt = (x, z, H = HOUSE) => H.rooms.find(r => inRoom([x, z], r));

// A box standing on the plan, turned r degrees. r = 0 faces south, 90 faces east.
const boxPoly = (x, z, w, d, r = 0) => { const a = r * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([u, v]) => [x + u * c + v * s, z - u * s + v * c]); };
const itemPoly = i => boxPoly(i.x, i.z, i.w, i.d, i.r);
const toWorld = (x, z, r, u, v) => { const a = r * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return [x + u * c + v * s, z - u * s + v * c]; };
const facing = n => (Math.round(Math.atan2(n[0], n[1]) * 180 / Math.PI * 10) / 10 + 360) % 360;

// How far apart two convex shapes must move to stop overlapping, or null when they do not touch.
function overlapOf(a, b, slack = 0.5) {
  let best = null;
  for (const [p, q] of [[a, b], [b, a]]) for (let k = 0; k < p.length; k++) {
    const e = unit(p[k], p[(k + 1) % p.length]), n = [e[1], -e[0]], A = a.map(v => dot(v, n)), B = b.map(v => dot(v, n));
    const right = Math.max(...B) - Math.min(...A), left = Math.max(...A) - Math.min(...B);
    if (right <= slack || left <= slack) return null;
    const m = Math.min(right, left); if (!best || m < best.m) best = { m, dx: n[0] * (right < left ? right : -left), dz: n[1] * (right < left ? right : -left) };
  }
  return best;
}
const sameHeight = (i, o) => (o.y0 ?? 0) < i.y + i.h && (o.y1 ?? 1e4) > i.y;
const hits = (i, H = HOUSE) => { const p = itemPoly(i); return H.obstacles.filter(o => sameHeight(i, o) && overlapOf(p, o.p)); };
function pushOut(i, maxPush = 45) {
  if (i.t === 'door') return i;
  const p = { ...i };
  for (let n = 0; n < 6; n++) {
    let best = null; const q = itemPoly(p);
    for (const o of HOUSE.obstacles) if (sameHeight(p, o)) { const m = overlapOf(q, o.p); if (m && (!best || m.m < best.m)) best = m; }
    if (!best) return p;
    if (best.m > maxPush) return i;
    p.x += best.dx; p.z += best.dz;
  }
  return hits(p).length ? i : p;
}
const rayHit = (p, d, poly) => {
  let best = Infinity;
  for (let k = 0; k < poly.length; k++) {
    const a = poly[k], e = sub(poly[(k + 1) % poly.length], a), den = cross(d, e); if (Math.abs(den) < 1e-9) continue;
    const w = sub(a, p), t = cross(w, e) / den, s = cross(w, d) / den; if (t > -1 && s >= 0 && s <= 1) best = Math.min(best, Math.max(0, t));
  }
  return best;
};
// Free space on the four sides of an item: distance, start point and direction for each.
function gaps(i, others) {
  const shapes = HOUSE.obstacles.concat(others.filter(o => o.id !== i.id && o.h > 5).map(o => ({ p: itemPoly(o), y0: o.y, y1: o.y + o.h }))).filter(o => sameHeight(i, o)).map(o => o.p);
  return [[-1, 0], [1, 0], [0, -1], [0, 1]].map(([u, v]) => {
    const at = (a, b) => toWorld(i.x, i.z, i.r, a, b), from = at(u * i.w / 2, v * i.d / 2), d = unit([i.x, i.z], from); let best = Infinity;
    for (const k of [-0.49, -0.25, 0, 0.25, 0.49]) { const p = u ? at(u * i.w / 2, k * i.d) : at(k * i.w, v * i.d / 2); for (const s of shapes) best = Math.min(best, rayHit(p, d, s)); }
    return { d: best, from, dir: d };
  });
}

// ---------- Rooms from walls
// Cut every wall where another one meets or crosses it, then walk around each enclosed area.
function network(walls) {
  const pts = [], edges = [], idx = p => { let k = pts.findIndex(q => dist(p, q) < 3); if (k < 0) k = pts.push([...p]) - 1; return k; };
  const segs = walls.filter(w => dist(w.a, w.b) > 3);
  segs.forEach(w => {
    const u = unit(w.a, w.b), l = dist(w.a, w.b), cut = [[0, w.a], [l, w.b]];
    for (const o of segs) if (o !== w) {
      for (const p of [o.a, o.b]) { const n = nearestOn(p, w.a, w.b); if (n.d < Math.max(4, w.t / 2 + 2) && n.s > 3 && n.s < l - 3) cut.push([n.s, p]); }
      const v = unit(o.a, o.b), den = cross(u, v); if (Math.abs(den) < 1e-6) continue;
      const q = sub(o.a, w.a), s = cross(q, v) / den, t = cross(q, u) / den; if (s > 3 && s < l - 3 && t > 3 && t < dist(o.a, o.b) - 3) cut.push([s, along(w.a, u, s)]);
    }
    cut.sort((a, b) => a[0] - b[0]);
    for (let k = 0; k + 1 < cut.length; k++) { const a = idx(cut[k][1]), b = idx(cut[k + 1][1]); if (a !== b && !edges.some(e => (e.a === a && e.b === b) || (e.a === b && e.b === a))) edges.push({ a, b, w }); }
  });
  // walls that end in the open cannot enclose anything
  for (let again = true; again;) { again = false; const deg = new Map(); for (const e of edges) for (const k of [e.a, e.b]) deg.set(k, (deg.get(k) ?? 0) + 1); for (let k = edges.length; k--;) if (deg.get(edges[k].a) < 2 || deg.get(edges[k].b) < 2) { edges.splice(k, 1); again = true; } }
  return { pts, edges };
}
function faces(walls) {
  const { pts, edges } = network(walls), half = edges.flatMap(e => [{ a: e.a, b: e.b, w: e.w }, { a: e.b, b: e.a, w: e.w }]), out = new Map();
  for (const h of half) { h.ang = Math.atan2(pts[h.b][1] - pts[h.a][1], pts[h.b][0] - pts[h.a][0]); if (!out.has(h.a)) out.set(h.a, []); out.get(h.a).push(h); }
  for (const l of out.values()) l.sort((a, b) => a.ang - b.ang);
  const next = h => { const l = out.get(h.b), k = l.findIndex(q => q.b === h.a && q.w === h.w); return l[(k - 1 + l.length) % l.length]; }, found = [];
  for (const h0 of half) {
    if (h0.seen) continue;
    const loop = []; let h = h0; while (h && !h.seen && loop.length < 500) { h.seen = true; loop.push(h); h = next(h); }
    const poly = loop.map(q => pts[q.a]); if (loop.length > 2 && area2(poly) > 3000) found.push({ poly, t: loop.map(q => q.w.k === 'line' ? 0 : q.w.t) });
  }
  return found.sort((a, b) => area2(b.poly) - area2(a.poly));
}
// Pull each side of a room in by half of its wall, to get the shape you can stand in
function inset(poly, t) {
  const n = poly.length, out = [], line = k => { const a = poly[k], b = poly[(k + 1) % n], u = unit(a, b), m = [-u[1], u[0]]; return { p: along(a, m, t[k] / 2), q: along(b, m, t[k] / 2), u }; };
  for (let k = 0; k < n; k++) {
    const A = line((k - 1 + n) % n), B = line(k), den = cross(A.u, B.u);
    if (Math.abs(den) < 0.02) { out.push(A.q); if (dist(A.q, B.p) > 0.5) out.push(B.p); } else out.push(along(A.p, A.u, cross(sub(B.p, A.p), B.u) / den));
  }
  return out;
}
const tidyPoly = p => p.filter((b, k) => { const a = p[(k - 1 + p.length) % p.length], c = p[(k + 1) % p.length]; return Math.abs(cross(unit(a, b), unit(b, c))) > 0.004 || dot(unit(a, b), unit(b, c)) < 0; });
// The roomiest point, for labels and ceiling lights
function middle(poly) {
  const xs = poly.map(p => p[0]), zs = poly.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), c = [(x0 + x1) / 2, (z0 + z1) / 2]; let best = null;
  for (let i = 0; i <= 20; i++) for (let j = 0; j <= 20; j++) {
    const p = [x0 + (x1 - x0) * i / 20, z0 + (z1 - z0) * j / 20]; if (!inPoly(p, poly)) continue;
    let d = Infinity; poly.forEach((a, k) => { d = Math.min(d, nearestOn(p, a, poly[(k + 1) % poly.length]).d); }); d -= dist(p, c) * 0.08; if (!best || d > best.d) best = { d, p };
  }
  return best ? best.p : c;
}

const ROOM_KINDS = { living: 'Living room', dining: 'Dining room', kitchen: 'Kitchen', bedroom: 'Bedroom', bath: 'Bathroom', study: 'Study', studio: 'Studio: living, bed and kitchen', hall: 'Hall', outdoor: 'Terrace or balcony', other: 'Other' };
const ROOM_FLOORS = { wood: 'Wood', tile: 'Stone tile', carpet: 'Carpet', terrace: 'Outdoor paving' };
const floorFor = k => ({ bath: 'tile', outdoor: 'terrace' })[k] ?? 'wood';
const WET = ['toilet', 'basin', 'shower', 'bath'], COOK = ['units', 'sinkunit', 'hobunit', 'tallunit', 'islandunit'];
const fixedDefault = i => { const c = CATALOG[i.t]; return { y: c.y ?? 0, w: c.w, d: c.d, h: c.h, c: c.c, c2: c.c2, n: c.n, r: 0, m: false, ...i }; };

// A narrow room is probably a hall; one with a window and space for a bed is probably a bedroom
const guess = (r, home) => {
  const p = r.inner, round = p.reduce((s, a, k) => s + dist(a, p[(k + 1) % p.length]), 0) / 100; if (2 * r.area / round < 1.15) return 'hall';
  const lit = home.walls.some(w => (w.open ?? []).some(o => o.k === 'window' && nearestToPoly(along(w.a, unit(w.a, w.b), o.at), p) < w.t / 2 + 3)); return lit && r.area > 6.5 ? 'bedroom' : 'other';
};
const nearestToPoly = (q, p) => Math.min(...p.map((a, k) => nearestOn(q, a, p[(k + 1) % p.length]).d));

// Match the areas found on the plan with the names and floors already given to them
function findRooms(home) {
  const old = [...(home.rooms ?? [])], used = new Set(), n0 = old.length; let n = 0;
  const list = faces(home.walls).map(f => {
    const poly = tidyPoly(f.poly), inner = tidyPoly(inset(f.poly, f.t)), mine = old.find(r => !used.has(r.id) && inPoly(r.at, f.poly)); if (mine) used.add(mine.id);
    return { ...(mine ?? {}), polys: [poly], inner, area: Math.abs(area2(inner)) / 1e4, at: mine?.at && inPoly(mine.at, inner) ? mine.at : middle(inner).map(Math.round), mid: middle(inner).map(Math.round) };
  });
  list.forEach((r, k) => {
    if (!r.id) { do n++; while (old.some(o => o.id === 'r' + (n0 + n)) || list.some(o => o.id === 'r' + (n0 + n))); r.id = 'r' + (n0 + n); }
    if (!r.set) { // not chosen by hand yet: guess from what stands in the room
      const has = l => (home.fixed ?? []).some(i => l.includes(i.t) && inPoly([i.x, i.z], r.polys[0]));
      r.k = has(WET) ? 'bath' : has(COOK) && !(k === 0 && r.area > 26) ? 'kitchen' : r.k && !['other', 'bath', 'kitchen'].includes(r.k) ? r.k : (!n0 || has(COOK)) && k === 0 ? 'living' : guess(r, home); r.floor = floorFor(r.k);
    }
    if (!r.n || !r.set && /^Room \d+$/.test(r.n)) r.n = r.k === 'other' ? 'Room ' + (k + 1) : ROOM_KINDS[r.k];
  });
  return list;
}

// Everything the 3D model needs, worked out from a stored home
function derive(home) {
  const H = { ceilingCm: home.ceil ?? 260, custom: home.custom ?? null, fixed: (home.fixed ?? []).filter(i => CATALOG[i.t]).map(fixedDefault), obstacles: [], openings: [] }, C = home.custom;
  H.walls = home.walls.filter(w => w.k !== 'line' && dist(w.a, w.b) > 3).map(w => ({ ...w, u: unit(w.a, w.b), l: dist(w.a, w.b), e: [0, 0] }));
  if (C) H.rooms = home.rooms.map(r => ({ ...r, inner: r.polys[0], area: r.polys.reduce((s, p) => s + Math.abs(area2(p)), 0) / 1e4, mid: r.at ?? middle(r.polys[0]) }));
  else {
    H.rooms = findRooms(home);
    // where two walls meet at a corner, both reach far enough to close it
    for (const w of H.walls) for (const [k, p, dir] of [[0, w.a, -1], [1, w.b, 1]]) for (const o of H.walls) if (o !== w) {
      const end = dist(p, o.a) < 3 ? o.u : dist(p, o.b) < 3 ? [-o.u[0], -o.u[1]] : null; if (!end) continue;
      const turn = Math.acos(Math.max(-1, Math.min(1, dot([w.u[0] * dir, w.u[1] * dir], end)))); w.e[k] = Math.max(w.e[k], Math.min(o.t, o.t / 2 * Math.tan(Math.min(1.5, turn / 2))) - 0.15);
    }
  }
  for (const w of H.walls) {
    const n = w.n = [-w.u[1], w.u[0]], at = (s, v) => along(along(w.a, w.u, s), n, v), side = v => { let c = 0; for (let k = 1; k < 10; k++) { const r = roomAt(...at(w.l * k / 10, v), H); if (r && r.k !== 'outdoor') c++; } return c; };
    const A = side(w.t / 2 + 8), B = side(-w.t / 2 - 8); w.out = w.out ?? (A > 2 && B < 2 ? [-n[0], -n[1]] : B > 2 && A < 2 ? n : null);
    H.obstacles.push({ p: [at(-w.e[0], -w.t / 2), at(w.l + w.e[1], -w.t / 2), at(w.l + w.e[1], w.t / 2), at(-w.e[0], w.t / 2)], wall: 1 });
    for (const o of w.open ?? []) H.openings.push({ ...o, wall: w, c: at(o.at, 0), r: facing(n) });
  }
  for (const i of H.fixed) H.obstacles.push({ p: itemPoly(i), y0: i.y, y1: i.y + i.h, item: i });
  for (const b of C?.blocks ?? []) H.obstacles.push({ p: [[b.r[0], b.r[1]], [b.r[2], b.r[1]], [b.r[2], b.r[3]], [b.r[0], b.r[3]]], y0: b.y0, y1: b.y1 });
  const all = H.walls.flatMap(w => [w.a, w.b]).concat(H.rooms.flatMap(r => r.polys.flat())), xs = all.map(p => p[0]), zs = all.map(p => p[1]);
  H.box = all.length ? [Math.min(...xs) - 15, Math.min(...zs) - 15, Math.max(...xs) + 15, Math.max(...zs) + 15] : [0, 0, 600, 500];
  H.centre = [(H.box[0] + H.box[2]) / 2, (H.box[1] + H.box[3]) / 2]; H.size = Math.max(H.box[2] - H.box[0], H.box[3] - H.box[1]);
  const lit = H.rooms.filter(r => r.k !== 'outdoor').sort((a, b) => b.area - a.area);
  H.bulbs = C?.bulbs ?? lit.slice(0, 10).flatMap((r, k) => r.area > 32 && k < 2 ? twoLights(r) : [r.mid]).slice(0, 11);
  return H;
}
const twoLights = r => { const p = r.inner, xs = p.map(q => q[0]), zs = p.map(q => q[1]), wide = Math.max(...xs) - Math.min(...xs) > Math.max(...zs) - Math.min(...zs), L = wide ? [Math.min(...xs), Math.max(...xs)] : [Math.min(...zs), Math.max(...zs)]; const two = [0.27, 0.73].map(k => wide ? [L[0] + (L[1] - L[0]) * k, r.mid[1]] : [r.mid[0], L[0] + (L[1] - L[0]) * k]); return two.every(q => inPoly(q, p)) ? two : [r.mid]; };

// One wall cut into plain boxes, with the finish of each face
function wallPieces(w, H) {
  const L = w.l, at = (s, v) => along(along(w.a, w.u, s), w.n, v), open = w.open ?? [];
  const face = (s, v) => { const r = roomAt(...at(s, v), H); return !r || r.k === 'outdoor' ? 'out' : r.k === 'bath' ? 'tile' : 'paint:' + r.id; };
  let cuts = w.skin?.cuts;
  if (!cuts) { cuts = [-w.e[0], L + w.e[1]]; for (const r of H.rooms) for (const p of r.polys) for (const q of p) { const n = nearestOn(q, w.a, w.b); if (n.d < w.t / 2 + 6 && n.s > 1 && n.s < L - 1) cuts.push(n.s); } }
  cuts = [...new Set([...cuts, ...open.flatMap(o => [o.at - o.w / 2, o.at + o.w / 2])].map(c => Math.round(c * 10) / 10))].sort((a, b) => a - b).filter((c, k, l) => !k || c - l[k - 1] > 0.05);
  const list = [];
  for (let k = 0; k + 1 < cuts.length; k++) {
    const a = cuts[k], b = cuts[k + 1], m = (a + b) / 2, o = open.find(q => m > q.at - q.w / 2 && m < q.at + q.w / 2), S = w.skin?.side.find(q => m > q[0] && m < q[1]);
    const mats = [k + 2 === cuts.length ? w.skin?.ends[1] ?? face(b + 8, 0) : 'white', k === 0 ? w.skin?.ends[0] ?? face(a - 8, 0) : 'white', o ? 'over' : 'top', 'white', S?.[2] ?? face(m, w.t / 2 + 8), S?.[3] ?? face(m, -w.t / 2 - 8)];
    if (!o || o.y0 > 0) list.push({ a, b, y0: 0, y1: o ? o.y0 : H.ceilingCm, mats });
    if (o && o.y1 < H.ceilingCm - 1) list.push({ a, b, y0: o.y1, y1: H.ceilingCm, mats });
  }
  return list;
}

const OPENINGS = { door: { n: 'Door', w: 88, y0: 0, y1: 210 }, window: { n: 'Window', w: 120, y0: 90, y1: 215 }, glass: { n: 'Glass door to outside', w: 180, y0: 0, y1: 215 }, gap: { n: 'Open doorway', w: 90, y0: 0, y1: 215 } };
const panes = o => o.n ?? Math.max(1, Math.round(o.w / 95));

if (typeof module !== 'undefined') module.exports = { derive, faces, findRooms, wallPieces, boxPoly, itemPoly, overlapOf, gaps, area2, roomAt, setHouse: h => HOUSE = h, dist };

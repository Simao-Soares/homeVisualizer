// Furnishes any home in any style. It tries many positions for each group of furniture, keeps doors and windows clear,
// and picks the best one: seats 45 cm from the coffee table, 75 cm or more behind dining chairs, tall pieces away from windows.
const it = (t, x, z, r = 0, o = {}) => ({ t, x, z, r, ...o });

function arrange(style, second = false, H = HOUSE) {
  const K = STYLES[style].make(), out = [], placed = [], size = role => { const s = K[role], c = CATALOG[s.t ?? 'rug']; return { w: s.w ?? c.w, d: s.d ?? c.d, h: s.h ?? c.h }; };
  const spec = (role, o = {}) => { const s = { ...K[role], ...o }, t = s.t ?? 'rug'; delete s.t; return [t, s]; };
  const push = (role, x, z, r = 0, o = {}, solid = 1) => { const [t, s] = spec(role, o); return raw(t, x, z, r, s, solid); };
  const raw = (t, x, z, r, s, solid = 1) => { const c = CATALOG[t], i = { ...it(t, Math.round(x), Math.round(z), r, s) }; out.push(i); if (solid) placed.push({ p: boxPoly(i.x, i.z, s.w ?? c.w, s.d ?? c.d, r), y0: s.y ?? c.y ?? 0, y1: (s.y ?? c.y ?? 0) + (s.h ?? c.h) }); return i; };
  // Space that must stay open: in front of doors, and in front of glass for anything tall
  const keep = H.openings.flatMap(o => {
    if (o.k === 'window') return [{ p: boxPoly(...o.c, o.w, o.wall.t + 70, o.r), y0: o.y0 + 12, y1: 400 }];
    return [{ p: boxPoly(...o.c, o.w + 8, o.wall.t + (o.k === 'glass' ? 130 : 180), o.r), y0: 0, y1: 400 }];
  });
  for (const i of H.fixed) if (i.t === 'fireplace') keep.push({ p: boxPoly(...toWorld(i.x, i.z, i.r, 0, i.d / 2 + 48), i.w, 96, i.r), y0: 3, y1: 400 }); // nothing within a metre of a fire
  const inside = (poly, r) => poly.every(p => r.polys.some(q => inPoly(p, q)));
  // Is this box free? pad adds walking room against furniture; soft ignores the space kept for doors
  const free = (r, x, z, w, d, rot, { y = 0, h = 80, pad = 0, soft = 0 } = {}) => {
    const p = boxPoly(x, z, w, d, rot), q = pad ? boxPoly(x, z, w + pad * 2, d + pad * 2, rot) : p, clash = (l, s) => l.some(o => (o.y0 ?? 0) < y + h && (o.y1 ?? 1e4) > y && overlapOf(s, o.p));
    return inside(p, r) && !clash(H.obstacles, p) && !clash(placed, q) && (soft || !clash(keep, p));
  };
  const sidesOf = r => r.inner.map((a, k) => { const b = r.inner[(k + 1) % r.inner.length], u = unit(a, b), n = [-u[1], u[0]]; return { a, b, u, n, l: dist(a, b), k }; }).filter(e => e.l > 45);
  const windowsOn = e => H.openings.filter(o => o.k !== 'gap' && o.k !== 'door' && Math.abs(dot(sub(o.c, e.a), e.n)) < o.wall.t && Math.abs(dot(o.wall.u, e.u)) > 0.9).map(o => [dot(sub(o.c, e.a), e.u), o.w]);
  const depthFrom = (p, n) => Math.min(...H.obstacles.filter(o => o.wall || o.y1 > 60).map(o => rayHit(along(p, n, 2), n, o.p)));
  // Every free spot along the walls of a room, best first
  const spots = (r, w, d, { h = 80, y = 0, gap = 3, pad = 0, score = () => 0, soft = 0 } = {}) => {
    const list = [];
    for (const e of sidesOf(r)) {
      if (e.l < w) continue; const wins = windowsOn(e), n = Math.max(1, Math.ceil((e.l - w) / 12)), rot = facing(e.n);
      for (let k = 0; k <= n; k++) {
        const s = w / 2 + (e.l - w) * (n > 1 || e.l > w ? k / n : 0.5), glass = wins.some(([c, q]) => Math.abs(c - s) < (q + w) / 2), g = glass ? Math.max(gap, 15) : gap, c = along(along(e.a, e.u, s), e.n, d / 2 + g);
        if (!free(r, ...c, w, d, rot, { h, y, pad, soft })) continue;
        const v = { x: c[0], z: c[1], r: rot, e, s, glass, n: e.n, mid: 1 - Math.abs(s - e.l / 2) / (e.l / 2) }; v.v = score(v); if (v.v > -900) list.push(v);
      }
    }
    return list.sort((a, b) => b.v - a.v);
  };
  const onWall = (r, role, o = {}, extra = {}) => {
    const q = { ...size(role), ...extra };
    for (const w of [q.w, q.w * 0.8, q.w * 0.62]) { const c = spots(r, w, q.d, { h: q.h, ...o })[0]; if (c) return { ...c, item: push(role, c.x, c.z, c.r, { ...extra, w: Math.round(w) }) }; if (o.whole) break; }
    return null;
  };
  const rug = (r, role, x, z, rot, w, d, n) => { for (const k of [1, 0.9, 0.8, 0.7, 0.6]) if (inside(boxPoly(x, z, w * k, d * k, rot), r) && !H.obstacles.some(o => !o.y0 && overlapOf(boxPoly(x, z, w * k, d * k, rot), o.p))) return push(role, x, z, rot, { n, w: Math.round(w * k), d: Math.round(d * k) }, 0); };
  const lampOn = (role, i, dx = 0) => { const q = toWorld(i.x, i.z, i.r, dx, 0); push('glow', q[0], q[1], i.r, { y: i.h ?? CATALOG[i.t].h, ...(role ?? {}) }, 0); };
  const picture = (r, k, near) => {
    // above a piece of furniture, or on the longest empty wall
    const w = near ? Math.min(120, near.w * 0.6) : 90, h = near ? 78 : 104, y = near ? Math.max(106, near.top + 18) : 148 - h / 2, o = { t: 'frame', n: 'Picture', w: Math.round(w), h, y: Math.round(y), p: K.arts[k % 3], ...K.frame }; if (y + h > H.ceilingCm - 18) return;
    if (near) { if (!near.glass) { const c = along([near.x, near.z], near.n, -near.d / 2 - near.gap + 3); if (free(r, ...c, w, 5, near.r, { y, h })) raw('frame', ...c, near.r, o); } return; }
    const c = spots(r, w, 5, { h, y, gap: 1, score: s => s.glass ? -999 : s.e.l / 100 + s.mid * 2 - (placed.some(p => p.y1 > y && overlapOf(boxPoly(s.x, s.z, w + 40, 60, s.r), p.p)) ? 5 : 0) })[0]; if (c) raw('frame', c.x, c.z, c.r, o);
  };
  const corner = (r, role) => { const q = size(role), c = spots(r, q.w * 0.75, q.d * 0.75, { h: q.h, gap: 6, score: s => -Math.min(s.s, s.e.l - s.s) / 40 + (s.glass ? 1 : 0) + windowNear(s) })[0]; if (c) { push(role, c.x, c.z, 0); } };
  const windowNear = s => H.openings.some(o => o.k !== 'door' && o.k !== 'gap' && dist(o.c, [s.x, s.z]) < 200) ? 1.5 : 0;
  const shade = r => { for (const b of H.bulbs) if (inRoom(b, r) && !out.some(i => i.lampHere && dist([i.x, i.z], b) < 120)) push('shade', ...b, 0, { n: 'Ceiling lamp', y: H.ceilingCm - 55, h: 55 }, 0); };
  const curtains = r => {
    for (const o of H.openings) if (o.k === 'window' || o.k === 'glass') for (const s of [1, -1]) {
      const n = [o.wall.n[0] * s, o.wall.n[1] * s], face = along(o.c, n, o.wall.t / 2 + 8); if (!inRoom(along(o.c, n, o.wall.t / 2 + 12), r)) continue;
      const w = Math.round(Math.max(26, Math.min(58, o.w * 0.2))), rot = facing(n), h = Math.min(H.ceilingCm - 8, o.y1 + 25), off = o.w / 2 + w / 2 - 12;
      const ok = [-1, 1].map(k => { const p = toWorld(...face, rot, k * off, 0), clear = !H.obstacles.some(q => (q.y1 ?? 1e4) > 30 && overlapOf(boxPoly(...p, w, 6, rot), q.p)) && !placed.some(q => q.y1 > 140 && overlapOf(boxPoly(...p, w, 10, rot), q.p)); return clear && p; });
      ok.forEach((p, k) => { if (p) raw('curtain', ...p, rot, { n: 'Curtain', w, h, d: 10, c: K.drape[0], c2: K.drape[1], rod: k === 0 ? [o.w + w * 2 + 6, off] : ok[0] ? 0 : [o.w + w * 2 + 6, -off] }, 0); });
    }
  };

  // ---------- Dining table with chairs, as large as the room allows
  function dining(r, main) {
    const kitchen = H.rooms.find(q => q.k === 'kitchen'), long = sidesOf(r).sort((a, b) => b.l - a.l)[0]; if (!long) return false;
    const xs = r.inner.map(p => p[0]), zs = r.inner.map(p => p[1]), base = facing(long.n), sizes = [[240, 98, 3], [200, 95, 3], [165, 90, 2], [120, 80, 1]];
    if (second || !main) sizes.unshift(...(second ? [['round', 120, 4]] : [])); if (!sizes.some(s => s[0] === 'round')) sizes.push(['round', 100, main ? 4 : 2]);
    let best = null;
    for (const [w, d, n] of sizes) {
      const W = w === 'round' ? d : w, room = main ? 72 : 62;
      for (const rot of W === d ? [base] : [base, base + 90]) for (let x = Math.min(...xs) + 60; x < Math.max(...xs); x += 20) for (let z = Math.min(...zs) + 60; z < Math.max(...zs); z += 20) {
        if (!free(r, x, z, W + (W === d ? room * 2 : 40), d + room * 2, rot % 360, { h: 100 })) continue;
        const v = (main ? -dist([x, z], r.mid) / 100 : 0) - (kitchen ? dist([x, z], kitchen.mid) / 250 : 0) + (second ? (rot === base ? 0 : 0.6) : (rot === base ? 0.6 : 0)); if (!best || v > best.v) best = { v, x, z, rot: rot % 360, w, d, n, W };
      }
      if (best) break;
    }
    if (!best) return 0;
    const { x, z, rot, w, d, n, W } = best, at = (u, v) => toWorld(x, z, rot, u, v), chair = (u, v, a) => push('seat', ...at(u, v), (rot + a + 360) % 360), sd = size('seat').d;
    rug(r, 'rug2', x, z, rot, W + 130, d + 130, 'Dining rug');
    if (w === 'round') { push('circleTable', x, z, rot, { w: d, d }); for (let k = 0; k < n; k++) { const a = k * 360 / n + (n === 4 ? 45 : 0), q = a * Math.PI / 180, R = d / 2 + sd / 2 - 8; chair(Math.sin(q) * R, Math.cos(q) * R, a + 180); } }
    else {
      push('table', x, z, rot, { w, d }); const step = Math.min(66, (w - 24) / n), off = d / 2 + sd / 2 - 8;
      for (let k = 0; k < n; k++) for (const s of [-1, 1]) chair((k - (n - 1) / 2) * step, s * off, s < 0 ? 0 : 180);
      if (main) for (const s of [-1, 1]) { const q = at(s * (w / 2 + sd / 2 + 2), 0); if (free(r, ...q, 50, 55, (rot + 90) % 360, { h: 85 })) chair(s * (w / 2 + sd / 2 + 2), 0, s < 0 ? 90 : 270); }
    }
    const top = size('overTable'), drop = Math.min(107, H.ceilingCm - 156); push('overTable', x, z, rot, { n: 'Dining lamp', y: H.ceilingCm - drop, h: drop, ...(top.w > d ? { w: d - 14, d: d - 14 } : {}) }, 0).lampHere = 1;
    if (main) { const s = onWall(r, second ? 'store' : 'buffet', { pad: 48, score: s => s.mid * 2 - (s.glass ? 1 : 0) }); if (s) picture(r, 0, { ...s, w: s.item.w ?? 160, top: size('buffet').h, d: size('buffet').d, gap: 3 }); else picture(r, 0); corner(r, 'plant'); }
    return w === 'round' ? 2 : 1 + n;
  }

  // ---------- Sofa group: facing the fire if there is one, with the TV on the best free wall
  function living(r, share) {
    const S = size('sofa'), M0 = size('media'), fire = H.fixed.find(i => i.t === 'fireplace' && inRoom([i.x, i.z], r)), small = r.area < 17, cd = size('coffee'), cc = size('circle');
    const plans = [];
    const consider = (f, media) => {
      const depth = depthFrom(along([f.x, f.z], f.n, f.fd / 2), f.n) + f.fd / 2 + 2, L = second && !small && r.area > 20 && K.corner ? { role: 'corner', w: 264, d: 170 } : null;
      for (const sw of L ? [L.w, S.w, 200] : small ? [200, 175, 155] : [S.w, 205, 175]) {
        const isL = L && sw === L.w, sd = isL ? L.d : S.d, most = depth - (f.fd / 2 + S.d + 6); if (most < 130) continue;
        for (const D of [...new Set([Math.min(most, 330), Math.min(most, 265), 230, 200, 165])]) {
          if (D > most + 1) continue; const back = depth - f.fd / 2 - D - S.d, wall = back < 30, q = along([f.x, f.z], f.n, f.fd / 2 + D + S.d / 2 + (wall ? back - 5 : 0)), rot = (f.r + 180) % 360;
          const c = isL ? along(q, f.n, -(sd - S.d) / 2) : q; if (!free(r, ...c, sw, sd, rot, { h: 85, soft: 0 })) continue;
          if (media && !free(r, f.x, f.z, f.w, f.fd, f.r, { h: 90 })) continue;
          // the space between must be open, and a sofa away from the wall needs a way round behind it
          const mid = along([f.x, f.z], f.n, f.fd / 2 + D / 2); if (!free(r, ...mid, Math.min(sw, 180), D - 20, f.r, { h: 60, soft: 1 })) continue;
          plans.push({ v: sw / 60 + (wall ? 1.4 : back < 75 ? -2 : share ? 0.8 : 0) - Math.abs(D - 265) / 90 + (isL ? 1.5 : 0) + (f.v ?? 0) + (media ? 0 : 12), f, q, c, rot, sw, sd, D, wall, back, isL, media });
        }
      }
    };
    if (fire) consider({ x: fire.x, z: fire.z, r: fire.r, n: toWorld(0, 0, fire.r, 0, 1), fd: fire.d, w: fire.w }, false);
    for (const s of spots(r, 150, M0.d, { h: 90, score: s => s.glass ? -4 : s.mid * 1.2 })) consider({ x: s.x, z: s.z, r: s.r, n: s.n, fd: M0.d, w: 150, v: s.v, spot: s }, true);
    plans.sort((a, b) => b.v - a.v); let p = plans[0]; if (second && !fire && p) p = plans.find(q => Math.abs(q.f.r - p.f.r) > 20 && q.v > p.v - 3) ?? p;
    if (!p) { const s = onWall(r, small ? 'sofa2' : 'sofa', { score: s => s.mid }, { w: 170 }); if (s) { corner(r, 'plant'); picture(r, 0); } return s ? 1 : 0; }
    const { f, q, c, rot, sw, sd, D, isL } = p, at = (u, v) => toWorld(...q, rot, u, v); // v grows from the sofa towards the fire or TV
    push(isL ? 'corner' : 'sofa', ...c, rot, { w: sw, ...(isL ? { d: sd } : {}) });
    const n = f.n, media = (x, z, r0, w) => { const i = push('media', x, z, r0, { w: Math.round(Math.min(M0.w, w)) }); const t = toWorld(x, z, r0, 0, -6); raw('tv', ...t, r0, { w: w < 165 ? 110 : 140, h: w < 165 ? 63 : 80, d: 5, y: M0.h }, 0); return i; };
    if (p.media) { let w = 150; for (const t of [M0.w]) if (free(r, f.x, f.z, t, M0.d, f.r, { h: 90 })) w = t; media(f.x, f.z, f.r, w); }
    const round = second || small, cw = round ? cc : cd, gap = S.d / 2 + 45 + cw.d / 2, tv0 = Math.min(gap, S.d / 2 + D - 60 - cw.d / 2); rug(r, 'rug', ...at(0, S.d / 2 + Math.min(D, 250) / 2 - 25), rot, Math.min(340, sw + 70), Math.min(270, D + 20), 'Rug');
    if (D > 140) push(round ? 'circle' : 'coffee', ...at(isL ? -20 : 0, tv0 + (isL && sd > 150 ? 18 : 0)), rot, round && small ? { w: 64, d: 64 } : {});
    // easy chairs turned to the table
    let chairs = 0; const look = at(0, tv0);
    for (const [role, u, v] of [['chair', sw / 2 + 20, 0.62], ['chair2', -sw / 2 - 20, 0.62], ['chair', sw / 2 - 20, 0.85], ['chair2', -sw / 2 + 20, 0.85], ['chair', sw / 2 + 55, 0.5], ['chair2', -sw / 2 - 55, 0.5]]) {
      if (chairs >= (r.area > 24 ? 2 : r.area > 14 ? 1 : 0) || chairs && out.at(-1).side === Math.sign(u)) continue; const e = size(role), w = at(u, S.d / 2 + D * v), a = facing(sub(look, w));
      if (dist(w, look) > e.d / 2 + 58 && free(r, ...w, e.w, e.d, a, { h: 85, pad: 12 })) { push(role, ...w, Math.round(a)).side = Math.sign(u); chairs++; }
    }
    // lamp beside the sofa
    for (const s of [1, -1]) { const w = at(s * (sw / 2 + 30), -S.d / 2 + 26), e = size('small'); if (free(r, ...w, e.w, e.d, rot, { h: 60 })) { const i = push('small', ...w, rot); lampOn({ w: 32, d: 32 }, i); break; } }
    for (const s of [-1, 1]) { const w = at(s * (sw / 2 + 28), -S.d / 2 + 24), e = size('lamp'); if (free(r, ...w, e.w, e.d, rot, { h: e.h })) { push('lamp', ...w, rot); break; } }
    if (p.wall) picture(r, 0, { x: q[0], z: q[1], r: rot, n: [-n[0], -n[1]], w: sw, d: S.d, gap: 5, top: 84, glass: H.openings.some(o => (o.k === 'window' || o.k === 'glass') && overlapOf(boxPoly(...q, sw, S.d + 60, rot), boxPoly(...o.c, o.w, o.wall.t, o.r))) });
    if (fire) { const y = 124, t = toWorld(fire.x, fire.z, fire.r, 0, fire.d / 2 + 1), z = K.fire; const { t: kind, ...zs } = z; raw(kind, ...t, fire.r, { ...zs, y, w: Math.min(z.w, fire.w - 20) }, 0); if (!p.media) { const s = spots(r, 150, M0.d, { h: 90, score: s => (s.glass ? -3 : 0) + s.mid - dist([s.x, s.z], look) / 300 })[0]; if (s) media(s.x, s.z, s.r, 150); } }
    return 5 + sw / 100 + chairs * 0.6 + (fire && !p.media ? 5 : 0);
  }
  const finish = r => { if (r.area > 20) { const b = onWall(r, r.area > 30 ? 'library' : 'books', { pad: 55, score: s => s.glass ? -999 : s.mid + (s.e.l > 260 ? 1 : 0) }, r.area > 30 ? { w: 200 } : {}); if (!b) onWall(r, 'low', { pad: 55, score: s => s.mid }); } if (r.area > 11) corner(r, 'tree'); picture(r, 1); };

  function bedroom(r, k, most) {
    const wide = most ?? (r.area > 11.5 ? 165 : r.area > 9 ? 145 : 95), D = 212; let c, w;
    for (w of [wide, 145, 95]) { const side = w > 100 ? 55 : 0, door = H.openings.find(o => o.k === 'door' && dist(o.c, r.mid) < 600 && [1, -1].some(s => inRoom(along(o.c, o.wall.n, s * (o.wall.t / 2 + 12)), r))); c = spots(r, w + side * 2, D, { h: 105, score: s => (s.glass ? -2.5 : 0) + s.mid * 1.5 + (door ? dist(door.c, [s.x, s.z]) / 250 : 0) + (depthFrom([s.x, s.z], s.n) - D / 2 > 70 ? 1.5 : -3) + (second ? (s.e.k % 2 ? 1.2 : 0) : 0) })[0] ?? (w < 100 ? null : spots(r, w + 40, D, { h: 105 })[0]); if (c) break; }
    if (!c) return;
    push('bed', c.x, c.z, c.r, { w, d: D }); const s = size('small');
    for (const q of [-1, 1]) { const p = toWorld(c.x, c.z, c.r, q * (w / 2 + s.w / 2 + 6), -D / 2 + s.d / 2 + 2); if (free(r, ...p, s.w, s.d, c.r, { h: 60, soft: 1 })) lampOn({ w: 28, d: 28 }, push('small', ...p, c.r, { n: 'Bedside table' })); }
    rug(r, k % 2 ? 'rug2' : 'rug3', ...toWorld(c.x, c.z, c.r, 0, 45), c.r, w + 130, 190, 'Bedroom rug'); picture(r, k + 1, { ...c, w: w + 20, d: D, gap: 3, top: 105 });
    onWall(r, 'wardrobe', { h: 220, pad: 45, score: s => s.glass ? -999 : -Math.min(s.s, s.e.l - s.s) / 200 }, { w: most ? 110 : r.area > 13 ? 200 : 150 });
    if (most) return; if (r.area > 13) onWall(r, 'buffet', { pad: 50, score: s => (s.glass ? -1 : 0) + s.mid }, { w: 110 }); if (r.area > 16) { const e = size('chair'), q = spots(r, e.w, e.d, { h: 85, gap: 12, pad: 35, score: s => (s.glass ? 2 : 0) + windowNear(s) })[0]; if (q) push('chair', q.x, q.z, q.r); } corner(r, 'plant');
  }
  function study(r) {
    const c = onWall(r, 'desk', { h: 75, score: s => (s.glass ? 2 : 0) + s.mid + windowNear(s) }, { w: 150, d: 68 }); if (!c) return;
    const p = along([c.x, c.z], c.n, 34 + 24); if (free(r, ...p, 48, 48, c.r, { h: 80, soft: 1 })) push('seat', ...p, (c.r + 180) % 360, { n: 'Desk chair' }); lampOn({ y: 75, w: 28, d: 28, h: 46 }, c.item, -52);
    rug(r, 'rug3', ...along([c.x, c.z], c.n, 90), c.r, 200, 150, 'Study rug'); onWall(r, 'books', { h: 200, pad: 45, score: s => s.glass ? -999 : s.mid }); if (r.area > 9) { const e = size('chair'), q = spots(r, e.w, e.d, { h: 85, gap: 12, pad: 35, score: s => windowNear(s) })[0]; if (q) push('chair', q.x, q.z, q.r); } corner(r, 'plant'); picture(r, 1);
  }
  function kitchen(r) {
    const isle = H.fixed.find(i => i.t === 'islandunit' && inRoom([i.x, i.z], r));
    if (isle) {
      const n = Math.max(1, Math.min(4, Math.floor(isle.w / 58))), s = CATALOG.stool; for (let k = 0; k < n; k++) { const q = toWorld(isle.x, isle.z, isle.r, (k - (n - 1) / 2) * isle.w / n, isle.d / 2 + 10); if (free(r, ...q, s.w - 4, s.d - 4, 0, { h: 20, y: 100, soft: 1 })) raw('stool', ...q, (isle.r + 180) % 360, { n: 'Island stool', ...K.stool }); }
      for (const u of isle.w > 130 ? [-isle.w / 4, isle.w / 4] : [0]) push('overIsland', ...toWorld(isle.x, isle.z, isle.r, u, 0), 0, { n: 'Island lamp', y: H.ceilingCm - 91, h: 91 }, 0).lampHere = 1; const q = toWorld(isle.x, isle.z, isle.r, isle.w * -0.12, -6); raw('styling', ...q, isle.r, { n: 'Kitchen styling', p: 'kitchen', c: K.clay, w: 80, d: 34, y: isle.h }, 0);
    }
    const sink = H.fixed.find(i => i.t === 'sinkunit' && inRoom([i.x, i.z], r)); if (sink) { const p = toWorld(sink.x, sink.z, sink.r, 0, sink.d / 2 + 42), [, o] = spec('runner'); if (free(r, ...p, 170, 60, sink.r, { h: 2, soft: 1 })) raw('rug', ...p, sink.r, { n: 'Kitchen runner', ...o, w: 170, d: 60 }, 0); }
  }
  function bathroom(r) {
    const near = t => H.fixed.find(i => i.t === t && inRoom([i.x, i.z], r)), b = near('basin'), s = near('shower') ?? near('bath');
    if (b) { const p = toWorld(b.x, b.z, b.r, 0, -b.d / 2 + 3); if (free(r, ...p, 60, 4, b.r, { y: 118, h: 70 })) raw('mirror', ...p, b.r, { y: 118, w: Math.min(74, b.w - 6), h: Math.min(74, b.w - 6), ...K.mirror }); }
    for (const q of [s, b]) if (q) { const p = toWorld(q.x, q.z, q.r, 0, q.d / 2 + 28); if (free(r, ...p, 72, 46, q.r, { h: 2, soft: 1 })) { raw('rug', ...p, q.r, { n: 'Bath mat', w: 72, d: 46, p: 'plain', c: K.towel, c2: K.towel }, 0); break; } }
    const c = spots(r, 34, 32, { h: 44, pad: 8, score: q => s ? -dist([q.x, q.z], [s.x, s.z]) / 100 : 0 })[0]; if (c) raw('side', c.x, c.z, c.r, { n: 'Towel stool', w: 34, d: 32, h: 44, c: K.wood, c2: K.wood, dec: K.towel, ds: 'bath' });
  }
  function hall(r) {
    const c = onWall(r, 'slim', { score: s => { const d = depthFrom([s.x, s.z], s.n); return s.glass || d < 95 ? -999 : s.mid * 2 + Math.min(d, 200) / 200; }, whole: 1 }, { w: 80, d: 30 }); if (c) { const p = along([c.x, c.z], c.n, -15), y = 116; if (free(r, ...p, 60, 4, c.r, { y, h: 70 })) raw('mirror', ...p, c.r, { y, w: 66, h: 66, ...K.mirror }); lampOn({ w: 26, d: 26 }, c.item, -22); }
    const e = sidesOf(r).sort((a, b) => b.l - a.l)[0]; if (e) rug(r, 'runner', ...r.mid, facing([-e.u[1], e.u[0]]), Math.min(260, e.l * 0.6), 80, 'Hall runner');
  }
  function terrace(r) {
    const [tc, tw, cu, pot, seat, so = {}] = K.terrace, c = spots(r, 185, 82, { h: 72, gap: 8, score: s => s.mid + depthFrom([s.x, s.z], s.n) / 400 })[0];
    if (c) { raw('sofa', c.x, c.z, c.r, { n: 'Outdoor sofa', w: 185, d: 80, h: 72, v: 'low', c: tc, c2: tw, cu }); const p = along([c.x, c.z], c.n, 95), g = CATALOG[seat]; if (free(r, ...p, 95, 50, c.r, { h: 34 })) raw('coffee', ...p, c.r, { n: 'Outdoor table', w: 95, d: 50, h: 34, c: tw, c2: tw, dec: pot, ds: 'clay' }); for (const s of [-1, 1]) { const q = toWorld(c.x, c.z, c.r, s * 118, 105); if (free(r, ...q, 74, 74, c.r, { h: 74, pad: 8 })) raw(seat, ...q, facing(sub(p, q)), { n: 'Outdoor chair', w: 74, d: 74, h: 74, c: tc, c2: tw, ...so }); } }
    else for (const s of spots(r, 74, 74, { h: 74, gap: 6, score: s => s.mid }).slice(0, 1)) raw(seat, s.x, s.z, s.r, { n: 'Outdoor chair', w: 74, d: 74, h: 74, c: tc, c2: tw, ...so });
    for (const [t, h, w] of [['olive', 170, 80], ['plant', 90, 56]]) { const s = spots(r, w * 0.7, w * 0.7, { h, gap: 6, score: s => -Math.min(s.s, s.e.l - s.s) / 50 })[0]; if (s) raw(t, s.x, s.z, 0, { h, w, d: w, c2: pot }); }
  }

  const has = k => H.rooms.some(r => r.k === k), big = H.rooms.filter(r => r.k === 'living').sort((a, b) => b.area - a.area)[0]; let bed = 0, eaten = has('dining');
  for (const r of [...H.rooms].sort((a, b) => (b === big) - (a === big))) {
    if (r.k === 'living') { kitchen(r); const share = r === big && !has('dining') && r.area > 22; if (share) { // sitting and eating in one room: try both orders and keep the better one
        const mark = [out.length, placed.length], tryIt = first => { out.length = mark[0]; placed.length = mark[1]; let sit, eat; if (first) { sit = living(r, true); eat = dining(r, false); } else { eat = dining(r, false); sit = living(r, true); } eaten = !!eat; return sit * 1.2 + eat + (eat ? 6 : 0); };
        const a = tryIt(true), b = tryIt(false); if (a >= b) tryIt(true);
      } else living(r); finish(r); }
    else if (r.k === 'dining') dining(r, true);
    else if (r.k === 'kitchen') { kitchen(r); if (!eaten) eaten = !!dining(r, false); }
    else if (r.k === 'studio') { kitchen(r); bedroom(r, 0, 145); living(r, true); if (!eaten) dining(r, false); picture(r, 1); }
    else if (r.k === 'bedroom') bedroom(r, bed++);
    else if (r.k === 'study') study(r); else if (r.k === 'bath') bathroom(r); else if (r.k === 'hall') hall(r); else if (r.k === 'outdoor') terrace(r);
    if (['living', 'studio', 'dining', 'bedroom', 'study'].includes(r.k)) curtains(r);
    if (['living', 'studio', 'bedroom', 'study', 'hall'].includes(r.k) || r.k === 'kitchen') shade(r);
  }
  out.push(...doorItems(H, K.door[0]));
  for (const i of out) { delete i.lampHere; delete i.side; }
  return out;
}

// One door piece for every doorway, solid unless you pick glass
function doorItems(H, look = {}) {
  return H.openings.filter(o => o.k === 'door').map(o => it('door', Math.round(o.c[0] * 10) / 10, Math.round(o.c[1] * 10) / 10, o.r, { id: 'door-' + o.id, n: 'Door', w: o.w, d: Math.max(8, o.wall.t), h: o.y1, k: o.w > 125 ? 'double' : 'hinge', o: 25, g: 'frosted', fit: 1, c: '#f1f0ec', c2: '#8f9294', f: 'paint', f2: 'metal', ...look, p: 'solid', rail: undefined }));
}
// Keep a layout's doors in step with the floor plan
function syncDoors(items, H = HOUSE) {
  if (H.custom) return items;
  const want = doorItems(H), rest = items.filter(i => !(i.t === 'door' && i.fit));
  return rest.concat(want.map(d => { const old = items.find(i => i.id === d.id); if (!old) return fill(d, d.id); const turn = Math.abs(((old.r - d.r + 540) % 360) - 180) > 90 ? 180 : 0; return { ...old, x: d.x, z: d.z, w: d.w, d: d.d, h: d.h, r: (d.r + turn) % 360 }; }));
}

// Your own arrangement in another style: every piece keeps its place and size and takes the look of the matching piece.
const LIKE = { sofa: ['sofa', 'sofa2'], curved: ['sofa'], lsofa: ['corner'], daybed: ['daybed'], armchair: ['chair', 'chair2'], lounge: ['chair', 'chair2'], tub: ['chair', 'chair2'], wicker: ['chair', 'chair2'], pouf: ['pouf'], bench: ['seatBench'], coffee: ['coffee'], round: ['circle'], drum: ['circle'], side: ['small'], table: ['table'], pedestal: ['circleTable'], chair: ['seat'], woodchair: ['seat'], stool: ['stool'], desk: ['desk'], bed: ['bed'], wardrobe: ['wardrobe'], sideboard: ['buffet'], dresser: ['buffet'], chest: ['low'], tvbench: ['media'], halfmoon: ['slim'], vitrine: ['store'], bookcase: ['books'], library: ['library'], rug: ['rug', 'rug2', 'rug3'], runner: ['runner'], floorlamp: ['lamp'], tripod: ['lamp'], arc: ['lamp'], tablelamp: ['glow'], pendant: ['shade'], lantern: ['shade'], linear: ['overTable'], plant: ['plant'], snake: ['plant'], olive: ['tree'], branches: ['tree'], frame: ['frame'], mirror: ['mirror'], screen: ['screen'] };
function restyle(items, style) {
  const K = STYLES[style].make(), n = {};
  return clone(items).map(i => {
    if (i.t === 'door') return { ...i, ...K.door[0], p: i.p, k: i.k, rail: undefined };
    if (i.t === 'curtain') return { ...i, c: K.drape[0], c2: K.drape[1] };
    const roles = LIKE[i.t]; if (!roles) return i; const k = n[i.t] = (n[i.t] ?? -1) + 1, s = roles[k % roles.length] && K[roles[k % roles.length]]; if (!s) return i;
    const { w, d, h, y, n: name, p, ...look } = s, t = s.t ?? i.t, c = CATALOG[t], keep = t === i.t;
    return { id: i.id, x: i.x, z: i.z, r: i.r, m: i.m, w: i.w, d: i.d, h: keep ? i.h : h ?? c.h, y: i.y, n: i.n === CATALOG[i.t].n ? c.n : i.n, c: c.c, c2: c.c2, ...(p ? { p } : i.p && keep ? { p: i.p } : {}), ...look, t };
  });
}
if (typeof module !== 'undefined') module.exports = { arrange, doorItems };

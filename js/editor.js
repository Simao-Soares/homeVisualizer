// Floor plan editor: trace over a picture of the plan, or draw from measurements. Works on a copy; nothing changes until you save.
const NS = 'http://www.w3.org/2000/svg';
const svg = (tag, a = {}, ...kids) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(a)) if (v !== undefined) e.setAttribute(k, v); e.append(...kids); return e; };
const STEPS = [['plan', 'Scale'], ['walls', 'Walls'], ['open', 'Doors and windows'], ['fixed', 'Fixed units'], ['rooms', 'Rooms']];
const WALLS = { outer: ['Outside wall', 30, 'wall'], inner: ['Inside wall', 10, 'wall'], line: ['Divider, no wall', 6, 'line'] };
const E = { on: false };

function startEditor(h, fresh) {
  h.walls ??= []; h.fixed ??= []; h.rooms ??= [];
  h.walls.forEach(w => { w.id ??= uid(); w.open ??= []; w.open.forEach(o => o.id ??= uid()); }); h.fixed.forEach((i, k) => i.id ??= uid() + k); h.fixed = h.fixed.map(fixedDefault);
  Object.assign(E, { on: true, h, fresh, step: h.trace && fresh ? 'plan' : 'walls', wall: h.walls.length ? 'inner' : 'outer', move: false, kind: 'door', unit: 'units', draft: null, ruler: null, sel: null, undo: [], last: snapE(h), img: '', drag: null, hover: null, touched: false, seen: !fresh });
  $('editor').hidden = false; $('edTitle').textContent = h.name; urlOf(h.trace?.img ?? '').then(u => { E.img = u; drawE(); }); fitE(); panelE(); drawE(); $('edBoard').focus({ preventScroll: true });
}
const snapE = h => JSON.stringify({ walls: h.walls, fixed: h.fixed, rooms: h.rooms, trace: h.trace, ceil: h.ceil });
function didE() { const now = snapE(E.h); if (now === E.last) return; E.undo.push(E.last); if (E.undo.length > 80) E.undo.shift(); E.last = now; E.touched = true; panelE(); drawE(); }
function undoE() { if (E.draft) { E.draft.pop(); if (!E.draft.length) E.draft = null; return drawE(); } const s = E.undo.pop(); if (!s) return; Object.assign(E.h, JSON.parse(s)); if (!JSON.parse(s).trace) delete E.h.trace; E.last = s; E.sel = null; panelE(); drawE(); }

// ---------- View: k is pixels per cm
const board = $('edBoard');
function fitE() {
  const t = E.h.trace, pts = E.h.walls.flatMap(w => [w.a, w.b]); if (t) pts.push([t.x, t.z], [t.x + t.w * t.s, t.z + t.h * t.s]); if (!pts.length) pts.push([-100, -100], [1100, 800]);
  const x0 = Math.min(...pts.map(p => p[0])), x1 = Math.max(...pts.map(p => p[0])), z0 = Math.min(...pts.map(p => p[1])), z1 = Math.max(...pts.map(p => p[1])), W = board.clientWidth || 800, H = board.clientHeight || 600;
  E.k = Math.min((W - 60) / (x1 - x0 + 60), (H - 60) / (z1 - z0 + 60)); E.x = W / 2 - (x0 + x1) / 2 * E.k; E.y = H / 2 - (z0 + z1) / 2 * E.k;
}
const toCm = e => { const r = board.getBoundingClientRect(); return [(e.clientX - r.left - E.x) / E.k, (e.clientY - r.top - E.y) / E.k]; };
function zoomE(f, cx = board.clientWidth / 2, cy = board.clientHeight / 2) { const k = Math.max(0.05, Math.min(6, E.k * f)); E.x = cx - (cx - E.x) * k / E.k; E.y = cy - (cy - E.y) * k / E.k; E.k = k; drawE(); }

// ---------- Snapping: corners first, then walls, then square lines from the last point
function snapPoint(p, { from = null, skip = [], free = false } = {}) {
  const near = 12 / E.k, walls = E.h.walls.filter(w => !skip.includes(w)), corners = walls.flatMap(w => [w.a, w.b]).concat(E.draft ? E.draft.slice(0, -1) : []);
  let best = null; for (const c of corners) { const d = dist(c, p); if (d < near && (!best || d < best.d)) best = { d, p: [...c], how: 'corner' }; }
  if (best) return best;
  let q = [...p], guides = [];
  if (from && !free) { const dx = Math.abs(p[0] - from[0]), dz = Math.abs(p[1] - from[1]); if (dz < dx * 0.16) { q[1] = from[1]; guides.push(1); } else if (dx < dz * 0.16) { q[0] = from[0]; guides.push(0); } }
  for (const w of walls) { // meet a wall, along the line being drawn when there is one
    const n = nearestOn(q, w.a, w.b); if (n.d > near) continue;
    if (guides.length && from) { const d = unit(from, q), den = cross(d, unit(w.a, w.b)); if (Math.abs(den) > 0.1) { const t = cross(sub(w.a, from), unit(w.a, w.b)) / den; return { p: along(from, d, t), how: 'wall' }; } }
    return { p: n.q, how: 'wall' };
  }
  for (const a of [0, 1]) if (!guides.includes(a)) { const c = corners.find(c => Math.abs(c[a] - q[a]) < near * 0.7); if (c) q[a] = c[a]; }
  return { p: q.map(v => Math.round(v)), how: guides.length ? 'square' : '' };
}
const wallAt = (p, tol = 14) => E.h.walls.filter(w => w.k !== 'line').map(w => ({ w, ...nearestOn(p, w.a, w.b) })).filter(n => n.d < Math.max(tol / E.k, n.w.t / 2 + 3)).sort((a, b) => a.d - b.d)[0];
const lineAt = p => E.h.walls.map(w => ({ w, ...nearestOn(p, w.a, w.b) })).filter(n => n.d < Math.max(12 / E.k, n.w.t / 2)).sort((a, b) => a.d - b.d)[0];
const openAt = p => { const n = wallAt(p); return n && n.w.open.map(o => ({ o, w: n.w })).find(q => Math.abs(q.o.at - n.s) < Math.max(q.o.w / 2, 10 / E.k)); };
const unitAt = p => [...E.h.fixed].reverse().find(i => inPoly(p, itemPoly(i)));

function addWall(a, b) {
  if (dist(a, b) < 8) return; const [, t, k] = WALLS[E.wall]; const same2 = E.h.walls.some(w => (dist(w.a, a) < 3 && dist(w.b, b) < 3) || (dist(w.a, b) < 3 && dist(w.b, a) < 3)); if (same2) return;
  E.h.walls.push({ id: uid(), a: a.map(Math.round), b: b.map(Math.round), t, ...(k === 'line' ? { k } : {}), open: [] });
}
function addOpening(n) {
  const d = OPENINGS[E.kind], l = dist(n.w.a, n.w.b), w = Math.min(d.w, Math.max(30, l - 12)); if (l < 40) return toast('This wall is too short');
  const at = Math.max(w / 2 + 4, Math.min(l - w / 2 - 4, n.s)); if (n.w.open.some(o => Math.abs(o.at - at) < (o.w + w) / 2)) return toast('Something is already there. Drag it aside first.');
  const o = { id: uid(), k: E.kind, at: Math.round(at), w, y0: d.y0, y1: Math.min(d.y1, E.h.ceil - 5) }; n.w.open.push(o); E.sel = { k: 'open', o, w: n.w }; didE();
}
function placeUnit(i, p) { // stand against the nearest wall, facing the room
  const near = E.h.walls.filter(w => w.k !== 'line').map(w => ({ w, ...nearestOn(p, w.a, w.b) })).sort((a, b) => a.d - b.d)[0]; i.x = Math.round(p[0]); i.z = Math.round(p[1]);
  if (!near || i.t === 'islandunit' || near.d > near.w.t / 2 + i.d / 2 + 45) return;
  const u = unit(near.w.a, near.w.b); let n = [-u[1], u[0]]; if (dot(sub(p, near.q), n) < 0) n = [-n[0], -n[1]];
  let s = near.s; const l = dist(near.w.a, near.w.b);
  // slide against corners and neighbouring units
  const c = v => along(along(near.w.a, u, v), n, near.w.t / 2 + i.d / 2 + 0.3); i.r = facing(n); const edges = [];
  for (const o of E.h.fixed) if (o !== i && Math.abs(((o.r - i.r + 540) % 360) - 180) < 2) { const v = dot(sub([o.x, o.z], near.w.a), u), off = Math.abs(dot(sub([o.x, o.z], c(v)), n)); if (off < 40) edges.push(v + o.w / 2 + i.w / 2, v - o.w / 2 - i.w / 2); }
  for (const o of E.h.walls) if (o !== near.w && o.k !== 'line') { const q = nearestOn(along(c(s), n, 0), o.a, o.b), v = dot(sub(q.q, near.w.a), u); if (Math.abs(dot(unit(o.a, o.b), u)) < 0.2 && q.d < i.w) edges.push(v + o.t / 2 + i.w / 2 + 0.3, v - o.t / 2 - i.w / 2 - 0.3); }
  const e = edges.filter(v => Math.abs(v - s) < 16).sort((a, b) => Math.abs(a - s) - Math.abs(b - s))[0]; if (e !== undefined) s = e; s = Math.max(0, Math.min(l, s));
  [i.x, i.z] = c(s).map(v => Math.round(v * 10) / 10);
}

// ---------- Drawing
function drawE() {
  if (!E.on) return;
  const h = E.h, k = E.k, W = board.clientWidth, H = board.clientHeight, P = p => [p[0] * k + E.x, p[1] * k + E.y], poly = (pts, a) => svg('polygon', { points: pts.map(p => P(p).map(v => v.toFixed(1)).join()).join(' '), ...a }), line = (a, b, o) => { const [x1, y1] = P(a), [x2, y2] = P(b); return svg('line', { x1, y1, x2, y2, ...o }); };
  const text = (p, t, c = 'tag', dy = 0) => { const [x, y] = P(p); const e = svg('text', { x, y: y + dy, class: c, 'text-anchor': 'middle', 'dominant-baseline': 'middle' }); e.textContent = t; return e; };
  const kids = [];
  if (h.trace && E.img) { const t = h.trace, [x, y] = P([t.x, t.z]); kids.push(svg('image', { href: E.img, x, y, width: t.w * t.s * k, height: t.h * t.s * k, opacity: E.step === 'plan' ? 1 : t.op ?? 0.6, preserveAspectRatio: 'none' })); }
  const g = k > 0.25 ? 100 : 500; for (let x = Math.ceil(-E.x / k / g) * g; x * k + E.x < W; x += g) kids.push(svg('line', { x1: x * k + E.x, y1: 0, x2: x * k + E.x, y2: H, class: 'grid' })); for (let z = Math.ceil(-E.y / k / g) * g; z * k + E.y < H; z += g) kids.push(svg('line', { x1: 0, y1: z * k + E.y, x2: W, y2: z * k + E.y, class: 'grid' }));
  E.rooms = E.step === 'plan' ? [] : findRooms(h);
  for (const r of E.rooms) { kids.push(poly(r.inner, { class: 'area' + (E.sel?.k === 'room' && E.sel.id === r.id ? ' on' : '') })); }
  for (const w of h.walls) { const on = E.sel?.k === 'wall' && E.sel.w === w; if (w.k === 'line') kids.push(line(w.a, w.b, { class: 'divider' + (on ? ' on' : '') })); else { const u = unit(w.a, w.b), n = [-u[1] * w.t / 2, u[0] * w.t / 2], a = along(w.a, u, -w.t / 2), b = along(w.b, u, w.t / 2), A = h.walls.some(o => o !== w && (dist(o.a, w.a) < 3 || dist(o.b, w.a) < 3)) ? a : w.a, B = h.walls.some(o => o !== w && (dist(o.a, w.b) < 3 || dist(o.b, w.b) < 3)) ? b : w.b; kids.push(poly([[A[0] + n[0], A[1] + n[1]], [B[0] + n[0], B[1] + n[1]], [B[0] - n[0], B[1] - n[1]], [A[0] - n[0], A[1] - n[1]]], { class: 'wall' + (on ? ' on' : '') })); } }
  for (const w of h.walls) for (const o of w.open) {
    const u = unit(w.a, w.b), n = [-u[1], u[0]], at = (s, v) => along(along(w.a, u, o.at + s), n, v), t = w.t / 2 + 0.8, on = E.sel?.o === o;
    kids.push(poly([at(-o.w / 2, -t), at(o.w / 2, -t), at(o.w / 2, t), at(-o.w / 2, t)], { class: 'hole ' + o.k + (on ? ' on' : '') }));
    if (o.k === 'window' || o.k === 'glass') kids.push(line(at(-o.w / 2, 0), at(o.w / 2, 0), { class: 'pane' + (on ? ' on' : '') }));
    if (o.k === 'door') { const a = P(at(-o.w / 2, t)), b = P(at(-o.w / 2, t + o.w)), c = P(at(o.w / 2, t)); kids.push(svg('path', { d: `M${a}L${b}A${o.w * k} ${o.w * k} 0 0 0 ${c}`, class: 'swing' + (on ? ' on' : '') })); }
  }
  for (const i of h.fixed) {
    const on = E.sel?.i === i, p = itemPoly(i); kids.push(poly(p, { class: 'unit' + (on ? ' on' : '') })); const f = toWorld(i.x, i.z, i.r, 0, i.d / 2), q = toWorld(i.x, i.z, i.r, 0, i.d / 2 - 9); kids.push(line(f, q, { class: 'nose' }));
    if (Math.max(i.w, i.d) * k > 46 && (E.step === 'fixed' || on)) kids.push(text([i.x, i.z], CATALOG[i.t].n.split(' ')[0], 'small'));
  }
  if (E.step === 'walls' && (E.move || E.draft)) { const seen = []; for (const w of h.walls) for (const p of [w.a, w.b]) if (!seen.some(q => dist(p, q) < 2)) { seen.push(p); const [cx, cy] = P(p); kids.push(svg('circle', { cx, cy, r: 6, class: 'knob' })); } }
  if (E.draft) {
    const D = E.draft, t = WALLS[E.wall][1] * k; for (let j = 0; j + 1 < D.length; j++) kids.push(line(D[j], D[j + 1], { class: 'draft', 'stroke-width': Math.max(3, t) }));
    const z = D[D.length - 1], y = D[D.length - 2]; if (y && dist(y, z) > 5) kids.push(text([(y[0] + z[0]) / 2, (y[1] + z[1]) / 2], (E.typed ? E.typed + '_' : Math.round(dist(y, z))) + ' cm', 'tag', -16)); const [cx, cy] = P(z); kids.push(svg('circle', { cx, cy, r: 7, class: 'spot ' + (E.how ?? '') }));
  } else if (E.hover && E.step === 'walls' && !E.move) { const [cx, cy] = P(E.hover.p); kids.push(svg('circle', { cx, cy, r: 7, class: 'spot ' + E.hover.how })); }
  if (E.ruler?.length > 1) { const [a, b] = E.ruler; kids.push(line(a, b, { class: 'ruler' })); for (const p of [a, b]) { const [cx, cy] = P(p); kids.push(svg('circle', { cx, cy, r: 6, class: 'spot corner' })); } }
  if (E.sel?.k === 'wall') { const w = E.sel.w; kids.push(text([(w.a[0] + w.b[0]) / 2, (w.a[1] + w.b[1]) / 2], Math.round(dist(w.a, w.b)) + ' cm', 'tag', -18)); }
  if (E.sel?.o) { const { o, w } = E.sel, l = dist(w.a, w.b), u = unit(w.a, w.b); for (const [a, b] of [[0, o.at - o.w / 2], [o.at + o.w / 2, l]]) if (b - a > 14) kids.push(text(along(w.a, u, (a + b) / 2), Math.round(b - a), 'tag')); }
  if (E.step !== 'plan') for (const r of E.rooms) { if (E.step === 'fixed') continue; kids.push(text(r.at, r.n, 'room')); kids.push(text(r.at, r.area.toFixed(1) + ' m²', 'size', 17)); }
  board.replaceChildren(...kids);
}

// ---------- Side panel
function panelE() {
  const h = E.h, box = $('edBody'), s = E.step, note = t => el('p', { className: 'note', textContent: t }), num = (label, v, lo, hi, set) => { const i = el('input', { type: 'number', value: Math.round(v), min: lo, max: hi, inputMode: 'decimal' }); i.onchange = () => { const n = +i.value; if (i.value !== '' && Number.isFinite(n)) set(Math.max(lo, Math.min(hi, n))); didE(); panelE(); drawE(); }; return el('label', {}, label, i); };
  const seg = (list, val, set, name) => { const g = el('div', { className: 'seg', role: 'group', ariaLabel: name }, ...list.map(([k, n]) => el('button', { textContent: n, onclick: () => { set(k); panelE(); drawE(); } }))); [...g.children].forEach((b, j) => b.setAttribute('aria-pressed', list[j][0] === val)); return g; };
  const drop = (label, list, val, set) => { const q = el('select', {}, ...Object.entries(list).map(([k, n]) => el('option', { value: k, textContent: Array.isArray(n) ? n[0] : n.n ?? n }))); q.value = val; q.onchange = () => { set(q.value); didE(); panelE(); drawE(); }; return el('label', { className: 'wide' }, label, q); };
  const del = act => el('button', { textContent: 'Delete', onclick: () => { act(); E.sel = null; didE(); panelE(); drawE(); } });
  [...$('edSteps').children].forEach(b => b.setAttribute('aria-pressed', b.dataset.v === s)); { const t = $('edSteps'), b = t.querySelector('[aria-pressed=true]'); if (b && t.scrollWidth > t.clientWidth) t.scrollLeft = b.offsetLeft - t.offsetLeft - 16; } $('edUndo').disabled = !E.undo.length && !E.draft;
  const out = [];
  if (s === 'plan') {
    if (h.trace) {
      out.push(note('Find a wall or room on your plan with a known length, the longer the better. Draw a line along it, then type its real length.'));
      if (E.ruler?.length > 1 && dist(...E.ruler) > 2) { const i = el('input', { type: 'number', min: 10, max: 10000, placeholder: 'e.g. 420', inputMode: 'decimal', id: 'edReal' }); const go = () => { const n = +i.value; if (!(n >= 10)) return i.focus(); rescale(n / dist(...E.ruler), E.ruler[0]); E.ruler = null; E.step = 'walls'; didE(); fitE(); panelE(); drawE(); toast('Scale set. Now trace the walls.'); }; i.onkeydown = e => { if (e.key === 'Enter') go(); }; out.push(el('label', { className: 'wide' }, 'Real length of that line, in cm', i), el('button', { className: 'main', textContent: 'Set scale', onclick: go })); }
      else out.push(el('p', { className: 'todo', textContent: 'Drag along the known length on the plan.' }));
      const r = el('input', { type: 'range', min: 0.1, max: 1, step: 0.05, value: h.trace.op ?? 0.6 }); r.oninput = () => { h.trace.op = +r.value; drawE(); }; r.onchange = didE;
      out.push(el('div', { className: 'row wrap' }, el('button', { textContent: 'Turn plan 90°', onclick: turnPlan }), el('button', { textContent: 'Remove picture', onclick: () => { delete h.trace; E.img = ''; didE(); panelE(); drawE(); } })), el('label', { className: 'wide' }, 'Plan picture strength while drawing', r));
    } else out.push(note('No plan picture yet. You can draw from measurements, or add a picture to trace.'));
    const f = el('input', { type: 'file', accept: 'image/*,.pdf,application/pdf', hidden: true }); f.onchange = async () => { const file = f.files[0]; if (!file) return; try { const was = h.trace, t = await traceFrom(file); h.trace = was ? { ...t, x: was.x, z: was.z, s: was.s * Math.max(was.w, was.h) / Math.max(t.w, t.h) } : t; E.img = await urlOf(t.img); E.ruler = null; didE(); fitE(); panelE(); drawE(); } catch (err) { toast(err.message === 'file' ? 'PDFs only open when the app runs from a website' : 'That picture could not be read'); } };
    out.push(el('button', { textContent: h.trace ? 'Use another picture' : 'Add a plan picture', onclick: () => f.click() }), f, num('Ceiling height, cm', h.ceil, 180, 600, v => h.ceil = v));
  }
  if (s === 'walls') {
    out.push(seg([['draw', 'Draw'], ['move', 'Select and move']], E.move ? 'move' : 'draw', v => { E.move = v === 'move'; endDraft(); E.sel = null; }, 'Wall tool'));
    if (!E.move) {
      out.push(drop('Draw as', WALLS, E.wall, v => { endDraft(); E.wall = v; }), note(E.draft ? 'Click the next corner. Type a number and press Enter for an exact length in cm.' : 'Click a corner to start, then each next corner. Lines snap square and to other walls. Walls are drawn along their middle.'));
      if (E.draft) out.push(el('button', { className: 'main', textContent: 'Finish this wall', onclick: () => { endDraft(); panelE(); drawE(); } }));
      if (E.wall === 'line') out.push(note('Use a divider to split an open space into two rooms, or to outline a terrace.'));
    } else out.push(note('Click a wall to change it. Drag a wall or a corner to move it.'));
    if (E.sel?.k === 'wall') { const w = E.sel.w; out.push(el('div', { className: 'pick' }, el('div', { className: 'nums two' }, num('Length', dist(w.a, w.b), 10, 5000, v => stretch(w, v)), ...(w.k === 'line' ? [] : [num('Thickness', w.t, 4, 120, v => w.t = v)])), drop('Type', { wall: 'Wall', line: 'Divider, no wall' }, w.k ?? 'wall', v => { if (v === 'line') { w.k = 'line'; w.open = []; } else { delete w.k; if (w.t < 8) w.t = 10; } }), del(() => h.walls = h.walls.filter(q => q !== w)))); }
  }
  if (s === 'open') {
    out.push(drop('Add', OPENINGS, E.kind, v => { E.kind = v; E.sel = null; }), note(h.walls.length ? 'Click a wall to put it there. Drag it along the wall to move it.' : 'Draw the walls first.'));
    if (E.sel?.o) { const { o, w } = E.sel; out.push(el('div', { className: 'pick' }, drop('Type', OPENINGS, o.k, v => { const a = OPENINGS[v], b = OPENINGS[o.k]; if (a.y0 !== b.y0) o.y0 = a.y0; o.k = v; }), el('div', { className: 'nums two' }, num('Width', o.w, 20, Math.max(20, dist(w.a, w.b) - 4), v => { o.w = v; o.at = Math.max(v / 2, Math.min(dist(w.a, w.b) - v / 2, o.at)); }), num('Top, from floor', o.y1, o.y0 + 20, h.ceil - 2, v => o.y1 = v), ...(o.k === 'window' ? [num('Sill, from floor', o.y0, 0, o.y1 - 20, v => o.y0 = v)] : [])), del(() => w.open = w.open.filter(q => q !== o)))); }
  }
  if (s === 'fixed') {
    const groups = {}; for (const [t, c] of Object.entries(FIXED)) (groups[c.cat] ??= []).push([t, c]);
    if (E.sel?.i) { const i = E.sel.i; out.push(el('div', { className: 'pick' }, el('b', { textContent: CATALOG[i.t].n }), el('div', { className: 'nums two' }, num('Width', i.w, 10, 1000, v => i.w = v), num('Depth', i.d, 5, 1000, v => i.d = v), ...(['units', 'sinkunit', 'hobunit', 'tallunit', 'wallunit', 'islandunit', 'washer', 'basin'].includes(i.t) ? [num('Height', i.h, 20, h.ceil, v => i.h = v)] : [])), (() => { const c = el('input', { type: 'color', value: i.c }); c.onchange = () => { i.c = c.value; didE(); }; return el('label', { className: 'wide' }, 'Colour', c); })(), el('div', { className: 'row wrap' }, el('button', { textContent: 'Turn 90°', onclick: () => { i.r = (i.r + 90) % 360; didE(); } }), ...(i.t === 'shower' ? [el('button', { textContent: 'Flip side', onclick: () => { i.m = !i.m; didE(); } })] : []), el('button', { textContent: 'Duplicate', onclick: () => { const n = { ...clone(i), id: uid() }; const p = toWorld(i.x, i.z, i.r, i.w, 0); n.x = p[0]; n.z = p[1]; h.fixed.push(n); E.sel = { k: 'unit', i: n }; didE(); } }), del(() => h.fixed = h.fixed.filter(q => q !== i))))); }
    out.push(note('These belong to the house and stay the same in every furniture layout. Pick one, then click the plan. It lines up with the nearest wall.'));
    for (const [g, l] of Object.entries(groups)) out.push(el('h2', { textContent: g }), el('div', { className: 'grid' }, ...l.map(([t, c]) => { const b = el('button', { onclick: () => { E.unit = t; E.sel = null; panelE(); drawE(); } }, c.n, el('small', { textContent: `${c.w} × ${c.d} cm` })); b.setAttribute('aria-pressed', E.unit === t && !E.sel); return b; })));
  }
  if (s === 'rooms') {
    const list = findRooms(h); out.push(note(list.length ? 'Name each room and say what it is for. The suggested furniture depends on it.' : 'No closed rooms found yet. A room appears when its walls meet all the way round.'));
    for (const r of list) {
      const keep = c => { const l = list.map(({ id, n, k, floor, at, set }) => ({ id, n, k, floor, at, ...(set ? { set } : {}) })), q = l.find(q => q.id === r.id); Object.assign(q, c, { set: 1 }); h.rooms = l; didE(); };
      const n = el('input', { value: r.n, maxLength: 40, ariaLabel: 'Room name', onfocus: () => { E.sel = { k: 'room', id: r.id }; drawE(); }, onchange: e => keep({ n: e.target.value.trim() || r.n }) });
      const pick = (o, v, f, name) => { const q = el('select', { ariaLabel: name, onfocus: () => { E.sel = { k: 'room', id: r.id }; drawE(); }, onchange: () => f(q.value) }, ...Object.entries(o).map(([a, b]) => el('option', { value: a, textContent: b }))); q.value = v; return q; };
      const auto = r.n === ROOM_KINDS[r.k] || /^Room \d+$/.test(r.n);
      out.push(el('div', { className: 'roomRow' + (E.sel?.k === 'room' && E.sel.id === r.id ? ' on' : '') }, n, el('span', { textContent: r.area.toFixed(1) + ' m²' }), pick(ROOM_KINDS, r.k, v => keep({ k: v, floor: floorFor(v), ...(auto ? { n: v === 'other' ? r.n : ROOM_KINDS[v] } : {}) }), 'What the room is for'), pick(ROOM_FLOORS, r.floor, v => keep({ floor: v }), 'Floor')));
    }
  }
  const i = STEPS.findIndex(q => q[0] === s), nxt = STEPS[i + 1]; if (nxt && !(s === 'plan' && h.trace && E.fresh && !E.undo.length)) out.push(el('button', { className: 'next', textContent: 'Next: ' + nxt[1].toLowerCase(), onclick: () => step(nxt[0]) }));
  box.replaceChildren(...out);
}
function step(s) { endDraft(); E.step = s; if (s === 'rooms') E.seen = true; E.sel = null; E.ruler = null; E.hover = null; $('edBody').scrollTop = 0; panelE(); drawE(); }
function endDraft() { if (!E.draft) return; E.draft = null; E.typed = ''; didE(); }
// A new scale resizes the picture and everything already traced from it
function rescale(f, c) {
  const h = E.h, m = p => [Math.round((c[0] + (p[0] - c[0]) * f) * 10) / 10, Math.round((c[1] + (p[1] - c[1]) * f) * 10) / 10]; [h.trace.x, h.trace.z] = m([h.trace.x, h.trace.z]); h.trace.s *= f;
  for (const w of h.walls) { w.a = m(w.a); w.b = m(w.b); for (const o of w.open) { o.at *= f; o.w = Math.round(o.w * f); } } for (const i of h.fixed) [i.x, i.z] = m([i.x, i.z]); for (const r of h.rooms) r.at = m(r.at);
}
async function turnPlan() {
  const t = E.h.trace, b = await Store.get('files', t.img); if (!b) return; const im = await createImageBitmap(b), c = document.createElement('canvas'); c.width = im.height; c.height = im.width; const x = c.getContext('2d'); x.translate(c.width, 0); x.rotate(Math.PI / 2); x.drawImage(im, 0, 0);
  const id = 'img-' + uid(); await Store.put('files', id, await new Promise(ok => c.toBlob(ok, 'image/png'))); Object.assign(t, { img: id, w: c.width, h: c.height }); E.img = await urlOf(id); E.ruler = null; didE(); fitE(); panelE(); drawE();
}
// Give a wall an exact length by moving its far end, together with the walls that meet there
function moveCorner(p, q, but) { for (const w of E.h.walls) for (const k of ['a', 'b']) if (w !== but && dist(w[k], p) < 2) w[k] = [...q]; }
function stretch(w, l) { const q = along(w.a, unit(w.a, w.b), l), was = [...w.b]; w.b = q; moveCorner(was, q, w); fitOpen(w); }
function fitOpen(w) { const l = dist(w.a, w.b); for (const o of w.open) { o.w = Math.min(o.w, Math.max(20, l - 4)); o.at = Math.max(o.w / 2 + 1, Math.min(l - o.w / 2 - 1, o.at)); } }

// ---------- Pointer and keys
const touch = new Map(); let pinch = null;
board.addEventListener('pointerdown', e => {
  touch.set(e.pointerId, [e.clientX, e.clientY]); board.setPointerCapture(e.pointerId); board.focus({ preventScroll: true });
  if (touch.size === 2) { const [a, b] = [...touch.values()]; pinch = { d: dist(a, b), c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; E.drag = null; return; }
  const p = toCm(e); if (e.button === 1 || e.button === 2 || E.space) { E.drag = { k: 'pan', x: e.clientX, y: e.clientY }; return; } if (e.button) return;
  E.press = { x: e.clientX, y: e.clientY, moved: false };
  if (E.step === 'plan') { if (E.h.trace) { E.ruler = [p, p]; E.drag = { k: 'ruler' }; } else E.drag = { k: 'pan', x: e.clientX, y: e.clientY }; }
  else if (E.step === 'walls' && !E.move) { E.drag = { k: 'draw' }; aimE(e); }
  else if (E.step === 'walls') {
    const c = E.h.walls.flatMap(w => [w.a, w.b]).find(c => dist(c, p) < 12 / E.k), n = lineAt(p);
    if (c) E.drag = { k: 'corner', at: [...c] }; else if (n) { E.sel = { k: 'wall', w: n.w }; E.drag = { k: 'wall', w: n.w, from: p, a: [...n.w.a], b: [...n.w.b] }; } else { E.sel = null; E.drag = { k: 'pan', x: e.clientX, y: e.clientY }; } panelE(); drawE();
  } else if (E.step === 'open') { const o = openAt(p); if (o) { E.sel = { k: 'open', ...o }; E.drag = { k: 'open', off: nearestOn(p, o.w.a, o.w.b).s - o.o.at }; panelE(); drawE(); } else E.drag = { k: wallAt(p) ? 'add' : 'pan', x: e.clientX, y: e.clientY }; }
  else if (E.step === 'fixed') { const i = unitAt(p); if (i) { E.sel = { k: 'unit', i }; E.drag = { k: 'unit', i, off: sub([i.x, i.z], p) }; panelE(); drawE(); } else E.drag = { k: 'place', x: e.clientX, y: e.clientY }; }
  else { const r = E.rooms.find(r => inPoly(p, r.polys[0])); E.sel = r ? { k: 'room', id: r.id } : null; E.drag = { k: 'pan', x: e.clientX, y: e.clientY }; panelE(); drawE(); $('edBody').querySelector('.roomRow.on')?.scrollIntoView({ block: 'nearest' }); }
});
function aimE(e) {
  const p = toCm(e), from = E.draft?.length > 1 ? E.draft[E.draft.length - 2] : null, s = snapPoint(p, { from, free: e.shiftKey });
  if (E.draft) { if (!E.typed) { E.draft[E.draft.length - 1] = s.p; E.how = s.how; } } else E.hover = s; drawE();
}
board.addEventListener('pointermove', e => {
  if (touch.has(e.pointerId)) touch.set(e.pointerId, [e.clientX, e.clientY]);
  if (pinch && touch.size === 2) { const [a, b] = [...touch.values()], c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], d = dist(a, b), r = board.getBoundingClientRect(); E.x += c[0] - pinch.c[0]; E.y += c[1] - pinch.c[1]; zoomE(d / (pinch.d || 1), c[0] - r.left, c[1] - r.top); pinch = { d, c }; return; }
  if (E.press && Math.hypot(e.clientX - E.press.x, e.clientY - E.press.y) > 4) E.press.moved = true;
  const p = toCm(e), g = E.drag; if (!g) { if (E.step === 'walls' && !E.move) aimE(e); return; }
  if (g.k === 'pan' || (g.k === 'place' || g.k === 'add') && E.press?.moved) { E.x += e.clientX - g.x; E.y += e.clientY - g.y; g.x = e.clientX; g.y = e.clientY; g.k = 'pan'; }
  if (g.k === 'draw') return aimE(e);
  if (g.k === 'ruler') { const a = E.ruler[0], q = [...p]; if (Math.abs(p[1] - a[1]) < Math.abs(p[0] - a[0]) * 0.05) q[1] = a[1]; else if (Math.abs(p[0] - a[0]) < Math.abs(p[1] - a[1]) * 0.05) q[0] = a[0]; E.ruler[1] = q; }
  if (!E.press?.moved) return drawE();
  if (g.k === 'corner') { const mine = E.h.walls.filter(w => dist(w.a, g.at) < 2 || dist(w.b, g.at) < 2), other = mine.length === 1 ? (dist(mine[0].a, g.at) < 2 ? mine[0].b : mine[0].a) : null, s = snapPoint(p, { from: other, skip: mine }).p; moveCorner(g.at, s); g.at = s; mine.forEach(fitOpen); }
  if (g.k === 'wall') { const u = unit(g.a, g.b), n = [-u[1], u[0]], d = Math.round(dot(sub(p, g.from), n)), a = along(g.a, n, d), b = along(g.b, n, d); moveCorner(g.w.a, a, g.w); moveCorner(g.w.b, b, g.w); g.w.a = a; g.w.b = b; }
  if (g.k === 'open') { const { o, w } = E.sel, l = dist(w.a, w.b); o.at = Math.round(Math.max(o.w / 2 + 1, Math.min(l - o.w / 2 - 1, nearestOn(p, w.a, w.b).s - g.off))); }
  if (g.k === 'unit') placeUnit(g.i, [p[0] + g.off[0], p[1] + g.off[1]]);
  drawE();
});
const upE = e => {
  touch.delete(e.pointerId); if (pinch) { if (touch.size < 2) pinch = null; E.drag = null; E.press = null; return; }
  const g = E.drag, p = toCm(e), tap = E.press && !E.press.moved; E.drag = null; E.press = null; if (!g || e.type !== 'pointerup') return drawE();
  if (g.k === 'draw') {
    const D = E.draft; if (!D) { const s = snapPoint(p, { free: e.shiftKey }).p; E.draft = [s, [...s]]; E.typed = ''; panelE(); return drawE(); }
    const a = D[D.length - 2], b = D[D.length - 1]; if (dist(a, b) < 8) { endDraft(); panelE(); return drawE(); }
    const closes = E.h.walls.some(w => [w.a, w.b].some(c => dist(c, b) < 3)) || E.how === 'wall'; addWall(a, b); if (closes || D.length > 2 && dist(b, D[0]) < 3) E.draft = null; else E.draft = [...D, [...b]]; E.typed = ''; didE(); panelE(); return drawE();
  }
  if (g.k === 'ruler') { if (dist(...E.ruler) < 5) E.ruler = null; panelE(); drawE(); $('edReal')?.focus(); return; }
  if (g.k === 'add' && tap) { const n = wallAt(p); if (n) addOpening(n); }
  if (g.k === 'place' && tap) { const i = fixedDefault({ t: E.unit, id: uid(), x: 0, z: 0 }); placeUnit(i, p); E.h.fixed.push(i); E.sel = { k: 'unit', i }; }
  didE(); panelE(); drawE();
};
board.addEventListener('pointerup', upE); board.addEventListener('pointercancel', upE); board.addEventListener('contextmenu', e => e.preventDefault());
board.addEventListener('pointerleave', () => { if (E.hover && !E.drag) { E.hover = null; drawE(); } });
board.addEventListener('wheel', e => { e.preventDefault(); const r = board.getBoundingClientRect(); zoomE(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016)), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
addEventListener('keydown', e => {
  if (!E.on || $('editor').hidden || document.querySelector('dialog[open]')) return; const field = e.target.closest('input,select');
  if (e.key === ' ' && !field && !e.target.closest('button')) { E.space = true; e.preventDefault(); return; } if (field) return;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); return undoE(); } if (e.metaKey || e.ctrlKey) return;
  if (E.draft) {
    if (/^\d$/.test(e.key)) { E.typed = ((E.typed ?? '') + e.key).slice(0, 5); return drawE(); }
    if (e.key === 'Backspace' && E.typed) { E.typed = E.typed.slice(0, -1); return drawE(); }
    if (e.key === 'Enter') { e.preventDefault(); const D = E.draft, a = D[D.length - 2], b = D[D.length - 1]; if (+E.typed >= 8 && dist(a, b) > 1) { const q = along(a, unit(a, b), +E.typed).map(Math.round); addWall(a, q); E.draft = [...D.slice(0, -1), q, [...q]]; E.typed = ''; didE(); } else endDraft(); panelE(); return drawE(); }
    if (e.key === 'Escape') { endDraft(); panelE(); return drawE(); }
  }
  if (E.sel && (e.key === 'Delete' || e.key === 'Backspace')) { e.preventDefault(); const { k, w, o, i } = E.sel; if (k === 'wall') E.h.walls = E.h.walls.filter(q => q !== w); if (k === 'open') w.open = w.open.filter(q => q !== o); if (k === 'unit') E.h.fixed = E.h.fixed.filter(q => q !== i); E.sel = null; didE(); panelE(); drawE(); }
  if (e.key === 'Escape') { E.sel = null; panelE(); drawE(); }
});
addEventListener('keyup', e => { if (e.key === ' ') E.space = false; });
$('edSteps').append(...STEPS.map(([k, n]) => { const b = el('button', { textContent: n, onclick: () => step(k) }); b.dataset.v = k; return b; }));
$('edUndo').onclick = undoE; $('edIn').onclick = () => zoomE(1.3); $('edOut').onclick = () => zoomE(1 / 1.3); $('edFit').onclick = () => { fitE(); drawE(); };
const closeE = () => { E.on = false; $('editor').hidden = true; board.replaceChildren(); };
$('edCancel').onclick = () => { if (E.touched && !$('edCancel').dataset.armed) { $('edCancel').dataset.armed = 1; $('edCancel').textContent = 'Discard changes?'; setTimeout(() => { delete $('edCancel').dataset.armed; $('edCancel').textContent = 'Cancel'; }, 4000); return; } delete $('edCancel').dataset.armed; $('edCancel').textContent = 'Cancel'; closeE(); };
$('edSave').onclick = async () => {
  endDraft(); const h = E.h, list = findRooms(h); if (!list.length) { step('walls'); return toast('Close at least one room first: its walls must meet all the way round'); }
  if (!E.seen) { step('rooms'); return toast('Check what each room is for, then save'); }
  h.rooms = list.map(({ id, n, k, floor, at, set }) => ({ id, n, k, floor, at, ...(set ? { set } : {}) })); const old = E.fresh ? null : home?.trace?.img, bad = !E.fresh && h.id !== home?.id; if (bad) return closeE();
  closeE(); try { await planChanged(h); if (old && old !== h.trace?.img) await dropFile(old); toast('Your home is ready. Try a layout and a style.'); } catch (e) { console.error(e); toast('The home could not be saved in this browser'); }
};
new ResizeObserver(() => { if (E.on) drawE(); }).observe(board);

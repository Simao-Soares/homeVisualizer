const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

function fill(i, id) {
  const c = CATALOG[i.t];
  return { id, y: 0, w: c.w, d: c.d, h: c.h, c: c.c, c2: c.c2, n: c.n, m: false, r: 0, ...('y' in c ? { y: c.y } : {}), ...clone(i) };
}
const sorted = o => Array.isArray(o) ? o.map(sorted) : o && typeof o === 'object' ? Object.fromEntries(Object.keys(o).sort().map(k => [k, sorted(o[k])])) : o;
const same = (a, b) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));

// ---------- Room layouts. Every home has your own arrangement and two that are worked out for its rooms;
// a home file can bring hand-made ones as well.
const AUTO = {
  today: { n: 'My own arrangement', own: 'Empty, just the doors', line: 'Start with empty rooms and add furniture, or pick a style to see your pieces in another look.', styled: 'Your own arrangement, dressed in this style. Every piece keeps its place.' },
  one: { n: 'Suggested layout', line: 'Furnished for you from the room sizes. Doors, windows and walkways are kept clear. Move anything you like.' },
  two: { n: 'Another suggestion', line: 'A second way to use the same rooms, with a corner sofa or round tables where they fit.' }
};
let home = null, looksMade = {};
const plans = () => home.presets ?? AUTO, planOf = k => Object.hasOwn(plans(), k) ? plans()[k] : null;
const ownStart = () => home.own ? clone(home.own) : doorItems(HOUSE).map(i => fill(i, i.id));
const keyOf = (style, plan) => plan === 'today' && style === 'own' ? 'today' : Object.hasOwn(STYLES, style) && planOf(plan) ? style + '/' + plan : 'custom';
const lookKey = l => keyOf(l.style, l.plan2);
function styleItems(key, own) {
  if (key === 'today') return ownStart();
  const [s, p] = key.split('/'), ready = planOf(p)?.items?.[s];
  if (ready) return clone(ready);
  if (p === 'today') return restyle(own, s);
  return clone(looksMade[key] ??= arrange(s, p === 'two').map((i, k) => fill(i, i.id ?? `${s}-${p}-${k}`)));
}
const firstLayout = () => { const plan2 = home.presets ? Object.keys(home.presets)[0] : 'one', style = home.presets ? 'own' : 'scandi'; return { id: 'main', name: 'Working version', light: 'day', floor: 'greyoak', paint: {}, style, plan2, last: 'scandi', looks: {}, items: styleItems(keyOf(style, plan2), ownStart()) }; };
let layouts = [], cur = '', mode = 'orbit', selected = null, undoStack = [], before = '';
const L = () => layouts.find(l => l.id === cur);
const S = () => L().items.find(i => i.id === selected);
const meshes = new Map();
function put(l) { const k = layouts.findIndex(q => q.id === l.id); if (k < 0) layouts.push(l); else layouts[k] = l; }

const orbitCam = new THREE.PerspectiveCamera(42, 1, 0.1, 150), planCam = new THREE.OrthographicCamera(-8, 8, 8, -8, 0.1, 80), walkCam = new THREE.PerspectiveCamera(72, 1, 0.05, 150);
planCam.up.set(0, 0, -1);
const orbitCtl = new THREE.OrbitControls(orbitCam, canvas), planCtl = new THREE.OrbitControls(planCam, canvas);
orbitCtl.maxPolarAngle = 1.45; orbitCtl.minDistance = 2; orbitCtl.maxDistance = 70;
planCtl.enableRotate = false; planCtl.minZoom = 0.6; planCtl.maxZoom = 8;
planCtl.mouseButtons.LEFT = THREE.MOUSE.PAN; planCtl.touches.ONE = THREE.TOUCH.PAN;
function frameHome() {
  const [cx, cz] = HOUSE.centre.map(v => v / 100), s = Math.max(6, HOUSE.size / 100) * Math.max(1, 1.2 * $('stage').clientHeight / ($('stage').clientWidth || 1));
  orbitCtl.target.set(cx, 0, cz + s * 0.02); orbitCam.position.set(cx - s * 0.5, s * 1.24, cz + s * 0.92); planCtl.target.set(cx, 0, cz); planCam.position.set(cx, 40, cz); planCam.zoom = 1; orbitCtl.update(); planCtl.update(); resize();
}
const look = { yaw: 0, pitch: 0 };
let trip = 0;
const eye = (from, to) => { trip++; walkCam.position.set(from[0] / 100, 1.6, from[1] / 100); look.yaw = Math.atan2(-(to[0] - from[0]), -(to[1] - from[1])); look.pitch = -0.12; };
const cam = () => ({ plan: planCam, orbit: orbitCam, walk: walkCam })[mode];

let queued = false;
const draw = () => { if (!queued) { queued = true; requestAnimationFrame(render); } };
orbitCtl.addEventListener('change', draw); planCtl.addEventListener('change', draw);

const outline = new THREE.BoxHelper(new THREE.Object3D(), '#1c9ab5'); outline.visible = false;
const rays = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#1c6e80', depthTest: false })); rays.renderOrder = 9;
scene.add(outline, rays);
let roomTags = [];
const gapTags = Array.from({ length: 4 }, () => $('labels').appendChild(el('span')));
const v = new THREE.Vector3();
function tag(e, x, y, z, show = true) {
  v.set(x, y, z).project(cam());
  const ok = show && v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1;
  e.hidden = !ok;
  if (ok) e.style.transform = `translate(${(v.x + 1) / 2 * canvas.clientWidth}px,${(1 - v.y) / 2 * canvas.clientHeight}px) translate(-50%,-50%)`;
}
function measure() {
  const i = S(), show = i && (mode === 'plan' || mode === 'orbit' && tray === 'size'), pts = [];
  if (show) {
    const y = i.y / 100 + 0.05;
    gaps(i, L().items).forEach(({ d, from, dir }, k) => {
      const ok = d < 1500, e = gapTags[k], to = (s, a) => from[a] + dir[a] * s;
      e.textContent = Math.round(d) + ' cm'; e.className = d < 60 && d > 2 ? 'tight' : '';
      tag(e, to(d / 2, 0) / 100, y, to(d / 2, 1) / 100, ok && d > 2);
      if (ok) pts.push(from[0] / 100, y, from[1] / 100, to(d, 0) / 100, y, to(d, 1) / 100);
    });
  } else gapTags.forEach(e => e.hidden = true);
  rays.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); rays.geometry.computeBoundingSphere(); rays.visible = pts.length > 0;
}
function render() {
  queued = false; if (!HOUSE || !L()) return;
  if (mode === 'walk') walkCam.rotation.set(look.pitch, look.yaw, 0, 'YXZ');
  cam().updateMatrixWorld();
  for (const o of outer) { const on = mode !== 'orbit' || o.n.x * (orbitCam.position.x - o.c.x) + o.n.y * (orbitCam.position.z - o.c.y) < 0.3; if (on !== o.g.visible) { o.g.visible = on; stale(); } for (const id of o.on ?? []) { const m = meshes.get(id); if (m) m.visible = on; } }
  if (overhead.visible !== (mode === 'walk')) stale();
  overhead.visible = outside.visible = mode === 'walk';
  const m = meshes.get(selected);
  outline.visible = !!m; if (m) outline.setFromObject(m);
  for (const { r, e } of roomTags) tag(e, r.at[0] / 100, 0, r.at[1] / 100, mode === 'plan');
  measure();
  renderer.render(scene, cam());
}
function resize() {
  const w = $('stage').clientWidth, h = $('stage').clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  for (const c of [orbitCam, walkCam]) { c.aspect = w / h; c.updateProjectionMatrix(); }
  const hw = HOUSE ? (HOUSE.box[2] - HOUSE.box[0]) / 200 + 0.6 : 7, hh = HOUSE ? (HOUSE.box[3] - HOUSE.box[1]) / 200 + 1.7 : 9, half = Math.max(hh, hw * h / w);
  Object.assign(planCam, { top: half, bottom: -half, left: -half * w / h, right: half * w / h }); planCam.updateProjectionMatrix();
  render();
}
new ResizeObserver(resize).observe($('stage'));

const HINTS = {
  plan: 'Drag furniture to move it. Drag the floor to slide the plan.',
  orbit: 'Drag to turn the home. Tap a piece of furniture to change it.',
  walk: 'Drag to look around. Tap the floor to walk there.'
};
const press = (id, val) => { for (const b of $(id).querySelectorAll('[data-v]')) b.setAttribute('aria-pressed', b.dataset.v === val); };
const chosen = (id, act) => $(id).onclick = e => { const b = e.target.closest('[data-v]'); if (b) act(b.dataset.v); };
const showHint = () => $('hint').textContent = selected ? 'Now drag it where you want it, or use the buttons below.' : HINTS[mode];
function setMode(m) {
  mode = m; orbitCtl.enabled = m === 'orbit'; planCtl.enabled = m === 'plan';
  press('modes', m); showHint(); $('zoom').hidden = m === 'walk'; $('steps').hidden = m !== 'walk';
  draw();
}

function rebuild(id) {
  const old = meshes.get(id), i = L().items.find(q => q.id === id);
  if (old) { dropItem(old); meshes.delete(id); }
  if (i) try { const g = buildItem(i); meshes.set(id, g); furniture.add(g); } catch (e) { console.warn('Could not draw', i.t, e); }
}
// Pictures, curtains and doors go out of sight together with an outside wall you are looking through
function hang() {
  for (const o of outer) o.on = [];
  for (const i of L().items) if (['frame', 'mirror', 'curtain', 'door', 'tv', 'shelf'].includes(i.t)) for (const o of outer) if (nearestOn([i.x, i.z], o.w.a, o.w.b).d < o.w.t / 2 + 16) { o.on.push(i.id); break; }
}
function showLayout() {
  for (const m of meshes.values()) dropItem(m);
  meshes.clear();
  L().items.forEach(i => rebuild(i.id));
  if (!S()) selected = null;
  hang(); applyStyle(); before = JSON.stringify(L()); refresh();
}
function applyStyle() { setPaint(L().paint); setFloor(L().floor); setLight(L().light); setLamps(L().items); }

function commit() {
  const now = JSON.stringify(L());
  if (now === before) return;
  undoStack.push(before); if (undoStack.length > 60) undoStack.shift();
  before = now; hang(); changed(); refresh();
}
function undo() {
  const s = undoStack.pop(); if (!s) return;
  const l = JSON.parse(s); put(l); cur = l.id; changed(); showLayout();
}
// ---------- Saving: the open home is written to this browser shortly after every change
let timer, saving = null, asked = false;
const warned = new Set(), status = t => { if (t.startsWith('Not saved') && !warned.has(t)) { warned.add(t); toast(t); } $('saved').textContent = t; };
function changed() { home.changed = Date.now(); home.sample = false; status(Store.lasting ? 'Saving…' : 'Not saved: this browser blocks storage'); clearTimeout(timer); timer = setTimeout(save, 600); }
async function save() {
  clearTimeout(timer); timer = null; if (!home) return; home.layouts = layouts; home.cur = cur; const copy = clone(home);
  saving = (async () => {
    try { await Store.put('homes', copy.id, copy); if (!timer) status(Store.lasting ? 'Saved' : 'Not saved: this browser blocks storage. Save a home file to keep it.'); if (!asked) { asked = true; navigator.storage?.persist?.().catch(() => {}); } }
    catch { status('Not saved: this browser is out of space. Save a home file to keep your work.'); }
  })(); return saving;
}
const untouched = (key, items, own) => same(items, styleItems(key, own));
const ownOf = l => lookKey(l) === 'today' ? l.items : l.looks?.today ?? ownStart();
function useLook(style, plan) {
  const l = L(), from = lookKey(l), to = keyOf(style, plan);
  if (to === from || to === 'custom') return;
  const looks = { ...(l.looks ?? {}) }, own = ownOf(l);
  if (from !== 'custom' && !untouched(from, l.items, own)) looks[from] = l.items;
  l.items = looks[to] ?? styleItems(to, own); delete looks[to]; l.looks = looks; l.style = style;
  if (style !== 'own') l.last = style; if (plan === 'today') l.now = style;
  const moved = l.plan2 !== plan; l.plan2 = plan;
  selected = null; const was = before; showLayout(); before = was; commit();
  if (mode === 'walk' && moved) { stand(); draw(); }
}
// Picking a layout: today's arrangement comes back the way you last saw it (your own furniture at first); the others need a style.
const usePlan = plan => useLook(styleFor(plan), plan);
// Where walking starts: in the main room, looking down its longest line of sight
function stand() {
  const v = planOf(L().plan2)?.view; if (v) return eye(...v);
  const r = HOUSE.rooms.filter(r => r.k !== 'outdoor').sort((a, b) => (b.k === 'living') - (a.k === 'living') || b.area - a.area)[0]; if (!r) return eye(HOUSE.centre, [HOUSE.centre[0], HOUSE.centre[1] - 100]);
  const solid = HOUSE.obstacles.map(o => o.p), high = L().items.filter(i => i.h > 110 && i.y < 60 && !['door', 'curtain', 'floorlamp', 'tripod', 'arc'].includes(i.t)).map(itemPoly), busy = L().items.filter(i => i.h > 60 && i.y < 60 && i.t !== 'door' && i.t !== 'curtain').map(itemPoly), xs = r.inner.map(p => p[0]), zs = r.inner.map(p => p[1]); let best = null;
  for (let i = 1; i < 12; i++) for (let j = 1; j < 12; j++) {
    const p = [Math.min(...xs) + (Math.max(...xs) - Math.min(...xs)) * i / 12, Math.min(...zs) + (Math.max(...zs) - Math.min(...zs)) * j / 12]; if (!inPoly(p, r.inner) || r.inner.some((a, k) => nearestOn(p, a, r.inner[(k + 1) % r.inner.length]).d < 45) || busy.some(q => inPoly(p, q) || q.some((a, k) => nearestOn(p, a, q[(k + 1) % 4]).d < 40))) continue;
    const d = unit(p, r.mid), see = a => { const c = Math.cos(a), s = Math.sin(a), q = [d[0] * c - d[1] * s, d[0] * s + d[1] * c]; return Math.min(700, ...solid.concat(high).map(o => rayHit(p, q, o))); }, v = Math.min(see(0), 500) + see(0.35) * 0.6 + see(-0.35) * 0.6 + Math.min(see(0.65), see(-0.65), 200) + dist(p, r.mid) * 0.5; if (dist(p, r.mid) > 60 && (!best || v > best.v)) best = { v, p, to: along(p, d, 200) };
  }
  eye(...(best ? [best.p, best.to] : [r.mid, along(r.mid, [0, -1], 100)]));
}
function cards(box, list) {
  const now = [...box.children], keep = now.length === list.length && list.every((c, k) => now[k].dataset.key === c.key);
  const all = list.map((c, k) => {
    const b = keep ? now[k] : el('button', { className: 'card' }, el('span', { className: 'pic' }), el('span', { className: 'mix' }), el('b'), el('small')), [pic, mix, name, sub] = b.children;
    b.dataset.key = c.key; b.onclick = c.act; b.disabled = !!c.off; if ('on' in c) b.setAttribute('aria-pressed', c.on);
    name.textContent = c.n; sub.textContent = c.sub ?? ''; sub.hidden = !c.sub; mix.hidden = !c.mix;
    if (c.mix) mix.replaceChildren(...c.mix.map(([colour], q) => { const e = el('span'); e.style.cssText = `flex:${[6, 3, 1][q]};background:${colour}`; return e; }));
    if (c.pic) pic.replaceChildren(c.pic); else if (c.colour) pic.style.background = c.colour;
    else { if (!pic.firstChild) pic.append(el('canvas')); c.canvas = pic.firstChild; }
    return b;
  });
  if (!keep) box.replaceChildren(...all);
  for (const c of list) if (c.canvas) Pictures.put(c.canvas, c.items);
}
const chips = (box, list) => {
  const now = [...box.children], keep = now.length === list.length && list.every((c, k) => now[k].dataset.key === c.key), all = list.map((c, k) => { const b = keep ? now[k] : el('button'); b.dataset.key = c.key; b.textContent = c.n; b.onclick = c.act; b.setAttribute('aria-pressed', c.on); return b; });
  if (!keep) box.replaceChildren(...all);
};
const corner = k => {
  const m = STYLES[k].make(), at = (i, x, z, r = 0) => fill({ ...i, x, z, r }, '');
  return [at({ t: 'rug', w: 280, d: 190, ...m.rug }, 0, 70), at(m.sofa, 0, 0), at(m.coffee, 0, 105), at(m.chair, -165, 95, 70), at(m.lamp, 160, -5)];
};
const styleFor = plan => { const l = L(); return plan === 'today' ? l.now ?? 'own' : STYLES[l.style] ? l.style : l.last ?? 'scandi'; };
function showStyle() {
  const l = L(), p = planOf(l.plan2), now = l.plan2 === 'today', own = ownOf(l), mine = [...new Set(l.items.filter(i => i.n.startsWith('Your ')).map(i => i.n.slice(5)))];
  cards($('styleCards'), [...(now ? [{ key: 'own', n: home.presets ? 'Your own furniture' : 'My own furniture', sub: 'As you placed it', pic: icon('heart'), on: l.style === 'own', act: () => useLook('own', 'today') }] : []),
    ...Object.entries(STYLES).map(([k, s]) => ({ key: k, n: s.n, sub: s.line, mix: s.mix, items: corner(k), on: !!p && l.style === k, off: !p, act: () => useLook(k, L().plan2) }))]);
  $('keeps').textContent = !p ? 'This is a version you saved earlier. Pick an arrangement below to use styles again.' : STYLES[l.style] && mine.length ? 'Uses what you own: ' + mine.join(', ') + '.' : '';
  cards($('planCards'), Object.entries(plans()).map(([k, q]) => { const key = keyOf(styleFor(k), k); return { key: k, n: q.n, pic: miniPlan(HOUSE, key === lookKey(l) ? l.items : l.looks?.[key] ?? (key === 'custom' ? [] : styleItems(key, own))), on: k === l.plan2, act: () => usePlan(k) }; }));
  $('planLine').textContent = !p ? '' : now && STYLES[l.style] ? p.styled : p.line; $('planFacts').hidden = !p?.facts?.length; $('planMore').hidden = !p?.good; $('lookReset').disabled = !p;
  $('planFacts').replaceChildren(...(p?.facts ?? []).map(f => el('li', {}, el('b', { textContent: f[0] }), el('span', { textContent: f[1] }))));
  if (p?.good) { $('why').replaceChildren(...p.good.map(t => el('li', { textContent: t }))); $('mind').textContent = p.mind ? 'Worth knowing: ' + p.mind : ''; }
}

const FABRIC = ['#f2ede4', '#d8ccb8', '#b9a58a', '#8c6f56', '#a8522f', '#c98a4b', '#d9b25f', '#77805c', '#3f5b4a', '#2a7a8c', '#34495e', '#8b8f94', '#4a4d52', '#1e1f22'];
const WOOD = ['#e0c8a4', '#c8a67c', '#b98a5c', '#8a5230', '#6b3f28', '#3a2420', '#f2f2f0', '#8f9294', '#2e2a28', '#c9a26a'];
const PAINT = [WHITE, '#e9e2d4', '#ddd0bd', '#cdb9a2', '#c99f84', '#b8694a', '#d9c48f', '#b7bda3', '#7f8b6d', '#4c5f52', '#b5c6cc', '#6f8e9c', '#2f4a5a', '#a9a5a0', '#4b4a4a'];
function swatches(box, list, value, pick, live) {
  if (!box.children.length) {
    const any = el('input', { type: 'color', ariaLabel: 'Any other colour', title: 'Any other colour' });
    box.append(...list.map(c => { const b = el('button', { ariaLabel: 'Colour ' + c, title: c, onclick: () => pick(c) }); b.dataset.c = c; b.style.background = c; return b; }), el('label', {}, any));
    any.oninput = () => live(any.value); any.onchange = commit;
  }
  for (const b of box.querySelectorAll('button')) b.setAttribute('aria-pressed', b.dataset.c.toLowerCase() === String(value).toLowerCase());
  const any = box.querySelector('input'); if (document.activeElement !== any) any.value = value;
}

const GROUPS = { Seating: 'Sofas and chairs', Tables: 'Tables', Storage: 'Cupboards and shelves', Bedroom: 'Bedroom', Lighting: 'Lamps', Textiles: 'Rugs and curtains', Decor: 'Plants and decor', Doors: 'Doors', Other: 'Other' };
let group = 'Seating', paintId = '';
function showAdd() {
  chips($('cats'), [...new Set(Object.values(CATALOG).filter(c => !c.hide).map(c => c.cat))].map(k => ({ key: k, n: GROUPS[k] ?? k, on: k === group, act: () => { group = k; showAdd(); } })));
  cards($('addCards'), Object.entries(CATALOG).filter(([, c]) => c.cat === group && !c.hide).map(([t, c]) => ({ key: t, n: c.n, sub: `${c.w} × ${c.d} cm`, items: [fill({ t, x: 0, z: 0, y: 0 }, '')], act: () => addNew(t) })));
}
function showPaint() {
  const l = L();
  chips($('roomChips'), paintable().map(r => ({ key: r.id, n: r.n, on: r.id === paintId, act: () => { paintId = r.id; showPaint(); } })));
  swatches($('paints'), PAINT, l.paint[paintId] ?? WHITE, c => { paintRoom(c); commit(); }, paintRoom);
  cards($('floorCards'), Object.entries(FLOORS).map(([k, f]) => ({ key: k, n: f[0], colour: f[1], on: l.floor === k, act: () => { L().floor = k; applyStyle(); commit(); } })));
}
function showMore() {
  const l = L(), ds = l.items.filter(i => i.t === 'door').map(i => i.o ?? 0);
  press('doors', ds.length && ds.every(o => o === ds[0]) ? '' + ds[0] : '');
  chips($('versions'), layouts.map(q => ({ key: q.id, n: q.name, on: q.id === cur, act: () => { if (q.id !== cur) go(q.id); } }))); $('versions').hidden = layouts.length < 2; $('editCopy').hidden = cur === layouts[0].id;
  if (document.activeElement !== $('layoutName')) $('layoutName').value = l.name;
}
function showLook() {
  const i = S(), c = CATALOG[i.t], names = o => Object.entries(o).map(([k, n]) => [k, Array.isArray(n) ? n[0] : n]), finishes = Object.entries(FINISH).filter(([, f]) => f.n).map(([k, f]) => [k, f.n]);
  for (const [k, list] of [['c', FABRIC], ['c2', WOOD]]) swatches(document.querySelector(`.sw[data-for=${k}]`), list, i[k], q => { edit({ [k]: q }); commit(); }, q => edit({ [k]: q }));
  $('w-o').hidden = i.t !== 'door'; $('f-o').value = i.o ?? 0; $('openOut').textContent = (i.o ?? 0) + '%';
  const sets = [
    ['v', 'Shape', c.v && names(c.v), i.v ?? Object.keys(c.v ?? {})[0]],
    ['p', { door: 'Panel or glass', frame: 'Picture', styling: 'Objects' }[i.t] ?? 'Pattern', c.p && names(c.p), i.p ?? ({ rug: 'border', runner: 'stripe', door: 'solid', styling: 'cosy' }[i.t] ?? 'landscape')],
    ['g', 'Glass', c.g && names(c.g), i.g ?? 'frosted'], ['k', 'How it opens', c.k && names(c.k), i.k ?? 'hinge'],
    ['f', 'Material', c.f && finishes, i.f ?? c.f], ['f2', 'Second material', c.f2 && finishes, i.f2 ?? c.f2]
  ].filter(q => q[2]), box = $('options'), id = i.t + sets.map(q => q[0]);
  if (box.dataset.id !== id) { box.dataset.id = id; box.replaceChildren(...sets.flatMap(q => [el('h2', { textContent: q[1] }), el('div', { className: 'cards three' })])); }
  sets.forEach(([k, , list, val], n) => cards(box.children[n * 2 + 1], list.map(([q, name]) => ({ key: q, n: name, on: q === val, items: [{ ...clone(i), id: '', n: '', x: 0, y: 0, z: 0, r: 0, ...(i.t === 'door' ? { o: k === 'k' ? 50 : 0 } : {}), [k]: q }], act: () => { edit({ [k]: q }); commit(); } }))));
}
function showSize() {
  const i = S();
  for (const k of ['n', 'w', 'd', 'h', 'y', 'r']) if (document.activeElement !== $('f-' + k) || k === 'r') $('f-' + k).value = k === 'r' ? ((i.r % 360) + 360) % 360 : typeof i[k] === 'number' ? Math.round(i[k]) : i[k];
  $('turnOut').textContent = $('f-r').value + '°';
}

const TRAYS = { style: ['Choose a style', showStyle], add: ['Add furniture', showAdd], paint: ['Walls and floors', showPaint], photos: ['Photos of the real rooms', () => {}], more: ['More', showMore], look: ['Change its look', showLook], size: ['Size and position', showSize] };
let tray = '';
function openTray(t) {
  const other = t !== tray; tray = t; $('tray').hidden = !t;
  for (const k of Object.keys(TRAYS)) $('tray-' + k).hidden = k !== t;
  for (const b of document.querySelectorAll('[data-tray]')) b.setAttribute('aria-expanded', b.dataset.tray === t);
  if (!t) return;
  $('trayT').textContent = TRAYS[t][0]; if (other) $('tray').scrollTop = 0; TRAYS[t][1]();
}
for (const b of document.querySelectorAll('[data-tray]')) b.onclick = () => openTray(tray === b.dataset.tray ? '' : b.dataset.tray);
$('trayClose').onclick = () => openTray('');

const LIGHTS = { day: ['Daytime', 'sunset'], sunset: ['Sunset', 'night'], night: ['Night', 'day'] };
function refresh() {
  const l = L(), i = S(), p = planOf(l.plan2), c = i && CATALOG[i.t], forItem = ['look', 'size'].includes(tray);
  for (const { r, e } of roomTags) e.textContent = p?.names?.[r.id] ?? r.n;
  $('undo').disabled = !undoStack.length; showHint();
  $('light').replaceChildren(icon(l.light)); $('light').title = $('light').ariaLabel = `${LIGHTS[l.light][0]}. Change to ${LIGHTS[LIGHTS[l.light][1]][0].toLowerCase()}`;
  $('dock').hidden = !!i; $('itemDock').hidden = !i;
  if (i) { $('itemName').textContent = i.n; $('flip').hidden = !c.flip && i.t !== 'door'; }
  openTray(!!i === forItem ? tray : '');
  draw();
}
function select(id) { selected = id; refresh(); }
function edit(change) { const i = S(); if (!i) return; Object.assign(i, change); rebuild(i.id); applyStyle(); draw(); }

for (const [k, name, min, max] of [['w', 'Width', 2, 600], ['d', 'Depth', 2, 600], ['h', 'Height', 1, 400], ['y', 'Above the floor', 0, 400]]) {
  const box = el('input', { id: 'f-' + k, type: 'number', min, max, ariaLabel: name + ', cm' }), put = n => { edit({ [k]: Math.min(max, Math.max(min, n)) }); box.value = Math.round(S()[k]); commit(); };
  box.onchange = () => put(box.value === '' ? S()[k] : +box.value);
  const by = (n, sign, word) => el('button', { className: 'round', ariaLabel: `${name}: ${word}`, onclick: () => put(S()[k] + n) }, icon(sign));
  $('sizes').append(el('div', { className: 'size' }, el('span', { textContent: name + ', cm' }), by(-5, 'minus', 'less'), box, by(5, 'plus', 'more')));
}
$('f-n').onchange = e => { edit({ n: e.target.value.trim() || CATALOG[S().t].n }); commit(); };
$('f-r').oninput = e => { edit({ r: +e.target.value }); $('turnOut').textContent = e.target.value + '°'; };
$('f-r').onchange = commit;
$('f-o').oninput = e => { edit({ o: +e.target.value }); $('openOut').textContent = e.target.value + '%'; }; $('f-o').onchange = commit;
chosen('doors', v => { for (const i of L().items) if (i.t === 'door') { i.o = +v; rebuild(i.id); } commit(); });
$('mixup').onclick = () => { const l = L(), all = Object.keys(STYLES).flatMap(s => Object.keys(plans()).filter(p => p !== 'today').map(p => [s, p])).filter(([s, p]) => s !== l.style && p !== l.plan2); useLook(...all[Math.floor(Math.random() * all.length)]); };
$('lookReset').onclick = () => { const l = L(), k = lookKey(l); if (k === 'custom') return; l.items = styleItems(k, ownOf(l)); selected = null; const was = before; showLayout(); before = was; commit(); };
$('turn').onclick = () => { edit({ r: (S().r + (S().t === 'door' ? 180 : 90)) % 360 }); commit(); };
$('flip').onclick = () => { edit({ m: !S().m }); commit(); };
$('done').onclick = () => select(null);
const addItem = i => { L().items.push(i); rebuild(i.id); applyStyle(); selected = i.id; commit(); };
$('dup').onclick = () => addItem({ ...clone(S()), id: uid(), x: S().x + 30, z: S().z + 30 });
const removeItem = () => { const id = selected; if (!id) return; L().items = L().items.filter(i => i.id !== id); selected = null; rebuild(id); applyStyle(); commit(); toast('Removed. Press Undo to bring it back.'); };
$('del').onclick = removeItem;
$('undo').onclick = undo;

function centre() {
  if (mode === 'walk') { const d = 2; return [walkCam.position.x - Math.sin(look.yaw) * d, walkCam.position.z - Math.cos(look.yaw) * d]; }
  const t = (mode === 'plan' ? planCtl : orbitCtl).target; return [t.x, t.z];
}
function freeSpot(i) {
  const solid = i.h > 5 && i.y < 60, others = solid ? L().items.filter(o => o.h > 5 && o.y < i.y + i.h && o.y + o.h > i.y).map(itemPoly) : [];
  const fits = (x, z) => { const r = roomAt(x, z), q = itemPoly({ ...i, x, z }); return r && !['outdoor', 'bath'].includes(r.k) && q.every(c => inRoom(c, r)) && !HOUSE.obstacles.some(o => sameHeight(i, o) && overlapOf(q, o.p)) && !others.some(o => overlapOf(q, o)); };
  for (let far = 0; far <= 900; far += 30) for (let k = 0, n = Math.max(1, Math.round(far / 5)); k < n; k++) {
    const a = k / n * 2 * Math.PI, x = Math.round(i.x + Math.sin(a) * far), z = Math.round(i.z + Math.cos(a) * far); if (fits(x, z)) return { ...i, x, z };
  }
  return i;
}
function addNew(t) {
  const [x, z] = centre();
  addItem(freeSpot(fill({ t, x: Math.round(Math.min(HOUSE.box[2] - 20, Math.max(HOUSE.box[0] + 20, x * 100))), z: Math.round(Math.min(HOUSE.box[3] - 20, Math.max(HOUSE.box[1] + 20, z * 100))), r: 0 }, uid())));
}
// ---------- Photos of the home, beside the model. A photo can remember the spot in the model where it was taken.
async function showPhotos() {
  const h = home, cards = await Promise.all(h.photos.map(async p => {
    const pic = el('button', { className: 'pic', onclick: () => openPhoto(p) }, el('img', { src: await urlOf(p.img), alt: '', loading: 'lazy' }), el('span', { textContent: p.n }));
    const name = el('input', { value: p.n, maxLength: 60, ariaLabel: 'Name of this photo', onchange: e => { p.n = e.target.value.trim() || 'Photo'; changed(); showPhotos(); } });
    const spot = el('button', { textContent: p.from ? 'Use this view instead' : 'Set the spot', onclick: () => { if (mode !== 'walk') { setMode('walk'); toast('Walk to where the photo was taken, then press the button again'); return; } p.from = [Math.round(walkCam.position.x * 100), Math.round(walkCam.position.z * 100)]; p.to = [Math.round(p.from[0] - Math.sin(look.yaw) * 200), Math.round(p.from[1] - Math.cos(look.yaw) * 200)]; changed(); showPhotos(); toast('Spot saved. The photo now opens from here.'); } });
    const gone = el('button', { textContent: 'Delete', onclick: () => sure(gone, async () => { h.photos = h.photos.filter(q => q !== p); changed(); await dropFile(p.img); showPhotos(); }) });
    return el('div', { className: 'photoCard' }, pic, el('details', {}, el('summary', { textContent: 'Edit' }), name, spot, gone));
  }));
  if (h !== home) return;
  $('photoList').replaceChildren(...cards); $('photoNote').textContent = h.photos.length ? 'Open a photo to compare it with the model. If you set its spot, you stand where it was taken.' : 'Add photos of the rooms to compare them with the model. They are kept in this browser.';
}
async function openPhoto(p) {
  if (p.from) { selected = null; eye(p.from, p.to); setMode('walk'); refresh(); }
  $('photoImg').src = await urlOf(p.img); $('photoImg').alt = p.n; $('photoName').textContent = p.n; $('photo').className = ''; $('photo').hidden = false;
}
$('photoFiles').onchange = async e => {
  const files = [...e.target.files], h = home; e.target.value = ''; let bad = 0;
  for (const f of files) { status('Adding photos…'); try { const id = 'img-' + uid(); await Store.put('files', id, await shrink(f, 1600)); h.photos.push({ id: uid(), n: f.name.replace(/\.[^.]*$/, '').slice(0, 40) || 'Photo', img: id }); } catch { bad++; } }
  if (h !== home) { await Store.put('homes', h.id, clone(h)); return; } changed(); showPhotos(); if (bad) toast(bad === files.length ? 'That picture could not be read. Save it as JPG or PNG and try again.' : bad + ' of the pictures could not be read. Save them as JPG or PNG.');
};
$('photoAdd').onclick = () => $('photoFiles').click();
$('photoSize').onclick = () => $('photo').classList.toggle('big');
$('photoClose').onclick = () => $('photo').hidden = true;

chosen('modes', setMode);
$('light').onclick = () => { L().light = LIGHTS[L().light][1]; applyStyle(); commit(); };
for (const b of $('zoom').children) b.onclick = () => {
  const k = +b.dataset.z;
  if (mode === 'plan') { planCam.zoom = Math.min(planCtl.maxZoom, Math.max(planCtl.minZoom, planCam.zoom / k)); planCam.updateProjectionMatrix(); planCtl.update(); }
  else { orbitCam.position.sub(orbitCtl.target).multiplyScalar(k).clampLength(orbitCtl.minDistance, orbitCtl.maxDistance).add(orbitCtl.target); orbitCtl.update(); }
  draw();
};
const paintable = () => HOUSE.rooms.filter(r => home.custom ? !['niche', 'bath'].includes(r.id) : !['bath', 'outdoor'].includes(r.k));
const paintRoom = c => { L().paint[paintId] = c; applyStyle(); draw(); };
$('paintAll').onclick = () => { const c = L().paint[paintId] ?? WHITE; for (const r of paintable()) L().paint[r.id] = c; applyStyle(); commit(); };
$('paintReset').onclick = () => { delete L().paint[paintId]; applyStyle(); commit(); };

const go = id => { cur = id; selected = null; undoStack = []; changed(); showLayout(); };
$('copy').onclick = () => { const l = { ...clone(L()), id: uid(), name: (planOf(L().plan2)?.n ?? L().name).slice(0, 40) + ', copy ' + layouts.length }; layouts.push(l); go(l.id); $('layoutName').select(); };
$('layoutName').onchange = e => { L().name = e.target.value.trim() || 'Untitled layout'; commit(); };
// Buttons that destroy something ask for a second press
const sure = (b, act) => { if (b.dataset.armed) { delete b.dataset.armed; b.textContent = b.dataset.was; act(); return; } b.dataset.armed = 1; b.dataset.was = b.textContent; b.textContent = 'Press again to delete'; setTimeout(() => { if (b.dataset.armed) { delete b.dataset.armed; b.textContent = b.dataset.was; } }, 4000); };
$('remove').onclick = () => sure($('remove'), () => { layouts = layouts.filter(l => l.id !== cur); go(layouts[0].id); });
let toastTimer;
function toast(t) { $('toast').textContent = t; clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').textContent = '', 4000); }

const caster = new THREE.Raycaster(), pt = new THREE.Vector2(), plane = new THREE.Plane(), at = new THREE.Vector3();
const seen = o => { for (; o; o = o.parent) if (!o.visible || o.userData.through) return false; return true; };
function aim(e) { const r = canvas.getBoundingClientRect(); pt.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2); caster.setFromCamera(pt, cam()); }
function pick(e) {
  aim(e);
  const h = caster.intersectObjects([shell, fixed, furniture, overhead], true).find(h => seen(h.object));
  if (!h) return null;
  let o = h.object; while (o && !o.userData.id) o = o.parent;
  return { id: o?.userData.id, point: h.point, ground: h.object.userData.ground };
}
let drag = null, down = null;
const fingers = new Set();
canvas.addEventListener('pointerdown', e => {
  fingers.add(e.pointerId);
  if (fingers.size > 1) { if (drag) endDrag(); down = null; return; }
  if (e.button) return;
  const h = pick(e);
  down = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, h, moved: false };
  if (h?.id && (mode === 'plan' || h.id === selected)) {
    if (h.id !== selected) select(h.id);
    const i = S(); plane.set(new THREE.Vector3(0, 1, 0), -h.point.y);
    drag = { dx: i.x - h.point.x * 100, dz: i.z - h.point.z * 100 };
    orbitCtl.enabled = planCtl.enabled = false;
  }
  if (mode === 'walk' || drag) canvas.setPointerCapture(e.pointerId);
}, true);
canvas.addEventListener('pointermove', e => {
  if (!down) return;
  if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) down.moved = true;
  if (drag && down.moved) {
    aim(e);
    if (caster.ray.intersectPlane(plane, at) && at.distanceTo(caster.ray.origin) < 60) {
      const i = S(), p = pushOut({ ...i, x: Math.round((at.x * 100 + drag.dx) / 5) * 5, z: Math.round((at.z * 100 + drag.dz) / 5) * 5 });
      i.x = Math.min(HOUSE.box[2] + 300, Math.max(HOUSE.box[0] - 300, p.x)); i.z = Math.min(HOUSE.box[3] + 300, Math.max(HOUSE.box[1] - 300, p.z));
      placeItem(meshes.get(i.id), i); setLamps(L().items); draw();
    }
  } else if (mode === 'walk' && !drag) {
    look.yaw += (e.clientX - down.lx) * 0.004; look.pitch = Math.max(-1.3, Math.min(1.3, look.pitch + (e.clientY - down.ly) * 0.004)); draw();
  }
  down.lx = e.clientX; down.ly = e.clientY;
});
function endDrag() { drag = null; orbitCtl.enabled = mode === 'orbit'; planCtl.enabled = mode === 'plan'; commit(); }
const lift = e => {
  fingers.delete(e.pointerId);
  if (drag) endDrag();
  else if (down && !down.moved && e.type === 'pointerup') {
    if (down.h?.id) select(down.h.id);
    else { if (selected) select(null); if (mode === 'walk' && down.h?.ground) walkTo(down.h.point); }
  }
  down = null;
};
canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift);
function walkTo(p) {
  const from = walkCam.position.clone(), to = new THREE.Vector3(p.x, 1.6, p.z), t0 = performance.now(), me = ++trip, ms = calm ? 1 : 600;
  const step = now => { if (me !== trip || mode !== 'walk') return; const k = Math.min(1, Math.max(0, (now - t0) / ms)); walkCam.position.lerpVectors(from, to, k * k * (3 - 2 * k)); draw(); if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
const held = new Set();
let walking = false, last = 0;
function stride(now) {
  if (!held.size || mode !== 'walk') { walking = false; return; }
  const s = Math.min(0.05, (now - last) / 1000) * 2.2; last = now;
  const f = held.has('w') - held.has('s'), r = held.has('d') - held.has('a');
  look.yaw += (held.has('q') - held.has('e')) * s * 0.65;
  walkCam.position.x += (-Math.sin(look.yaw) * f + Math.cos(look.yaw) * r) * s; walkCam.position.z += (-Math.cos(look.yaw) * f - Math.sin(look.yaw) * r) * s;
  draw(); requestAnimationFrame(stride);
}
const hold = k => { trip++; held.add(k); if (!walking) { walking = true; last = performance.now(); requestAnimationFrame(stride); } };
for (const b of $('steps').children) {
  const k = b.dataset.k, stop = () => held.delete(k);
  b.onpointerdown = () => hold(k); b.onpointerup = b.onpointerleave = b.onpointercancel = stop; b.oncontextmenu = e => e.preventDefault();
  b.onclick = e => { if (!e.detail) { hold(k); setTimeout(stop, 250); } };
}
addEventListener('keydown', e => {
  if (e.target.closest('input,select,dialog') || !$('editor').hidden || document.querySelector('dialog[open]')) return;
  const k = e.key.toLowerCase();
  if ((e.metaKey || e.ctrlKey) && k === 'z') { e.preventDefault(); return undo(); }
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (k === 'escape') return tray ? openTray('') : select(null);
  const i = S(), go = 'wasdqe'.includes(k) ? k : i ? '' : { arrowup: 'w', arrowdown: 's', arrowleft: 'q', arrowright: 'e' }[k];
  if (mode === 'walk' && go) { e.preventDefault(); return hold(go); }
  if (!i) return;
  const step = { arrowleft: [-5, 0], arrowright: [5, 0], arrowup: [0, -5], arrowdown: [0, 5] }[k];
  if (step) { e.preventDefault(); const p = pushOut({ ...i, x: i.x + step[0], z: i.z + step[1] }); edit({ x: p.x, z: p.z }); commit(); }
  else if (k === 'delete' || k === 'backspace') { e.preventDefault(); removeItem(); }
  else if (k === 'r') $('turn').click();
});
addEventListener('keyup', e => { const k = e.key.toLowerCase(); held.delete({ arrowup: 'w', arrowdown: 's', arrowleft: 'q', arrowright: 'e' }[k] ?? k); }); addEventListener('blur', () => held.clear());
addEventListener('pagehide', () => { if (timer) save(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && timer) save(); });

const fileName = t => t.replace(/[^\p{L}\p{N} _-]/gu, '').trim().replace(/ +/g, '-') || 'home';
$('shot').onclick = () => { const keep = selected; selected = null; render(); canvas.toBlob(b => { selected = keep; draw(); if (b) download(b, fileName(home.name) + '.png'); else toast('The picture could not be made'); }); };

// ---------- Homes
async function openHome(h, from) {
  if (timer) await save(); home = h; looksMade = {}; undoStack = []; selected = null; $('photo').hidden = true;
  loadHouse(derive(home)); if (!home.custom) keepRooms();
  layouts = home.layouts?.length ? home.layouts : [firstLayout()]; cur = layouts.some(l => l.id === home.cur) ? home.cur : layouts[0].id;
  for (const l of layouts) if (!keyOf(l.style, l.plan2)) l.plan2 = 'custom';
  roomTags.forEach(t => t.e.remove()); roomTags = HOUSE.rooms.filter(r => home.custom ? r.at && !r.quiet : 1).map(r => ({ r, e: $('labels').appendChild(el('span', { className: 'room', textContent: r.n })) }));
  paintId = (HOUSE.rooms.find(r => r.k === 'living') ?? paintable()[0])?.id ?? '';
  $('homeName').textContent = home.name; document.title = home.name + ' – Home visualiser'; $('planEdit').hidden = !!home.custom;
  await Store.put('kv', 'open', home.id).catch(() => {}); status(home.sample ? 'Try things out here' : 'Saved');
  frameHome(); showLayout(); stand(); if (mode === 'walk') draw(); showPhotos();
}
// Rooms are found from the walls; their names, kinds and floors are kept with the home
const keepRooms = () => { home.rooms = HOUSE.rooms.map(({ id, n, k, floor, set, at }) => ({ id, n, k, floor, at, ...(set ? { set } : {}) })); };
// After the floor plan changes: doors follow, untouched suggestions are worked out again, everything you moved stays.
async function planChanged(h) {
  const fresh = !h.layouts?.length, clean = new Set(); // compare against the old plan first
  if (!fresh) for (const l of h.layouts) if (lookKey(l) !== 'custom' && lookKey(l) !== 'today' && !l.plan2.startsWith('today') && untouched(lookKey(l), l.items, ownOf(l))) clean.add(l.id);
  const was = home; home = h; HOUSE = derive(h); looksMade = {};
  for (const l of h.layouts ?? []) { for (const k of Object.keys(l.looks ?? {})) l.looks[k] = syncDoors(l.looks[k]); l.items = clean.has(l.id) ? styleItems(lookKey(l), ownOf(l)) : syncDoors(l.items); }
  home = was; h.changed = Date.now(); delete h.sample; delete h.touched; await Store.put('homes', h.id, clone(h)); await openHome(h); save();
}
const many = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
async function homeList() {
  const list = (await Store.all('homes')).sort((a, b) => (b.changed ?? 0) - (a.changed ?? 0)); if (home && !list.some(h => h.id === home.id)) list.unshift(home);
  $('homeCards').replaceChildren(...list.map(h => {
    const m2 = Math.round((h.id === home?.id ? HOUSE : derive(h)).rooms.filter(r => r.k !== 'outdoor').reduce((s, r) => s + r.area, 0)), here = h.id === home?.id, live = here ? home : h;
    const name = el('input', { value: h.name, maxLength: 60, ariaLabel: 'Name of this home', onchange: async e => { live.name = e.target.value.trim() || 'Home'; if (here) { $('homeName').textContent = home.name; document.title = home.name + ' – Home visualiser'; changed(); } else await Store.put('homes', h.id, h); } });
    const gone = el('button', { textContent: 'Delete', onclick: () => sure(gone, async () => { clearTimeout(timer); timer = null; for (const id of pictures(live)) await dropFile(id); await Store.del('homes', h.id); if (here) { const left = (await Store.all('homes'))[0]; home = null; await openHome(left ?? sampleHome()); } homeList(); }) });
    return el('li', { className: here ? 'here' : '' }, miniPlan(here ? HOUSE : derive(h), (here ? L() : h.layouts?.find(l => l.id === h.cur))?.items ?? []), name, el('p', { className: 'note', textContent: `${many(h.rooms?.length ?? 0, 'room')}, ${m2} m²${h.photos?.length ? ', ' + many(h.photos.length, 'photo') : ''}${here ? '. Open now' : ''}` }),
      el('div', { className: 'row wrap' }, ...(here ? [] : [el('button', { className: 'main', textContent: 'Open', onclick: async () => { $('homes').close(); await openHome(h); } })]), el('button', { textContent: 'Save as file', onclick: () => saveFile(live) }), gone));
  }));
}
async function saveFile(h) { if (h === home) { home.layouts = layouts; home.cur = cur; } const { sample, touched, ...rest } = h; try { download(await homeFile(rest), fileName(h.name) + '.home.json'); } catch { toast('The file could not be made'); } }
const sampleHome = () => ({ ...clone(SAMPLE), layouts: [], changed: 0 });
async function openFile(f) {
  let h; try { h = await readHomeFile(f); } catch { toast('This is not a home file, or it is damaged'); return; }
  const names = (await Store.all('homes')).map(q => q.name); h.id = uid(); h.changed = Date.now(); delete h.sample; delete h.touched; const base = h.name; for (let k = 2; names.includes(h.name); k++) h.name = `${base} (${k})`;
  await Store.put('homes', h.id, clone(h)); $('homes').close(); $('welcome').close(); await openHome(h); toast(h.name + ' is open');
}
$('homesOpen').onclick = async () => { if (timer) await save(); await homeList(); $('homes').showModal(); };
$('fileSave').onclick = () => saveFile(home);
for (const b of document.querySelectorAll('[data-do=openfile]')) b.onclick = () => $('homeFile').click();
$('homeFile').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) openFile(f); };
for (const b of document.querySelectorAll('[data-do=close]')) b.onclick = () => b.closest('dialog').close();
for (const b of document.querySelectorAll('[data-do=newhome]')) b.onclick = () => { $('homes').close(); $('welcome').close(); $('newForm').reset(); $('newErr').textContent = ''; $('fresh').showModal(); };
$('newForm').onsubmit = async e => {
  e.preventDefault(); const f = $('newPlan').files[0], h = { id: uid(), name: $('newName').value.trim() || 'My home', ceil: Math.max(180, Math.min(600, +$('newCeil').value || 260)), walls: [], fixed: [], rooms: [], photos: [], layouts: [] };
  $('newGo').disabled = true; $('newErr').textContent = f ? 'Reading the floor plan…' : '';
  try { if (f) h.trace = await traceFrom(f, $('newPage').value); $('fresh').close(); startEditor(h, true); } catch (err) { $('newErr').textContent = err.message === 'file' ? 'PDFs only open when the app runs from a website. Take a screenshot of the plan and use that.' : 'That file could not be read. Use a JPG, PNG or PDF.'; }
  $('newGo').disabled = false;
};
$('newPlan').onchange = () => { const f = $('newPlan').files[0]; $('newPageRow').hidden = !(f && isPdf(f)); };
const isPdf = f => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
async function traceFrom(f, page = 1) {
  let blob; if (isPdf(f)) { if (location.protocol === 'file:') throw new Error('file'); const doc = await openPdf(f); blob = await pdfPicture(doc, Math.max(1, Math.min(doc.numPages, +page || 1)), 2400); } else blob = await shrink(f, 2400, 'image/png');
  const size = await createImageBitmap(blob), id = 'img-' + uid(); await Store.put('files', id, blob);
  return { img: id, w: size.width, h: size.height, s: 1200 / Math.max(size.width, size.height), x: 0, z: 0, op: 0.6 };
}
$('planEdit').onclick = () => { home.layouts = layouts; home.cur = cur; startEditor(clone(home), false); };

(async () => {
  setMode('orbit'); await Store.open(); const id = await Store.get('kv', 'open').catch(() => null); let h = id && await Store.get('homes', id).catch(() => null);
  h ??= (await Store.all('homes').catch(() => [])).sort((a, b) => (b.changed ?? 0) - (a.changed ?? 0))[0];
  try { await openHome(h ?? sampleHome()); } catch (e) { console.error(e); await openHome(sampleHome()); toast('Your last home could not be opened. The sample is shown instead.'); }
  if (home.sample) $('welcome').showModal();
})();

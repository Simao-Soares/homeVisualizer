// Homes live in this browser only (IndexedDB). A home file is the same data in one .json file, pictures included.
const clone = o => JSON.parse(JSON.stringify(o));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const Store = (() => {
  let db = null; const mem = { homes: new Map(), files: new Map(), kv: new Map() };
  const open = () => new Promise(ok => {
    try {
      const q = indexedDB.open('home-visualiser', 1);
      q.onupgradeneeded = () => { q.result.createObjectStore('homes'); q.result.createObjectStore('files'); q.result.createObjectStore('kv'); };
      q.onsuccess = () => { db = q.result; db.onversionchange = () => db.close(); ok(true); }; q.onerror = () => ok(false); q.onblocked = () => ok(false);
    } catch { ok(false); }
  });
  const act = (store, how, fn) => new Promise((ok, no) => { const t = db.transaction(store, how), r = fn(t.objectStore(store)); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error ?? new Error('Storage failed')); });
  return {
    open, get lasting() { return !!db; },
    get: (s, k) => db ? act(s, 'readonly', o => o.get(k)) : Promise.resolve(mem[s].get(k)),
    all: s => db ? act(s, 'readonly', o => o.getAll()) : Promise.resolve([...mem[s].values()]),
    keys: s => db ? act(s, 'readonly', o => o.getAllKeys()) : Promise.resolve([...mem[s].keys()]),
    put: (s, k, v) => db ? act(s, 'readwrite', o => o.put(v, k)) : Promise.resolve(void mem[s].set(k, v)),
    del: (s, k) => db ? act(s, 'readwrite', o => o.delete(k)) : Promise.resolve(void mem[s].delete(k))
  };
})();

// ---------- Pictures: made smaller on the way in, which also drops hidden data such as where a photo was taken
async function shrink(file, max, type = 'image/jpeg') {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url; await img.decode();
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
    return await new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('No picture')), type, 0.86));
  } finally { URL.revokeObjectURL(url); }
}
let pdfLib = null;
async function openPdf(file) {
  pdfLib ??= await import('../vendor/pdf.min.mjs'); pdfLib.GlobalWorkerOptions.workerSrc = new URL('vendor/pdf.worker.min.mjs', document.baseURI).href;
  return pdfLib.getDocument({ data: await file.arrayBuffer(), wasmUrl: new URL('vendor/pdf-wasm/', document.baseURI).href, standardFontDataUrl: new URL('vendor/pdf-fonts/', document.baseURI).href }).promise;
}
async function pdfPicture(doc, n, max) {
  const page = await doc.getPage(n), a = page.getViewport({ scale: 1 }), view = page.getViewport({ scale: max / Math.max(a.width, a.height) }), c = document.createElement('canvas'); c.width = view.width; c.height = view.height;
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); await page.render({ canvas: c, canvasContext: x, viewport: view }).promise;
  return new Promise(ok => c.toBlob(ok, 'image/png'));
}
const pictures = h => [h.trace?.img, ...(h.photos ?? []).map(p => p.img)].filter(Boolean);
const urls = {}; // object URLs for stored pictures, made once
const urlOf = async id => { if (urls[id]) return urls[id]; const b = await Store.get('files', id); return b ? urls[id] = URL.createObjectURL(b) : ''; };
const dropFile = id => { if (urls[id]) { URL.revokeObjectURL(urls[id]); delete urls[id]; } return Store.del('files', id); };

// ---------- Home files
const asText = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(b); });
async function homeFile(home) {
  const files = {}; for (const id of pictures(home)) { const b = await Store.get('files', id); if (b) files[id] = await asText(b); }
  return new Blob([JSON.stringify({ app: 'home-visualiser', v: 1, home, files })], { type: 'application/json' });
}
// Files come from other people, so nothing in them is trusted: plain values only, within limits.
function plain(v, depth = 0) {
  if (v === null || typeof v === 'boolean') return v;
  if (typeof v === 'number') return Number.isFinite(v) ? Math.max(-1e6, Math.min(1e6, v)) : 0;
  if (typeof v === 'string') return v.slice(0, 600);
  if (depth > 9) return null;
  if (Array.isArray(v)) return v.slice(0, 4000).map(q => plain(q, depth + 1));
  if (typeof v === 'object') return Object.fromEntries(Object.entries(v).filter(([k]) => !['__proto__', 'constructor', 'prototype'].includes(k)).slice(0, 400).map(([k, q]) => [k, plain(q, depth + 1)]));
  return null;
}
const isNum = (...l) => l.every(n => typeof n === 'number'), isPt = p => Array.isArray(p) && isNum(p[0], p[1]), known = t => typeof t === 'string' && Object.hasOwn(CATALOG, t);
const cleanItems = l => (Array.isArray(l) ? l : []).filter(i => i && known(i.t) && isNum(i.x, i.z)).map((i, k) => fill(i, typeof i.id === 'string' ? i.id : 'i' + k)).filter(i => isNum(i.r, i.w, i.d, i.h, i.y) && i.w > 0 && i.d > 0 && i.h > 0 && i.w < 2000 && i.d < 2000);
function checkHome(raw) {
  const h = plain(raw); if (!h || !Array.isArray(h.walls)) throw new Error('Not a home');
  h.name = String(h.name || 'Home').slice(0, 60); h.ceil = Math.max(180, Math.min(600, +h.ceil || 260)); h.id = String(h.id || uid());
  h.walls = h.walls.filter(w => w && isPt(w.a) && isPt(w.b)).map((w, k) => ({ ...w, id: String(w.id ?? 'w' + k), t: Math.max(2, Math.min(150, +w.t || 10)), open: (Array.isArray(w.open) ? w.open : []).filter(o => o && Object.hasOwn(OPENINGS, o.k) && isNum(o.at, o.w, o.y0, o.y1) && o.w > 0 && o.y1 > o.y0).map((o, j) => ({ ...o, id: String(o.id ?? k + '-' + j) })) }));
  h.fixed = (Array.isArray(h.fixed) ? h.fixed : []).filter(i => i && known(i.t) && isNum(i.x, i.z)); h.photos = (Array.isArray(h.photos) ? h.photos : []).filter(p => p && typeof p.img === 'string').map(p => ({ id: String(p.id ?? uid()), n: String(p.n ?? 'Photo').slice(0, 60), img: p.img, ...(isPt(p.from) && isPt(p.to) ? { from: p.from, to: p.to } : {}) }));
  h.rooms = (Array.isArray(h.rooms) ? h.rooms : []).filter(r => r && typeof r.id === 'string' && isPt(r.at)).map(r => ({ ...r, n: String(r.n ?? 'Room').slice(0, 40), k: Object.hasOwn(ROOM_KINDS, r.k) ? r.k : 'other' }));
  if (h.custom) { h.rooms = h.rooms.filter(r => Array.isArray(r.polys) && r.polys.length && r.polys.every(p => Array.isArray(p) && p.length > 2 && p.every(isPt))); if (!h.rooms.length) throw new Error('Not a home'); } else delete h.custom;
  h.own = h.own ? cleanItems(h.own) : undefined; if (h.trace && !isNum(h.trace.s, h.trace.x, h.trace.z)) delete h.trace;
  if (h.presets) for (const p of Object.values(h.presets)) for (const k of Object.keys(p.items ?? {})) p.items[k] = cleanItems(p.items[k]);
  h.layouts = (Array.isArray(h.layouts) ? h.layouts : []).filter(l => l && typeof l.id === 'string').map(l => ({ ...l, name: String(l.name ?? 'Layout').slice(0, 60), light: ['day', 'sunset', 'night'].includes(l.light) ? l.light : 'day', floor: String(l.floor ?? 'greyoak'), paint: l.paint && typeof l.paint === 'object' ? l.paint : {}, items: cleanItems(l.items), looks: Object.fromEntries(Object.entries(l.looks ?? {}).map(([k, v]) => [k, cleanItems(v)])) }));
  derive(h); return h;
}
async function readHomeFile(file) {
  if (file.size > 150e6) throw new Error('Too large');
  const d = JSON.parse(await file.text()); if (d?.app !== 'home-visualiser') throw new Error('Not a home file');
  const h = checkHome(d.home), swap = {};
  for (const id of pictures(h)) {
    const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(d.files?.[id] ?? ''); if (!m || swap[id]) continue;
    const bin = atob(m[2]), b = new Uint8Array(bin.length); for (let k = 0; k < bin.length; k++) b[k] = bin.charCodeAt(k);
    swap[id] = 'img-' + uid(); await Store.put('files', swap[id], new Blob([b], { type: 'image/' + m[1] }));
  }
  h.photos = h.photos.filter(p => swap[p.img]).map(p => ({ ...p, img: swap[p.img] })); if (h.trace) { if (swap[h.trace.img]) h.trace.img = swap[h.trace.img]; else delete h.trace; }
  return h;
}
function download(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 20000); }

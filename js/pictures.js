const NS = 'http://www.w3.org/2000/svg';
const svg = (tag, a = {}, ...kids) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(a)) if (v !== undefined) e.setAttribute(k, v); e.append(...kids); return e; };
const icon = n => svg('svg', { class: 'ico', 'aria-hidden': 'true' }, svg('use', { href: '#i-' + n }));

const Pictures = (() => {
  const W = 260, H = 200, set = new THREE.Scene(), lens = new THREE.PerspectiveCamera(24, W / H, 0.1, 100), wanted = new WeakMap(), done = new Map();
  const key = new THREE.DirectionalLight('#fff1dc', 2.1); key.position.set(-3, 6, 5);
  set.add(key, new THREE.HemisphereLight('#fffaf2', '#ecdfce', 0.55)); set.background = new THREE.Color('#e9e6df');
  let queue = [], busy = false;

  function shoot(items) {
    const root = new THREE.Group();
    for (const i of items) { const g = new THREE.Group(); CATALOG[i.t].make(g, i); join(g); g.position.set(i.x / 100, i.y / 100, i.z / 100); g.rotation.y = i.r * Math.PI / 180; root.add(g); }
    set.add(root); set.environment = envFor('day'); root.updateMatrixWorld(true);
    const ball = new THREE.Box3().setFromObject(root).getBoundingSphere(new THREE.Sphere()), flat = items.every(i => i.h <= 5);
    lens.position.set(0.5, flat ? 1.5 : 0.5, 1).setLength(ball.radius / Math.sin(lens.fov * Math.PI / 360) * (items.length > 1 ? 0.72 : 0.95)).add(ball.center); lens.lookAt(ball.center);
    const ratio = renderer.getPixelRatio(), view = renderer.getViewport(new THREE.Vector4()), exposure = renderer.toneMappingExposure;
    renderer.toneMappingExposure = SKY.day.exp; renderer.setViewport(0, 0, W / ratio, H / ratio); renderer.setScissor(0, 0, W / ratio, H / ratio); renderer.setScissorTest(true);
    renderer.render(set, lens);
    const c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').drawImage(canvas, 0, canvas.height - H, W, H, 0, 0, W, H);
    renderer.setScissorTest(false); renderer.setViewport(view); renderer.toneMappingExposure = exposure;
    set.remove(root); root.traverse(o => o.geometry?.dispose());
    return c;
  }
  function work() {
    const t0 = performance.now(); let drew = false;
    while (queue.length && performance.now() - t0 < 16) {
      const { to, id, items } = queue.shift(); if (wanted.get(to) !== id) continue;
      if (!to.offsetParent) { wanted.delete(to); continue; }
      if (!done.has(id)) { if (done.size > 150) done.clear(); try { done.set(id, shoot(items)); } catch (e) { console.warn('No picture of', items[0].t, e); done.set(id, document.createElement('canvas')); } drew = true; }
      const c = done.get(id); to.width = W; to.height = H; if (c.width === W) to.getContext('2d').drawImage(c, 0, 0);
    }
    if (drew) render();
    busy = queue.length > 0; if (busy) requestAnimationFrame(work);
  }
  function put(to, items) {
    const id = JSON.stringify(items); if (wanted.get(to) === id) return;
    wanted.set(to, id); queue.push({ to, id, items }); if (!busy) { busy = true; requestAnimationFrame(work); }
  }
  return { put };
})();

function miniPlan(H, items) {
  const [x0, z0, x1, z1] = H.box, pts = p => p.map(q => q.map(Math.round).join()).join(' ');
  return svg('svg', { class: 'mini', viewBox: `${x0} ${z0} ${x1 - x0} ${z1 - z0}`, 'aria-hidden': 'true' },
    ...H.rooms.flatMap(r => r.polys.map(p => svg('polygon', { class: r.k === 'outdoor' ? 'out' : 'room', points: pts(p) }))),
    ...H.walls.map(w => svg('line', { class: 'wall', x1: w.a[0], y1: w.a[1], x2: w.b[0], y2: w.b[1], 'stroke-width': w.t })),
    ...H.fixed.filter(i => i.y < 100).map(i => svg('polygon', { class: 'unit', points: pts(itemPoly(i)) })),
    ...[...items].filter(i => i.t !== 'door' && i.y < 100).sort((a, b) => a.h - b.h).map(i => svg('polygon', { fill: HEX.test(i.c) ? i.c : '#b9a58a', points: pts(itemPoly(i)) })));
}

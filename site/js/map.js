// The map view: camera, cached far view, live overlays (rivers, borders, labels, cities).
import { hexPath } from './hex.js';
import { paintTerrain, paintCity } from './art.js';
import { BG } from './world.js';
import { paintToken, paintLandmark } from './marks.js';
import { paintSprite } from './sprites.js';
import { layoutHexes } from './world.js';

export const PICTURE_ZOOM = 0.75; // pictures on hexes and landmark buildings appear from this zoom
export const LANDMARK_ZOOM = PICTURE_ZOOM;
const DOT_ZOOM = 0.4;                // between the two, each hex with something on it shows one dot
const BASE_SCALE = 0.75; // pixels per world unit in the cached far view
const FONT = '"Palatino Linotype", "Book Antiqua", Palatino, Georgia, serif';

export class MapView {
  constructor(canvas, world) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d'); this.w = world;
    this.cam = { x: world.width / 2, y: world.height / 2, z: 0.3 };
    this.lens = 'terrain'; this.layers = { resources: true, places: true, farming: true, transport: true }; this.layout = layoutHexes(world, this.layers); this.hover = -1; this.selected = null; this.bases = {};
    this.listeners = { camera: [], hover: [], click: [] };
    this.dirty = true;
    new ResizeObserver(() => this.resize()).observe(canvas);
    this.resize(); this.fit(); this.bind();
    const loop = () => { if (this.anim) this.stepAnim(); if (this.dirty) { this.dirty = false; this.draw(); this.emit('camera'); } requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }
  on(ev, fn) { this.listeners[ev].push(fn); }
  emit(ev, ...a) { for (const fn of this.listeners[ev]) fn(...a); }
  invalidate() { this.dirty = true; }

  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1), r = this.canvas.getBoundingClientRect();
    this.vw = Math.max(1, r.width); this.vh = Math.max(1, r.height); this.dpr = dpr;
    this.canvas.width = Math.round(this.vw * dpr); this.canvas.height = Math.round(this.vh * dpr);
    this.minZ = Math.min(this.vw / this.w.width, this.vh / this.w.height) * 0.92;
    this.clamp(); this.invalidate();
  }
  fit() { // frame Kazakhstan itself rather than the whole grid
    const { owner, grid: { cx, cy, n } } = this.w; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (let i = 0; i < n; i++) if (owner[i] >= 0) { x0 = Math.min(x0, cx[i]); x1 = Math.max(x1, cx[i]); y0 = Math.min(y0, cy[i]); y1 = Math.max(y1, cy[i]); }
    this.home = { x: (x0 + x1) / 2, y: (y0 + y1) / 2 - 20, z: Math.min(this.vw / (x1 - x0 + 420), (this.vh - 110) / (y1 - y0 + 260)) };
    Object.assign(this.cam, this.home); this.clamp(); this.invalidate();
  }
  clamp() {
    const c = this.cam; c.z = Math.max(this.minZ, Math.min(3.2, c.z));
    c.x = Math.max(0, Math.min(this.w.width, c.x)); c.y = Math.max(0, Math.min(this.w.height, c.y));
  }
  toScreen(x, y) { return [(x - this.cam.x) * this.cam.z + this.vw / 2, (y - this.cam.y) * this.cam.z + this.vh / 2]; }
  toWorld(sx, sy) { return [(sx - this.vw / 2) / this.cam.z + this.cam.x, (sy - this.vh / 2) / this.cam.z + this.cam.y]; }
  zoomAt(sx, sy, factor) {
    const [wx, wy] = this.toWorld(sx, sy);
    this.cam.z = Math.max(this.minZ, Math.min(3.2, this.cam.z * factor));
    this.cam.x = wx - (sx - this.vw / 2) / this.cam.z; this.cam.y = wy - (sy - this.vh / 2) / this.cam.z;
    this.clamp(); this.invalidate();
  }
  flyTo(x, y, z) { this.anim = { from: { ...this.cam }, to: { x, y, z: z ?? this.cam.z }, t0: performance.now(), ms: 520 }; }
  stepAnim() {
    const a = this.anim, t = Math.min(1, (performance.now() - a.t0) / a.ms), e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
    this.cam.x = a.from.x + (a.to.x - a.from.x) * e; this.cam.y = a.from.y + (a.to.y - a.from.y) * e;
    this.cam.z = Math.exp(Math.log(a.from.z) + (Math.log(a.to.z) - Math.log(a.from.z)) * e);
    if (t >= 1) this.anim = null;
    this.clamp(); this.invalidate();
  }
  setLens(lens) { this.lens = lens; this.invalidate(); }
  get showResources() { return this.layers.resources; }
  setLayer(name, on) { this.layers[name] = on; this.layout = layoutHexes(this.w, this.layers); this.invalidate(); }
  select(region) { this.selected = region; this.invalidate(); }

  bind() {
    const c = this.canvas; let drag = null, pinch = 0;
    const touches = new Map();
    c.addEventListener('pointerdown', e => {
      touches.set(e.pointerId, [e.clientX, e.clientY]); pinch = 0;
      drag = touches.size === 1 ? { x: e.clientX, y: e.clientY, cx: this.cam.x, cy: this.cam.y, moved: false } : null;
      c.setPointerCapture(e.pointerId); this.anim = null;
    });
    c.addEventListener('pointermove', e => {
      const r = c.getBoundingClientRect(), sx = e.clientX - r.left, sy = e.clientY - r.top;
      if (touches.has(e.pointerId)) touches.set(e.pointerId, [e.clientX, e.clientY]);
      if (touches.size === 2) { // pinch to zoom
        const [a, b] = [...touches.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (pinch) this.zoomAt((a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top, d / pinch);
        pinch = d; return;
      }
      if (drag) {
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
        if (drag.moved) { this.cam.x = drag.cx - dx / this.cam.z; this.cam.y = drag.cy - dy / this.cam.z; this.clamp(); this.invalidate(); c.classList.add('dragging'); }
      }
      const cell = drag && drag.moved ? -1 : this.w.grid.cellAt(...this.toWorld(sx, sy));
      if (cell !== this.hover) { this.hover = cell; this.invalidate(); }
      this.emit('hover', cell, e.clientX, e.clientY);
    });
    const end = e => {
      touches.delete(e.pointerId); pinch = 0;
      c.classList.remove('dragging');
      if (drag && !drag.moved && e.type === 'pointerup') { const r = c.getBoundingClientRect(); this.emit('click', this.w.grid.cellAt(...this.toWorld(e.clientX - r.left, e.clientY - r.top))); }
      drag = null;
    };
    c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end);
    c.addEventListener('pointerleave', () => { if (this.hover !== -1) { this.hover = -1; this.invalidate(); } this.emit('hover', -1); });
    c.addEventListener('wheel', e => { e.preventDefault(); const r = c.getBoundingClientRect(); this.zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
    c.addEventListener('dblclick', e => { const r = c.getBoundingClientRect(); this.zoomAt(e.clientX - r.left, e.clientY - r.top, 1.6); });
  }

  base(lens) { // whole world, drawn once per lens
    if (this.bases[lens]) return this.bases[lens];
    const w = this.w, cv = document.createElement('canvas');
    cv.width = Math.ceil(w.width * BASE_SCALE); cv.height = Math.ceil(w.height * BASE_SCALE);
    const ctx = cv.getContext('2d'); ctx.scale(BASE_SCALE, BASE_SCALE);
    paintTerrain(ctx, w, lens, 0, w.grid.cols - 1, 0, w.grid.rows - 1, 1);
    return this.bases[lens] = cv;
  }

  draw() {
    const { ctx, w, cam, vw, vh, dpr } = this, z = cam.z, { R, W } = w.grid;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = `rgb(${BG})`; ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    const ox = vw / 2 - cam.x * z, oy = vh / 2 - cam.y * z;
    ctx.setTransform(dpr * z, 0, 0, dpr * z, dpr * ox, dpr * oy);
    const [x0, y0] = this.toWorld(0, 0), [x1, y1] = this.toWorld(vw, vh);
    w.clearUnder = z >= PICTURE_ZOOM ? this.layout.busy : null; // terrain art is left off hexes that carry a picture
    if (z * dpr <= 0.95) { ctx.imageSmoothingQuality = 'high'; ctx.drawImage(this.base(this.lens), 0, 0, w.width, w.height); }
    else paintTerrain(ctx, w, this.lens, Math.floor(x0 / W) - 2, Math.ceil(x1 / W) + 1, Math.floor(y0 / (1.5 * R)) - 2, Math.ceil(y1 / (1.5 * R)) + 2, 2);
    const px = 1 / z; // one screen pixel in world units
    const segs = a => { ctx.beginPath(); for (let k = 0; k < a.length; k += 4) { ctx.moveTo(a[k], a[k + 1]); ctx.lineTo(a[k + 2], a[k + 3]); } ctx.stroke(); };
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';

    // coast
    ctx.strokeStyle = 'rgba(226,240,246,0.3)'; ctx.lineWidth = Math.max(1 * px, R * 0.06); segs(w.coast);
    // rivers
    for (const rv of w.rivers) {
      if (rv.lake || (rv.rank > 7 && z < 0.9)) continue;
      const lw = Math.max(0.8 * px, (rv.rank <= 4 ? 2.4 : rv.rank <= 6 ? 1.7 : 1.1) * Math.max(px, 1.2));
      ctx.beginPath(); rv.pts.forEach((p, k) => k ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]));
      ctx.strokeStyle = 'rgba(24,52,84,0.4)'; ctx.lineWidth = lw + 1.6 * px; ctx.stroke();
      ctx.strokeStyle = 'rgb(92,164,208)'; ctx.lineWidth = lw; ctx.stroke();
    }
    // roads and railways
    if (this.layers.transport) {
      const t = w.transport, trace = (list, keep) => { ctx.beginPath(); for (const l of list) { if (!keep(l)) continue; const p = l.pts; ctx.moveTo(p[0][0], p[0][1]); for (let k = 1; k < p.length; k++) ctx.lineTo(p[k][0], p[k][1]); } };
      const minor = z >= 0.45;
      ctx.globalAlpha = z < DOT_ZOOM ? 0.55 : 0.9;
      if (minor) { trace(t.roads, r => !r.major); ctx.strokeStyle = 'rgba(70,48,24,0.5)'; ctx.lineWidth = 2.2 * px; ctx.stroke(); ctx.strokeStyle = '#e9dfc4'; ctx.lineWidth = 1 * px; ctx.stroke(); }
      trace(t.roads, r => r.major); ctx.strokeStyle = 'rgba(70,48,24,0.6)'; ctx.lineWidth = 3.2 * px; ctx.stroke(); ctx.strokeStyle = '#f3d47c'; ctx.lineWidth = 1.7 * px; ctx.stroke();
      trace(t.rail, () => true); ctx.strokeStyle = 'rgba(28,24,20,0.9)'; ctx.lineWidth = 2.4 * px; ctx.stroke();
      ctx.setLineDash([4 * px, 4 * px]); ctx.strokeStyle = '#efece2'; ctx.lineWidth = 1 * px; ctx.lineCap = 'butt'; ctx.stroke(); ctx.setLineDash([]); ctx.lineCap = 'round';
      ctx.globalAlpha = 1;
    }
    // borders
    if (this.lens === 'density') { ctx.strokeStyle = 'rgba(40,24,60,0.38)'; ctx.lineWidth = 1 * px; segs(w.districtEdges); }
    ctx.setLineDash([5 * px, 5 * px]); ctx.strokeStyle = 'rgba(40,28,18,0.6)'; ctx.lineWidth = 1.5 * px; segs(w.regional); ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(28,18,8,0.75)'; ctx.lineWidth = 4.5 * px; segs(w.national);
    ctx.strokeStyle = '#f1cf6b'; ctx.lineWidth = 2 * px; segs(w.national);
    if (this.selected) {
      const e = w.regionEdges[this.selected.index];
      ctx.strokeStyle = 'rgba(20,12,4,0.8)'; ctx.lineWidth = 6 * px; segs(e);
      ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 3 * px; segs(e);
    }
    if (this.hover >= 0) {
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2 * px; ctx.beginPath(); hexPath(ctx, w.grid.cx[this.hover], w.grid.cy[this.hover], R - px); ctx.stroke();
    }
    // what sits on the hexes: nothing from very far, one dot per hex from afar, one picture per hex up close
    const L = this.layout, seen = (x, y) => x > x0 - 2 * R && x < x1 + 2 * R && y > y0 - 2 * R && y < y1 + 3 * R;
    if (z >= PICTURE_ZOOM) {
      for (const p of L.pictures) if (seen(p.x, p.y)) paintSprite(ctx, p.kind, p.x, p.y, R * p.u, p.opt);
      const br = Math.max(R * 0.22, 5.5 * px);
      for (const b of L.badges) {
        if (!seen(b.x, b.y)) continue;
        let bx = b.x, by = b.y;
        if (b.city) { const s = this.citySize(b.city); bx = b.city.x + b.slot * br * 2.4; by = b.city.y + s * 0.42 + br * 1.2; }
        paintToken(ctx, bx, by, br, b.type, z >= 1.1 ? b.count : 1);
      }
    } else if (z >= DOT_ZOOM) {
      ctx.strokeStyle = 'rgba(20,14,6,0.85)'; ctx.lineWidth = px;
      for (const d of L.dots) {
        if (!seen(d.x, d.y)) continue;
        const r = 3.4 * px; ctx.fillStyle = d.color; ctx.beginPath();
        if (d.diamond) { ctx.moveTo(d.x, d.y - r * 1.25); ctx.lineTo(d.x + r * 1.25, d.y); ctx.lineTo(d.x, d.y + r * 1.25); ctx.lineTo(d.x - r * 1.25, d.y); ctx.closePath(); } else ctx.arc(d.x, d.y, r, 0, 6.3);
        ctx.fill(); ctx.stroke();
      }
    }
    // labels
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const f of w.foreignLabels) this.label(f.name.toUpperCase(), f.x, f.y, Math.max(13 * px, Math.min(64, Math.sqrt(f.hexes) * 4.2)), 'rgba(206,216,232,0.42)', null, 0.34);
    for (const r of w.regions) {
      if (r.city) continue;
      const words = r.short.toUpperCase().split(' '), lines = words.length > 1 && r.span[0] < 620 ? words : [words.join(' ')];
      const longest = Math.max(...lines.map(l => l.length));
      const size = Math.max(10.5 * px, Math.min(46, 30 * px, r.span[0] * 0.62 / (longest * 0.92), r.span[1] * 0.3 / lines.length));
      lines.forEach((l, k) => this.label(l, r.label[0], r.label[1] + (k - (lines.length - 1) / 2) * size * 1.1, size, 'rgba(255,251,240,0.72)', 'rgba(34,24,12,0.5)', 0.2));
    }
    for (const l of w.waterLabels) {
      const size = Math.max(10 * px, Math.min(26 * px, 40, Math.sqrt(l.hexes) * 5.5));
      if (l.hexes * z * z < 1.1) continue; // too small on screen to carry a name
      this.label(l.name, l.x, l.y, size, 'rgba(222,240,250,0.9)', 'rgba(16,44,74,0.55)', 0.08, true);
    }
    if (z >= 0.5) for (const l of w.riverLabels) {
      ctx.save(); ctx.translate(l.x, l.y); ctx.rotate(l.angle);
      this.label(l.name, 0, -8 * px, 11 * px, 'rgba(206,232,248,0.95)', 'rgba(16,44,74,0.6)', 0.06, true);
      ctx.restore();
    }
    if (z >= 1.25) { // names under place pictures, skipping any that would run into one already drawn
      const placed = [];
      for (const p of L.pictures) {
        if (!p.name || !seen(p.x, p.y)) continue;
        const [sx, sy] = this.toScreen(p.x, p.y + 10 * px), hw = p.name.length * 2.9 + 4;
        if (placed.some(q => Math.abs(q[0] - sx) < q[2] + hw && Math.abs(q[1] - sy) < 13)) continue;
        placed.push([sx, sy, hw]);
        this.label(p.name, p.x, p.y + 10 * px, 10 * px, 'rgba(255,250,236,0.96)', 'rgba(24,16,8,0.75)', 0.02, true);
      }
    }
    // cities, largest last so the big ones sit on top
    for (let k = w.cities.length - 1; k >= 0; k--) {
      const c = w.cities[k];
      if (!this.cityShown(c)) continue;
      const s = this.citySize(c);
      const icon = c.population > 1e6 ? 3 : c.population > 3e5 ? 2 : c.population > 1e5 ? 1 : 0; // building-cluster size
      if (z >= LANDMARK_ZOOM) c.landmarks.forEach((m, j) => paintLandmark(ctx, m, c.x + (j ? -1 : 1) * s * (1.75 + icon * 0.16), c.y + s * 0.1, s * 1.55));
      paintCity(ctx, c.x, c.y, s, icon, c.national_capital);
    }
  }
  label(text, x, y, size, fill, stroke, spacing, italic) {
    const ctx = this.ctx;
    ctx.font = `${italic ? 'italic ' : ''}600 ${size}px ${FONT}`;
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${size * spacing}px`;
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = size * 0.14; ctx.strokeText(text, x + size * spacing / 2, y); }
    ctx.fillStyle = fill; ctx.fillText(text, x + size * spacing / 2, y);
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  }
  cityLimit() { const z = this.cam.z; return z < 0.26 ? 8 : z < 0.4 ? 14 : z < 0.6 ? 22 : z < 0.9 ? 34 : z < 1.3 ? 48 : 999; }
  // a city sharing its hex with a bigger one only appears once there is room for both
  cityShown(c) { return c.rank < this.cityLimit() && !(c.secondary && this.cam.z < 1.5); }
  // on-screen size of a city's building cluster, in world units
  citySize() { return Math.max(this.w.grid.R * 0.55, 13 / this.cam.z); }
}

// Turns raw/ into the JSON files the site reads (site/data/*.json).
// Usage: node pipeline/build.mjs
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodePNG } from './png.mjs';
import { applyOfficialStats, TALDAU_REGION } from './stats.mjs';
import { buildSites, buildFarming, buildTransport } from './layers.mjs';
import { buildDistricts } from './districts.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RAW = path.join(ROOT, 'raw');
const OUT = path.join(ROOT, 'site', 'data');
mkdirSync(OUT, { recursive: true });
const readJSON = f => JSON.parse(readFileSync(path.join(RAW, f), 'utf8'));
const writeJSON = (f, o) => { const s = JSON.stringify(o); writeFileSync(path.join(OUT, f), s); console.log('wrote', f, (s.length / 1024).toFixed(0) + ' KB'); };

// ---------- projection: Lambert conformal conic on a sphere, km ----------
const D = Math.PI / 180, ER = 6371.0088;
const LON0 = 67.5 * D, LAT0 = 48 * D, P1 = 44 * D, P2 = 52 * D;
const tq = p => Math.tan(Math.PI / 4 + p / 2);
const N = Math.log(Math.cos(P1) / Math.cos(P2)) / Math.log(tq(P2) / tq(P1));
const F = Math.cos(P1) * Math.pow(tq(P1), N) / N;
const RHO0 = ER * F / Math.pow(tq(LAT0), N);
function toKm(lon, lat) {
  const rho = ER * F / Math.pow(tq(lat * D), N), th = N * (lon * D - LON0);
  return [rho * Math.sin(th), RHO0 - rho * Math.cos(th)];
}
function toLonLat(x, y) {
  const rho = Math.hypot(x, RHO0 - y), th = Math.atan2(x, RHO0 - y);
  return [(LON0 + th / N) / D, (2 * Math.atan(Math.pow(ER * F / rho, 1 / N)) - Math.PI / 2) / D];
}

// ---------- regions from OSM ----------
const DISPLAY = { 'KZ-10': 'Abai Region', 'KZ-15': 'Aktobe Region', 'KZ-31': 'Zhambyl Region', 'KZ-33': 'Zhetisu Region' };
function assembleRings(rel) {
  const ways = rel.members.filter(m => m.type === 'way' && m.role !== 'inner' && m.geometry).map(m => m.geometry.map(p => [p.lon, p.lat]));
  const key = p => p[0].toFixed(7) + ',' + p[1].toFixed(7);
  const rings = [], used = new Array(ways.length).fill(false);
  for (let i = 0; i < ways.length; i++) {
    if (used[i]) continue;
    used[i] = true;
    let ring = ways[i].slice();
    for (let grew = true; grew && key(ring[0]) !== key(ring[ring.length - 1]);) {
      grew = false;
      for (let j = 0; j < ways.length; j++) {
        if (used[j]) continue;
        const w = ways[j], end = key(ring[ring.length - 1]);
        if (key(w[0]) === end) ring = ring.concat(w.slice(1));
        else if (key(w[w.length - 1]) === end) ring = ring.concat(w.slice(0, -1).reverse());
        else continue;
        used[j] = true; grew = true; break;
      }
    }
    if (ring.length > 3) rings.push(ring);
  }
  return rings;
}
function sphericalArea(ring) { // km², ring in lon/lat degrees
  let s = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const [l1, p1] = ring[i], [l2, p2] = ring[i + 1];
    s += (l2 - l1) * D * (2 + Math.sin(p1 * D) + Math.sin(p2 * D));
  }
  return Math.abs(s) * ER * ER / 2;
}
function simplify(pts, tol) { // Douglas–Peucker, iterative
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = pts[a], [bx, by] = pts[b], dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
    let best = -1, bd = tol * tol;
    for (let i = a + 1; i < b; i++) {
      const t = L ? Math.max(0, Math.min(1, ((pts[i][0] - ax) * dx + (pts[i][1] - ay) * dy) / L)) : 0;
      const d = (pts[i][0] - ax - t * dx) ** 2 + (pts[i][1] - ay - t * dy) ** 2;
      if (d > bd) { bd = d; best = i; }
    }
    if (best > 0) { keep[best] = 1; stack.push([a, best], [best, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
function makePoly(rings) { // rings already in the target plane
  const bb = [Infinity, Infinity, -Infinity, -Infinity];
  for (const r of rings) for (const [x, y] of r) { bb[0] = Math.min(bb[0], x); bb[1] = Math.min(bb[1], y); bb[2] = Math.max(bb[2], x); bb[3] = Math.max(bb[3], y); }
  return { rings, bb };
}
function inRing(r, x, y) {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
}
function inPoly(p, x, y) {
  if (x < p.bb[0] || x > p.bb[2] || y < p.bb[1] || y > p.bb[3]) return false;
  let c = false;
  for (const r of p.rings) if (inRing(r, x, y)) c = !c;
  return c;
}

const osm = readJSON('osm/regions.json');
let regions = osm.elements.map(rel => {
  const rings = assembleRings(rel);
  const t = rel.tags;
  const centre = rel.members.find(m => m.type === 'node' && m.role === 'admin_centre');
  return {
    id: t['ISO3166-2'], osm: rel.id,
    name: DISPLAY[t['ISO3166-2']] || t['name:en'], name_kk: t['name:kk'] || t.name, name_ru: t['name:ru'] || null,
    city: !/Region/.test(t['name:en']),
    area_km2: Math.round(rings.reduce((s, r) => s + sphericalArea(r), 0)),
    centre: centre ? [centre.lon, centre.lat] : null,
    poly: makePoly(rings.map(r => simplify(r.map(p => toKm(p[0], p[1])), 0.4))),
  };
}).sort((a, b) => a.id.localeCompare(b.id));
// A city of republican significance sits inside a region's outer ring; the hole is not modelled,
// so the smallest polygon containing a point wins.
const byArea = regions.map((r, i) => i).sort((a, b) => regions[a].area_km2 - regions[b].area_km2);
const regionAt = (x, y) => { for (const i of byArea) if (inPoly(regions[i].poly, x, y)) return i; return -1; };

// ---------- frame and hex grid ----------
const kb = [Infinity, Infinity, -Infinity, -Infinity];
for (const r of regions) { kb[0] = Math.min(kb[0], r.poly.bb[0]); kb[1] = Math.min(kb[1], r.poly.bb[1]); kb[2] = Math.max(kb[2], r.poly.bb[2]); kb[3] = Math.max(kb[3], r.poly.bb[3]); }
const MARGIN_KM = 230, HEX_KM = 28, R = 25, W = Math.sqrt(3) * R, S = W / HEX_KM; // S: world units per km
const X0 = kb[0] - MARGIN_KM, Y1 = kb[3] + MARGIN_KM;
const cols = Math.ceil((kb[2] - kb[0] + 2 * MARGIN_KM) / HEX_KM), rows = Math.ceil(((kb[3] - kb[1] + 2 * MARGIN_KM) * S - 0.5 * R) / (1.5 * R));
const n = cols * rows;
const width = +(cols * W + W / 2).toFixed(1), height = +(rows * 1.5 * R + 0.5 * R).toFixed(1);
const kmToWorld = ([x, y]) => [(x - X0) * S, (Y1 - y) * S];
const worldToKm = (x, y) => [x / S + X0, Y1 - y / S];
const project = (lon, lat) => kmToWorld(toKm(lon, lat));
const centerOf = i => { const c = i % cols, r = (i / cols) | 0; return [(c + 0.5 * (r & 1)) * W + W / 2, r * 1.5 * R + R]; };
function cellAt(x, y) { // nearest hex centre
  const r0 = Math.round((y - R) / (1.5 * R));
  let best = -1, bd = Infinity;
  for (let r = r0 - 1; r <= r0 + 1; r++) {
    if (r < 0 || r >= rows) continue;
    const c0 = Math.round((x - W / 2) / W - 0.5 * (r & 1));
    for (let c = c0 - 1; c <= c0 + 1; c++) {
      if (c < 0 || c >= cols) continue;
      const [cx, cy] = centerOf(r * cols + c), d = (cx - x) ** 2 + (cy - y) ** 2;
      if (d < bd) { bd = d; best = r * cols + c; }
    }
  }
  return best;
}
function neighbours(i) {
  const c = i % cols, r = (i / cols) | 0, o = r & 1, out = [];
  for (const [dc, dr] of [[1, 0], [-1, 0], [o, -1], [o - 1, -1], [o, 1], [o - 1, 1]]) {
    const cc = c + dc, rr = r + dr;
    if (cc >= 0 && cc < cols && rr >= 0 && rr < rows) out.push(rr * cols + cc);
  }
  return out;
}
console.log(`grid ${cols} x ${rows} = ${n} hexes, ${HEX_KM} km across`);

// ---------- rasters ----------
const tiles = new Map();
for (const f of readdirSync(path.join(RAW, 'terrarium'))) {
  const m = f.match(/^(\d+)_(\d+)_(\d+)\.png$/);
  if (m) tiles.set(m[2] + '_' + m[3], decodePNG(readFileSync(path.join(RAW, 'terrarium', f))).rgba);
}
const TZ = 6, TN = 2 ** TZ * 256;
function elevAt(lon, lat) {
  const px = (lon + 180) / 360 * TN, py = (1 - Math.asinh(Math.tan(lat * D)) / Math.PI) / 2 * TN;
  const t = tiles.get(Math.floor(px / 256) + '_' + Math.floor(py / 256));
  if (!t) return null;
  const k = ((Math.floor(py) & 255) * 256 + (Math.floor(px) & 255)) * 4;
  return t[k] * 256 + t[k + 1] + t[k + 2] / 256 - 32768;
}
// IGBP class -> cover group
const GROUPS = ['forest', 'shrub', 'grass', 'crop', 'wetland', 'urban', 'snow', 'barren', 'water'];
const IGBP = { 1: 'forest', 2: 'forest', 3: 'forest', 4: 'forest', 5: 'forest', 6: 'shrub', 7: 'shrub', 8: 'forest', 9: 'grass', 10: 'grass', 11: 'wetland', 12: 'crop', 13: 'urban', 14: 'crop', 15: 'snow', 16: 'barren', 17: 'water', 0: 'water' };
const cmap = [...readFileSync(path.join(RAW, 'gibs/landcover_colormap.xml'), 'utf8').matchAll(/<ColorMapEntry rgb="(\d+),(\d+),(\d+)"[^>]*sourceValue="([\d,]+)"/g)]
  .map(m => ({ rgb: [+m[1], +m[2], +m[3]], cls: +m[4].split(',').pop() })).filter(e => e.cls <= 17);
const lc = decodePNG(readFileSync(path.join(RAW, 'gibs/landcover_2022.png')));
const colourCache = new Map();
function coverAt(lon, lat) {
  const x = Math.floor((lon - 44) / 0.02), y = Math.floor((58 - lat) / 0.02);
  if (x < 0 || y < 0 || x >= lc.width || y >= lc.height) return -1;
  const k = (y * lc.width + x) * 4;
  if (lc.rgba[k + 3] === 0) return -1;
  const key = (lc.rgba[k] << 16) | (lc.rgba[k + 1] << 8) | lc.rgba[k + 2];
  let g = colourCache.get(key);
  if (g === undefined) {
    let bd = Infinity, cls = 0;
    for (const e of cmap) { const d = (e.rgb[0] - lc.rgba[k]) ** 2 + (e.rgb[1] - lc.rgba[k + 1]) ** 2 + (e.rgb[2] - lc.rgba[k + 2]) ** 2; if (d < bd) { bd = d; cls = e.cls; } }
    g = bd > 300 ? -1 : GROUPS.indexOf(IGBP[cls]);
    colourCache.set(key, g);
  }
  return g;
}

// greenness: July NDVI, read back from the rendered image through its colour key
const ndviKey = new Map([...readFileSync(path.join(RAW, 'ndvi/ndvi_colormap.xml'), 'utf8').matchAll(/<ColorMapEntry rgb="(\d+),(\d+),(\d+)" transparent="false"[^>]*value="\[([-\d.]+),([-\d.]+)\)"/g)]
  .map(m => [(+m[1] << 16) | (+m[2] << 8) | +m[3], (+m[4] + +m[5]) / 2]));
const nd = decodePNG(readFileSync(path.join(RAW, 'ndvi/ndvi_2023_07.png')));
function ndviAt(lon, lat) {
  const x = Math.floor((lon - 44) / 0.04), y = Math.floor((58 - lat) / 0.04);
  if (x < 0 || y < 0 || x >= nd.width || y >= nd.height) return null;
  const k = (y * nd.width + x) * 4;
  if (nd.rgba[k + 3] === 0) return null;
  const v = ndviKey.get((nd.rgba[k] << 16) | (nd.rgba[k + 1] << 8) | nd.rgba[k + 2]);
  return v === undefined ? null : v;
}

// ---------- named water and neighbouring countries ----------
const inFrameLL = (lon, lat) => lon > 40 && lon < 94 && lat > 36 && lat < 60;
const ringsOf = g => g.type === 'Polygon' ? [g.coordinates[0]] : g.type === 'MultiPolygon' ? g.coordinates.map(p => p[0]) : [];
const lakes = readJSON('naturalearth/ne_10m_lakes.geojson').features
  .filter(f => f.properties.name && ringsOf(f.geometry).some(r => inFrameLL(r[0][0], r[0][1])))
  .map(f => ({ name: f.properties.name_en || f.properties.name, poly: makePoly(ringsOf(f.geometry).map(r => r.map(p => project(p[0], p[1])))) }));
const countries = readJSON('naturalearth/ne_110m_admin_0_countries.geojson').features
  .filter(f => f.properties.ADM0_A3 !== 'KAZ' && ringsOf(f.geometry).some(r => r.some(p => inFrameLL(p[0], p[1]))))
  .map(f => ({ name: f.properties.NAME || f.properties.NAME_EN, poly: makePoly(ringsOf(f.geometry).filter(r => r.some(p => inFrameLL(p[0], p[1]))).map(r => r.filter(p => p[1] > 10 && p[1] < 80 && p[0] > 0 && p[0] < 140).map(p => project(p[0], p[1])))) }));

// ---------- per-hex sampling ----------
const SAMPLES = [[0, 0]];
for (let k = 0; k < 6; k++) SAMPLES.push([0.45 * Math.cos(k * Math.PI / 3), 0.45 * Math.sin(k * Math.PI / 3)]);
for (let k = 0; k < 12; k++) SAMPLES.push([0.8 * Math.cos((k + 0.5) * Math.PI / 6), 0.8 * Math.sin((k + 0.5) * Math.PI / 6)]);

const owner = new Array(n), elev = new Array(n), emax = new Array(n), range = new Array(n), cover = new Array(n), water = new Array(n).fill(0), waterName = new Array(n).fill(-1);
const green = new Array(n).fill(0);
const pct = Object.fromEntries(GROUPS.map(g => [g, new Array(n).fill(0)]));
const foreign = [], waters = [];
for (let i = 0; i < n; i++) {
  const [cx, cy] = centerOf(i);
  const [kx, ky] = worldToKm(cx, cy);
  const reg = regionAt(kx, ky);
  let sum = 0, cnt = 0, mx = -1e9, mn = 1e9, gs = 0, gc = 0;
  const tally = new Array(GROUPS.length).fill(0); let seen = 0;
  for (const [sx, sy] of SAMPLES) {
    const [lon, lat] = toLonLat(...worldToKm(cx + sx * R, cy + sy * R));
    const e = elevAt(lon, lat);
    if (e !== null) { sum += e; cnt++; mx = Math.max(mx, e); mn = Math.min(mn, e); }
    const v = ndviAt(lon, lat);
    if (v !== null) { gs += v; gc++; }
    const g = coverAt(lon, lat);
    if (g >= 0) { tally[g]++; seen++; }
  }
  green[i] = gc ? Math.round(100 * gs / gc) : -1;
  elev[i] = cnt ? Math.round(sum / cnt) : 0;
  emax[i] = cnt ? Math.round(mx) : 0;
  range[i] = cnt ? Math.round(mx - mn) : 0;
  // MODIS labels bright salt pans as snow and ice; below 1,500 m that is bare ground.
  if (emax[i] < 1500) { tally[GROUPS.indexOf('barren')] += tally[GROUPS.indexOf('snow')]; tally[GROUPS.indexOf('snow')] = 0; }
  GROUPS.forEach((g, k) => { pct[g][i] = seen ? Math.round(100 * tally[k] / seen) : 0; });
  const wi = GROUPS.indexOf('water');
  const isWater = seen > 0 && tally[wi] / seen > 0.4;
  let best = GROUPS.indexOf('grass'), bv = -1;
  tally.forEach((v, k) => { if (k !== wi && v > bv) { bv = v; best = k; } });
  cover[i] = best;
  if (isWater) {
    water[i] = 1;
    const lake = lakes.find(l => inPoly(l.poly, cx, cy));
    const [lon, lat] = toLonLat(kx, ky);
    const name = lake ? lake.name : lon < 55.5 && lat < 47.5 ? 'Caspian Sea' : null;
    if (name) { let k = waters.indexOf(name); if (k < 0) k = waters.push(name) - 1; waterName[i] = k; }
  }
  if (reg >= 0) owner[i] = reg;
  else {
    const c = countries.find(c => inPoly(c.poly, cx, cy));
    if (c) { let k = foreign.indexOf(c.name); if (k < 0) k = foreign.push(c.name) - 1; owner[i] = -(k + 2); }
    else owner[i] = -1;
  }
}
// Each region owns at least the hex under its administrative centre (the three cities are about one hex each).
for (const [ri, r] of regions.entries()) {
  if (owner.includes(ri) || !r.centre) continue;
  owner[cellAt(...project(...r.centre))] = ri;
}
// water depth: steps from the nearest land hex (1 coast, 2 shallow, 3 deep)
{
  let frontier = [];
  for (let i = 0; i < n; i++) if (water[i] && neighbours(i).some(j => !water[j])) frontier.push(i);
  const dist = new Array(n).fill(0); frontier.forEach(i => dist[i] = 1);
  while (frontier.length) {
    const next = [];
    for (const i of frontier) for (const j of neighbours(i)) if (water[j] && !dist[j]) { dist[j] = dist[i] + 1; next.push(j); }
    frontier = next;
  }
  for (let i = 0; i < n; i++) if (water[i]) water[i] = Math.min(3, dist[i] || 3);
}
// relief class from the elevation spread inside each hex
const relief = range.map((rg, i) => water[i] ? 0 : rg > 1100 || (emax[i] > 3000 && rg > 500) ? 3 : rg > 450 ? 2 : rg > 140 ? 1 : 0);

// ---------- region summaries ----------
const HEX_AREA = Math.sqrt(3) / 2 * HEX_KM * HEX_KM;
// Abai, Zhetisu and Ulytau were carved out of East Kazakhstan, Almaty and Karaganda regions in June 2022,
// so an earlier figure for one of those three parents describes different borders and is dropped.
const SPLIT_2022 = new Set(['KZ-63', 'KZ-19', 'KZ-35']);
const wdOk = (wd, r) => !!(wd && wd.date && !(SPLIT_2022.has(r.id) && +wd.date.value.slice(0, 4) < 2023));
let wdRegions = [];
try { wdRegions = readJSON('wikidata/regions.json').results.bindings; } catch {}
for (const [ri, r] of regions.entries()) {
  const cells = []; for (let i = 0; i < n; i++) if (owner[i] === ri) cells.push(i);
  const land = cells.filter(i => !water[i]);
  let sx = 0, sy = 0; for (const i of cells) { const [x, y] = centerOf(i); sx += x; sy += y; }
  let lx = sx / cells.length, ly = sy / cells.length;
  // label goes on the owned hex nearest the centroid
  let bd = Infinity; for (const i of cells) { const [x, y] = centerOf(i); const d = (x - sx / cells.length) ** 2 + (y - sy / cells.length) ** 2; if (d < bd) { bd = d; lx = x; ly = y; } }
  const xs = cells.map(i => centerOf(i)[0]), ys = cells.map(i => centerOf(i)[1]);
  const hi = cells.reduce((a, b) => emax[a] >= emax[b] ? a : b);
  const mix = {}; for (const g of GROUPS) mix[g] = +(cells.reduce((s, i) => s + pct[g][i], 0) / cells.length).toFixed(1);
  const wd = wdRegions.filter(b => b.iso.value === r.id).sort((a, b) => (b.date?.value || '').localeCompare(a.date?.value || ''))[0];
  Object.assign(r, {
    hexes: cells.length, label: [+lx.toFixed(1), +ly.toFixed(1)], span: [+(Math.max(...xs) - Math.min(...xs) + W).toFixed(0), +(Math.max(...ys) - Math.min(...ys) + 2 * R).toFixed(0)],
    elev_mean: land.length ? Math.round(land.reduce((s, i) => s + elev[i], 0) / land.length) : null,
    elev_max: emax[hi], elev_min: Math.min(...cells.map(i => elev[i])), cover: mix,
    population: wdOk(wd, r) ? Math.round(+wd.pop.value) : null, population_year: wdOk(wd, r) ? +wd.date.value.slice(0, 4) : null,
  });
}

// ---------- cities ----------
const CITY_TYPES = /^(city|big city|city of regional significance|city of district importance|city of republican significance|national capital|largest city|city or town|human settlement|posyolok|village of Kazakhstan|border city|industrial city|satellite city|centre of oblast|administrative centre|federal city of Russia)$/;
const NOT_CITY = /district|region of|country|oblast of|raion|state|apostolic|akimat|former settlement|urban area/;
const items = new Map();
for (const b of readJSON('wikidata/places.json').results.bindings) {
  const id = b.c.value.split('/').pop();
  const it = items.get(id) || { id, name: b.cLabel.value, name_kk: b.kk?.value || null, name_ru: b.ru?.value || null, types: new Set(), pops: [], capOf: new Set() };
  it.types.add(b.typeLabel.value);
  it.pops.push({ pop: Math.round(+b.pop.value), year: b.date ? +b.date.value.slice(0, 4) : null });
  if (b.capOfLabel) it.capOf.add(b.capOfLabel.value);
  const m = b.coord.value.match(/Point\(([-\d.]+) ([-\d.]+)\)/);
  if (m) it.lonlat = [+m[1], +m[2]];
  items.set(id, it);
}
let cities = [];
for (const it of items.values()) {
  const types = [...it.types];
  if (!it.lonlat || !types.some(t => CITY_TYPES.test(t)) || types.every(t => NOT_CITY.test(t)) || /^Q\d+$/.test(it.name)) continue;
  if (types.some(t => /^(district of|region of|country$)/.test(t))) continue;
  const [x, y] = project(...it.lonlat);
  if (x < 0 || y < 0 || x > width || y > height) continue;
  let cell = cellAt(x, y);
  const reg = regionAt(...toKm(...it.lonlat));
  if (reg < 0) continue;
  const best = it.pops.sort((a, b) => (b.year || 0) - (a.year || 0))[0];
  const e = elevAt(...it.lonlat);
  cities.push({
    id: it.id, name: it.name, name_kk: it.name_kk, name_ru: it.name_ru, lon: +it.lonlat[0].toFixed(4), lat: +it.lonlat[1].toFixed(4),
    x: +x.toFixed(1), y: +y.toFixed(1), cell, region: regions[reg].id, population: best.pop, population_year: best.year,
    elevation: e === null ? null : Math.round(e), national_capital: types.includes('national capital'), capital_of: null,
    republican: types.includes('city of republican significance'),
  });
}
// Cities the Wikidata query missed because their recorded population there is out of date; the official table fills in the figure.
for (const ex of JSON.parse(readFileSync(path.join(ROOT, 'pipeline', 'extra_cities.json'), 'utf8'))) {
  const [x, y] = project(ex.lon, ex.lat), reg = regionAt(...toKm(ex.lon, ex.lat)), e = elevAt(ex.lon, ex.lat);
  if (reg < 0 || cities.some(c => c.name_kk === ex.name_kk && c.region === regions[reg].id)) continue;
  cities.push({ id: ex.id, name: ex.name, name_kk: ex.name_kk, name_ru: ex.name_ru, lon: ex.lon, lat: ex.lat, x: +x.toFixed(1), y: +y.toFixed(1), cell: cellAt(x, y), region: regions[reg].id,
    population: 0, population_year: null, elevation: e === null ? null : Math.round(e), national_capital: false, capital_of: null, republican: false });
}
cities.sort((a, b) => b.population - a.population);
// regional capitals: the listed city nearest each region's OSM administrative centre
for (const r of regions) {
  if (!r.centre) continue;
  const [cx, cy] = project(...r.centre);
  let best = null, bd = (20 * S) ** 2;
  for (const c of cities) { const d = (c.x - cx) ** 2 + (c.y - cy) ** 2; if (d < bd) { bd = d; best = c; } }
  if (best) { best.capital_of = r.id; r.capital = best.name; r.capital_id = best.id; }
  else r.capital = null;
}
for (const r of regions) r.cities = cities.filter(c => c.region === r.id).length;

// ---------- rivers ----------
const rivers = [], EDGE = 3.5 * W;
for (const f of readJSON('naturalearth/ne_10m_rivers_lake_centerlines.geojson').features) {
  if (!f.geometry) continue;
  const lines = f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates;
  for (const line of lines) {
    let run = [];
    const flush = () => { if (run.length > 1) rivers.push({ name: (f.properties.name_en || f.properties.name || '').replace(/\s+/g, ' ').trim() || null, rank: f.properties.scalerank, lake: /Lake/.test(f.properties.featurecla), pts: simplify(run, 1.5).map(p => [+p[0].toFixed(1), +p[1].toFixed(1)]) }); run = []; };
    for (const [lon, lat] of line) {
      if (!inFrameLL(lon, lat)) { flush(); continue; }
      const p = project(lon, lat);
      if (p[0] < EDGE || p[1] < EDGE || p[0] > width - EDGE || p[1] > height - EDGE) { flush(); continue; } // stop where the frame fades out
      run.push(p);
    }
    flush();
  }
}

// ---------- nation ----------
const wb = id => { const d = readJSON(`worldbank/${id}.json`)[1][0]; return { value: d.value, year: +d.date }; };
const labour = wb('SL.TLF.TOTL.IN'), unemp = wb('SL.UEM.TOTL.ZS');
const employed = labour.value * (1 - unemp.value / 100);
const share = id => { const v = wb(id); return { value: Math.round(employed * v.value / 100), share: +v.value.toFixed(1), year: v.year }; };
const nation = {
  name: 'Kazakhstan', name_kk: 'Қазақстан', capital: cities.find(c => c.national_capital)?.name || 'Astana',
  population: wb('SP.POP.TOTL'), gdp_usd: wb('NY.GDP.MKTP.CD'), gdp_per_capita_usd: wb('NY.GDP.PCAP.CD'), unemployment_pct: unemp,
  labour_force: labour, employed: { value: Math.round(employed), year: labour.year, note: 'Labour force × (1 − unemployment rate); an estimate.' },
  workers: { agriculture: share('SL.AGR.EMPL.ZS'), industry: share('SL.IND.EMPL.ZS'), services: share('SL.SRV.EMPL.ZS'), note: 'Employed × sector share of employment (ILO modelled estimates via the World Bank).' },
  life_expectancy: wb('SP.DYN.LE00.IN'), urban_pct: wb('SP.URB.TOTL.IN.ZS'), area_km2: wb('AG.SRF.TOTL.K2'),
  regions: regions.length, highest_m: Math.max(...regions.map(r => r.elev_max)), lowest_m: Math.min(...regions.map(r => r.elev_min)),
};

// ---------- official statistics ----------
{
  const rep = applyOfficialStats(RAW, regions, cities, nation);
  console.log('official stats: cities matched', rep.matched, 'of', cities.length, '| city administrations over 20,000 with no city on the map:', rep.unmatched.join('; ') || 'none');
  for (const c of cities.filter(c => !c.population)) console.warn('dropped, no official figure:', c.name);
  cities = cities.filter(c => c.population > 0);
  console.log('check: regional population sum', rep.populationSum, 'vs national', nation.population.value, '| regional jobs sum', rep.jobsSum, 'vs national', nation.employed.value, '| regional GRP share of national', rep.grpShare);
}

// ---------- resources ----------
// Order is also display priority: when a hex holds several kinds, the first listed gets the token.
const RES_TYPES = [
  { id: 'oil_gas', name: 'Oil and gas field', group: 'energy', glyph: 'drop', color: '#2b2b33' },
  { id: 'uranium', name: 'Uranium', group: 'energy', glyph: 'U', color: '#b7d433' },
  { id: 'coal', name: 'Coal', group: 'energy', glyph: 'coal', color: '#5a5a5f' },
  { id: 'chromium', name: 'Chromium', group: 'metal', glyph: 'Cr', color: '#9fb6c9' },
  { id: 'copper', name: 'Copper', group: 'metal', glyph: 'Cu', color: '#d98548' },
  { id: 'gold', name: 'Gold', group: 'metal', glyph: 'Au', color: '#f0c63c' },
  { id: 'iron', name: 'Iron', group: 'metal', glyph: 'Fe', color: '#b0624a' },
  { id: 'lead_zinc', name: 'Lead and zinc', group: 'metal', glyph: 'Zn', color: '#8fa0b3' },
  { id: 'bauxite', name: 'Bauxite (aluminium)', group: 'metal', glyph: 'Al', color: '#d8a08a' },
  { id: 'manganese', name: 'Manganese', group: 'metal', glyph: 'Mn', color: '#a58bb8' },
  { id: 'nickel', name: 'Nickel and cobalt', group: 'metal', glyph: 'Ni', color: '#8fbf9a' },
  { id: 'titanium', name: 'Titanium', group: 'metal', glyph: 'Ti', color: '#c3c9d1' },
  { id: 'tungsten', name: 'Tungsten and molybdenum', group: 'metal', glyph: 'W', color: '#9aa7d6' },
  { id: 'phosphate', name: 'Phosphate', group: 'mineral', glyph: 'P', color: '#e2d6a0' },
  { id: 'salts', name: 'Potash and borates', group: 'mineral', glyph: 'K', color: '#f1e9e0' },
  { id: 'other', name: 'Other minerals', group: 'mineral', glyph: '◆', color: '#c9b79a' },
  { id: 'power_coal', name: 'Coal power plant', group: 'power', glyph: 'bolt', color: '#77777d' },
  { id: 'power_gas', name: 'Gas power plant', group: 'power', glyph: 'bolt', color: '#e39a52' },
  { id: 'power_hydro', name: 'Hydro power plant', group: 'power', glyph: 'bolt', color: '#58a6dc' },
  { id: 'power_solar', name: 'Solar farm', group: 'power', glyph: 'bolt', color: '#f2d24a' },
  { id: 'power_wind', name: 'Wind farm', group: 'power', glyph: 'bolt', color: '#7fd0c2' },
  { id: 'power_oil', name: 'Oil power plant', group: 'power', glyph: 'bolt', color: '#8a6f5a' },
  { id: 'plant', name: 'Processing plant', group: 'industry', glyph: 'factory', color: '#c98f6a' },
];
const MRDS_CODE = { CU: 'copper', AU: 'gold', FE: 'iron', AL: 'bauxite', MN: 'manganese', CR: 'chromium', PB: 'lead_zinc', ZN: 'lead_zinc', P: 'phosphate', W: 'tungsten', MO: 'tungsten', TI: 'titanium', NI: 'nickel', CO: 'nickel', B: 'salts', K: 'salts', U: 'uranium' };
const WD_PRODUCT = [[/uranium/, 'uranium'], [/coal/, 'coal'], [/copper/, 'copper'], [/gold/, 'gold'], [/zinc|lead/, 'lead_zinc'], [/nickel|cobalt/, 'nickel'], [/tungsten|molybdenum/, 'tungsten'], [/iron/, 'iron']];
const resources = [];
function addResource(type, name, lon, lat, extra) {
  const [x, y] = project(lon, lat);
  if (x < 0 || y < 0 || x > width || y > height) return;
  const cell = cellAt(x, y);
  if (cell < 0 || owner[cell] < 0) return;
  const clean = name.replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
  if (resources.some(r => r.type === type && r.cell === cell && r.name.toLowerCase() === clean.toLowerCase())) return;
  resources.push({ type, name: clean, x: +x.toFixed(1), y: +y.toFixed(1), cell, region: regions[owner[cell]].id, ...extra });
}
// USGS MRDS: producers, past producers and processing plants recorded for Kazakhstan
for (const m of readFileSync(path.join(RAW, 'mrds/mrds_bbox.xml'), 'utf8').matchAll(/<ms:mrds[\s\S]*?<\/ms:mrds>/g)) {
  const g = k => (m[0].match(new RegExp('<ms:' + k + '>([^<]*)<')) || [])[1] || '';
  const dev = g('dev_stat');
  if (g('fips_code') !== 'fKZ' || !/^(Producer|Past Producer|Plant)$/.test(dev)) continue;
  const [lon, lat] = (m[0].match(/<gml:Point[^>]*>\s*<gml:coordinates>([^<]+)</) || [])[1].split(',').map(Number);
  const codes = g('code_list').trim().split(/\s+/).map(c => c.split('_')[0]);
  const type = dev === 'Plant' ? 'plant' : MRDS_CODE[codes[0]] || 'other';
  addResource(type, g('site_name').replace(/^\(Facility\)\s*/, ''), lon, lat, { status: dev === 'Past Producer' ? 'past producer' : dev.toLowerCase(), commodities: [...new Set(codes)].slice(0, 5).join(', '), source: 'mrds' });
}
// Wikidata: oil and gas fields, plus mines that name what they produce
{
  const seen = new Map();
  for (const b of readJSON('wikidata/resources.json').results.bindings) {
    const id = b.i.value.split('/').pop(), name = b.iLabel.value;
    if (/^Q\d+$/.test(name)) continue;
    const field = /field/.test(b.typeLabel.value), prod = (b.prodLabel?.value || '').toLowerCase();
    const type = field ? 'oil_gas' : (WD_PRODUCT.find(p => p[0].test(prod)) || [])[1];
    if (!type || /smelter/i.test(name) || seen.has(id + type)) continue;
    seen.set(id + type, 1);
    const c = b.coord.value.match(/Point\(([-\d.]+) ([-\d.]+)\)/);
    if (c) addResource(type, name, +c[1], +c[2], { status: field ? 'field' : 'mine', source: 'wikidata' });
  }
}
// OpenStreetMap: coal pits and mines, and uranium mines. Only workings whose name is in this table are used,
// which leaves out stockpiles, spoil heaps and unnamed quarries.
{
  const OSM_NAMES = { '«Қаражыра» көмір кеніші': ['coal', 'Karazhyra open pit'], 'Костенко атындағы шахта': ['coal', 'Kostenko mine'], 'Угольный разрез Шебарколь': ['coal', 'Shubarkol open pit'],
    'Кушокинское': ['coal', 'Kushoky open pit'], 'шахта Тентекская': ['coal', 'Tentekskaya mine'], '«Екібастұз» бөлімі': ['coal', 'Ekibastuz open pits'], 'Угольный разрез Жаланашколь': ['coal', 'Zhalanashkol open pit'],
    'Tortkuduk uranium mine': ['uranium', 'Tortkuduk mine'], 'Mynkuduk Central Uranium Mine': ['uranium', 'Mynkuduk Central mine'], 'Mynkuduk East Uranium Mine': ['uranium', 'Mynkuduk East mine'],
    'Mynkuduk West Uranium Mine': ['uranium', 'Mynkuduk West mine'], 'Байкен-U': ['uranium', 'Baiken-U mine'], 'Инкай': ['uranium', 'Inkai mine'], 'Южный Инкай': ['uranium', 'South Inkai mine'] };
  for (const e of readJSON('osm_coal/coal.json').elements) {
    const hit = OSM_NAMES[e.tags.name], p = e.center || e;
    if (!hit || !p.lat) continue;
    const [x, y] = project(p.lon, p.lat), cell = cellAt(x, y);
    if (resources.some(r => r.type === hit[0] && r.cell === cell && r.name.toLowerCase().split(' ')[0] === hit[1].toLowerCase().split(' ')[0])) continue; // already there under a Wikidata name
    addResource(hit[0], hit[1], p.lon, p.lat, { status: 'mine', source: 'osm' });
  }
}
// WRI Global Power Plant Database
{
  const FUEL = { Coal: 'power_coal', Gas: 'power_gas', Hydro: 'power_hydro', Solar: 'power_solar', Wind: 'power_wind', Oil: 'power_oil' };
  for (const line of readFileSync(path.join(RAW, 'wri/global_power_plant_database.csv'), 'utf8').split('\n')) {
    if (!line.startsWith('KAZ,')) continue;
    const f = []; let cur = '', q = false;
    for (const ch of line) { if (ch === '"') q = !q; else if (ch === ',' && !q) { f.push(cur); cur = ''; } else cur += ch; }
    f.push(cur);
    if (FUEL[f[7]]) addResource(FUEL[f[7]], f[2], +f[6], +f[5], { mw: Math.round(+f[4]), status: 'power plant', source: 'wri' });
  }
}
const resOrder = Object.fromEntries(RES_TYPES.map((t, k) => [t.id, k]));
resources.sort((a, b) => resOrder[a.type] - resOrder[b.type] || (b.mw || 0) - (a.mw || 0) || a.name.localeCompare(b.name));
for (const r of regions) {
  const tally = {}; for (const it of resources) if (it.region === r.id) tally[it.type] = (tally[it.type] || 0) + 1;
  r.resources = tally;
}

// ---------- landmarks (hand-picked, see pipeline/landmarks.json) ----------
const landmarks = JSON.parse(readFileSync(path.join(ROOT, 'pipeline', 'landmarks.json'), 'utf8'));
for (const c of cities) c.landmarks = landmarks[c.id] ? landmarks[c.id].marks : [];
for (const id of Object.keys(landmarks)) if (!cities.some(c => c.id === id)) console.warn('landmark for unknown city', id, landmarks[id].city);

// ---------- places, farming, transport ----------
const G = { ROOT, RAW, n, width, height, EDGE, owner, water, relief, pct, regions, project, cellAt, neighbours, simplify, inFrameLL };
Object.assign(G, { assembleRings, toKm, kmToWorld, worldToKm, makePoly, inPoly, sphericalArea, centerOf });
const dist = buildDistricts(G, TALDAU_REGION);
console.log('districts: OSM', dist.report.osm, '| matched to official figures', dist.report.matched, '| on the map', dist.districts.length, '| hexes covered', dist.hexDistrict.filter(k => k >= 0).length, 'of', owner.filter(o => o >= 0).length,
  '\n   OSM districts without a figure:', dist.report.unmatched.join('; ') || 'none', '\n   official rows without a border:', dist.report.leftovers.join('; ') || 'none');
const sites = buildSites(G);
const transport = buildTransport(G);
const farming = buildFarming(G, TALDAU_REGION, [...cities.map(c => c.cell), ...resources.map(r => r.cell), ...sites.map(s => s.cell), ...transport.airports.map(a => a.cell)]);
for (const r of regions) r.livestock = farming.regions[r.id] || {};
console.log('sites', sites.length, 'confirmed by geocoder', sites.filter(s => s.confirmed).length, '| farming icons', farming.items.length, JSON.stringify(farming.items.reduce((m, i) => (m[i.kind] = (m[i.kind] || 0) + 1, m), {})), '| roads', transport.roads.length, 'rail', transport.rail.length, 'airports', transport.airports.map(a => a.iata || a.name).join(','));

// ---------- sources ----------
const files = dir => readdirSync(path.join(RAW, dir)).length, bytes = dir => readdirSync(path.join(RAW, dir)).reduce((s, f) => s + statSync(path.join(RAW, dir, f)).size, 0);
const retrieved = dir => statSync(path.join(RAW, dir)).mtime.toISOString().slice(0, 10);
const sources = [
  { id: 'osm', title: 'OpenStreetMap administrative boundaries', publisher: 'OpenStreetMap contributors', homepage: 'https://www.openstreetmap.org/copyright', license: 'ODbL 1.0', used_for: ['Region borders', 'Region names', 'Regional capitals', 'District borders', 'Coal and uranium mines'], note: 'Relations with admin_level 4 and a KZ ISO 3166-2 code, fetched through the Overpass API. Includes the three regions created in 2022.' },
  { id: 'terrarium', title: 'Terrain Tiles (Terrarium), zoom 6', publisher: 'Mapzen, hosted on AWS Open Data', homepage: 'https://registry.opendata.aws/terrain-tiles/', license: 'Mixed open licences; see the attribution list', used_for: ['Elevation', 'Relief', 'Hill shading'], note: 'About 1.6 km per pixel at this latitude; 19 samples per hex.' },
  { id: 'gibs', title: 'MODIS Land Cover Type (IGBP), 2022', publisher: 'NASA GIBS / LP DAAC (MCD12Q1)', homepage: 'https://www.earthdata.nasa.gov/engage/open-data-services-software/earthdata-developer-portal/gibs-api', license: 'Open (NASA data policy)', used_for: ['Land cover', 'Water'], note: 'Read from a 0.02° rendered image; the 17 IGBP classes are grouped into 9 kinds of cover. A hex is water when most of its samples are.' },
  { id: 'ndvi', title: 'MODIS vegetation index (NDVI), July 2023', publisher: 'NASA GIBS / LP DAAC (MOD13)', homepage: 'https://www.earthdata.nasa.gov/engage/open-data-services-software/earthdata-developer-portal/gibs-api', license: 'Open (NASA data policy)', used_for: ['Greenness of the terrain colours'], note: 'One summer month, read from a 0.04° rendered image. It shades steppe from green to dry straw; it is not shown as a number.' },
  { id: 'naturalearth', title: 'Natural Earth 1:10m lakes and rivers, 1:110m countries', publisher: 'Natural Earth', homepage: 'https://www.naturalearthdata.com/', license: 'Public domain', used_for: ['Rivers', 'Lake names', 'Neighbouring countries', 'Roads', 'Railways'], note: 'Roads and railways are generalised for small-scale maps and some are years old, so newer links may be missing.' },
  { id: 'wikidata', title: 'Wikidata', publisher: 'Wikimedia Foundation', homepage: 'https://www.wikidata.org/', license: 'CC0', used_for: ['City locations', 'Populations of towns that are not city administrations', 'Oil and gas fields', 'Uranium and coal mines'], note: 'Fields and mines are only those Wikidata lists with coordinates, so coverage is partial. Coal pits and more uranium mines come from OpenStreetMap, which has the main ones but not every working. Best-ranked population statement for each place; towns without their own city administration keep a Wikidata population, and its year is shown beside the figure.' },
  { id: 'mrds', title: 'Mineral Resources Data System (MRDS)', publisher: 'U.S. Geological Survey', homepage: 'https://mrdata.usgs.gov/mrds/', license: 'Public domain (U.S. Government work)', used_for: ['Metal and mineral sites', 'Processing plants'], note: 'Records marked producer, past producer or plant. MRDS is no longer updated: names and status are as recorded, often from the Soviet period, and some sites may have closed or been renamed. It has no oil, gas or coal.' },
  { id: 'wri', title: 'Global Power Plant Database v1.3', publisher: 'World Resources Institute', homepage: 'https://datasets.wri.org/dataset/globalpowerplantdatabase', license: 'CC BY 4.0', used_for: ['Power plants'], note: 'Last updated in 2021, so recent solar and wind farms are missing.' },
  { id: 'taldau', title: 'Official statistics (Taldau information system)', publisher: 'Bureau of National Statistics of the Republic of Kazakhstan', homepage: 'https://taldau.stat.gov.kz/en', license: 'Free to use with reference to the source', used_for: ['Region and national population', 'City populations', 'Jobs by industry and the yields', 'Gross regional product', 'Wages', 'Unemployment', 'Livestock by region', 'District populations', 'Education of people in work'], note: 'Annual figures for 2025. Population is at the end of the year. A city figure is its city administration, which can include nearby settlements. Wages cover enterprises excluding small ones. Jobs by industry come from the labour force survey.' },
  { id: 'curated', title: 'Places chosen by hand', publisher: 'This project', homepage: 'https://nominatim.openstreetmap.org/', license: 'Own work; positions checked against OpenStreetMap (ODbL)', used_for: ['Natural wonders', 'Wildlife', 'Historic sites', 'Border crossings and ports', 'City landmarks'], note: 'A hand-picked list, not a complete register. Positions were checked against the OpenStreetMap geocoder where it knows the place; the rest are from general knowledge and accurate to roughly one hex. Wildlife icons mark a reserve or range, not where animals are at any moment.' },
  { id: 'ourairports', title: 'OurAirports', publisher: 'OurAirports contributors', homepage: 'https://ourairports.com/data/', license: 'Public domain', used_for: ['Airports'], note: 'Large and medium airports marked as having scheduled service.' },
  { id: 'worldbank', title: 'World Development Indicators', publisher: 'World Bank', homepage: 'https://data.worldbank.org/country/kazakhstan', license: 'CC BY 4.0', used_for: ['Exchange rate', 'Life expectancy and urban share'], note: 'The yearly average exchange rate converts tenge figures to US dollars.' },
].map(s => { const dir = s.id === 'curated' ? 'nominatim' : s.id; return { ...s, files: files(dir), bytes: bytes(dir), retrieved: retrieved(dir) }; });

// ---------- write ----------
writeJSON('world.json', {
  version: 1, grid: { radius: R, cols, rows, hex_km: HEX_KM, hex_area_km2: +HEX_AREA.toFixed(1) }, width, height, units_per_km: +S.toFixed(5),
  projection: { type: 'Lambert conformal conic', lon0: 67.5, lat0: 48, parallels: [44, 52], x0_km: +X0.toFixed(2), y1_km: +Y1.toFixed(2) },
  covers: GROUPS, foreign, waters, owner, district: dist.hexDistrict, green, elev, elev_max: emax, relief, cover, water, water_name: waterName, pct,
});
writeJSON('regions.json', regions.map(({ poly, centre, osm, ...r }) => r));
writeJSON('cities.json', cities);
writeJSON('rivers.json', rivers);
writeJSON('districts.json', dist.districts);
writeJSON('sites.json', sites);
writeJSON('farming.json', farming);
writeJSON('transport.json', transport);
writeJSON('resources.json', { types: RES_TYPES, items: resources });
console.log('resources', resources.length, JSON.stringify(resources.reduce((m, r) => (m[r.type] = (m[r.type] || 0) + 1, m), {})));
writeJSON('nation.json', nation);
writeJSON('sources.json', sources);

const count = a => a.reduce((m, v) => (m[v] = (m[v] || 0) + 1, m), {});
console.log('owned hexes', owner.filter(o => o >= 0).length, '| water', water.filter(Boolean).length, '| relief', count(relief), '| cover', count(cover.map(c => GROUPS[c])));
console.log('regions', regions.map(r => `${r.id} ${r.name} ${r.hexes}hx ${r.area_km2}km² cap=${r.capital} pop=${r.population}(${r.population_year})`).join('\n        '));
console.log('cities', cities.length, cities.slice(0, 25).map(c => `${c.name} ${c.population}(${c.population_year})`).join(', '));
console.log('rivers', rivers.length, '| foreign', foreign.join(', '), '| waters', waters.join(', '));
console.log('nation', JSON.stringify(nation).slice(0, 600));

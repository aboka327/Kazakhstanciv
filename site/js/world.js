// Loads the data files and derives everything the renderer needs per hex.
import { makeGrid, CORN } from './hex.js';
import { resourceArt } from './sprites.js';

export const BG = [13, 21, 36];
export const COVER = {
  forest: { name: 'Forest', rgb: [78, 122, 62] },
  shrub: { name: 'Shrubland', rgb: [158, 156, 96] },
  grass: { name: 'Steppe', rgb: [178, 184, 108] },
  crop: { name: 'Cropland', rgb: [206, 190, 96] },
  wetland: { name: 'Wetland', rgb: [104, 150, 122] },
  urban: { name: 'Built-up', rgb: [166, 158, 150] },
  snow: { name: 'Snow and ice', rgb: [236, 241, 245] },
  barren: { name: 'Desert', rgb: [219, 194, 144] },
  water: { name: 'Water', rgb: [62, 134, 180] },
};
// Region-level statistics shown as map lenses.
export const STAT_LENSES = [
  { id: 'density', name: 'Population density', unit: 'people per km²', log: true, district: true, clamp: [0.3, 600], ramp: [[240, 233, 246], [74, 36, 128]], value: r => r.density ?? r.population / r.area_km2, format: v => v >= 100 ? Math.round(v).toLocaleString('en-US') : v.toFixed(1) },
  { id: 'grp', name: 'Output per person', unit: 'US dollars a year', log: true, ramp: [[250, 240, 200], [150, 92, 20]], value: r => r.grp_per_capita_usd, format: v => '$' + Math.round(v).toLocaleString('en-US') },
  { id: 'wage', name: 'Average monthly wage', unit: 'tenge', ramp: [[226, 242, 222], [30, 110, 70]], value: r => r.wage_tenge, format: v => Math.round(v).toLocaleString('en-US') + ' ₸' },
  { id: 'edu', name: 'Workers with higher education', unit: '% of people in work', ramp: [[226, 236, 248], [28, 70, 140]], value: r => r.education.higher_pct, format: v => v.toFixed(1) + '%' },
  { id: 'unemp', name: 'Unemployment', unit: '% of the labour force', ramp: [[250, 226, 216], [168, 44, 36]], value: r => r.unemployment_pct, format: v => v.toFixed(1) + '%' },
];
export const SITE_CATS = { wonder: { name: 'Natural wonder', color: '#3fbdb6' }, wildlife: { name: 'Wildlife', color: '#86c85a' }, historic: { name: 'Historic site', color: '#c59bea' }, trade: { name: 'Trade gateway', color: '#f0a23a' } };
export const RELIEF = ['Plains', 'Hills', 'Mountains', 'High mountains'];
const WATER_RGB = [null, [86, 160, 198], [62, 134, 180], [44, 106, 156]];
export const ELEV_RAMP = [[-30, [108, 168, 140]], [0, [140, 188, 122]], [200, [198, 210, 134]], [500, [230, 210, 138]], [1000, [212, 166, 106]], [2000, [170, 118, 92]], [3000, [142, 108, 104]], [4500, [244, 244, 244]]];

const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const css = c => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
export function rand(seed) { // mulberry32
  let a = (seed * 2654435761) >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function ramp(stops, v) {
  if (v <= stops[0][0]) return stops[0][1];
  for (let k = 1; k < stops.length; k++) if (v <= stops[k][0]) return mix(stops[k - 1][1], stops[k][1], (v - stops[k - 1][0]) / (stops[k][0] - stops[k - 1][0]));
  return stops[stops.length - 1][1];
}

export async function loadWorld() {
  const names = ['world', 'regions', 'cities', 'rivers', 'nation', 'sources', 'resources', 'sites', 'farming', 'transport', 'districts'];
  const [world, regions, cities, rivers, nation, sources, resources, sites, farming, transport, districts] = await Promise.all(names.map(async f => {
    const res = await fetch(`data/${f}.json`);
    if (!res.ok) throw new Error(`data/${f}.json: HTTP ${res.status}`);
    return res.json();
  }));
  const grid = Object.assign(makeGrid(world.grid), { hex_km: world.grid.hex_km, hex_area_km2: world.grid.hex_area_km2 }), { n, nb, cx, cy, R } = grid;
  const { owner, elev, water, pct, covers } = world;
  const land = covers.filter(c => c !== 'water');

  // hill shading: light from the north-west
  const shade = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let k = 0; k < 6; k++) {
      const j = nb[i * 6 + k]; if (j < 0) continue;
      const a = (60 * k) * Math.PI / 180; // direction to neighbour k
      s += (elev[j] - elev[i]) * (Math.cos(a) * -0.707 + Math.sin(a) * -0.707);
    }
    shade[i] = 1 - 0.2 * Math.tanh(s / 1400);
  }
  // fog: neighbouring countries are dimmed and the frame edge fades out
  const fog = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const c = i % grid.cols, r = (i / grid.cols) | 0;
    const edge = Math.max(0, 1 - Math.min(c, r, grid.cols - 1 - c, grid.rows - 1 - r) / 5);
    const base = owner[i] >= 0 ? 0 : water[i] ? 0.3 : 0.44;
    fog[i] = 1 - (1 - base) * (1 - edge * edge);
  }
  // twenty region tints, spaced by the golden angle
  regions.forEach((r, k) => { r.index = k; r.hue = (205 + k * 137.508) % 360; r.short = r.name.replace(/ Region$/, ''); });
  const hsl = (h, s, l) => { const f = n2 => { const k = (n2 + h / 30) % 12, a = s * Math.min(l, 1 - l); return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))); }; return [f(0), f(8), f(4)]; };
  regions.forEach(r => { r.rgb = hsl(r.hue, 0.42, 0.6); });
  const regionById = Object.fromEntries(regions.map(r => [r.id, r]));
  cities.forEach((c, k) => { c.rank = k; });

  const natural = new Array(n), colours = { terrain: new Array(n), political: new Array(n), elevation: new Array(n), cover: new Array(n) };
  for (let i = 0; i < n; i++) {
    const jit = 1 + (rand(i)() - 0.5) * 0.05;
    if (water[i]) {
      const w = mix(WATER_RGB[water[i]].map(v => v * jit), BG, fog[i]);
      natural[i] = w;
      for (const k in colours) colours[k][i] = css(w);
      continue;
    }
    let c = [0, 0, 0], w = 0;
    for (const g of land) { const p = pct[g][i]; if (p) { c[0] += COVER[g].rgb[0] * p; c[1] += COVER[g].rgb[1] * p; c[2] += COVER[g].rgb[2] * p; w += p; } }
    c = w ? c.map(v => v / w) : COVER.grass.rgb.slice();
    // summer greenness (NDVI × 100) pulls the colour towards lush green or dry straw
    const gv = world.green ? world.green[i] : -1;
    if (gv >= 0) { const t = Math.max(-1, Math.min(1, (gv - 25) / 25)); c = t > 0 ? mix(c, [112, 152, 76], 0.5 * t) : mix(c, [220, 202, 156], -0.55 * t); }
    if (elev[i] > 1700) c = mix(c, [156, 146, 132], Math.min(1, (elev[i] - 1700) / 1500) * 0.6);
    if (elev[i] > 3300) c = mix(c, [240, 244, 248], Math.min(1, (elev[i] - 3300) / 900) * 0.8);
    const sh = shade[i] * jit;
    const f = fog[i], lit = v => Math.min(255, v * sh);
    natural[i] = mix(c.map(lit), BG, f);
    colours.terrain[i] = css(natural[i]);
    colours.elevation[i] = css(mix(ramp(ELEV_RAMP, elev[i]).map(lit), BG, f));
    colours.cover[i] = css(mix(COVER[covers[world.cover[i]]].rgb.map(v => v * jit), BG, f));
    colours.political[i] = owner[i] >= 0 ? css(mix(regions[owner[i]].rgb.map(lit), BG, f)) : colours.terrain[i];
  }

  // statistics lenses: every hex of a region takes the region's colour on a light-to-dark ramp
  for (const lens of STAT_LENSES) {
    const units = lens.district ? [...districts, ...regions] : regions;
    const vals = units.map(lens.value).filter(v => Number.isFinite(v));
    let lo = Math.min(...vals), hi = Math.max(...vals);
    if (lens.clamp) { lo = Math.max(lo, lens.clamp[0]); hi = Math.min(hi, lens.clamp[1]); } // keep a few extreme districts from flattening the rest
    lens.domain = [lo, hi]; lens.capped = !!lens.clamp;
    const pos = v => Math.max(0, Math.min(1, lens.log ? (Math.log(Math.max(v, lo)) - Math.log(lo)) / (Math.log(hi) - Math.log(lo)) : (v - lo) / (hi - lo)));
    colours[lens.id] = new Array(n);
    for (let i = 0; i < n; i++) {
      if (owner[i] < 0 || water[i]) { colours[lens.id][i] = colours.terrain[i]; continue; }
      const d = lens.district && world.district[i] >= 0 ? districts[world.district[i]] : null;
      const c = mix(lens.ramp[0], lens.ramp[1], pos(lens.value(d || regions[owner[i]])));
      colours[lens.id][i] = css(mix(c.map(v => Math.min(255, v * (0.55 + 0.45 * shade[i]))), BG, fog[i]));
    }
  }

  // edges, as flat [x1, y1, x2, y2, ...] arrays in world units
  const national = [], regional = [], coast = [], regionEdges = regions.map(() => []);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 6; k++) {
      const j = nb[i * 6 + k];
      const a = CORN[k], b = CORN[(k + 1) % 6];
      const seg = [cx[i] + a[0] * R, cy[i] + a[1] * R, cx[i] + b[0] * R, cy[i] + b[1] * R];
      const oi = owner[i], oj = j < 0 ? -1 : owner[j];
      if (oi >= 0 && oj !== oi) {
        regionEdges[oi].push(...seg);
        if (oj < 0) national.push(...seg); else if (oi < oj) regional.push(...seg);
      }
      if (j >= 0 && water[i] && !water[j]) coast.push(...seg);
    }
  }
  // labels for neighbouring countries: centroid of their hexes inside the frame
  const acc = world.foreign.map(() => [0, 0, 0]);
  for (let i = 0; i < n; i++) { const o = owner[i]; if (o < -1 && !water[i]) { const a = acc[-o - 2]; a[0] += cx[i]; a[1] += cy[i]; a[2]++; } }
  const foreignLabels = world.foreign.map((name, k) => ({ name, x: acc[k][0] / acc[k][2], y: acc[k][1] / acc[k][2], hexes: acc[k][2] })).filter(l => l.hexes > 45);

  // labels for seas and lakes of three hexes or more, placed on the water hex nearest their centre
  const wacc = world.waters.map(() => [0, 0, 0]);
  for (let i = 0; i < n; i++) { const k = world.water_name[i]; if (k >= 0 && fog[i] < 0.9) { wacc[k][0] += cx[i]; wacc[k][1] += cy[i]; wacc[k][2]++; } }
  const waterLabels = world.waters.map((name, k) => {
    const [sx, sy, m] = wacc[k]; if (m < 3) return null;
    let best = -1, bd = Infinity;
    for (let i = 0; i < n; i++) if (world.water_name[i] === k) { const d = (cx[i] - sx / m) ** 2 + (cy[i] - sy / m) ** 2; if (d < bd) { bd = d; best = i; } }
    return { name, x: cx[best], y: cy[best], hexes: m };
  }).filter(Boolean);
  // one label per named river, on its longest stretch inside Kazakhstan
  const byName = new Map();
  for (const rv of rivers) {
    if (!rv.name || rv.lake || rv.rank > 7) continue;
    const inside = rv.pts.map((p, k) => k).filter(k => { const c = grid.cellAt(rv.pts[k][0], rv.pts[k][1]); return c >= 0 && owner[c] >= 0; });
    if (inside.length < 5) continue;
    const prev = byName.get(rv.name);
    if (!prev || inside.length > prev.count) {
      const k = Math.max(1, Math.min(rv.pts.length - 2, inside[inside.length >> 1])), a = rv.pts[k - 1], b = rv.pts[k + 1];
      let ang = Math.atan2(b[1] - a[1], b[0] - a[0]); if (ang > Math.PI / 2) ang -= Math.PI; else if (ang < -Math.PI / 2) ang += Math.PI;
      byName.set(rv.name, { name: rv.name, x: rv.pts[k][0], y: rv.pts[k][1], angle: ang, count: inside.length });
    }
  }
  const riverLabels = [...byName.values()];

  // resources per hex; items arrive sorted by display priority, so the first in each list gets the token
  const resType = Object.fromEntries(resources.types.map(t => [t.id, t]));
  const hexRes = new Map();
  for (const it of resources.items) { if (!hexRes.has(it.cell)) hexRes.set(it.cell, []); hexRes.get(it.cell).push(it); }

  // what each hex holds; layoutHexes() below decides how it is shown
  const cityIn = new Map();
  for (const c of cities) { // cities arrive largest first, so the first in a hex is its main city
    c.size = c.population >= 1e6 ? 4 : c.population >= 4e5 ? 3 : c.population >= 1.5e5 ? 2 : c.population >= 6e4 ? 1 : 0;
    if (cityIn.has(c.cell)) c.secondary = true; else cityIn.set(c.cell, c);
  }
  const hexSites = new Map(), hexFarm = new Map(), hexAirport = new Map();
  sites.forEach((s, k) => { s.index = k; if (!hexSites.has(s.cell)) hexSites.set(s.cell, []); hexSites.get(s.cell).push(s); });
  for (const f of farming.items) hexFarm.set(f.cell, f);
  for (const a of transport.airports) hexAirport.set(a.cell, a);

  // borders between districts, drawn under the density lens
  const districtEdges = [];
  for (let i = 0; i < n; i++) { if (owner[i] < 0) continue; for (let k = 0; k < 3; k++) { const j = nb[i * 6 + k]; if (j < 0 || owner[j] < 0 || world.district[i] === world.district[j]) continue; const a = CORN[k], b = CORN[(k + 1) % 6]; districtEdges.push(cx[i] + a[0] * R, cy[i] + a[1] * R, cx[i] + b[0] * R, cy[i] + b[1] * R); } }

  return { ...world, districts, districtEdges, sites, farming, transport, hexSites, hexFarm, hexAirport, cityIn, resources, resType, hexRes, grid, regions, regionById, cities, rivers, nation, sources, shade, fog, natural, colours, national, regional, coast, regionEdges, foreignLabels, waterLabels, riverLabels };
}

// Lays out the active layers so hexes do not pile up:
//  - a hex shows one picture: its city, else a place, else a resource working, else an airport, else a farm;
//  - anything else in the hex becomes a small round badge in a row along the bottom (under the city, if there is one);
//  - from far away each hex is a single dot.
const SITE_BADGE = { wonder: '✦', wildlife: '♞', historic: '⌂', trade: '⇄' };
export function layoutHexes(w, layers) {
  const { cx, cy, R, n } = w.grid, pictures = [], badges = [], dots = [], busy = new Uint8Array(n);
  const cells = new Set(w.cityIn.keys());
  if (layers.resources) for (const c of w.hexRes.keys()) cells.add(c);
  if (layers.places) for (const c of w.hexSites.keys()) cells.add(c);
  if (layers.farming) for (const c of w.hexFarm.keys()) cells.add(c);
  if (layers.transport) for (const c of w.hexAirport.keys()) cells.add(c);
  for (const cell of cells) {
    const city = w.cityIn.get(cell), sites = layers.places ? w.hexSites.get(cell) || [] : [];
    const res = layers.resources ? w.hexRes.get(cell) : null, air = layers.transport ? w.hexAirport.get(cell) : null, farm = layers.farming ? w.hexFarm.get(cell) : null;
    const type = res ? w.resType[res[0].type] : null, resColour = type ? (type.glyph === 'drop' ? '#17171c' : type.color) : null;
    busy[cell] = 1;
    let main = null;
    if (!city) {
      if (sites.length) main = { kind: sites[0].kind, u: 0.74, name: sites[0].name };
      else if (res) main = { kind: resourceArt(type), u: 0.62, opt: { color: type.color } };
      else if (air) main = { kind: 'airport', u: 0.66 };
      else if (farm) main = { kind: farm.kind, u: 0.62, opt: { herd: farm.kind !== 'grain' }, farm: true };
    }
    const row = [];
    sites.forEach((s, k) => { if (city || k) row.push({ type: { glyph: SITE_BADGE[s.cat], color: SITE_CATS[s.cat].color }, count: 1 }); });
    if (res) row.push({ type, count: res.length });
    if (air && !(main && main.kind === 'airport')) row.push({ type: { glyph: '✈', color: '#e8eef6' }, count: 1 });
    if (main) pictures.push({ ...main, x: cx[cell], y: cy[cell] + R * (row.length ? 0.2 : 0.32) });
    const bx = city ? city.x : cx[cell], by = city ? city.y + R * 0.42 : cy[cell] + R * 0.66;
    // under a city the row hangs below its footprint, whose size depends on zoom, so the map places it when drawing
    row.forEach((b, k) => badges.push({ ...b, x: bx + (k - (row.length - 1) / 2) * R * 0.52, y: by, city: city || null, slot: k - (row.length - 1) / 2 }));
    if (!city) { const colour = sites.length ? SITE_CATS[sites[0].cat].color : res ? resColour : air ? '#e8eef6' : null; if (colour) dots.push({ x: cx[cell], y: cy[cell], color: colour, diamond: sites.length > 0 }); }
  }
  pictures.sort((a, b) => a.y - b.y);
  return { pictures, badges, dots, busy };
}

// The unit a statistics lens colours a hex by: its district where the lens has district figures, else its region.
export function lensUnit(w, lens, i) {
  const o = w.owner[i]; if (o < 0) return null;
  const d = lens.district && w.district[i] >= 0 ? w.districts[w.district[i]] : null;
  return d || w.regions[o];
}

export function describeHex(w, i) {
  const o = w.owner[i];
  const dk = o >= 0 ? w.district[i] : -1;
  const place = o >= 0 ? (dk >= 0 ? w.districts[dk].name + ', ' : '') + w.regions[o].name : o < -1 ? w.foreign[-o - 2] : null;
  if (w.water[i]) return { title: w.water_name[i] >= 0 ? w.waters[w.water_name[i]] : 'Water', place, water: true, res: w.hexRes.get(i) || [] };
  const mixes = w.covers.filter(c => c !== 'water').map(c => [COVER[c].name, w.pct[c][i]]).filter(m => m[1] >= 10).sort((a, b) => b[1] - a[1]).slice(0, 3);
  return { res: w.hexRes.get(i) || [], title: `${COVER[w.covers[w.cover[i]]].name} · ${RELIEF[w.relief[i]].toLowerCase()}`, place, elev: w.elev[i], max: w.elev_max[i], mixes, home: o >= 0 };
}

// Extra map layers: hand-picked places, farming and transport.
// Each builder takes a context `g` with the grid helpers from build.mjs.
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';

const km = (a, b, c, d) => { const p = Math.PI / 180; return 6371 * Math.hypot((d - b) * p * Math.cos((a + c) * p / 2), (c - a) * p); };

// ---------- places: natural wonders, wildlife, history, trade (pipeline/sites.json) ----------
export function buildSites(g) {
  const sites = JSON.parse(readFileSync(path.join(g.ROOT, 'pipeline', 'sites.json'), 'utf8'));
  const cacheFile = path.join(g.RAW, 'nominatim', 'lookups.json');
  const cache = existsSync(cacheFile) ? JSON.parse(readFileSync(cacheFile, 'utf8')) : {};
  const out = [];
  for (const s of sites) {
    const [x, y] = g.project(s.lon, s.lat);
    const cell = g.cellAt(x, y);
    if (cell < 0) { console.warn('site outside the map:', s.name); continue; }
    // A site just across the border, or on the water, still belongs to the nearest region for listing.
    let region = g.owner[cell] >= 0 ? g.regions[g.owner[cell]].id : null;
    if (!region) { const n = g.neighbours(cell).find(j => g.owner[j] >= 0); region = n === undefined ? null : g.regions[g.owner[n]].id; }
    const hits = (s.q && cache[s.q]) || [];
    const confirmed = hits.some(h => km(s.lat, s.lon, h.lat, h.lon) <= 25);
    out.push({ name: s.name, cat: s.cat, kind: s.kind, text: s.text, lat: s.lat, lon: s.lon, x: +x.toFixed(1), y: +y.toFixed(1), cell, region, confirmed });
  }
  return out;
}

// ---------- farming ----------
const SPECIES = [
  { id: 'cattle', name: 'Cattle', per: 130000, land: ['grass', 'crop'] },
  { id: 'sheep_goats', name: 'Sheep and goats', per: 350000, land: ['grass', 'shrub', 'barren'] },
  { id: 'horses', name: 'Horses', per: 110000, land: ['grass'] },
  { id: 'camels', name: 'Camels', per: 22000, land: ['barren', 'shrub', 'grass'] },
  { id: 'pigs', name: 'Pigs', per: 45000, land: ['crop', 'grass'] },
];
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function buildFarming(g, taldauRegion, occupied) {
  const td = f => JSON.parse(readFileSync(path.join(g.RAW, 'taldau', f + '.json'), 'utf8')).rows;
  const latest = row => { const k = Object.keys(row).filter(k => /^y\d+$/.test(k) && row[k] !== '' && row[k] !== null).sort((a, b) => a.slice(3).localeCompare(b.slice(3))).pop(); return k ? { value: +row[k], year: +k.slice(3) } : null; };
  const used = new Set(occupied), items = [], regionsOut = {}, national = {};
  let year = 0;
  // Grain: the hexes that satellite land cover shows as almost entirely cropland, thinned so no two are adjacent.
  const cropHexes = [];
  for (let i = 0; i < g.n; i++) if (g.owner[i] >= 0 && !g.water[i] && g.pct.crop[i] >= 80) cropHexes.push(i);
  const rg = rng(4242);
  cropHexes.sort((a, b) => g.pct.crop[b] - g.pct.crop[a] || rg() - 0.5);
  for (const i of cropHexes) {
    if (used.has(i) || g.neighbours(i).some(j => items.some(it => it.kind === 'grain' && it.cell === j))) continue;
    items.push({ kind: 'grain', cell: i, region: g.regions[g.owner[i]].id }); used.add(i);
  }
  // Herds: official head counts by region; where each herd icon sits inside its region is illustrative.
  for (const sp of SPECIES) {
    const nat = latest(td(`livestock_${sp.id}_national`)[0]);
    national[sp.id] = Math.round(nat.value); year = Math.max(year, nat.year);
    for (const row of td(`livestock_${sp.id}_regions`)) {
      const id = taldauRegion[row.id], l = latest(row);
      if (!id || !l) continue;
      (regionsOut[id] ||= {})[sp.id] = Math.round(l.value);
      const ri = g.regions.findIndex(r => r.id === id), want = Math.min(10, Math.round(l.value / sp.per));
      if (!want) continue;
      const rnd = rng(ri * 97 + sp.id.length * 13 + sp.id.charCodeAt(0));
      const pool = [];
      for (let i = 0; i < g.n; i++) {
        if (g.owner[i] !== ri || g.water[i] || g.relief[i] > 1 || used.has(i)) continue;
        const fit = sp.land.reduce((s, c) => s + g.pct[c][i], 0);
        if (fit >= 70) pool.push([i, rnd()]);
      }
      pool.sort((a, b) => a[1] - b[1]);
      let placed = 0;
      for (const [i] of pool) {
        if (placed >= want) break;
        if (g.neighbours(i).some(j => items.some(it => it.kind === sp.id && it.cell === j))) continue; // keep herds of one kind apart
        items.push({ kind: sp.id, cell: i, region: id }); used.add(i); placed++;
      }
    }
  }
  return { year, species: SPECIES.map(({ id, name, per }) => ({ id, name, per })), national, regions: regionsOut, items,
    note: 'Head counts are official figures for each region. One herd icon stands for a fixed number of animals; where it sits inside the region is illustrative. Grain icons mark hexes that satellite land cover shows as at least 80% cropland.' };
}

// ---------- transport: Natural Earth roads, railways, airports ----------
export function buildTransport(g) {
  const ne = f => JSON.parse(readFileSync(path.join(g.RAW, 'naturalearth', f), 'utf8')).features;
  const lines = (features, keep, meta) => {
    const out = [];
    for (const f of features) {
      if (!f.geometry || !keep(f)) continue;
      const parts = f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates;
      for (const line of parts) {
        let run = [];
        const flush = () => { if (run.length > 1) out.push({ ...meta(f), pts: g.simplify(run, 1.2).map(p => [+p[0].toFixed(1), +p[1].toFixed(1)]) }); run = []; };
        for (const [lon, lat] of line) {
          if (!g.inFrameLL(lon, lat)) { flush(); continue; }
          const p = g.project(lon, lat);
          if (p[0] < g.EDGE || p[1] < g.EDGE || p[0] > g.width - g.EDGE || p[1] > g.height - g.EDGE) { flush(); continue; }
          run.push(p);
        }
        flush();
      }
    }
    return out;
  };
  const roads = lines(ne('ne_10m_roads.geojson'), f => f.properties.type !== 'Ferry Route' && f.properties.scalerank <= 8,
    f => ({ major: f.properties.type === 'Major Highway' || f.properties.scalerank <= 4 ? 1 : 0 }));
  const rail = lines(ne('ne_10m_railroads.geojson'), () => true, () => ({}));
  // OurAirports: large and medium airports in Kazakhstan with scheduled passenger service
  const airports = [];
  const rows = readFileSync(path.join(g.RAW, 'ourairports', 'airports.csv'), 'utf8').split('\n');
  const split = line => { const f = []; let cur = '', q = false; for (const ch of line) { if (ch === '"') q = !q; else if (ch === ',' && !q) { f.push(cur); cur = ''; } else cur += ch; } f.push(cur); return f; };
  const col = Object.fromEntries(split(rows[0]).map((h, k) => [h.trim(), k]));
  for (const line of rows.slice(1)) {
    if (!line.includes('"KZ"')) continue;
    const f = split(line);
    if (f[col.iso_country] !== 'KZ' || !/^(large|medium)_airport$/.test(f[col.type]) || f[col.scheduled_service] !== 'yes') continue;
    const [x, y] = g.project(+f[col.longitude_deg], +f[col.latitude_deg]), cell = g.cellAt(x, y);
    if (cell < 0 || g.owner[cell] < 0) continue;
    airports.push({ name: f[col.name], iata: f[col.iata_code] || null, city: f[col.municipality] || null, size: f[col.type] === 'large_airport' ? 'major' : 'mid', x: +x.toFixed(1), y: +y.toFixed(1), cell, region: g.regions[g.owner[cell]].id });
  }
  return { roads, rail, airports };
}

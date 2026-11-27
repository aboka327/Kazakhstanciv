// Districts: OpenStreetMap level-6 borders matched to the official district population table.
// Returns the district list and, for every hex, the index of its district (or -1).
import { readFileSync } from 'node:fs';
import path from 'node:path';

const SUFFIX = /\s+(АУДАНЫ|Қ\.Ә\.|ҚАЛАЛЫҚ ӘКІМШІЛІГІ|ҚАЛАЛЫҚ ӘКІМДІГІ|ҚАЛАСЫНЫҢ ӘКІМШІЛІГІ|ҚАЛАСЫНЫҢ ӘКІМДІГІ|ҚАЛАСЫ)$/;
const isDistrict = s => /АУДАНЫ$/.test(s.toUpperCase().trim());
const norm = s => (s || '').toUpperCase().trim().replace(SUFFIX, '').replace(/Ё/g, 'Е').replace(/[^A-ZА-ЯӘҒҚҢӨҰҮҺІ]/g, '');
function editDistance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

export function buildDistricts(g, taldauRegion) {
  const rows = f => JSON.parse(readFileSync(path.join(g.RAW, 'taldau', f + '.json'), 'utf8')).rows;
  const latest = row => { const k = Object.keys(row).filter(k => /^y\d+$/.test(k) && row[k] !== '' && row[k] !== null).sort((a, b) => a.slice(3).localeCompare(b.slice(3))).pop(); return k ? { value: +row[k], year: +k.slice(3) } : null; };
  // official rows, per region
  const official = {};
  for (const [tid, rid] of Object.entries(taldauRegion)) {
    try { official[rid] = rows('population_districts_' + tid).map(d => ({ key: norm(d.text), rural: isDistrict(d.text), ...latest(d), used: false })).filter(d => d.value); }
    catch { official[rid] = []; }
  }
  // OSM polygons
  const list = [];
  for (const rel of JSON.parse(readFileSync(path.join(g.RAW, 'osm', 'districts.json'), 'utf8')).elements) {
    const rings = g.assembleRings(rel);
    if (!rings.length) continue;
    const kmRings = rings.map(r => g.simplify(r.map(p => g.toKm(p[0], p[1])), 0.4));
    const big = kmRings.reduce((a, b) => a.length >= b.length ? a : b);
    const kk = rel.tags['name:kk'] || rel.tags.name || '';
    list.push({
      name_kk: kk, name: (rel.tags['name:en'] || '').replace(/​/g, '').trim() || null, rural: isDistrict(kk), key: norm(kk),
      poly: g.makePoly(kmRings), area_km2: Math.round(rings.reduce((s, r) => s + g.sphericalArea(r), 0)),
      centre: [big.reduce((s, p) => s + p[0], 0) / big.length, big.reduce((s, p) => s + p[1], 0) / big.length], hexes: 0,
    });
  }
  // every hex takes the smallest district that contains its centre
  const order = list.map((d, k) => k).sort((a, b) => list[a].area_km2 - list[b].area_km2);
  const hexDistrict = new Array(g.n).fill(-1);
  for (let i = 0; i < g.n; i++) {
    if (g.owner[i] < 0) continue;
    const [kx, ky] = g.worldToKm(...g.centerOf(i));
    for (const k of order) if (g.inPoly(list[k].poly, kx, ky)) { hexDistrict[i] = k; list[k].hexes++; break; }
  }
  // region of each district: where most of its hexes are, or where its centre falls
  for (const [k, d] of list.entries()) {
    const tally = {};
    for (let i = 0; i < g.n; i++) if (hexDistrict[i] === k) tally[g.owner[i]] = (tally[g.owner[i]] || 0) + 1;
    let ri = Object.entries(tally).sort((a, b) => b[1] - a[1]).map(e => +e[0])[0];
    if (ri === undefined) { const cell = g.cellAt(...g.kmToWorld(d.centre)); ri = cell >= 0 ? g.owner[cell] : -1; d.cell = cell; }
    d.region = ri >= 0 ? g.regions[ri].id : null;
  }
  // a city administration smaller than a hex still gets the hex under its centre, so towns show up as dense spots
  for (const [k, d] of list.entries()) {
    if (d.hexes || d.cell === undefined || d.cell < 0 || !d.region) continue;
    const cur = hexDistrict[d.cell];
    if (cur < 0 || list[cur].hexes > 1) { if (cur >= 0) list[cur].hexes--; hexDistrict[d.cell] = k; d.hexes = 1; }
  }
  // match names inside each region: exact, then the same start, then a spelling within two letters
  let matched = 0; const unmatched = [];
  // largest first: a city district of Astana or Almaty can share a name with a real district of the region around it
  for (const d of [...list].sort((a, b) => b.area_km2 - a.area_km2)) {
    const region = g.regions.find(r => r.id === d.region);
    if (!region) continue;
    if (region.city) { d.skip = true; continue; } // the three cities are one hex each; their city districts are not mapped
    const pool = (official[d.region] || []).filter(o => !o.used && o.rural === d.rural);
    const hit = pool.find(o => o.key === d.key)
      || pool.find(o => d.key.length >= 5 && o.key.length >= 5 && (o.key.startsWith(d.key.slice(0, Math.max(5, d.key.length - 2))) || d.key.startsWith(o.key.slice(0, Math.max(5, o.key.length - 2)))))
      || pool.map(o => [o, editDistance(o.key, d.key)]).filter(e => e[1] <= 2).sort((a, b) => a[1] - b[1]).map(e => e[0])[0];
    if (hit) { hit.used = true; matched++; d.population = Math.round(hit.value); d.population_year = hit.year; d.density = +(hit.value / Math.max(1, d.area_km2)).toFixed(2); }
    else unmatched.push(`${d.region} ${d.name_kk}`);
  }
  const leftovers = Object.entries(official).flatMap(([rid, rowsOf]) => g.regions.find(r => r.id === rid)?.city ? [] : rowsOf.filter(o => !o.used).map(o => `${rid} ${o.key}`));
  // output: keep only districts that are on the map and carry a figure; remap hex indices
  const remap = new Map(), out = [];
  list.forEach((d, k) => { if (!d.skip && d.population && d.hexes) { remap.set(k, out.length); out.push({ name: d.name || d.name_kk.replace(/\s+(қалалық әкімшілігі|қалалық әкімдігі|қаласының әкімшілігі|Қ\.Ә\.)$/, ''), name_kk: d.name_kk, kind: d.rural ? 'district' : 'city administration', region: d.region, area_km2: d.area_km2, population: d.population, population_year: d.population_year, density: d.density, hexes: d.hexes }); } });
  return { districts: out, hexDistrict: hexDistrict.map(k => remap.has(k) ? remap.get(k) : -1), report: { osm: list.length, matched, unmatched, leftovers } };
}

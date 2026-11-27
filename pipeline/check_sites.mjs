// Development check: looks each hand-picked site up in OpenStreetMap's Nominatim geocoder and prints how far
// the result is from the coordinates in pipeline/sites.json. Results are cached in raw/nominatim/.
// Usage: node pipeline/check_sites.mjs
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.join(ROOT, 'raw', 'nominatim');
mkdirSync(dir, { recursive: true });
const cacheFile = path.join(dir, 'lookups.json');
const cache = existsSync(cacheFile) ? JSON.parse(readFileSync(cacheFile, 'utf8')) : {};
const sites = JSON.parse(readFileSync(path.join(ROOT, 'pipeline', 'sites.json'), 'utf8'));
const km = (a, b, c, d) => { const R = 6371, p = Math.PI / 180, x = (d - b) * p * Math.cos((a + c) * p / 2), y = (c - a) * p; return R * Math.hypot(x, y); };

for (const s of sites) {
  if (!s.q) { console.log('  --   ', s.name, '(no lookup)'); continue; }
  if (!(s.q in cache)) {
    const url = 'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=3&countrycodes=kz&accept-language=en&q=' + encodeURIComponent(s.q);
    const res = await fetch(url, { headers: { 'User-Agent': 'hexmap-builder/0.1' } });
    cache[s.q] = res.ok ? (await res.json()).map(r => ({ lat: +r.lat, lon: +r.lon, name: r.display_name, type: r.category + '/' + r.type })) : null;
    writeFileSync(cacheFile, JSON.stringify(cache, null, 1));
    await new Promise(r => setTimeout(r, 1100)); // at most one request a second
  }
  const hits = cache[s.q] || [];
  if (!hits.length) { console.log(s.approx ? '  ??   ' : '  none ', s.name, s.approx ? '(approximate, unconfirmed)' : ''); continue; }
  const best = hits.map(h => ({ ...h, d: km(s.lat, s.lon, h.lat, h.lon) })).sort((a, b) => a.d - b.d)[0];
  console.log(best.d > 25 ? '  FAR  ' : '  ok   ', s.name, Math.round(best.d) + ' km ->', best.lat.toFixed(3), best.lon.toFixed(3), '|', best.type, '|', best.name.slice(0, 70));
}

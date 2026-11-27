// Downloads the raw public datasets into raw/<source>/. Re-running skips files that already exist.
// Usage: node pipeline/fetch.mjs
import { mkdir, writeFile, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RAW = path.join(ROOT, 'raw');
const UA = 'hexmap-builder/0.1';
const manifest = [];

async function exists(p) { try { return (await stat(p)).size > 0; } catch { return false; } }

async function get(source, file, url, opts = {}) {
  const dir = path.join(RAW, source);
  const dest = path.join(dir, file);
  await mkdir(path.dirname(dest), { recursive: true });
  if (await exists(dest)) { console.log('  have', source + '/' + file); return; }
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, {
        method: opts.body ? 'POST' : 'GET',
        headers: { 'User-Agent': UA, Accept: opts.accept || '*/*', ...(opts.body ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}) },
        body: opts.body,
        signal: AbortSignal.timeout(opts.timeout || 120000),
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const buf = Buffer.from(await res.arrayBuffer());
      await writeFile(dest, buf);
      manifest.push({ source, file, url, bytes: buf.length, sha256: createHash('sha256').update(buf).digest('hex'), retrieved: new Date().toISOString() });
      console.log('  got ', source + '/' + file, (buf.length / 1024).toFixed(0) + ' KB');
      return;
    } catch (e) {
      if (attempt >= 3) throw new Error(`${source}/${file}: ${e.message}`);
      console.log('  retry', source + '/' + file, e.message);
      await new Promise(r => setTimeout(r, 4000 * attempt));
    }
  }
}

// 1. Regions: OpenStreetMap administrative boundaries, level 4, tagged with a KZ ISO 3166-2 code.
const overpass = `[out:json][timeout:240];
relation["boundary"="administrative"]["admin_level"="4"]["ISO3166-2"~"^KZ-"];
out geom;`;
await get('osm', 'regions.json', 'https://overpass-api.de/api/interpreter', { body: 'data=' + encodeURIComponent(overpass), timeout: 300000 });

// 1b. Districts: OpenStreetMap administrative boundaries, level 6, inside Kazakhstan.
const overpassDistricts = `[out:json][timeout:300];
area["ISO3166-1"="KZ"][admin_level=2]->.kz;
relation(area.kz)["boundary"="administrative"]["admin_level"="6"];
out geom;`;
await get('osm', 'districts.json', 'https://overpass-api.de/api/interpreter', { body: 'data=' + encodeURIComponent(overpassDistricts), timeout: 420000 });

// 2. Elevation: Terrarium tiles (Mapzen / AWS open data), zoom 6, covering 44–90°E, 38–58°N.
const Z = 6;
const jobs = [];
for (let x = 39; x <= 47; x++) for (let y = 19; y <= 24; y++)
  jobs.push(() => get('terrarium', `${Z}_${x}_${y}.png`, `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${Z}/${x}/${y}.png`));
for (let i = 0; i < jobs.length; i += 6) await Promise.all(jobs.slice(i, i + 6).map(j => j()));

// 3. Land cover: MODIS IGBP classes rendered by NASA GIBS, 0.02° per pixel, plus the colour key.
await get('gibs', 'landcover_2022.png',
  'https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap' +
  '&LAYERS=MODIS_Combined_L3_IGBP_Land_Cover_Type_Annual&SRS=EPSG:4326&BBOX=44,38,90,58&WIDTH=2300&HEIGHT=1000' +
  '&FORMAT=image/png&TIME=2022-01-01');
await get('gibs', 'landcover_colormap.xml', 'https://gibs.earthdata.nasa.gov/colormaps/v1.3/MODIS_IGBP_Land_Cover_Type.xml');

// 3b. Greenness: MODIS vegetation index (NDVI) for July 2023, 0.04° per pixel, plus the colour key.
await get('ndvi', 'ndvi_2023_07.png',
  'https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap' +
  '&LAYERS=MODIS_Terra_L3_NDVI_Monthly&SRS=EPSG:4326&BBOX=44,38,90,58&WIDTH=1150&HEIGHT=500&FORMAT=image/png&TIME=2023-07-01');
await get('ndvi', 'ndvi_colormap.xml', 'https://gibs.earthdata.nasa.gov/colormaps/v1.3/MODIS_L3_NDVI.xml');

// 4. Natural Earth: lakes, rivers, neighbouring countries.
const NE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/';
for (const f of ['ne_10m_lakes.geojson', 'ne_10m_rivers_lake_centerlines.geojson', 'ne_110m_admin_0_countries.geojson', 'ne_10m_roads.geojson', 'ne_10m_railroads.geojson', 'ne_10m_airports.geojson', 'ne_10m_ports.geojson'])
  await get('naturalearth', f, NE + f);

// 5. Cities: Wikidata items in Kazakhstan with a population above 20,000 and coordinates.
const sparql = `SELECT ?c ?cLabel ?kk ?ru ?pop ?date ?coord ?type ?typeLabel ?capOf ?capOfLabel WHERE {
  ?c wdt:P17 wd:Q232; wdt:P625 ?coord; p:P1082 ?ps; wdt:P31 ?type.
  ?ps ps:P1082 ?pop; a wikibase:BestRank.
  OPTIONAL { ?ps pq:P585 ?date }
  OPTIONAL { ?c wdt:P1376 ?capOf }
  OPTIONAL { ?c rdfs:label ?kk FILTER(LANG(?kk) = "kk") }
  OPTIONAL { ?c rdfs:label ?ru FILTER(LANG(?ru) = "ru") }
  FILTER(?pop > 20000)
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}`;
await get('wikidata', 'places.json', 'https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(sparql), { accept: 'application/sparql-results+json' });

// 5b. Resources: USGS mineral deposit records, Wikidata fields and mines, WRI power plants.
await get('mrds', 'mrds_bbox.xml', 'https://mrdata.usgs.gov/services/wfs/mrds?service=WFS&version=1.0.0&request=GetFeature&typeName=mrds&bbox=46,40,88,56', { timeout: 240000 });
const sparqlRes = `SELECT ?i ?iLabel ?coord ?typeLabel ?prodLabel WHERE {
  ?i wdt:P17 wd:Q232; wdt:P625 ?coord; wdt:P31 ?type. ?type wdt:P279* ?root.
  VALUES ?root { wd:Q820477 wd:Q211748 }
  OPTIONAL { ?i wdt:P1056 ?prod }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en,ru,kk". }
}`;
await get('wikidata', 'resources.json', 'https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(sparqlRes), { accept: 'application/sparql-results+json' });
await get('wri', 'global_power_plant_database.csv', 'https://raw.githubusercontent.com/wri/global-power-plant-database/master/output_database/global_power_plant_database.csv');

// 5b2. Coal and uranium workings mapped in OpenStreetMap.
const overpassCoal = `[out:json][timeout:120];area["ISO3166-1"="KZ"][admin_level=2]->.kz;
(nwr(area.kz)["resource"~"coal",i];nwr(area.kz)["landuse"="quarry"]["name"~"уголь|разрез|Богатыр|Шубаркол|Каражыра|Майкубен|көмір",i];nwr(area.kz)["man_made"="mineshaft"]["name"];);out tags center;`;
await get('osm_coal', 'coal.json', 'https://overpass-api.de/api/interpreter', { body: 'data=' + encodeURIComponent(overpassCoal), timeout: 240000 });

// 5c. Airports with scheduled flights.
await get('ourairports', 'airports.csv', 'https://davidmegginson.github.io/ourairports-data/airports.csv');

// 6. National indicators: World Bank, most recent value of each.
for (const ind of ['SP.POP.TOTL', 'NY.GDP.MKTP.CD', 'NY.GDP.PCAP.CD', 'SL.UEM.TOTL.ZS', 'SL.TLF.TOTL.IN', 'SL.AGR.EMPL.ZS',
  'SL.IND.EMPL.ZS', 'SL.SRV.EMPL.ZS', 'SP.DYN.LE00.IN', 'SP.URB.TOTL.IN.ZS', 'AG.SRF.TOTL.K2'])
  await get('worldbank', ind + '.json', `https://api.worldbank.org/v2/country/KAZ/indicator/${ind}?format=json&mrnev=1`);

if (manifest.length) {
  const mf = path.join(RAW, 'manifest.json');
  let old = [];
  try { old = JSON.parse(await (await import('node:fs/promises')).readFile(mf, 'utf8')); } catch {}
  const merged = [...old.filter(o => !manifest.some(m => m.source === o.source && m.file === o.file)), ...manifest];
  await writeFile(mf, JSON.stringify(merged, null, 1));
}
console.log('done,', manifest.length, 'new files');

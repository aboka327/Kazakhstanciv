import { loadWorld, describeHex, lensUnit, COVER, ELEV_RAMP, STAT_LENSES, SITE_CATS, css } from './world.js';
import { MapView, LANDMARK_ZOOM } from './map.js';

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const num = v => Math.round(v).toLocaleString('en-US');
function short(v, d = 1) {
  const a = Math.abs(v);
  if (a >= 1e12) return (v / 1e12).toFixed(d) + 'T';
  if (a >= 1e9) return (v / 1e9).toFixed(a >= 1e11 ? 0 : d) + 'B';
  if (a >= 1e6) return (v / 1e6).toFixed(a >= 1e7 ? 1 : 2).replace(/\.?0+$/, '') + 'M';
  if (a >= 1e3) return (v / 1e3).toFixed(a >= 1e5 ? 0 : 1) + 'K';
  return String(Math.round(v));
}

let world, map;
try { world = await loadWorld(); }
catch (e) { $('#loading').textContent = 'Could not load the map data: ' + e.message; throw e; }
map = new MapView($('#map'), world);
$('#loading').remove();

// ----- top bar -----
{
  const rays = $('#rays');
  for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8; rays.insertAdjacentHTML('beforeend', `<line x1="${32 + Math.cos(a) * 16}" y1="${32 + Math.sin(a) * 16}" x2="${32 + Math.cos(a) * 23}" y2="${32 + Math.sin(a) * 23}"/>`); }
  const n = world.nation, y = n.yields, def = Object.fromEntries(n.yield_defs.map(d => [d.key, d]));
  const yl = k => [def[k].label, short(y[k]), def[k].color, `${def[k].description} ${num(y[k])} people (Bureau of National Statistics, ${n.jobs_year})`];
  const stats = [
    ['Population', short(n.population.value), '#8fc7ff', `${num(n.population.value)} people at the end of ${n.population.year} (Bureau of National Statistics)`],
    yl('food'), yl('production'), yl('science'), yl('culture'),
    ['Gold', '$' + short(n.gdp_usd.value), def.gold.color, `GDP of ${short(n.gdp_tenge.value)} tenge in ${n.gdp_tenge.year}, about $${num(n.gdp_usd.value)} at the year's average rate of ${n.exchange_rate.value.toFixed(0)} tenge per dollar`],
    ['Wage', short(n.wage_tenge.value) + ' ₸', '#9fe0b0', `Average monthly nominal wage of ${num(n.wage_tenge.value)} tenge (about $${num(n.wage_usd.value)}) in ${n.wage_tenge.year}, at enterprises excluding small ones`],
    ['Unemployed', n.unemployment_pct.value.toFixed(1) + '%', '#ef8d7c', `Unemployment rate in ${n.unemployment_pct.year} (Bureau of National Statistics)`],
  ];
  $('#stats').innerHTML = stats.map(s => `<div class="stat" title="${esc(s[3])}"><span class="dot" style="background:${s[2]}"></span><i>${s[0]}</i><b>${s[1]}</b></div>`).join('');
}

// ----- city banners -----
const layer = $('#banners');
const banners = world.cities.map(c => {
  const r = world.regionById[c.region];
  const el = document.createElement('button');
  el.className = 'banner' + (c.rank < 3 ? ' big' : '');
  el.style.setProperty('--tint', css(r.rgb.map(v => v + (255 - v) * 0.25)));
  el.innerHTML = `<span class="pop">${short(c.population)}</span>${c.national_capital ? '<span class="star" title="National capital">★</span>' : ''}<span class="nm">${esc(c.name)}</span>`;
  el.addEventListener('click', () => showCity(c));
  layer.append(el);
  return { c, el, w: 0, h: 0, on: null };
});
requestAnimationFrame(() => { for (const b of banners) { b.w = b.el.offsetWidth; b.h = b.el.offsetHeight; } map.invalidate(); });
function placeBanners() {
  const taken = [], z = map.cam.z, tall = z >= LANDMARK_ZOOM;
  for (const b of banners) {
    let on = map.cityShown(b.c) && b.w > 0, x = 0, y = 0;
    if (on) {
      const [sx, sy] = map.toScreen(b.c.x, b.c.y), s = map.citySize(b.c) * z; // cluster size in screen pixels
      const lift = s * (tall && b.c.landmarks.length ? (b.c.landmarks.some(m => /chimney|tvtower/.test(m.kind)) ? 3.6 : 2.75) : 1.45) + 6;
      x = Math.round(sx - b.w / 2); y = Math.round(sy - lift - b.h);
      on = sx > -80 && sx < map.vw + 80 && sy > 30 && sy < map.vh + 60 && !taken.some(t => x < t[2] + 4 && x + b.w + 4 > t[0] && y < t[3] + 3 && y + b.h + 3 > t[1]);
      if (on) taken.push([x, y, x + b.w, y + b.h]);
    }
    if (on) b.el.style.transform = `translate(${x}px,${y}px)`;
    if (on !== b.on) { b.el.style.visibility = on ? 'visible' : 'hidden'; b.on = on; }
  }
}

// ----- tooltip -----
const speciesName = Object.fromEntries(world.farming.species.map(s => [s.id, s.name]));
const farmLine = f => f.kind === 'grain' ? '<div><b>Grain fields</b> Almost all of this hex is cropland, by satellite land cover.</div>'
  : `<div><b>${speciesName[f.kind]}</b> ${esc(world.regionById[f.region].name)} has ${num(world.farming.regions[f.region][f.kind])} head (${world.farming.year}). Where this herd sits inside the region is illustrative.</div>`;
const flySite = s => { closePanel(); map.flyTo(s.x, s.y, Math.max(map.cam.z, 1.4)); };
const resLine = it => { const t = world.resType[it.type]; return `<div><span class="chip" style="--c:${t.glyph === 'drop' ? '#17171c' : t.color}"></span><b>${esc(t.name)}</b> ${esc(it.name)}${it.mw ? `, ${num(it.mw)} MW` : ''}${it.status === 'past producer' ? ' (past producer)' : ''}</div>`; };
const tip = $('#tooltip');
map.on('hover', (cell, mx, my) => {
  if (cell < 0) { tip.hidden = true; return; }
  const d = describeHex(world, cell);
  tip.innerHTML = `<h4>${esc(d.title)}</h4>${d.place ? `<div class="where">${esc(d.place)}</div>` : ''}` + (d.water ? '' :
    `<div>Elevation ${num(d.elev)} m${d.max - d.elev > 60 ? `, up to ${num(d.max)} m` : ''}</div><div>${d.mixes.map(m => `${esc(m[0])} ${m[1]}%`).join(' · ')}</div>`) +
    (map.showResources && d.res.length ? `<div class="res">${d.res.slice(0, 5).map(resLine).join('')}${d.res.length > 5 ? `<div class="more">and ${d.res.length - 5} more</div>` : ''}</div>` : '');
  const extra = [];
  if (map.layers.places) for (const s of world.hexSites.get(cell) || []) extra.push(`<div class="site"><b>${esc(s.name)}</b> <small>${SITE_CATS[s.cat].name}</small><br>${esc(s.text)}</div>`);
  const ap = world.hexAirport.get(cell), fm = world.hexFarm.get(cell);
  if (map.layers.transport && ap) extra.push(`<div><b>Airport</b> ${esc(ap.name)}${ap.iata ? ` (${ap.iata})` : ''}</div>`);
  if (map.layers.farming && fm) extra.push(farmLine(fm));
  if (extra.length) tip.insertAdjacentHTML('beforeend', `<div class="res">${extra.join('')}</div>`);
  const sl = statLens[map.lens], o = world.owner[cell];
  if (sl && o >= 0) { const u = lensUnit(world, sl, cell); tip.insertAdjacentHTML('beforeend', `<div class="res"><b>${esc(sl.name)}</b> ${sl.format(sl.value(u))}${sl.district ? `<br><small>${esc(u.name)}: ${num(u.population)} people on ${num(u.area_km2)} km²</small>` : ''}</div>`); }
  tip.hidden = false;
  const w = tip.offsetWidth, h = tip.offsetHeight;
  tip.style.left = Math.min(window.innerWidth - w - 8, mx + 16) + 'px';
  tip.style.top = Math.min(window.innerHeight - h - 8, my + 18) + 'px';
});

// ----- panels -----
const panel = $('#panel');
function openPanel(html) {
  panel.innerHTML = `<button class="close" aria-label="Close">✕</button>` + html; panel.hidden = false; panel.scrollTop = 0;
  panel.querySelector('.close').onclick = closePanel;
  panel.querySelectorAll('[data-city]').forEach(el => el.onclick = () => showCity(world.cities.find(c => c.id === el.dataset.city)));
  panel.querySelectorAll('[data-site]').forEach(el => el.onclick = () => flySite(world.sites[+el.dataset.site]));
  panel.querySelectorAll('[data-region]').forEach(el => el.onclick = () => showRegion(world.regionById[el.dataset.region], true));
}
function closePanel() { panel.hidden = true; map.select(null); }
const coverBar = mix => {
  const parts = Object.entries(mix).filter(e => e[1] >= 0.5).sort((a, b) => b[1] - a[1]);
  return `<div class="bar">${parts.map(([k, v]) => `<span style="width:${v}%;background:${css(COVER[k].rgb)}" title="${COVER[k].name} ${v}%"></span>`).join('')}</div>
    <div class="key">${parts.filter(p => p[1] >= 2).map(([k, v]) => `<span style="--c:${css(COVER[k].rgb)}">${COVER[k].name} ${Math.round(v)}%</span>`).join('')}</div>`;
};
function showRegion(r, fly) {
  map.select(r);
  const cities = world.cities.filter(c => c.region === r.id);
  const places = world.sites.filter(s => s.region === r.id);
  const jobs = Object.entries(r.jobs).sort((a, b) => b[1] - a[1]).slice(0, 7), top = jobs[0][1];
  openPanel(`<h2>${esc(r.short)}</h2><div class="sub">${esc(r.name_kk || '')}${r.city ? ' · city of republican significance' : ''}</div>
    <div class="yields">${world.nation.yield_defs.map(d => `<div style="--c:${d.color}" title="${esc(d.description)}"><b>${d.key === 'gold' ? '$' + short(r.grp_usd) : short(r.yields[d.key])}</b><i>${d.label}</i></div>`).join('')}</div>
    <dl>
      ${r.capital && !r.city ? `<dt>Capital</dt><dd><a class="link" data-city="${r.capital_id}">${esc(r.capital)}</a></dd>` : ''}
      <dt>Area</dt><dd>${num(r.area_km2)} km²</dd>
      <dt>Population</dt><dd>${num(r.population)} <small>(end of ${r.population_year})</small></dd>
      <dt>Density</dt><dd>${(r.population / r.area_km2).toFixed(1)} per km²</dd>
      <dt>Output (GRP)</dt><dd>${short(r.grp_tenge)} ₸ <small>($${short(r.grp_usd)}, ${r.grp_year})</small></dd>
      <dt>Output per person</dt><dd>$${num(r.grp_per_capita_usd)}</dd>
      <dt>Average wage</dt><dd>${num(r.wage_tenge)} ₸ a month <small>($${num(r.wage_usd)})</small></dd>
      <dt>Unemployment</dt><dd>${r.unemployment_pct.toFixed(1)}%</dd>
      <dt>In work</dt><dd>${num(r.employed)}</dd>
      <dt>With higher education</dt><dd>${r.education.higher_pct.toFixed(1)}% of workers</dd>
      <dt>With vocational training</dt><dd>${r.education.vocational_pct.toFixed(1)}% of workers</dd>
      <dt>Elevation</dt><dd>${num(r.elev_min)} to ${num(r.elev_max)} m</dd>
      ${r.elev_mean !== null ? `<dt>Average height</dt><dd>${num(r.elev_mean)} m</dd>` : ''}
      <dt>On the map</dt><dd>${r.hexes} ${r.hexes === 1 ? 'hex' : 'hexes'}</dd>
    </dl>
    <h3>Jobs by industry, ${r.jobs_year}</h3><div class="jobs">${jobs.map(([k, v]) => `<div><em style="width:${(v / top * 100).toFixed(0)}%"></em><span>${esc(world.nation.industries[k])}</span><span>${num(v)}</span></div>`).join('')}</div>
    <h3>Land cover</h3>${coverBar(r.cover)}
    ${Object.keys(r.resources || {}).length ? `<h3>Resources and industry</h3><div class="key">${world.resources.types.filter(t => r.resources[t.id]).map(t => `<span style="--c:${t.glyph === 'drop' ? '#17171c' : t.color}">${esc(t.name)} ${r.resources[t.id]}</span>`).join('')}</div>` : ''}
    ${Object.keys(r.livestock || {}).length ? `<h3>Livestock, ${world.farming.year}</h3><div class="key">${world.farming.species.filter(s => r.livestock[s.id]).map(s => `<span style="--c:#b89750">${s.name} ${num(r.livestock[s.id])}</span>`).join('')}</div>` : ''}
    ${places.length ? `<h3>Places</h3><ul>${places.map(s => `<li data-site="${s.index}"><span>${esc(s.name)}</span><small>${SITE_CATS[s.cat].name}</small></li>`).join('')}</ul>` : ''}
    ${cities.length ? `<h3>Cities over 20,000</h3><ul>${cities.map(c => `<li data-city="${c.id}"><span>${c.capital_of ? '◆ ' : ''}${esc(c.name)}</span><small>${num(c.population)}${c.population_year ? ` (${c.population_year})` : ''}</small></li>`).join('')}</ul>` : ''}
    <div class="note">Region figures are official statistics for 2025. A city marked with a year other than 2025 has no city administration of its own, so its population is an older Wikidata figure.</div>`);
  if (fly) map.flyTo(r.label[0], r.label[1], Math.max(map.minZ, Math.min(1.5, 0.62 * Math.min(map.vw / (r.span[0] + 200), map.vh / (r.span[1] + 200)))));
}
function showCity(c) {
  const r = world.regionById[c.region];
  map.select(r);
  const role = c.national_capital ? 'Capital of Kazakhstan' : c.capital_of && !r.city ? `Capital of ${r.name}` : c.republican ? 'City of republican significance' : 'City';
  openPanel(`<h2>${esc(c.name)}</h2><div class="sub">${[c.name_kk, c.name_ru].filter((v, k, a) => v && a.indexOf(v) === k).map(esc).join(' · ')}</div>
    <dl>
      <dt>Role</dt><dd>${esc(role)}</dd>
      <dt>Population</dt><dd>${num(c.population)}${c.population_year ? ` <small>(${c.population_year})</small>` : ''}</dd>
      <dt>Counted as</dt><dd>${c.population_source === 'bns' ? esc(c.population_scope) : 'town (Wikidata)'}</dd>
      <dt>Rank</dt><dd>${c.rank + 1} of ${world.cities.length}</dd>
      <dt>Region</dt><dd><a class="link" data-region="${r.id}">${esc(r.name)}</a></dd>
      ${c.elevation !== null ? `<dt>Elevation</dt><dd>${num(c.elevation)} m</dd>` : ''}
      ${c.landmarks.length ? `<dt>${c.landmarks.length > 1 ? 'Landmarks' : 'Landmark'}</dt><dd>${c.landmarks.map(m => esc(m.name)).join('<br>')}</dd>` : ''}
      <dt>Position</dt><dd>${c.lat.toFixed(2)}° N, ${c.lon.toFixed(2)}° E</dd>
    </dl>
    <div class="note">${c.population_source === 'bns' ? (c.population_scope === 'city' ? 'Official figure for the end of the year.' : 'Official figure for the city administration at the end of the year, which can include nearby settlements.') : 'This town has no city administration of its own in the official tables, so the figure is from Wikidata and may be old.'}</div>`);
  map.flyTo(c.x, c.y, Math.max(map.cam.z, 1.1));
}
map.on('click', cell => {
  if (cell < 0 || world.owner[cell] < 0) { closePanel(); return; }
  showRegion(world.regions[world.owner[cell]], false);
});

// ----- lenses and legend -----
const legend = $('#legend');
const statLens = Object.fromEntries(STAT_LENSES.map(l => [l.id, l]));
const legends = {
  ...Object.fromEntries(STAT_LENSES.map(l => [l.id, () => `<span class="cap">${l.name} by ${l.district ? 'district' : 'region'}, ${l.unit}${l.log ? ' (log scale)' : ''}</span>${l.capped ? 'under ' : ''}${l.format(l.domain[0])}<div class="grad" style="background:linear-gradient(90deg, ${css(l.ramp[0])}, ${css(l.ramp[1])})"></div>${l.capped ? 'over ' : ''}${l.format(l.domain[1])}`])),
  elevation: () => ELEV_RAMP.map(([m, c]) => `<span style="--c:${css(c)}">${m < 0 ? 'below sea level' : num(m) + ' m'}</span>`).join(''),
  cover: () => world.covers.map(k => `<span style="--c:${css(COVER[k].rgb)}">${COVER[k].name}</span>`).join(''),
};
$('#dock').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.layer) { map.setLayer(b.dataset.layer, b.classList.toggle('on')); return; }
  document.querySelectorAll('#dock button[data-lens]').forEach(x => x.classList.toggle('on', x === b));
  map.setLens(b.dataset.lens); drawMini();
  legend.hidden = !legends[b.dataset.lens];
  if (!legend.hidden) legend.innerHTML = legends[b.dataset.lens]();
});

// ----- minimap -----
const mini = $('#minimap'), mctx = mini.getContext('2d');
function drawMini() {
  const k = mini.width / world.width, h = world.height * k;
  mctx.fillStyle = '#0b1220'; mctx.fillRect(0, 0, mini.width, mini.height);
  const oy = (mini.height - h) / 2;
  mctx.imageSmoothingQuality = 'high'; mctx.drawImage(map.base(map.lens), 0, oy, mini.width, h);
  const [x0, y0] = map.toWorld(0, 0), [x1, y1] = map.toWorld(map.vw, map.vh);
  mctx.strokeStyle = '#fff'; mctx.lineWidth = 1.5;
  mctx.strokeRect(Math.max(1, x0 * k), Math.max(1, y0 * k + oy), Math.min(mini.width - 2, (x1 - x0) * k), Math.min(mini.height - 2, (y1 - y0) * k));
}
const miniGo = e => {
  const r = mini.getBoundingClientRect(), k = mini.width / world.width, oy = (mini.height - world.height * k) / 2;
  map.cam.x = (e.clientX - r.left) * (mini.width / r.width) / k; map.cam.y = ((e.clientY - r.top) * (mini.height / r.height) - oy) / k;
  map.clamp(); map.invalidate();
};
mini.addEventListener('pointerdown', e => { mini.setPointerCapture(e.pointerId); miniGo(e); });
mini.addEventListener('pointermove', e => { if (e.buttons) miniGo(e); });

// ----- zoom buttons and scale bar -----
$('#zoom-in').onclick = () => map.zoomAt(map.vw / 2, map.vh / 2, 1.5);
$('#zoom-out').onclick = () => map.zoomAt(map.vw / 2, map.vh / 2, 1 / 1.5);
const scaleBar = $('#scale span'), scaleText = $('#scale b');
function drawScale() {
  const pxPerKm = world.units_per_km * map.cam.z;
  const km = [1000, 500, 200, 100, 50, 20, 10].find(k => k * pxPerKm <= 130) || 10;
  scaleBar.style.width = Math.round(km * pxPerKm) + 'px'; scaleText.textContent = km + ' km';
}

map.on('camera', () => { placeBanners(); drawMini(); drawScale(); });
map.invalidate();

// ----- search -----
const input = $('#search'), results = $('#results');
const index = [...world.regions.map(r => ({ kind: 'Region', name: r.short, alt: [r.name_kk, r.name_ru], go: () => showRegion(r, true) })),
  ...world.cities.map(c => ({ kind: short(c.population), name: c.name, alt: [c.name_kk, c.name_ru], go: () => showCity(c) })),
  ...world.sites.map(s => ({ kind: SITE_CATS[s.cat].name, name: s.name, alt: [], go: () => flySite(s) })),
  ...world.transport.airports.map(a => ({ kind: 'Airport', name: a.name, alt: [a.iata, a.city], go: () => flySite(a) }))];
let hits = [], cur = 0;
function search() {
  const q = input.value.trim().toLowerCase();
  hits = q ? index.filter(it => [it.name, ...it.alt].some(s => s && s.toLowerCase().includes(q))).sort((a, b) => a.name.toLowerCase().indexOf(q) - b.name.toLowerCase().indexOf(q)).slice(0, 9) : [];
  cur = 0; results.hidden = !hits.length;
  results.innerHTML = hits.map((h, k) => `<li class="${k ? '' : 'on'}" data-k="${k}"><span>${esc(h.name)}</span><small>${h.kind}</small></li>`).join('');
}
const pick = k => { if (hits[k]) { hits[k].go(); input.value = ''; results.hidden = true; input.blur(); } };
input.addEventListener('input', search);
input.addEventListener('keydown', e => {
  if (e.key === 'Enter') pick(cur);
  else if (e.key === 'Escape') { input.value = ''; results.hidden = true; input.blur(); }
  else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); cur = (cur + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % Math.max(1, hits.length); results.querySelectorAll('li').forEach((li, k) => li.classList.toggle('on', k === cur)); }
});
results.addEventListener('pointerdown', e => { const li = e.target.closest('li'); if (li) { e.preventDefault(); pick(+li.dataset.k); } });
input.addEventListener('blur', () => setTimeout(() => { results.hidden = true; }, 120));

// ----- sources, reset, keys -----
const dlg = $('#sources');
$('#btn-sources').onclick = () => {
  dlg.innerHTML = `<h2>Sources</h2><p>Every number and shape on this map comes from one of these public datasets. Each hex is ${world.grid.hex_km} km across (about ${num(world.grid.hex_area_km2)} km²).</p>` +
    world.sources.map(s => `<article><h3>${esc(s.title)}</h3><div>${esc(s.publisher)} · ${esc(s.license)} · retrieved ${s.retrieved} · <a href="${esc(s.homepage)}" target="_blank" rel="noopener">website</a></div>
      <div>Used for: ${s.used_for.map(esc).join(', ')}.${s.note ? ' ' + esc(s.note) : ''}</div></article>`).join('') +
    `<form method="dialog"><button>Close</button></form>`;
  dlg.showModal();
};
$('#btn-home').onclick = () => { closePanel(); map.flyTo(map.home.x, map.home.y, map.home.z); };
window.addEventListener('keydown', e => {
  if (e.target === input) return;
  if (e.key === '/') { e.preventDefault(); input.focus(); }
  else if (e.key === 'Escape') closePanel();
  else if (e.key === '+' || e.key === '=') map.zoomAt(map.vw / 2, map.vh / 2, 1.3);
  else if (e.key === '-') map.zoomAt(map.vw / 2, map.vh / 2, 1 / 1.3);
});
window.kzmap = { map, world };

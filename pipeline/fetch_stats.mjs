// Downloads official statistics from the Bureau of National Statistics' Taldau API into raw/taldau/.
// API description: https://taldau.stat.gov.kz/en/Api/Dev
// Usage: node pipeline/fetch_stats.mjs   (re-running skips files that already exist)
import { mkdir, writeFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'raw', 'taldau');
await mkdir(OUT, { recursive: true });
const UA = 'hexmap-builder/0.1', KZ = 741880, ANNUAL = 7;

async function api(lang, query) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(`https://taldau.stat.gov.kz/${lang}/Api/${query}`, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(90000) });
      return JSON.parse(await res.text());
    } catch (e) {
      if (attempt >= 4) throw new Error(`${query}: ${e.message}`);
      await new Promise(r => setTimeout(r, 3000 * attempt));
    }
  }
}
// One level of an indicator's tree: the children of `parent` along the dimension that `term` belongs to.
async function level(file, s, parent, lang = 'en') {
  const dest = path.join(OUT, file + '.json');
  try { if ((await stat(dest)).size > 2) return; } catch {}
  const q = `GetIndexTreeData?p_measure_id=1&p_index_id=${s.index}&p_period_id=${ANNUAL}&p_terms=${s.terms.join(',')}&p_term_id=${s.term}&p_dicIds=${s.dics}&idx=${s.idx}&p_parent_id=${parent}`;
  const rows = await api(lang, q);
  if (!Array.isArray(rows)) throw new Error(file + ': unexpected response');
  await writeFile(dest, JSON.stringify({ indicator: s.index, query: q, retrieved: new Date().toISOString(), rows }));
  console.log('  got', file, rows.length, 'rows');
  await new Promise(r => setTimeout(r, 250));
}

// Indicator definitions: ids and dimension lists as returned by GetSegmentList.
const POP = { index: 77703362, terms: [KZ, 741917, 20288064, 741935], term: KZ, dics: '67,749,4381,576', idx: 0 };   // population at the end of the period
const GRP = { index: 2709379, terms: [KZ], term: KZ, dics: '67', idx: 0 };                                           // GDP by production method (regional = GRP), tenge
const UNEMP = { index: 702944, terms: [KZ, 741917, 741935, 3805694, 4197331], term: KZ, dics: '67,749,576,1773,1793', idx: 0 }; // unemployment rate, %
const WAGE = { index: 702972, terms: [KZ, 741885, 741917, 3629946, 741935], term: KZ, dics: '68,859,776,2813,576', idx: 5 };    // average monthly nominal wage, tenge
const ACT = 741885, INDUSTRY = 741340; // "Total" of the economic-activity dimension, and its "Industry" group
const jobs = region => ({ index: 702840, terms: [region, 741917, 741935, 3805694, 4197331, ACT], term: ACT, dics: '67,749,576,1773,1793,3028', idx: 0 }); // employed population

for (const [name, s] of [['population', POP], ['grp', GRP], ['unemployment', UNEMP], ['wage', WAGE]]) {
  await level(name + '_national', s, '');
  await level(name + '_regions', s, KZ);
}
await level('population_regions_kk', POP, KZ, 'kk');
const regions = JSON.parse(await (await import('node:fs/promises')).readFile(path.join(OUT, 'population_regions.json'), 'utf8')).rows.map(r => r.id);
for (const id of [KZ, ...regions]) {
  if (id !== KZ) await level(`population_districts_${id}`, POP, id, 'kk'); // Kazakh names match the city list best
  await level(`jobs_${id}`, jobs(id), ACT);
  await level(`jobs_industry_${id}`, jobs(id), INDUSTRY);
}
// People in work by level of education, national and for each region.
const EDU = 3805694; // "Total" of the education dimension
for (const id of [KZ, ...regions]) await level(`education_${id}`, { ...jobs(id), term: EDU }, EDU);

// Livestock at the end of the year, all categories of farms, by species.
const SPECIES = { cattle: 17826311, sheep_goats: 17826314, horses: 17825765, camels: 17825830, pigs: 17826092 };
for (const [name, id] of Object.entries(SPECIES)) {
  const s = { index: 701328, terms: [KZ, 450122, 679491, id], term: KZ, dics: '68,488,524,2946', idx: 2 };
  await level(`livestock_${name}_national`, s, '');
  await level(`livestock_${name}_regions`, s, KZ);
}

// Average exchange rate, to show tenge figures in US dollars.
{
  const dest = path.join(OUT, 'exchange_rate.json');
  try { await stat(dest); } catch {
    const res = await fetch('https://api.worldbank.org/v2/country/KAZ/indicator/PA.NUS.FCRF?format=json&mrnev=5', { headers: { 'User-Agent': UA } });
    await writeFile(dest, await res.text()); console.log('  got exchange_rate');
  }
}
console.log('done');

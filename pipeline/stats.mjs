// Official statistics from the Bureau of National Statistics (Taldau), read from raw/taldau/.
// applyOfficialStats() fills regions, cities and the nation in place and returns a short report.
import { readFileSync } from 'node:fs';
import path from 'node:path';

export const TALDAU_REGION = { 247783: 'KZ-11', 248875: 'KZ-15', 250502: 'KZ-19', 252311: 'KZ-23', 253160: 'KZ-27', 255577: 'KZ-31', 256619: 'KZ-35', 258742: 'KZ-39', 260099: 'KZ-43', 260907: 'KZ-47',
  263009: 'KZ-55', 264023: 'KZ-59', 264990: 'KZ-63', 268012: 'KZ-71', 268020: 'KZ-75', 20242100: 'KZ-79', 20243032: 'KZ-61', 77208139: 'KZ-33', 77208140: 'KZ-62', 77208141: 'KZ-10' };
const NATIONAL = 741880;

export const INDUSTRIES = { agriculture: 'Agriculture, forestry and fishing', mining: 'Mining and quarrying', manufacturing: 'Manufacturing', utilities: 'Electricity, gas and heat', water: 'Water supply and waste',
  construction: 'Construction', trade: 'Wholesale and retail trade', transport: 'Transport and warehousing', hospitality: 'Accommodation and food', information: 'Information and communication',
  finance: 'Finance and insurance', real_estate: 'Real estate', professional: 'Professional, scientific and technical', admin: 'Administrative and support services', public: 'Public administration and defence',
  education: 'Education', health: 'Health and social work', arts: 'Arts, entertainment and recreation', other: 'Other services' };
const JOB_KEYS = [[/^Agriculture/, 'agriculture'], [/^Mining/, 'mining'], [/^Manufacturing/, 'manufacturing'], [/^Supply of electricity/, 'utilities'], [/^Water supply/, 'water'], [/^Construction/, 'construction'],
  [/^Wholesale/, 'trade'], [/^Transport/, 'transport'], [/^Providing accommodation/, 'hospitality'], [/^Information/, 'information'], [/^Financial/, 'finance'], [/^Real estate/, 'real_estate'],
  [/^Professional/, 'professional'], [/^Administrative/, 'admin'], [/^Public Administration/, 'public'], [/^Education/, 'education'], [/^Healthcare/, 'health'], [/^Arts/, 'arts'], [/^Provision of other/, 'other']];

// Civ-style yields, counted in workers except gold.
export const YIELDS = [
  { key: 'food', label: 'Food', unit: 'workers', color: '#8fca55', industries: ['agriculture'], description: 'People working in agriculture, forestry and fishing.' },
  { key: 'production', label: 'Production', unit: 'workers', color: '#e09a4a', industries: ['mining', 'manufacturing', 'utilities', 'water', 'construction'], description: 'People working in mining, manufacturing, utilities and construction.' },
  { key: 'science', label: 'Science', unit: 'workers', color: '#7fb6f0', industries: ['education', 'professional'], description: 'People working in education and in professional, scientific and technical activities.' },
  { key: 'culture', label: 'Culture', unit: 'workers', color: '#c59bea', industries: ['arts', 'hospitality'], description: 'People working in arts, entertainment and recreation, and in accommodation and food services.' },
  { key: 'gold', label: 'Gold', unit: 'tenge', color: '#f1cf6b', industries: [], description: 'Gross regional product: the value added produced in a year.' },
];

export function applyOfficialStats(RAW, regions, cities, nation) {
  const td = f => JSON.parse(readFileSync(path.join(RAW, 'taldau', f + '.json'), 'utf8')).rows;
  const latest = row => {
    const keys = Object.keys(row).filter(k => /^y\d+$/.test(k) && row[k] !== '' && row[k] !== null).sort((a, b) => a.slice(3).localeCompare(b.slice(3)));
    const k = keys.pop();
    return k ? { value: +row[k], year: +k.slice(3) } : null;
  };
  const jobsOf = id => {
    const jobs = {}; let year = 0;
    for (const row of [...td('jobs_' + id), ...td('jobs_industry_' + id)]) {
      const key = (JOB_KEYS.find(j => j[0].test(row.text)) || [])[1], l = latest(row);
      if (key && l) { jobs[key] = Math.round(l.value); year = Math.max(year, l.year); }
    }
    return { jobs, year, employed: Object.values(jobs).reduce((s, v) => s + v, 0) };
  };
  // people in work by level of education (labour force survey); the old "secondary vocational (special)" row has no current figure
  const educationOf = id => {
    const out = {}; let year = 0;
    for (const row of td('education_' + id)) {
      const l = latest(row), key = /^Higher/.test(row.text) ? 'higher' : /^Technical/.test(row.text) ? 'vocational' : /^Primary/.test(row.text) ? 'school' : null;
      if (key && l && l.year >= 2024) { out[key] = Math.round(l.value); year = Math.max(year, l.year); }
    }
    const total = (out.higher || 0) + (out.vocational || 0) + (out.school || 0);
    return { ...out, year, higher_pct: +(100 * out.higher / total).toFixed(1), vocational_pct: +(100 * out.vocational / total).toFixed(1), school_pct: +(100 * out.school / total).toFixed(1) };
  };
  const yieldsOf = (jobs, gold) => Object.fromEntries(YIELDS.map(y => [y.key, y.key === 'gold' ? gold : y.industries.reduce((s, k) => s + (jobs[k] || 0), 0)]));
  const rates = Object.fromEntries(JSON.parse(readFileSync(path.join(RAW, 'taldau', 'exchange_rate.json'), 'utf8'))[1].map(d => [+d.date, d.value]));
  const usd = l => rates[l.year] ? Math.round(l.value / rates[l.year]) : null;
  const byRegion = f => Object.fromEntries(td(f).filter(r => TALDAU_REGION[r.id]).map(r => [TALDAU_REGION[r.id], latest(r)]));
  const pop = byRegion('population_regions'), grp = byRegion('grp_regions'), wage = byRegion('wage_regions'), unemp = byRegion('unemployment_regions');
  const taldauId = Object.fromEntries(Object.entries(TALDAU_REGION).map(([k, v]) => [v, k]));
  const norm = s => (s || '').toUpperCase().replace(/\s+(ҚАЛАСЫ|АУЫЛЫ|СТАНЦИЯСЫ|Қ\.Ә\.)$/, '').replace(/\s+/g, ' ').trim();

  let matched = 0; const unmatched = [];
  for (const r of regions) {
    const j = jobsOf(taldauId[r.id]), g = grp[r.id], p = pop[r.id];
    Object.assign(r, {
      population: Math.round(p.value), population_year: p.year, population_note: 'end of year',
      employed: j.employed, jobs: j.jobs, jobs_year: j.year,
      grp_tenge: g.value, grp_usd: usd(g), grp_year: g.year, grp_per_capita_usd: usd(g) ? Math.round(usd(g) / p.value) : null,
      wage_tenge: Math.round(wage[r.id].value), wage_usd: usd(wage[r.id]), wage_year: wage[r.id].year,
      unemployment_pct: unemp[r.id].value, unemployment_year: unemp[r.id].year,
      yields: yieldsOf(j.jobs, g.value), education: educationOf(taldauId[r.id]),
    });
    // A city's figure is its "city administration" row in the region's district list, matched on the Kazakh name.
    const admins = td('population_districts_' + taldauId[r.id]).filter(d => /Қ\.Ә\.$/.test(d.text)).map(d => ({ name: norm(d.text), ...latest(d) }));
    for (const c of cities.filter(c => c.region === r.id)) {
      const a = r.city ? { value: p.value, year: p.year } : admins.find(a => a.name === norm(c.name_kk)) || admins.find(a => !a.used && a.name.length >= 6 && norm(c.name_kk).length >= 6 && (a.name.startsWith(norm(c.name_kk)) || norm(c.name_kk).startsWith(a.name)));
      if (a) { a.used = true; matched++; Object.assign(c, { population: Math.round(a.value), population_year: a.year, population_source: 'bns', population_scope: r.city ? 'city' : 'city administration' }); }
      else c.population_source = 'wikidata';
    }
    for (const a of admins) if (!a.used && a.value >= 20000) unmatched.push(`${r.id} ${a.name} ${a.value}`);
  }
  cities.sort((a, b) => b.population - a.population);

  const j = jobsOf(NATIONAL), p = latest(td('population_national')[0]), gdp = latest(td('grp_national')[0]), w = latest(td('wage_national')[0]), un = latest(td('unemployment_national')[0]);
  delete nation.workers; delete nation.labour_force;
  Object.assign(nation, {
    population: { value: Math.round(p.value), year: p.year, note: 'end of year' },
    gdp_tenge: { value: gdp.value, year: gdp.year }, gdp_usd: { value: usd(gdp), year: gdp.year }, gdp_per_capita_usd: { value: Math.round(usd(gdp) / p.value), year: gdp.year },
    exchange_rate: { value: rates[gdp.year], year: gdp.year, note: 'Tenge per US dollar, yearly average (World Bank).' },
    wage_tenge: { value: Math.round(w.value), year: w.year }, wage_usd: { value: usd(w), year: w.year },
    unemployment_pct: { value: un.value, year: un.year }, employed: { value: j.employed, year: j.year },
    jobs: j.jobs, jobs_year: j.year, education: educationOf(NATIONAL), yields: yieldsOf(j.jobs, gdp.value), yield_defs: YIELDS, industries: INDUSTRIES,
  });
  return {
    matched, unmatched,
    populationSum: regions.reduce((s, r) => s + r.population, 0),
    grpShare: +(regions.reduce((s, r) => s + r.grp_tenge, 0) / gdp.value).toFixed(3),
    jobsSum: regions.reduce((s, r) => s + r.employed, 0),
  };
}

#!/usr/bin/env node
// icarus find   companies that just raised (SEC Form D), matched to your ICP, with a one-line opener
// icarus score  score your own CSV of companies against your ICP
import fs from 'node:fs';
import { scoreIcp } from './icp.mjs';
import { formDDocUrl, formDSearchUrl, industryFits, parseFormD, parseFormDSearch } from './formd.mjs';
import { parseCsv, toCsv } from './csv.mjs';
import { opener } from './opener.mjs';

const HELP = `icarus: find companies worth calling, and why

  icarus find  --icp icp.json [--days 14] [--limit 25] [--skip do-not-contact.csv] [--out leads.csv]
  icarus score --icp icp.json --in companies.csv [--out scored.csv]

find reads public SEC filings. The SEC asks callers to identify themselves, so set your email first:
  export ICARUS_CONTACT="you@company.com"
It never sends messages. You read every line and send it yourself.`;

export function args(argv) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith('--')) { o._.push(argv[i]); continue; }
    const next = argv[i + 1];
    if (next && !next.startsWith('--')) { o[argv[i].slice(2)] = next; i++; } else o[argv[i].slice(2)] = true;
  }
  return o;
}
export function readIcp(raw) {
  const list = (v) => (Array.isArray(v) ? v.map(String).map((s) => s.trim()).filter(Boolean) : []);
  const icp = { name: String(raw.name || 'my ICP'), industries: list(raw.industries), regions: list(raw.regions), titles: list(raw.titles), exclude: list(raw.exclude), question: String(raw.question || ''), employeeMin: raw.employeeMin, employeeMax: raw.employeeMax, confirmed: true };
  if (!icp.industries.length) throw new Error('Your ICP needs at least one industry, for example "software".');
  return icp;
}
const key = (s) => String(s || '').toLowerCase().replace(/\b(inc|llc|ltd|corp|co)\b|[^a-z0-9]/g, '');
const day = (d) => d.toISOString().slice(0, 10);

export async function find({ icp, days = 14, limit = 25, skip = new Set(), contact, get, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), now = new Date() }) {
  if (!/^\S+@\S+\.\S+$/.test(contact || '')) throw new Error('Set ICARUS_CONTACT to your email first. The SEC asks every caller to identify itself.');
  const headers = { 'User-Agent': `icarus-open (${contact})` };
  const read = get || (async (url) => { let r = await fetch(url, { headers }); if (r.status >= 500) { await sleep(3000); r = await fetch(url, { headers }); } if (!r.ok) throw new Error(`The SEC answered ${r.status}. Wait a minute and try again.`); return r.text(); });
  const states = icp.regions.filter((r) => /^[A-Z]{2}$/.test(r));
  const hits = parseFormDSearch(await read(formDSearchUrl(states, day(new Date(now - days * 864e5)), day(now))));
  const rows = [];
  for (const h of hits.slice(0, limit * 3)) {
    if (rows.length >= limit) break;
    if (skip.has(key(h.name))) continue;
    await sleep(1000); // one request a second, well under the SEC limit
    let f; try { f = parseFormD(await read(formDDocUrl(h)), formDDocUrl(h)); } catch { continue; }
    if (!f || !f.people.length || !industryFits(icp, f.industry) || icp.exclude.some((x) => key(x) && key(f.company + f.industry).includes(key(x)))) continue;
    const want = icp.titles.map((t) => t.toLowerCase());
    const who = f.people.find((p) => want.some((t) => (p.title || '').toLowerCase().includes(t))) || f.people.find((p) => p.roles.includes('Executive Officer')) || f.people[0];
    rows.push({ company: f.company, person: who.name, title: who.title || '', city: f.city, state: f.state, industry: f.industry, filed: h.fileDate, why: `Filed a raise with the SEC on ${h.fileDate}`, opener: opener({ first: who.name.split(' ')[0], company: f.company, question: icp.question }), source: f.url });
  }
  return rows;
}
export function score(rows, icp) {
  return rows.map((r) => {
    const res = scoreIcp({ name: r.company || r.name || '', description: r.description, employeeCount: r.employees ? Number(r.employees) : null, address: r.address || r.location }, icp);
    return { ...r, score: res.score, fit: res.band, why: res.checks.map((c) => c.reason).join(' ') };
  }).sort((a, b) => b.score - a.score);
}
export async function main() {
  const a = args(process.argv.slice(2)), cmd = a._[0];
  if (!cmd || a.help) return console.log(HELP);
  if (!a.icp || a.icp === true) throw new Error('Add --icp with the path to your ICP file. There is one in examples/icp.json.');
  const icp = readIcp(JSON.parse(fs.readFileSync(a.icp, 'utf8')));
  let rows;
  if (cmd === 'find') {
    const skip = new Set(a.skip ? parseCsv(fs.readFileSync(a.skip, 'utf8')).map((r) => key(r.company)) : []);
    rows = await find({ icp, days: Math.min(90, Number(a.days) || 14), limit: Math.min(100, Number(a.limit) || 25), skip, contact: process.env.ICARUS_CONTACT });
  } else if (cmd === 'score') rows = score(parseCsv(fs.readFileSync(a.in, 'utf8')), icp);
  else throw new Error(`Unknown command "${cmd}". Run icarus --help.`);
  if (a.out) { fs.writeFileSync(a.out, toCsv(rows)); console.log(`${rows.length} companies written to ${a.out}`); }
  else for (const r of rows) console.log(`\n${r.company}${r.person ? `, ${r.person} (${r.title})` : ''}${r.score != null ? `  ${r.score}/100 ${r.fit}` : ''}\n  Why: ${r.why}${r.opener ? `\n  Say: ${r.opener}` : ''}${r.source ? `\n  Source: ${r.source}` : ''}`);
}
if (process.argv[1] && fs.realpathSync(process.argv[1]) === new URL(import.meta.url).pathname) main().catch((e) => { console.error(e.message); process.exitCode = 1; });

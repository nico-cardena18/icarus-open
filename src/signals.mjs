import { hasPhrase } from './text.mjs';
const DAY = 864e5;

/** Rules are data, so each industry can write its own. See examples/it-docs/signals.json. */
export function validateRules(rules) {
  const ids = new Set();
  for (const r of rules) {
    if (!r.id || ids.has(r.id)) throw new Error(`Every signal needs its own id. Problem: ${r.id ?? '(missing)'}`);
    if (!Array.isArray(r.any) || !r.any.length) throw new Error(`Signal "${r.id}" needs a list of words in "any".`);
    if (!(r.weight > 0)) throw new Error(`Signal "${r.id}" needs a weight above 0.`);
    if (!r.why) throw new Error(`Signal "${r.id}" needs a "why" in plain words.`);
    ids.add(r.id);
  }
  return rules;
}

const quote = (t, at, len) => t.slice(Math.max(0, at - 90), at + len + 90).replace(/\s+/g, ' ').trim();

/** Find each rule in public posts. A hit always carries the exact words and a link, so you can check it. */
export function findHits(posts, rules) {
  const hits = [];
  for (const p of posts) {
    const text = `${p.title}. ${p.text}`;
    for (const r of rules) {
      if (r.none?.some(t => hasPhrase(text, t))) continue;
      const terms = r.any.filter(t => hasPhrase(text, t));
      if (!terms.length || (r.all ?? []).some(t => !hasPhrase(text, t))) continue;
      const m = hasPhrase(text, terms[0]);
      hits.push({ company: p.company, rule: r.id, why: r.why, terms, quote: quote(text, m.index, m[0].length), url: p.url, title: p.title, date: p.date });
    }
  }
  return hits;
}

/** Newer counts more (half as much every `halfLife` days). The same rule only counts once per company. */
export function rank(hits, rules, { now = Date.now(), halfLife = 21, weights = {} } = {}) {
  const w = Object.fromEntries(rules.map(r => [r.id, weights[r.id] ?? r.weight])), by = new Map();
  for (const h of hits) {
    const age = h.date ? Math.max(0, (now - Date.parse(h.date)) / DAY) : halfLife, score = w[h.rule] * 0.5 ** (age / halfLife);
    const c = by.get(h.company) ?? { company: h.company, best: {} };
    if (!c.best[h.rule] || c.best[h.rule].score < score) c.best[h.rule] = { ...h, score };
    by.set(h.company, c);
  }
  return [...by.values()].map(c => { const hs = Object.values(c.best).sort((a, b) => b.score - a.score); return { company: c.company, score: +hs.reduce((s, h) => s + h.score, 0).toFixed(2), hits: hs }; }).sort((a, b) => b.score - a.score);
}

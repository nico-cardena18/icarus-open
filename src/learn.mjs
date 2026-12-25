/** Wilson interval: the range the true reply rate is probably in. Honest with small numbers. */
export function interval(replies, sent, z = 1.96) {
  if (!sent) return [0, 1];
  const p = replies / sent, d = 1 + z * z / sent, mid = p + z * z / (2 * sent), half = z * Math.sqrt(p * (1 - p) / sent + z * z / (4 * sent * sent));
  return [Math.max(0, (mid - half) / d), Math.min(1, (mid + half) / d)];
}

/** Group outcomes by any field: rule, opener, channel, industry. */
export function compare(log, field, { min = 30 } = {}) {
  const g = {};
  for (const r of log) { if (r[field] == null) continue; const x = g[r[field]] ??= { key: r[field], sent: 0, replies: 0, meetings: 0 }; x.sent++; if (r.reply) x.replies++; if (r.meeting) x.meetings++; }
  const rows = Object.values(g).map(x => ({ ...x, rate: x.replies / x.sent, range: interval(x.replies, x.sent), enough: x.sent >= min })).sort((a, b) => b.range[0] - a.range[0]);
  const ok = rows.filter(r => r.enough), [a, b] = ok;
  let verdict = `Too early to say. Send at least ${min} of each before you compare.`;
  if (ok.length >= 2) verdict = a.range[0] > b.range[1] ? `"${a.key}" is beating "${b.key}".` : 'No clear winner yet. The gap could be luck.';
  return { rows, verdict };
}

/** Move signal weights toward what earns replies. Small samples barely move them, and nothing moves more than 2x either way. */
export function tuneWeights(log, rules, { prior = 50 } = {}) {
  const base = log.length ? log.filter(r => r.reply).length / log.length : 0, out = {};
  for (const r of rules) {
    const mine = log.filter(x => x.rule === r.id);
    const rate = (mine.filter(x => x.reply).length + base * prior) / (mine.length + prior);
    out[r.id] = +(r.weight * (base ? Math.min(2, Math.max(0.5, rate / base)) : 1)).toFixed(2);
  }
  return out;
}

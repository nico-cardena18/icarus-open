export function parseCsv(text) {
  const rows = []; let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += c; }
    else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [head, ...rest] = rows.filter((r) => r.some((x) => x.trim()));
  return (rest || []).map((r) => Object.fromEntries(head.map((h, i) => [h.trim().toLowerCase(), r[i] ?? ''])));
}
// A cell that starts with = + - @ runs as a formula in Excel and Sheets, so it is written as text.
const safe = (v) => { const s = String(v ?? ''); const t = typeof v !== 'number' && /^[=+\-@\t\r]/.test(s) ? `'${s}` : s; return /[",\n\r]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t; };
export function toCsv(rows) { if (!rows.length) return ''; const head = Object.keys(rows[0]); return [head.join(','), ...rows.map((r) => head.map((h) => safe(r[h])).join(','))].join('\n') + '\n'; }

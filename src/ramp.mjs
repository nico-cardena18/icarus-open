/** A slow start for new mailboxes. Real one-to-one messages only: no fake warm-up traffic. */
export function ramp({ mailboxes = 2, start = 5, cap = 25, weeks = 6 } = {}) {
  if (cap > 50) throw new Error('Keep it at 50 or fewer a day for each mailbox.');
  return Array.from({ length: weeks }, (_, i) => { const each = Math.min(cap, Math.round(start + (cap - start) * i / Math.max(1, weeks - 2))); return { week: i + 1, each, total: each * mailboxes }; });
}
/** Should you stop today? Google asks senders to stay under 0.1% spam reports and never reach 0.3%. */
export function health({ sent, bounced = 0, spam = 0 }) {
  if (!sent) return { ok: true, why: 'Nothing sent yet.' };
  if (spam / sent >= 0.003) return { ok: false, why: 'Stop. Spam reports reached 0.3%.' };
  if (sent >= 50 && bounced / sent > 0.02) return { ok: false, why: 'Stop. More than 2% bounced. Clean the list first.' };
  if (spam / sent >= 0.001) return { ok: true, why: 'Slow down. Spam reports passed 0.1%.' };
  return { ok: true, why: 'Fine to keep going.' };
}

const DAY = 864e5;
/** What needs you now, from your own files. Oldest first. */
export function today({ queue = [], log = [], suppressed = {} }, { now = Date.now(), wait = 3 } = {}) {
  const blocked = to => { const k = to.trim().toLowerCase(); return k in suppressed || k.split('@')[1] in suppressed; };
  const age = x => Math.floor((now - Date.parse(x.at)) / DAY), q = queue.filter(x => !blocked(x.to));
  return {
    read: q.filter(x => x.state === 'draft').map(x => ({ id: x.id, to: x.to })),
    send: q.filter(x => x.state === 'approved').map(x => ({ id: x.id, to: x.to })),
    follow: log.filter(x => !x.reply && !blocked(x.to) && age(x) >= wait && !q.some(m => m.to.toLowerCase() === x.to.toLowerCase() && +m.id > +x.id)).map(x => ({ id: x.id, to: x.to, days: age(x) })).sort((a, b) => b.days - a.days),
    book: log.filter(x => x.reply && !x.meeting && !blocked(x.to)).map(x => ({ id: x.id, to: x.to })),
  };
}

import fs from 'node:fs';
import path from 'node:path';
const key = s => s.trim().toLowerCase();

/** Everything lives in plain files in your own folder. Nothing is uploaded. */
export class Store {
  constructor(dir) { this.dir = dir; fs.mkdirSync(dir, { recursive: true }); }
  file(n) { return path.join(this.dir, n); }
  read(n, d) { return fs.existsSync(this.file(n)) ? JSON.parse(fs.readFileSync(this.file(n), 'utf8')) : d; }
  write(n, v) { const t = this.file(n + '.tmp'); fs.writeFileSync(t, JSON.stringify(v, null, 2)); fs.renameSync(t, this.file(n)); }

  suppress(who, why = 'asked to stop') { const s = this.read('suppressed.json', {}); s[key(who)] = why; this.write('suppressed.json', s); }
  blocked(to) { const s = this.read('suppressed.json', {}), k = key(to), dom = k.split('@')[1]; return s[k] ?? (dom && s[dom]) ?? null; }

  add(m) {
    if (!m.to || !m.text) throw new Error('A message needs "to" and "text".');
    const no = this.blocked(m.to); if (no) throw new Error(`${m.to} is on your do-not-contact list: ${no}`);
    const q = this.read('queue.json', []);
    if (q.some(x => key(x.to) === key(m.to) && x.step === (m.step ?? 1))) throw new Error(`${m.to} already has step ${m.step ?? 1}.`);
    const row = { id: String(q.reduce((a, x) => Math.max(a, +x.id), 0) + 1), step: 1, ...m, state: 'draft' };
    this.write('queue.json', [...q, row]); return row;
  }
  /** A person approves the exact text. Change the text and it goes back to draft. */
  approve(id, text) {
    const q = this.read('queue.json', []), r = q.find(x => x.id === String(id)); if (!r) throw new Error(`No message ${id}.`);
    if (text !== r.text) { r.text = text; r.state = 'draft'; this.write('queue.json', q); throw new Error('The text changed. Read it again, then approve it.'); }
    r.state = 'approved'; this.write('queue.json', q); return r;
  }
  /** Approved messages only, and the do-not-contact list is checked again. */
  ready() { return this.read('queue.json', []).filter(x => x.state === 'approved' && !this.blocked(x.to)); }
  sent(id) { const q = this.read('queue.json', []), r = q.find(x => x.id === String(id)); if (r?.state !== 'approved') throw new Error('Only an approved message can be marked sent.'); r.state = 'sent'; this.write('queue.json', q); const l = this.read('log.json', []); this.write('log.json', [...l, { id: r.id, to: r.to, rule: r.rule, opener: r.opener, channel: r.channel, at: new Date().toISOString(), reply: false, meeting: false }]); }
  outcome(id, { reply, meeting }) { const l = this.read('log.json', []), r = l.find(x => x.id === String(id)); if (!r) throw new Error(`Message ${id} was never marked sent.`); if (reply != null) r.reply = reply; if (meeting) { r.meeting = true; r.reply = true; } this.write('log.json', l); }
}

import { words, sentences, hasPhrase } from './text.mjs';
import { STOCK } from './voice.mjs';

const PRAISE = ['love what you', 'impressed by', 'amazing work', 'huge fan', 'great work', 'inspiring', 'congrats on', 'big fan'];
const MEETING = /\b(\d+\s*(?:min|mins|minutes)|hop on|jump on|a (?:quick )?call|book (?:a )?time|calendly|on your calendar)\b/i;
const VAGUE = /\b(solutions?|services|best[- ]in[- ]class|help (?:companies|businesses|teams) (?:like yours|grow|scale)|results|ROI)\b/i;
const EASY = /^(?:are|is|do|does|did|can|could|would|will|should|has|have|who|which|worth|want|open to)\b/i;

/**
 * Grade a first message with fixed rules. No AI and no network, so the same text always gets the same grade.
 * The points are this project's opinion of what a stranger needs to see. They are not a predicted reply rate.
 */
export function grade(text, { channel = 'email' } = {}) {
  const t = text.trim(), n = words(t).length, s = sentences(t), body = t.replace(/^(?:hi|hey|hello)\b[^,\n]{0,30},?\s*/i, ''), out = [];
  if (n < 4) throw new Error('Paste the whole message.');
  const limit = channel === 'linkedin' ? 45 : 90;
  const add = (id, max, ok, good, fix) => out.push({ id, points: Math.round(max * ok), max, note: ok >= 1 ? good : fix });

  // A detail that could only be about them: a number, a quote, or a name that is not the greeting, the sender or a day.
  const names = (body.match(/(?<=[\p{L}\p{N},;:"'’)] )\p{Lu}[\p{L}\p{N}&.]+/gu) ?? []).filter(x => !/^(?:I|I'm|I've|CEO|CRM|AI|SDR|Monday|Tuesday|Wednesday|Thursday|Friday)$/.test(x));
  const specific = names.length > 0 || /["“]/.test(body) || /\d/.test(body.replace(/\b\d+\s*(?:min|mins|minutes)\b/gi, ''));
  const claims = sentences(body).filter(x => !x.includes('?')).join(' '), shown = (claims.match(/(?<=[\p{L}\p{N},;:"'’)] )\p{Lu}[\p{L}\p{N}&.]+/gu) ?? []).length > 0 || /["“]|\d/.test(claims);
  add('specific', 25, shown ? 1 : specific ? 0.4 : 0, 'It has a detail that is really about them.', specific ? 'You name them, but only inside the question. Say the thing you noticed first.' : 'Nothing here is about them. Add one fact you can point to, like a job they posted.');

  // A question from a stranger with no reason attached reads as fishing.
  const q = s.filter(x => x.includes('?')), told = s.filter(x => !x.includes('?')).map(x => words(x.replace(/^(?:hi|hey|hello)\b[^,\n]{0,30},?\s*/i, '')).length).reduce((a, b) => a + b, 0);
  add('reason', 20, told >= 6 ? 1 : told >= 3 ? 0.5 : 0, 'It says why you are writing.', 'It asks without saying why you want to know. Give the reason in one line.');

  const last = q.at(-1) ?? '', ask = last.replace(/^.*?[,:;]\s*/, '');
  add('ask', 20, q.length === 1 ? (words(last).length <= 16 || EASY.test(ask) ? 1 : 0.6) : q.length === 2 ? 0.5 : 0, 'One question, easy to answer.', q.length ? 'Ask one short question they can answer in a few words.' : 'There is no question, so there is nothing to answer.');

  add('length', 15, n <= limit ? 1 : n <= limit * 1.5 ? 0.5 : 0, `${n} words. Easy to read on a phone.`, `${n} words. Cut it to ${limit} or fewer.`);

  const stock = [...new Set([...STOCK, ...PRAISE])].filter(p => hasPhrase(t, p));
  add('plain', 10, stock.length ? 0 : VAGUE.test(t) ? 0.5 : 1, 'It sounds like a person.', stock.length ? `Cut "${stock[0]}". People skim past it.` : 'Swap the vague words for what you actually do.');

  const me = (t.match(/\b(?:I|I'm|I’m|I've|I’ve|we|we're|we’re|our|my|us)\b/gi) ?? []).length, you = (t.match(/\b(?:you|your|you're|you’re)\b/gi) ?? []).length + names.length;
  add('them', 10, me <= you + 1 ? 1 : 0, 'It is more about them than you.', `It says I or we ${me} times. Turn one of those into something about them.`);
  if (MEETING.test(last)) { const a = out.find(x => x.id === 'ask'); a.points = Math.min(a.points, 10); a.note = 'You ask a stranger for their time first. Ask something smaller, or say what they get for it.'; }
  if (/\{\{|\[(?:name|company|first)/i.test(t)) out.push({ id: 'blank', points: -30, max: 0, note: 'There is still a blank to fill in.' });

  const total = Math.max(0, out.reduce((a, x) => a + x.points, 0)), score = told < 3 ? Math.min(total, 45) : total, fixes = out.filter(x => x.points < x.max || x.points < 0).sort((a, b) => (b.max - b.points) - (a.max - a.points));
  return { score, words: n, checks: out, fixes: fixes.map(x => x.note), verdict: score >= 85 ? 'Send it.' : score >= 60 ? 'Close. Fix the first one below.' : 'Not yet. Start with the first one below.' };
}

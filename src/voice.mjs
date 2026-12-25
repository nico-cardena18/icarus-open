import { words, sentences, norm, hasPhrase } from './text.mjs';

// Phrases people paste into cold email that almost nobody says out loud.
export const STOCK = ['hope this finds you well', 'i came across', 'reaching out because', 'quick question', 'touch base', 'circle back',
  'game changer', 'cutting-edge', 'leverage', 'synergy', 'streamline', 'unlock', 'seamless', 'impressed by', 'love what you', 'congrats on'];

const median = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };

/** Measure how someone writes from messages they really sent. */
export function learnVoice(samples) {
  const good = samples.map(s => s.trim()).filter(s => words(s).length >= 5);
  if (good.length < 3) throw new Error('Add at least 3 messages you really wrote. More is better; 10 or so is plenty.');
  const all = good.join('\n'), w = words(all), contractions = w.filter(x => /['’](s|re|ve|ll|d|m|t)$/i.test(x)).length;
  const openers = {};
  for (const s of good) { const o = norm(words(s)[0]); openers[o] = (openers[o] ?? 0) + 1; }
  return {
    samples: good.length,
    words: median(good.map(s => words(s).length)),
    longest: Math.max(...good.map(s => words(s).length)),
    sentence: median(good.flatMap(sentences).map(s => words(s).length)),
    contractions: +(contractions / w.length).toFixed(3),
    questions: +(good.filter(s => s.includes('?')).length / good.length).toFixed(2),
    opener: Object.entries(openers).sort((a, b) => b[1] - a[1])[0][0],
    uses: STOCK.filter(p => hasPhrase(all, p)),
    examples: good.slice(0, 5),
  };
}

/** Compare a draft with the voice. Returns plain-English problems; an empty list means it sounds like them. */
export function checkDraft(draft, voice, { evidence = [], maxWords } = {}) {
  const out = [], n = words(draft).length, limit = maxWords ?? Math.max(60, Math.round(voice.words * 1.4));
  if (n > limit) out.push(`${n} words. You usually write about ${voice.words}. Cut it to ${limit} or fewer.`);
  const long = sentences(draft).filter(s => words(s).length > Math.max(18, voice.sentence * 2));
  if (long.length) out.push(`Long sentence for you: "${long[0].slice(0, 80)}"`);
  for (const p of STOCK) if (hasPhrase(draft, p) && !voice.uses.includes(p)) out.push(`"${p}" isn't something you say.`);
  if ((draft.match(/\?/g) ?? []).length > 2) out.push('More than two questions. Ask one.');
  if (/\{\{|\[(name|company|first)/i.test(draft)) out.push('There is still a blank to fill in.');
  if (evidence.length && !evidence.some(e => e.terms.some(t => hasPhrase(draft, t)))) out.push('It never mentions the reason you picked this company.');
  return out;
}

/** A prompt for any model. Nothing is sent anywhere: paste it, or pipe it into the tool you already use. */
export function draftPrompt({ profile, voice, lead }) {
  return `Write one first message from ${profile.name} to ${lead.contact ?? 'the right person'} at ${lead.company}.

What ${profile.name} sells: ${profile.product}
Who buys it: ${profile.buyer}

Why this company, with the source. Use only these facts:
${lead.hits.map(h => `- ${h.why} Their words: "${h.quote}" (${h.url})`).join('\n')}

How ${profile.name} writes: about ${voice.words} words, sentences of about ${voice.sentence} words, usually starts with "${voice.opener}".
Real messages to match:
${voice.examples.map((e, i) => `${i + 1}. ${e}`).join('\n')}

Rules: at most ${Math.max(60, Math.round(voice.words * 1.4))} words. One question. No compliments. Never invent a fact, a number or a mutual friend. If the facts above don't support a message, answer SKIP and say why.`;
}

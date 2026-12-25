// One short line: what you saw, then one easy question. No pitch, no compliments.
const short = (c) => c.replace(/[,.]?\s+(inc|llc|ltd|co|corp|corporation|company|pbc|l\.l\.c)\.?$/i, '').trim();
export function opener({ first, company, saw, question }) {
  const q = (question || 'What are you spending it on first?').replaceAll('{company}', short(company));
  return `Hey ${first}, ${saw || `saw ${short(company)} filed a raise`}. ${q}`;
}

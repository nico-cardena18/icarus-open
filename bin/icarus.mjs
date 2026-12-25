#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { main as companies } from '../src/cli.mjs';
import { learnVoice, checkDraft, draftPrompt, validateRules, findHits, rank, compare, tuneWeights, Store, ramp, health, readBoards } from '../src/index.mjs';
const [cmd, ...a] = process.argv.slice(2), dir = process.env.ICARUS_DIR ?? 'my-outbound', J = f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
const pct = n => `${(n * 100).toFixed(1)}%`, s = () => new Store(path.join(dir, 'data'));
const samples = () => fs.readFileSync(path.join(dir, 'samples.txt'), 'utf8').split(/^---$/m).map(x => x.trim()).filter(Boolean);
const HELP = `icarus: outbound in your own voice

  init                 copy a starter folder to ./${dir}
  voice                show how you write, from samples.txt
  signals [--offline]  read public job boards and rank who to contact
  find --icp <file>    US companies that just raised money (SEC filings)
  score --icp <file> --in <csv>   score your own list
  prompt <company>     a writing prompt with the facts and your voice
  check <file>         does this draft sound like you?
  add <to> <file> [signal]   save a draft
  approve <id> <file>  approve the exact text
  ready                approved messages, to send yourself
  sent <id>            mark one as sent
  reply <id> | meeting <id>
  stop <email or domain>     never contact again
  learn                what is getting replies
  ramp [mailboxes]     a safe start for new mailboxes

Nothing here sends a message. You do.`;
const leads = () => { const st = s(), rules = validateRules(J('signals.json')); return rank(findHits(st.read('posts.json', []), rules), rules, { weights: tuneWeights(st.read('log.json', []), rules) }); };
const cmds = {
  init() { if (fs.existsSync(dir)) throw new Error(`./${dir} already exists.`); fs.cpSync(fileURLToPath(new URL('../examples/it-docs', import.meta.url)), dir, { recursive: true }); fs.writeFileSync(path.join(dir, '.gitignore'), '*\n'); console.log(`Made ./${dir}. Next: put real messages in samples.txt, then edit profile.json, companies.json and signals.json.`); },
  voice() { const { examples, ...v } = learnVoice(samples()); console.log(v); },
  find: companies,
  score: companies,
  async signals() {
    const st = s(); if (!a.includes('--offline')) { const { posts, failed } = await readBoards(J('companies.json')); st.write('posts.json', posts); for (const f of failed) console.log(`Skipped ${f.company}: ${f.why}`); } else if (fs.existsSync(path.join(dir, 'posts.sample.json'))) st.write('posts.json', J('posts.sample.json'));
    const l = leads(); if (!l.length) return console.log('No matches. Try different words in signals.json.');
    for (const x of l.slice(0, 20)) { console.log(`\n${x.company}  score ${x.score}`); for (const h of x.hits) console.log(`  ${h.why}\n    "${h.quote}"\n    ${h.url}`); }
  },
  prompt() { const l = leads().find(x => x.company.toLowerCase() === a.join(' ').toLowerCase()); if (!l) throw new Error('Run "signals" first, then use a company name from that list.'); console.log(draftPrompt({ profile: J('profile.json'), voice: learnVoice(samples()), lead: l })); },
  check() { const p = checkDraft(fs.readFileSync(a[0], 'utf8'), learnVoice(samples())); console.log(p.length ? p.map(x => `- ${x}`).join('\n') : 'Sounds like you.'); process.exitCode = p.length ? 1 : 0; },
  add() { const r = s().add({ to: a[0], text: fs.readFileSync(a[1], 'utf8').trim(), rule: a[2] }); console.log(`Saved as ${r.id}. Approve it when you have read it.`); },
  approve() { s().approve(a[0], fs.readFileSync(a[1], 'utf8').trim()); console.log('Approved.'); },
  ready() { for (const m of s().ready()) console.log(`\n#${m.id} to ${m.to}\n${m.text}`); },
  sent() { s().sent(a[0]); console.log('Logged.'); },
  reply() { s().outcome(a[0], { reply: true }); console.log('Logged.'); },
  meeting() { s().outcome(a[0], { meeting: true }); console.log('Logged.'); },
  stop() { s().suppress(a[0]); console.log(`You won't contact ${a[0]} again.`); },
  learn() { const { rows, verdict } = compare(s().read('log.json', []), 'rule'); for (const r of rows) console.log(`${r.key}: ${r.replies} of ${r.sent} replied (${pct(r.rate)}, likely ${pct(r.range[0])} to ${pct(r.range[1])})`); console.log(verdict); },
  ramp() { console.table(ramp({ mailboxes: +(a[0] ?? 2) })); console.log(health({ sent: 0 }).why); },
};
try { if (!cmds[cmd]) console.log(HELP); else await cmds[cmd](); } catch (e) { console.error(e.message); process.exitCode = 1; }

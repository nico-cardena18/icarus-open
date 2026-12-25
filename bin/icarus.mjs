#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { main as companies } from '../src/cli.mjs';
import { learnVoice, checkDraft, draftPrompt, validateRules, findHits, rank, compare, tuneWeights, Store, ramp, health, readBoards, grade, today } from '../src/index.mjs';
const [cmd, ...a] = process.argv.slice(2), dir = process.env.ICARUS_DIR ?? 'my-outbound', J = f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
const pct = n => `${(n * 100).toFixed(1)}%`, s = () => new Store(path.join(dir, 'data'));
const samples = () => fs.readFileSync(path.join(dir, 'samples.txt'), 'utf8').split(/^---$/m).map(x => x.trim()).filter(Boolean);
const HELP = `icarus: outbound in your own voice

  grade "<message>"    grade a first message out of 100 (or: grade <file>)
  demo                 watch the whole loop on made-up companies
  today                what needs you now

  init [--industry x]  copy a starter folder to ./${dir}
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
const arg = f => { const i = a.indexOf(f); return i < 0 ? null : a[i + 1]; };
const cmds = {
  grade() {
    const li = a.includes('--linkedin'), raw = a.filter(x => x !== '--linkedin').join(' '), g = grade(raw && fs.existsSync(raw) ? fs.readFileSync(raw, 'utf8') : raw || fs.readFileSync(0, 'utf8'), { channel: li ? 'linkedin' : 'email' });
    console.log(`\n${g.score}/100  ${g.verdict}\n`); for (const c of [...g.checks].sort((x, y) => (y.max - y.points) - (x.max - x.points))) console.log(`${c.points >= c.max && c.points >= 0 ? 'ok ' : 'fix'}  ${c.note}`);
    console.log('\nFixed rules, no AI. It grades the message, it does not predict replies.'); process.exitCode = g.score >= 60 ? 0 : 1;
  },
  today() {
    const st = s(), t = today({ queue: st.read('queue.json', []), log: st.read('log.json', []), suppressed: st.read('suppressed.json', {}) }), say = (h, l, f) => l.length && console.log(`\n${h}\n${l.map(x => '  #' + x.id + ' ' + f(x)).join('\n')}`);
    say('Answered. Get a time on the calendar:', t.book, x => x.to); say('Approved. Send these:', t.send, x => x.to); say('Read and approve:', t.read, x => x.to); say('No reply yet. Follow up once or let it go:', t.follow, x => `${x.to}, ${x.days} days`);
    if (!Object.values(t).some(l => l.length)) console.log('Nothing waiting. Run "signals" to find who to write next.');
  },
  async demo() {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'icarus-demo-')), here = fileURLToPath(import.meta.url), { execFileSync } = await import('node:child_process');
    const run = (say, ...c) => { console.log(`\n\x1b[1m${say}\x1b[0m\n$ icarus ${c.map(x => /\s/.test(x) ? JSON.stringify(x) : x).join(' ')}`); try { process.stdout.write(execFileSync(process.execPath, [here, ...c], { cwd: tmp, encoding: 'utf8' })); } catch (e) { process.stdout.write(e.stdout ?? ''); } };
    console.log('Every company here is made up. Nothing is sent and nothing leaves your computer.');
    run('1. A bad message, graded', 'grade', 'Hi Ana, who handles documentation at Harbor?');
    run('2. Start a folder', 'init'); run('3. Who has a reason to talk, with proof', 'signals', '--offline');
    fs.writeFileSync(path.join(tmp, 'ana.txt'), "Hi Ana, your director post says you're on OldDocs and moving off tribal knowledge. We do that switch for IT shops. Who owns the docs until the new director starts?");
    run('4. The same message with a reason in it', 'grade', 'ana.txt'); run('5. Does it sound like you?', 'check', 'ana.txt'); run('6. Save it', 'add', 'ana@harbor.test', 'ana.txt', 'uses-rival'); run('7. You approve the exact words', 'approve', '1', 'ana.txt'); run('8. What needs you', 'today');
    fs.rmSync(tmp, { recursive: true, force: true }); console.log('\nNow with your own words: icarus init');
  },
  init() { if (fs.existsSync(dir)) throw new Error(`./${dir} already exists.`); fs.cpSync(fileURLToPath(new URL('../examples/it-docs', import.meta.url)), dir, { recursive: true }); const pack = arg('--industry'); if (pack) { const root = fileURLToPath(new URL('../examples/signals/', import.meta.url)), names = fs.readdirSync(root).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5)); if (!names.includes(pack)) { fs.rmSync(dir, { recursive: true }); throw new Error(`No starter for "${pack}" yet. There is: ${names.join(', ')}. Add yours, no code needed.`); } fs.copyFileSync(path.join(root, pack + '.json'), path.join(dir, 'signals.json')); } fs.writeFileSync(path.join(dir, '.gitignore'), '*\n'); console.log(`Made ./${dir}. Next: put real messages in samples.txt, then edit profile.json, companies.json and signals.json.`); },
  voice() { const { examples, ...v } = learnVoice(samples()); console.log(v); },
  find: companies,
  score: companies,
  async signals() {
    const st = s(); if (!a.includes('--offline')) { const { posts, failed } = await readBoards(J('companies.json')); st.write('posts.json', posts); for (const f of failed) console.log(`Skipped ${f.company}: ${f.why}`); } else if (fs.existsSync(path.join(dir, 'posts.sample.json'))) st.write('posts.json', J('posts.sample.json'));
    const l = leads(); if (!l.length) return console.log(process.argv.includes('--offline') ? 'No matches. The made-up companies only fit the default starter. Add real companies to companies.json, then run signals without --offline.' : 'No matches. Try different words in signals.json.');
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

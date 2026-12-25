import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { learnVoice, checkDraft, draftPrompt, validateRules, findHits, rank, compare, interval, tuneWeights, Store, ramp, health, readBoards } from '../src/index.mjs';
const ex = f => fs.readFileSync(new URL(`../examples/it-docs/${f}`, import.meta.url), 'utf8');
const samples = ex('samples.txt').split(/^---$/m), rules = JSON.parse(ex('signals.json')), posts = JSON.parse(ex('posts.sample.json')), now = Date.parse('2026-12-23');
const tmp = () => new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'icarus-')));

test('voice needs real samples', () => assert.throws(() => learnVoice(['hi there']), /at least 3/));
test('voice passes a message like theirs and flags stock lines', () => {
  const v = learnVoice(samples);
  assert.deepEqual(checkDraft("Hi Ana, saw you're hiring a service manager. Who owns the docs until they start?", v), []);
  const bad = checkDraft('Hope this finds you well! I was impressed by your cutting-edge platform.', v).join(' ');
  assert.match(bad, /hope this finds you well/); assert.match(bad, /impressed by/);
  assert.match(checkDraft('word '.repeat(90), v).join(), /90 words/);
});
test('a stock line they really use is allowed', () => assert.deepEqual(checkDraft('Quick question, Ana. Who owns the docs?', learnVoice([...samples, 'Quick question, Joe. Are you in on Friday?'])), []));
test('a draft must mention the reason', () => assert.match(checkDraft('Hi Ana, want to talk?', learnVoice(samples), { evidence: [{ terms: ['OldDocs'] }] }).join(), /reason/));
test('hits carry the words and the link, and match whole words', () => {
  const h = findHits(posts, rules); assert.equal(h.filter(x => x.company.startsWith('Quiet')).length, 0);
  assert.ok(h.every(x => x.url && posts.some(p => `${p.title}. ${p.text}`.includes(x.quote))));
  assert.equal(findHits([{ company: 'A', title: '', text: 'a lesson', url: 'u' }], [{ id: 'x', any: ['sso'], weight: 1, why: 'w' }]).length, 0);
});
test('ranking counts a rule once and favors newer posts', () => {
  const one = [{ id: 'a', any: ['foo'], weight: 2, why: 'w' }], p = (c, d) => ({ company: c, title: 'foo', text: '', url: 'u', date: d });
  const r = rank(findHits([p('Old', '2026-10-01'), p('New', '2026-12-22'), p('New', '2026-12-22')], one), one, { now });
  assert.equal(r[0].company, 'New'); assert.ok(r[0].score <= 2);
});
test('bad rules are refused', () => { assert.throws(() => validateRules([{ id: 'a', any: [], weight: 1, why: 'x' }]), /any/); assert.throws(() => validateRules([rules[0], rules[0]]), /own id/); });
test('prompt uses the facts and tells the model not to invent', () => { const l = rank(findHits(posts, rules), rules, { now })[0], t = draftPrompt({ profile: { name: 'Sam', product: 'x', buyer: 'y' }, voice: learnVoice(samples), lead: l }); assert.match(t, /https:\/\/example\.com\/harbor/); assert.match(t, /Never invent/); });
test('no winner is called on small numbers or luck', () => {
  const mk = (rule, n, r) => Array.from({ length: n }, (_, i) => ({ rule, reply: i < r }));
  assert.match(compare([...mk('a', 5, 3), ...mk('b', 5, 0)], 'rule').verdict, /Too early/);
  assert.match(compare([...mk('a', 40, 4), ...mk('b', 40, 2)], 'rule').verdict, /luck/);
  assert.match(compare([...mk('a', 200, 40), ...mk('b', 200, 4)], 'rule').verdict, /beating/);
});
test('interval matches a known value', () => { const [l, h] = interval(10, 100); assert.ok(Math.abs(l - 0.0552) < 0.001 && Math.abs(h - 0.1744) < 0.001); });
test('weights move slowly and stay inside 2x', () => {
  const two = [{ id: 'a', weight: 2 }, { id: 'b', weight: 2 }], mk = (rule, n, r) => Array.from({ length: n }, (_, i) => ({ rule, reply: i < r }));
  assert.deepEqual(tuneWeights([], two), { a: 2, b: 2 });
  const small = tuneWeights([...mk('a', 2, 1), ...mk('b', 40, 2)], two), big = tuneWeights([...mk('a', 500, 200), ...mk('b', 5000, 5)], two);
  assert.ok(small.a < 3 && big.a <= 4 && big.b >= 1 && big.a > big.b);
});
test('do-not-contact beats everything, even after approval', () => {
  const s = tmp(), m = s.add({ to: 'Ana@Example.com', text: 'hi' }); s.approve(m.id, 'hi'); assert.equal(s.ready().length, 1);
  s.suppress('example.com'); assert.equal(s.ready().length, 0); assert.throws(() => s.add({ to: 'joe@example.com', text: 'hi' }), /do-not-contact/);
});
test('changed text needs a new approval, and drafts cannot be marked sent', () => {
  const s = tmp(), m = s.add({ to: 'a@b.test', text: 'one' }); assert.throws(() => s.sent(m.id), /approved/);
  assert.throws(() => s.approve(m.id, 'two'), /changed/); assert.equal(s.ready().length, 0); s.approve(m.id, 'two'); s.sent(m.id); s.outcome(m.id, { meeting: true });
  assert.equal(s.read('log.json')[0].reply, true); assert.throws(() => s.add({ to: 'A@b.test', text: 'again' }), /already/);
});
test('ramp never passes the cap, and health stops at the limits', () => {
  const r = ramp({ mailboxes: 3, start: 5, cap: 25, weeks: 6 }); assert.equal(r[0].each, 5); assert.equal(r.at(-1).each, 25); assert.equal(r.at(-1).total, 75);
  assert.throws(() => ramp({ cap: 200 })); assert.equal(health({ sent: 1000, spam: 3 }).ok, false); assert.equal(health({ sent: 100, bounced: 5 }).ok, false); assert.equal(health({ sent: 100 }).ok, true);
});
test('boards are read, and one broken board does not stop the rest', async () => {
  const f = async u => u.includes('bad') ? { ok: false, status: 404 } : { ok: true, json: async () => u.includes('greenhouse') ? { jobs: [{ title: 'T', content: '&lt;p&gt;Uses OldDocs&lt;/p&gt;', absolute_url: 'g' }] } : u.includes('lever') ? [{ text: 'L', descriptionPlain: 'd', hostedUrl: 'l', createdAt: 0 }] : { jobs: [{ title: 'A', descriptionPlain: 'p', jobUrl: 'a' }] } };
  const { posts: p, failed } = await readBoards([{ name: 'G', board: 'greenhouse', slug: 'g' }, { name: 'L', board: 'lever', slug: 'l' }, { name: 'A', board: 'ashby', slug: 'a' }, { name: 'X', board: 'lever', slug: 'bad' }, { name: 'Y', board: 'nope', slug: 'y' }], { fetch: f, wait: 0 });
  assert.equal(p.length, 3); assert.equal(p[0].text, 'Uses OldDocs'); assert.equal(failed.length, 2);
});
test('the command line works end to end', () => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'icarus-cli-')), bin = new URL('../bin/icarus.mjs', import.meta.url).pathname, run = (...a) => execFileSync('node', [bin, ...a], { cwd, encoding: 'utf8' });
  run('init'); assert.match(run('signals', '--offline'), /Harbor IT/); assert.match(run('prompt', 'Harbor IT (made up)'), /OldDocs/);
  fs.writeFileSync(path.join(cwd, 'd.txt'), "Hi Ana, your post says OldDocs. Who owns it until the new director starts?");
  assert.match(run('check', 'd.txt'), /Sounds like you/); run('add', 'ana@harbor.test', 'd.txt', 'uses-rival'); run('approve', '1', 'd.txt'); assert.match(run('ready'), /ana@harbor/); run('sent', '1'); run('reply', '1'); assert.match(run('learn'), /1 of 1 replied/);
  run('stop', 'harbor.test'); assert.equal(spawnSync('node', [bin, 'add', 'bo@harbor.test', 'd.txt'], { cwd }).status, 1);
});

test('grade: a bare question from a stranger scores low, a reason and a detail score high', async () => {
  const { grade } = await import('../src/grade.mjs');
  const bad = grade('Hi Stacy, who handles insurance there?'), good = grade("Hey Stacy, your clinic manager post says you're opening two more sites in March. I insure three clinics that did that. Are you the one who picks the policy?");
  assert.ok(bad.score < 60, String(bad.score)); assert.ok(good.score >= 85, JSON.stringify(good)); assert.match(bad.fixes[0], /noticed|about them|why/);
  assert.ok(grade('Hey Stacy, who handles insurance at Sideline Surgeons?').score <= 45, 'naming the company is not a reason');
  assert.ok(grade('Hi [name], I hope this finds you well. We help companies like yours grow. Can we hop on a call for 15 minutes?').score < 40);
  assert.deepEqual(grade('Hi Bo, one two three four?'), grade('Hi Bo, one two three four?')); assert.throws(() => grade('hi'));
  assert.ok(grade('word '.repeat(200) + 'ok?').checks.find(c => c.id === 'length').points === 0);
});
test('today: finds follow-ups, skips people who answered, asked to stop or already have a newer message', async () => {
  const { today } = await import('../src/today.mjs'), now = Date.parse('2027-01-10'), at = '2027-01-05', m = (id, to, x = {}) => ({ id, to, at, reply: false, meeting: false, ...x });
  const t = today({ queue: [{ id: '1', to: 'a@a.test', state: 'draft' }, { id: '2', to: 'b@b.test', state: 'approved' }, { id: '9', to: 'n@n.test', state: 'draft' }], log: [m('3', 'c@c.test'), m('4', 'd@d.test', { reply: true }), m('5', 'e@stop.test'), m('6', 'f@f.test', { at: '2027-01-09' }), m('7', 'n@n.test')], suppressed: { 'stop.test': 'asked' } }, { now });
  assert.deepEqual([t.read.map(x => x.id), t.send.map(x => x.id), t.follow.map(x => x.id), t.book.map(x => x.id)], [['1', '9'], ['2'], ['3'], ['4']]);
});
test('every industry starter is valid, and init can use one', () => {
  const root = new URL('../examples/signals/', import.meta.url).pathname, packs = fs.readdirSync(root).filter(f => f.endsWith('.json')); assert.ok(packs.length >= 5);
  for (const p of packs) validateRules(JSON.parse(fs.readFileSync(root + p, 'utf8')));
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'icarus-ind-')), bin = new URL('../bin/icarus.mjs', import.meta.url).pathname;
  assert.equal(spawnSync('node', [bin, 'init', '--industry', 'nope'], { cwd }).status, 1); assert.equal(fs.existsSync(path.join(cwd, 'my-outbound')), false);
  execFileSync('node', [bin, 'init', '--industry', 'security'], { cwd }); assert.match(fs.readFileSync(path.join(cwd, 'my-outbound/signals.json'), 'utf8'), /SOC 2/);
  assert.match(execFileSync('node', [bin, 'demo'], { cwd, encoding: 'utf8' }), /ana@harbor.test/);
});

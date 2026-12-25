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

import test from 'node:test'; import assert from 'node:assert/strict';
import { find, readIcp, score } from '../src/cli.mjs'; import { parseCsv, toCsv } from '../src/csv.mjs'; import fs from 'node:fs';
const icp = readIcp(JSON.parse(fs.readFileSync(new URL('../examples/icp.json', import.meta.url))));
const hit = (cik, name, items = ['06B']) => ({ _id: `${cik}-26-000001:primary_doc.xml`, _source: { ciks: [cik], display_names: [`${name}  (CIK ${cik})`], file_date: '2026-12-18', form: 'D', adsh: `${cik}-26-000001`, items } });
const SEARCH = JSON.stringify({ hits: { hits: [hit('0002000001', 'Northwind Robotics Inc.'), hit('0002000002', 'Lakeview Growth Fund LP', ['3C']), hit('0002000003', 'Skipped Co')] } });
const XML = `<e><primaryIssuer><entityName>Northwind Robotics Inc.</entityName><issuerAddress><city>MINNEAPOLIS</city><stateOrCountry>MN</stateOrCountry></issuerAddress></primaryIssuer><relatedPersonInfo><firstName>Bo</firstName><lastName>Example</lastName><relationship>Director</relationship></relatedPersonInfo><relatedPersonInfo><firstName>Ada</firstName><lastName>Standin</lastName><relationship>Executive Officer</relationship></relatedPersonInfo><industryGroupType>Other Technology</industryGroupType><nameOfSigner>Ada Standin</nameOfSigner><signatureTitle>CEO</signatureTitle></e>`;
test('find: real operating companies only, the CEO, a one-line opener and the source', async () => {
  const urls = []; const rows = await find({ icp, contact: 'me@example.com', skip: new Set(['skipped']), sleep: async () => {}, get: async (u) => { urls.push(u); return u.includes('efts') ? SEARCH : XML; } });
  assert.equal(rows.length, 1); assert.equal(rows[0].person, 'Ada Standin'); assert.equal(rows[0].opener, 'Hey Ada, saw Northwind Robotics filed a raise. Who does sales at Northwind Robotics right now, you?');
  assert.match(rows[0].source, /^https:\/\/www\.sec\.gov\//); assert.equal(urls.length, 2);
});
test('find refuses to run without a contact email', async () => { await assert.rejects(find({ icp, contact: '' }), /ICARUS_CONTACT/); });
test('score: best fit first, every point has a reason, unknown is never a match', () => {
  const r = score(parseCsv(fs.readFileSync(new URL('../examples/companies.csv', import.meta.url), 'utf8')), icp);
  assert.equal(r[0].company, 'Northwind Robotics'); assert.equal(r[0].fit, 'strong'); assert.equal(r[1].score, 50); assert.ok(r[1].score < r[0].score);
  assert.equal(score([{ company: 'Mystery' }], icp)[0].score, 0);
});
test('csv output cannot run as a spreadsheet formula', () => { const t = toCsv([{ a: '=HYPERLINK("x")', b: 'x,y' }]); assert.match(t, /"'=HYPERLINK/); assert.equal(parseCsv(t)[0].b, 'x,y'); });

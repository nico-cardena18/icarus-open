// Reads SEC Form D filings: US companies that just raised money, with the officers they name. Public records.
const lc = (s) => String(s ?? "").toLowerCase();
const tag = (xml, name) => new RegExp(`<${name}>([\\s\\S]*?)</${name}>`).exec(xml)?.[1]?.trim() ?? "";
const tags = (xml, name) => [...xml.matchAll(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`, "g"))].map((m) => m[1].trim());
const titleCase = (s) => s.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());
const clean = (s) => s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();

// ── SEC Form D ─────────────────────────────────────────────────────────────────────────────────────────────────────
// Pooled funds, real-estate vehicles and similar are not operating companies with buyers to talk to.
const NOT_OPERATING = /\b(fund|l\.?p\.?|reit|dst|properties|property|apartments|housing|realty|gardens|plaza|capital partners|investors?|spv|holdings? llc|acquisitions?|partnership|portfolio)\b/i;
// Industry groups that are investment or property vehicles, whatever the ICP says.
const NOT_OPERATING_INDUSTRY = /pooled investment fund|real estate|reits|residential|commercial$|investing|other banking/i;
const FUND_ITEMS = /^3C/; // Investment Company Act exclusions

/** The full-text search for Form D filings filed in a date range. `states`: the issuer's place of business (none: anywhere). `phrases`: exact wording that
 * must be in the filing, each as the form prints it (a revenue range, for example). `offset`: results are newest first, 100 to a page. */
export function formDSearchUrl(states, from, to, more= {}){
  const q = (more.phrases ?? []).filter(Boolean).map((x) => `"${x}"`).join(" ");
  return `https://efts.sec.gov/LATEST/search-index?${q ? `q=${encodeURIComponent(q)}&` : ""}forms=D&dateRange=custom&startdt=${from}&enddt=${to}${states.length ? `&locationCodes=${states.join(",")}` : ""}${more.offset ? `&from=${more.offset}` : ""}`;
}
/** Every hit of one result page in the search's own order (so a position in the page can be remembered), each marked operating company or not. */
export function formDPage(json){
  const raw = ((JSON.parse(json)).hits?.hits ?? []);
  return { size: raw.length, hits: raw.map((h) => {
    const s = h._source; const cik = String((s.ciks)?.[0] ?? "");
    const name = String((s.display_names)?.[0] ?? "").replace(/\s*\(.*$/, "").trim();
    const items = (s.items) ?? [];
    return { adsh: String(s.adsh ?? h._id.split(":")[0]), cik, name, fileDate: String(s.file_date ?? ""), items, form: String(s.form ?? "D"), operating: !!cik && !!name && !items.some((i) => FUND_ITEMS.test(i)) && !NOT_OPERATING.test(name) };
  }) };
}
/** Operating-company Form D filings from the full-text search response (newest first; one filing per company). */
export function parseFormDSearch(json){
  const hits = ((JSON.parse(json)).hits?.hits ?? []);
  const seen = new Set (); const out= [];
  for (const h of hits) {
    const s = h._source; const cik = String((s.ciks)?.[0] ?? "");
    const name = String((s.display_names)?.[0] ?? "").replace(/\s*\(.*$/, "").trim();
    const items = (s.items) ?? [];
    if (!cik || !name || seen.has(cik) || items.some((i) => FUND_ITEMS.test(i)) || NOT_OPERATING.test(name)) continue;
    seen.add(cik);
    out.push({ adsh: String(s.adsh ?? h._id.split(":")[0]), cik, name, fileDate: String(s.file_date ?? ""), items, form: String(s.form ?? "D") });
  }
  return out;
}
export const formDDocUrl = (h) => `https://www.sec.gov/Archives/edgar/data/${Number(h.cik)}/${h.adsh.replace(/-/g, "")}/primary_doc.xml`;
/** The issuer and its related persons from a Form D primary document. */
export function parseFormD(xml, url){
  const issuer = tag(xml, "primaryIssuer");
  if (!issuer) return null;
  const signer = tag(xml, "nameOfSigner"); const signerTitle = tag(xml, "signatureTitle");
  const people = tags(xml, "relatedPersonInfo").map((p) => {
    const name = clean(`${tag(p, "firstName")} ${tag(p, "lastName")}`);
    const roles = tags(p, "relationship");
    return { name, roles, title: lc(name) === lc(signer) && signerTitle ? clean(signerTitle) : roles.includes("Executive Officer") ? "Executive Officer" : roles[0] ?? null };
  }).filter((p) => p.name.length >= 3);
  return {
    company: clean(tag(issuer, "entityName")), city: titleCase(clean(tag(issuer, "city"))), state: tag(issuer, "stateOrCountry"), phone: tag(issuer, "issuerPhoneNumber").replace(/\D/g, ""),
    industry: clean(tag(xml, "industryGroupType")), revenueRange: clean(tag(xml, "revenueRange")), yearOfInc: tag(tag(issuer, "yearOfInc"), "value"),
    filed: tag(xml, "signatureDate"), url, people,
  };
}


/** Which SEC industry groups fit the ICP keywords. No keywords: every operating company. */
export function industryFits(icp, industry){
  if (!icp.industries.length) return true;
  const i = lc(industry);
  const map= { software: ["technology", "computers"], saas: ["technology", "computers"], tech: ["technology", "computers", "telecommunications"],
    b2b: ["technology", "computers", "business services", "manufacturing", "telecommunications"], health: ["health", "biotech", "pharma", "medical"], medtech: ["health", "medical"],
    manufacturing: ["manufacturing"], insurance: ["insurance"], finance: ["banking", "financial", "insurance"], energy: ["energy", "oil", "electric"], retail: ["retail", "restaurants"] };
  return icp.industries.some((k) => i.includes(lc(k)) || (map[lc(k)] ?? []).some((w) => i.includes(w)));
}

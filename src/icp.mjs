// ICP fit, scored only from sourced evidence. A segment is configuration the user  confirms; until it is confirmed, scores are labelled provisional. Every point comes
// with the fact it rests on, and missing facts are "unknown", never assumed to fit.

const norm = (s) => s.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
// Whole-word (or whole-phrase) matches only, plus a simple plural (franchise → franchises); empty keywords never match.
// `keep` can reject one occurrence (by the text before it), used for negations.
const hits = (text, words, keep= () => true) => {
  const t = ` ${norm(text)} `;
  return words.filter((w) => {
    const k = norm(w);
    if (!k) return false;
    return [` ${k} `, ` ${k}s `].some((form) => { for (let i = t.indexOf(form); i >= 0; i = t.indexOf(form, i + 1)) if (keep(t.slice(Math.max(0, i - 40), i + 1))) return true; return false; });
  });
};
// "Family-owned, not a franchise", "not part of a national chain", "No franchise fees": the words say the opposite of the exclusion.
// Only these direct forms count; anything else ("No hidden fees, franchise opportunities") still excludes.
const NEGATED = /\b(?:not|non|never|no|without|unlike|isn t|aren t|wasn t)\s+(?:(?:an?|the|any|part of an?|part of the|one of the)\s+)?$/;
const excludeHits = (text, words) => hits(text, words, (before) => !NEGATED.test(before));
const STATES= { AL: "alabama", AK: "alaska", AZ: "arizona", AR: "arkansas", CA: "california", CO: "colorado", CT: "connecticut", DE: "delaware", DC: "district of columbia", FL: "florida", GA: "georgia", HI: "hawaii", ID: "idaho", IL: "illinois", IN: "indiana", IA: "iowa", KS: "kansas", KY: "kentucky", LA: "louisiana", ME: "maine", MD: "maryland", MA: "massachusetts", MI: "michigan", MN: "minnesota", MS: "mississippi", MO: "missouri", MT: "montana", NE: "nebraska", NV: "nevada", NH: "new hampshire", NJ: "new jersey", NM: "new mexico", NY: "new york", NC: "north carolina", ND: "north dakota", OH: "ohio", OK: "oklahoma", OR: "oregon", PA: "pennsylvania", RI: "rhode island", SC: "south carolina", SD: "south dakota", TN: "tennessee", TX: "texas", UT: "utah", VT: "vermont", VA: "virginia", WA: "washington", WV: "west virginia", WI: "wisconsin", WY: "wyoming" };

export function scoreIcp(c, seg){
  const checks= [];
  const text = `${c.name} ${c.description ?? ""}`;

  const excluded = seg.exclude?.length ? excludeHits(text, seg.exclude) : [];
  if (excluded.length) {
    checks.push({ key: "exclusion", result: "miss", reason: `Mentions "${excluded[0]}" (${c.descriptionSource ?? "company description"}), which this segment excludes.` });
    return { score: 0, band: "excluded", checks, provisional: !seg.confirmed, summary: `Excluded: ${checks[0].reason}` };
  }

  const ind = c.description ? hits(text, seg.industries) : [];
  checks.push(!c.description ? { key: "industry", result: "unknown", reason: "No company description on record yet." }
    : ind.length ? { key: "industry", result: "match", reason: `Describes itself with "${ind[0]}" (${c.descriptionSource ?? "company site"}).` }
    : { key: "industry", result: "miss", reason: `Its description doesn't mention ${seg.industries.slice(0, 3).join(", ")}.` });

  if (seg.employeeMin != null || seg.employeeMax != null) {
    const n = Number.isFinite(c.employeeCount) ? c.employeeCount : null;
    const lo = seg.employeeMin ?? 0, hi = seg.employeeMax ?? Infinity;
    checks.push(n == null ? { key: "size", result: "unknown", reason: "Company size not found yet." }
      : n >= lo && n <= hi ? { key: "size", result: "match", reason: `About ${n} staff (${c.employeeSource ?? "self-reported"}), inside ${lo}–${hi === Infinity ? "any" : hi}.` }
      : { key: "size", result: "miss", reason: `About ${n} staff (${c.employeeSource ?? "self-reported"}), outside ${lo}–${hi === Infinity ? "any" : hi}.` });
  }

  if (seg.regions?.length) {
    const word = (r, flags) => new RegExp(`(^|[^A-Za-z])${r.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^A-Za-z]|$)`, flags);
    // The state's full name counts only as the part after a comma ("Duluth, Minnesota"), never inside another place ("West Virginia", "Kansas City",
    // "Washington, DC", "New York Ave"), and not when a street or city word follows it.
    const stateNamed = (name, addr) => new RegExp(`,\\s*${name}(?![A-Za-z])(?!,?\\s*(?:dc|d\\.c\\.|district)\\b)(?!\\s+(?:city|ave|avenue|st|street|blvd|road|rd|dr|drive|county|university|state)\\b)`, "i").test(addr);
    // A two-letter code counts in the state position (", NE", "NE 68102" or a trailing "Omaha NE"), not as a street quadrant ("5th Ave NE") or a word ("IN", "OR", "ME").
    const stateCode = (code, addr) => new RegExp(`(,\\s*${code}(?![A-Za-z])|(^|[^A-Za-z])${code}\\s+\\d{5}(?!\\d)|\\s${code}\\s*$)`).test(addr);
    // A two-letter state code in the segment also matches the state's full name in the address ("MN" and "Minnesota").
    const reg = c.address ? seg.regions.filter((r) => (r.length <= 2 ? stateCode(r, c.address ) : word(r, "i").test(c.address )) || (Object.hasOwn(STATES, r) && stateNamed(STATES[r], c.address ))) : [];
    checks.push(!c.address ? { key: "region", result: "unknown", reason: "No address on record yet." }
      : reg.length ? { key: "region", result: "match", reason: `Address in ${reg[0]} (${c.addressSource ?? "company site"}).` }
      : { key: "region", result: "miss", reason: `Address isn't in ${seg.regions.join(", ")}.` });
  }

  // Each matched check counts fully; unknown counts nothing (never assumed); a miss on industry caps the band.
  const weight= { industry: 50, size: 25, region: 25, exclusion: 0 };
  const total = checks.reduce((s, ch) => s + weight[ch.key], 0) || 1;
  const got = checks.filter((ch) => ch.result === "match").reduce((s, ch) => s + weight[ch.key], 0);
  const score = Math.round((got / total) * 100);
  const industryMiss = checks.some((ch) => ch.key === "industry" && ch.result === "miss");
  const unknowns = checks.filter((ch) => ch.result === "unknown").length;
  const band = industryMiss ? "weak" : score >= 75 ? "strong" : score >= 40 ? "possible" : "weak";
  const summary = `${band === "strong" ? "Strong" : band === "possible" ? "Possible" : "Weak"} fit for ${seg.name}${unknowns ? `; ${unknowns} fact${unknowns > 1 ? "s" : ""} still unknown` : ""}${seg.confirmed ? "" : " (segment not confirmed yet)"}.`;
  return { score, band, checks, provisional: !seg.confirmed, summary };
}

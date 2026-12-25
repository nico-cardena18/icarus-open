// Public job boards that companies publish for anyone to read. No login and no scraping.
const strip = h => (h ?? '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&#39;|&rsquo;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
export const BOARDS = {
  ashby: { url: b => `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(b)}`, read: (d, c) => (d.jobs ?? []).map(j => ({ company: c, title: j.title, text: j.descriptionPlain ?? strip(j.descriptionHtml), url: j.jobUrl, date: j.publishedAt })) },
  greenhouse: { url: b => `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(b)}/jobs?content=true`, read: (d, c) => (d.jobs ?? []).map(j => ({ company: c, title: j.title, text: strip(j.content), url: j.absolute_url, date: j.first_published ?? j.updated_at })) },
  lever: { url: b => `https://api.lever.co/v0/postings/${encodeURIComponent(b)}?mode=json`, read: (d, c) => (Array.isArray(d) ? d : []).map(j => ({ company: c, title: j.text, text: [j.descriptionPlain, ...(j.lists ?? []).map(l => `${l.text} ${strip(l.content)}`), j.additionalPlain].filter(Boolean).join(' '), url: j.hostedUrl, date: j.createdAt && new Date(j.createdAt).toISOString() })) },
};
/** companies: [{ name, board: 'ashby' | 'greenhouse' | 'lever', slug }] */
export async function readBoards(companies, { fetch: f = fetch, wait = 300 } = {}) {
  const posts = [], failed = [];
  for (const c of companies) {
    const b = BOARDS[c.board]; if (!b) { failed.push({ company: c.name, why: `Unknown board "${c.board}"` }); continue; }
    try { const r = await f(b.url(c.slug), { headers: { accept: 'application/json' } }); if (!r.ok) throw new Error(`HTTP ${r.status}`); posts.push(...b.read(await r.json(), c.name)); }
    catch (e) { failed.push({ company: c.name, why: e.message }); }
    if (wait) await new Promise(r => setTimeout(r, wait));
  }
  return { posts, failed };
}

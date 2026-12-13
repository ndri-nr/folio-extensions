// Lunox Novels for Folio.
// A Next.js site over its own API (api.lunoxscans.com, a subdomain, so same site). Novel pages
// are /series/novels/<slug>; the page shows only the newest dozen chapters, so the list comes
// from the API, oldest first, 100 a page: the first page in series, the rest one per `more`
// call. Coin chapters have a price until they are freed (price 0 then): only free ones are
// kept, the rest join the book on a later check.
(function () {
  const API = 'https://api.lunoxscans.com';
  const TEXT = '[data-reader-text]';
  const WATERMARK = /translated by Lunox|LunoxScans\.com/i;
  const PER_PAGE = 100;

  // Between calls (Folio paces the list pages): the novel and every free chapter so far.
  let found = null;

  const get = (path) => fetch(API + path, { credentials: 'include' });
  const page = (id, n) => get(`/chapter/query?${new URLSearchParams({ page: String(n), perPage: String(PER_PAGE), query: '', order: 'asc', series_id: String(id) })}`);
  const free = (data, base) => (data || []).filter(c => c.price === 0 && c.chapter_slug).map(c => ({
    u: `${location.origin}${base}/${c.chapter_slug}`,
    t: [c.chapter_name, c.chapter_title].filter(Boolean).join(': ').trim(),
  }));

  folioExt({
    id: 'id.artivy.ext.lunoxscans',

    async series(arg, ctx) {
      const g = await ctx.generic.series(arg);
      // /series/novels/<slug>; books added before the move have /series/<slug>/ (it redirects).
      const parts = location.pathname.split('/').filter(Boolean);
      if (parts[0] !== 'series' || parts.length < 2 || parts.length > 3) return g; // not a novel page
      const slug = parts[parts.length - 1];
      const base = `/series/${parts.length === 3 ? parts[1] : 'novels'}/${slug}`;
      // The page's own data names the series id; the API answers it too.
      let id = (document.documentElement.innerHTML.match(/series_id\\?":(\d+)/) || [])[1];
      if (!id) {
        const s = await get(`/series/${slug}`);
        if (!s.ok) return g;
        id = (await s.json()).id;
      }
      const r = await page(id, 1);
      if (!r.ok) return g;
      const j = await r.json();
      found = { id, base, chapters: free(j.data, base) };
      const synopsis = ctx.util.txt(document.querySelector('[data-series-description], .prose'));
      return { ...g, synopsis: synopsis || g.synopsis, chapters: found.chapters, nextPage: null,
        more: Math.max(0, ((j.meta || {}).last_page || 1) - 1) };
    },

    async more(arg) {
      if (!found) return { status: 200, done: true };
      const r = await page(found.id, arg.i + 1);
      if (r.ok) found.chapters.push(...free((await r.json()).data, found.base));
      return { status: r.status };
    },

    moreDone() { return found ? { chapters: found.chapters } : {}; },

    // The list comes from the API: no pages to click through.
    tocControl() { return { kind: '', options: 0, links: [] }; },

    // The API's list is the whole book: a page's "next" link only leads on to coin chapters.
    async chapter(arg, ctx) {
      const r = await ctx.generic.chapter({ ...arg, contentSel: TEXT });
      return r && r.next ? { ...r, next: null } : r;
    },

    // A coin chapter's page has no text: leave just that, so it reads as locked. Otherwise drop
    // the translator's notice at the top of the text.
    prepare(doc) {
      const text = doc.querySelector(TEXT);
      if (!text) { doc.body.innerHTML = '<p>This chapter is locked.</p>'; return; }
      text.querySelectorAll('p').forEach(p => { if (WATERMARK.test(p.textContent)) p.remove(); });
    },

    // The search page (manifest "search") fills in from the API: ask it directly.
    async search(arg) {
      const r = await get(`/query?${new URLSearchParams({ adult: 'true', query_string: arg.query || '', perPage: '30' })}`);
      if (!r.ok) return { status: r.status, results: [] };
      const results = ((await r.json()).data || []).filter(s => s.series_type === 'Novel' && s.series_slug)
        .map(s => ({ url: `${location.origin}/series/novels/${s.series_slug}`, title: s.title, author: s.author || undefined, cover: s.thumbnail || undefined }));
      return { status: 200, results };
    },
  });
})();

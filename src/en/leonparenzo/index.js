// LP Webnovels (webnovel.leonparenzo.com) for Folio.
// A WordPress site on the Fictioneer theme, behind the "Advanced IP Blocker" plugin. That
// plugin's check page ("Verifying your connection...", answered 503) is not one Folio knows by
// itself, so a chapter fetched while it shows was saved as the check page's text. It is reported
// as a challenge here, and the reader passes it in Folio's browser.
(function () {
  const CONTENT = 'section.chapter__content .chapter-formatting';
  const LINKS = 'a.chapter-group__list-item-link';

  const blocked = (doc) => !!doc.querySelector('input[name="_advaipbl_js_token"], form#challenge_form');

  // "Young Brave Hearts – CH 098" -> "Chapter 98"; other titles are left as they are.
  const title = (t) => t.replace(/^.*?\bCH\.?\s*0*(\d+(?:\.\d+)?)\s*[:\-–]?\s*/i, (_, n) => `Chapter ${n}: `).replace(/:\s*$/, '');

  folioExt({
    id: 'id.artivy.ext.leonparenzo',

    state(arg, ctx) {
      const s = ctx.generic.state(arg);
      return blocked(document) ? { ...s, challenge: true, gate: false } : s;
    },

    // Every chapter group on the story page, oldest first, as the page lists them.
    async series(arg, ctx) {
      const g = await ctx.generic.series({ ...arg, tocSel: arg.tocSel || '.chapter-group__list' });
      const seen = new Set();
      const all = [...document.querySelectorAll(LINKS)]
        .map(a => ({ u: ctx.util.abs(a.getAttribute('href'), location.href), t: title(ctx.util.txt(a)) }))
        .filter(c => c.u && !seen.has(c.u) && seen.add(c.u));
      const story = document.querySelector('.story__identity-title');
      return {
        ...g,
        title: story ? ctx.util.txt(story) : g.title,
        chapters: all.length ? all : g.chapters.map(c => ({ ...c, t: title(c.t) })),
        nextPage: all.length ? null : g.nextPage,
      };
    },

    async chapter(arg, ctx) {
      const r = arg.live ? { status: 200, doc: document, url: location.href } : await ctx.util.load(arg.url).catch(() => null);
      if (!r) return { status: 0, url: arg.url, html: '', images: [], len: 0 };
      if (blocked(r.doc)) return { status: r.status, challenge: true };
      const x = ctx.util.extract(r.doc, r.url, arg.contentSel || CONTENT);
      return { status: r.status, url: r.url, next: ctx.util.findNext(r.doc, r.url), ...(x || { html: '', images: [], len: 0 }) };
    },

    // Its search page (manifest "search") is open: novel pages are ^/story/[^/]+/?$, results are the
    // items of #search-result-list (the list also holds a promoted-novels block).
    search(arg, ctx) {
      return ctx.generic.search({ ...arg, link: '^/story/[^/]+/?$', scope: '#search-result-list > li' });
    },
  });
})();

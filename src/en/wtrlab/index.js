// WTR-LAB for Folio.
// A script-built site: the novel page lists only a few "latest" chapters, and a chapter's text
// arrives encrypted from /api/reader/get and is decrypted and drawn by the site's own code. So
// the list comes from the site's chapter API, and every chapter is read from the drawn page.
(function () {
  // The page's own data (Next.js): the novel, or the chapter.
  function pageData() {
    try { return JSON.parse(document.getElementById('__NEXT_DATA__').textContent).props.pageProps; } catch (e) { return null; }
  }

  // "/en/novel/7047/end-of-ten-days" → { lang: 'en', rawId: '7047', slug: 'end-of-ten-days' }
  function where() {
    const m = location.pathname.match(/^\/([a-z]{2})\/novel\/(\d+)\/([^/]+)/);
    return m && { lang: m[1], rawId: m[2], slug: m[3] };
  }

  // The chapter text the site has drawn: the first chapter on the page (it adds the next ones
  // below as the reader scrolls).
  const BODY = '.chapter-body';
  // After a few chapters in a row the site puts its own human check (Cloudflare Turnstile) where
  // the text goes: "Security Check Required". Never a chapter; the reader passes it.
  const CHECK = /security check required|complete the security check|unusual activity/i;
  const checking = () => { const b = document.querySelector(BODY); return !!b && CHECK.test(b.textContent.slice(0, 400)) ||
    !!document.querySelector('iframe[src*="challenges.cloudflare.com"], .cf-turnstile'); };
  const drawn = () => { const b = document.querySelector(BODY); return !!b && !checking() && b.textContent.trim().length > 200; };

  folioExt({
    id: 'id.artivy.ext.wtrlab',

    async series(arg, ctx) {
      const g = await ctx.generic.series(arg);
      const at = where();
      if (!at) return g;
      const s = ((pageData() || {}).serie || {}).serie_data || {};
      const d = s.data || {};
      const r = await fetch(`/api/chapters/${at.rawId}`, { credentials: 'include' });
      if (!r.ok) return { ...g, chapters: [], nextPage: null };
      const list = ((await r.json()).chapters || []).slice().sort((a, b) => a.order - b.order);
      const chapters = list.map(c => {
        // Many titles already start with it: "Chapter 2 Don't be afraid".
        const name = (c.title || '').replace(/^\s*chapter\s*\d+\s*[:.\-–—]?\s*/i, '');
        return { u: `${location.origin}/${at.lang}/novel/${at.rawId}/${at.slug}/chapter-${c.order}`, t: `Chapter ${c.order}` + (name ? `: ${name}` : '') };
      });
      return { ...g, title: d.title || g.title, author: d.author || g.author, cover: d.image || g.cover,
        synopsis: (d.description || g.synopsis || '').slice(0, 1500), tocSel: 'wtrlab-api', chapters, nextPage: null };
    },

    tocControl() { return { kind: '', options: 0, links: [] }; },

    // Still drawing the chapter: wait. Its human check in place of the text: show the page to the
    // reader (Folio shows a page whose state says gate, and waits for them).
    state(arg, ctx) {
      const s = ctx.generic.state(arg);
      if (!/\/chapter-\d+/.test(location.pathname) || drawn()) return s;
      return checking() ? { ...s, gate: true } : { ...s, loading: true };
    },

    chapter(arg, ctx) {
      // Fetched pages carry no text (it is drawn by script): an empty answer has Folio read the
      // chapter in the browser, and stay there for the rest.
      if (!arg.live) return { status: 200, url: arg.url || location.href, html: '', images: [], len: 0 };
      if (checking()) return { status: 200, gate: true };
      if (!drawn()) return { status: 200, url: location.href, html: '', images: [], len: 0, loading: true };
      return ctx.generic.chapter({ ...arg, contentSel: arg.contentSel || BODY });
    },

    // Its search page (manifest "search") is open: novel pages are ^/en/novel/\d+/[^/]+/?$.
    search(arg, ctx) {
      return ctx.generic.search({ ...arg, link: '^/en/novel/\\d+/[^/]+/?$' });
    },
  });
})();

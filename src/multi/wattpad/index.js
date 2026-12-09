// Wattpad for Folio.
// The parts list shows only after a tab is tapped, and each part comes in pages its scripts load
// as you scroll. Wattpad's public API gives the list and each part's full text instead.
(function () {
  const WATTPAD = /(?:^|\.)wattpad\.com$/;
  // Saved as the book's list "selector"; matches no element (books added before extensions use it too).
  const TOC = 'wattpad-api';
  const origin = () => WATTPAD.test(location.hostname) ? location.origin : 'https://www.wattpad.com';

  async function parts() {
    let m = location.pathname.match(/^\/story\/(\d+)/), id = m && m[1];
    // A part's own page ("/1449585121-title-1-chapter"): its story.
    if (!id && (m = location.pathname.match(/^\/(\d+)-/)))
      id = (await (await fetch(`${origin()}/api/v3/story_parts/${m[1]}?fields=groupId`)).json()).groupId;
    if (!id) return null;
    const r = await fetch(`${origin()}/api/v3/stories/${id}?fields=title,parts(title,url),user(name),cover`);
    if (!r.ok) return null;
    const j = await r.json();
    return { title: j.title || '', chapters: j.parts.map(p => ({ u: p.url, t: p.title })), author: (j.user && j.user.name) || '',
      cover: (j.cover || '').replace(/-256-/, '-512-') };
  }

  async function text(url, ctx) {
    const m = new URL(url).pathname.match(/^\/(\d+)-/);
    if (!m) return null;
    const r = await fetch(`${origin()}/apiv2/storytext?id=${m[1]}`, { credentials: 'include' });
    const body = new DOMParser().parseFromString(`<body>${await r.text()}</body>`, 'text/html').body;
    const { html, images } = ctx.util.clean(body, url);
    // whole: the API's full text; a short part is short, not cut off.
    return { status: r.status, url, html, images, len: ctx.util.txt(body).length, next: null, whole: true };
  }

  folioExt({
    id: 'id.artivy.ext.wattpad',

    async series(arg, ctx) {
      const g = await ctx.generic.series(arg);
      const w = await parts().catch(() => null);
      if (!w) return g;
      return { ...g, title: w.title || g.title, author: w.author || g.author, cover: w.cover || g.cover,
        tocSel: TOC, chapters: w.chapters, nextPage: null };
    },

    // The whole list comes from the API: nothing to page through.
    tocControl() { return { kind: '', options: 0, links: [] }; },

    async chapter(arg, ctx) {
      const url = arg.url || location.href;
      if (WATTPAD.test(new URL(url).hostname)) {
        const w = await text(url, ctx).catch(() => null);
        if (w) return w;
      }
      return ctx.generic.chapter(arg);
    },

    // Its search page (manifest "search") is open: novel pages are ^/story/\d+.
    search(arg, ctx) {
      return ctx.generic.search({ ...arg, link: '^/story/\\d+' });
    },
  });
})();

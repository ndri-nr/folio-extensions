// Royal Road for Folio.
// The fiction page carries its whole chapter list as data (window.chapters), while the table on
// screen shows it a page at a time. And some chapters hide a line of text from readers with a
// CSS class from the page's own <style>; it is removed before reading.
(function () {
  const CONTENT = '.chapter-inner.chapter-content';

  // Every chapter, from the page's own data; null when the page has none.
  function listed(abs) {
    const data = Array.isArray(window.chapters) ? window.chapters : null;
    if (!data || !data.length) return null;
    return data.filter(c => c.url && c.visible !== 0)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      .map(c => ({ u: abs(c.url, location.href), t: c.title || '' }));
  }

  folioExt({
    id: 'id.artivy.ext.royalroad',

    async series(arg, ctx) {
      const g = await ctx.generic.series({ ...arg, tocSel: arg.tocSel || '#chapters' });
      const all = listed(ctx.util.abs);
      return all ? { ...g, chapters: all, nextPage: null } : g;
    },

    // The data already has every chapter: no need to page through the table.
    tocControl(arg, ctx) {
      return listed(ctx.util.abs) ? { kind: '', options: 0, links: [] } : ctx.generic.tocControl(arg);
    },

    chapter(arg, ctx) {
      return ctx.generic.chapter({ ...arg, contentSel: arg.contentSel || CONTENT });
    },

    // Text the page's CSS hides (display: none) is not for readers.
    prepare(doc) {
      const css = [...doc.querySelectorAll('style')].map(s => s.textContent).join('\n');
      for (const m of css.matchAll(/\.([\w-]+)\s*\{[^}]*display\s*:\s*none/gi))
        doc.querySelectorAll('.' + CSS.escape(m[1])).forEach(e => e.remove());
    },

    // Its search page (manifest "search") is open: novel pages are ^/fiction/\d+/[^/]+/?$.
    search(arg, ctx) {
      return ctx.generic.search({ ...arg, link: '^/fiction/\\d+/[^/]+/?$' });
    },
  });
})();

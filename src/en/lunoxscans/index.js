// Lunox Novels for Folio.
// A Madara (WordPress) site. The novel page loads its whole chapter list, newest first, with one
// request (POST <novel>/ajax/chapters/). Coin chapters are listed with href="#" until they are
// free or bought by the signed-in reader, so only chapters with a link are kept; the rest join
// the book on a later check.
(function () {
  const TEXT = '.reading-content .text-left';
  const WATERMARK = /translated by Lunox|LunoxScans\.com/i;

  function rows(root, ctx) {
    return [...root.querySelectorAll('a.lunox-chapter-item[href]')]
      .map(a => ({
        u: ctx.util.abs(a.getAttribute('href'), location.href),
        t: (a.getAttribute('data-name') || ctx.util.txt(a.querySelector('.lunox-chapter-name')) || '').trim(),
      }))
      .filter(c => c.u && !c.u.includes('#'))
      .reverse();
  }

  folioExt({
    id: 'id.artivy.ext.lunoxscans',

    async series(arg, ctx) {
      const g = await ctx.generic.series(arg);
      const base = location.origin + location.pathname.replace(/\/?$/, '/');
      const r = await fetch(base + 'ajax/chapters/', { method: 'POST', credentials: 'same-origin' })
        .catch(() => null);
      if (!r || !r.ok) return g;
      const doc = new DOMParser().parseFromString(await r.text(), 'text/html');
      const chapters = rows(doc, ctx);
      if (!chapters.length) return g;
      const synopsis = ctx.util.txt(document.querySelector('.summary__content'));
      return { ...g, synopsis: synopsis || g.synopsis, chapters, nextPage: null };
    },

    // The list comes from the site's own request: no pages to click through.
    tocControl() { return { kind: '', options: 0, links: [] }; },

    chapter(arg, ctx) {
      return ctx.generic.chapter({ ...arg, contentSel: arg.contentSel || TEXT });
    },

    // A coin chapter's page has only "This chapter is locked! Buy it?": leave just that, so it
    // reads as locked. Otherwise drop the translator's notice at the top of the text.
    prepare(doc) {
      if (doc.querySelector('.reading-content .premium-block') && !doc.querySelector(TEXT)) {
        doc.body.innerHTML = '<p>This chapter is locked.</p>';
        return;
      }
      doc.querySelectorAll(TEXT + ' > p').forEach(p => {
        if (WATERMARK.test(p.textContent)) p.remove();
      });
    },

    // Its search page (manifest "search") lists results in .c-tabs-item; novel pages are /series/<slug>/.
    search(arg, ctx) {
      return ctx.generic.search({ ...arg, link: '^/series/[^/]+/?$', scope: '.c-tabs-item' });
    },
  });
})();

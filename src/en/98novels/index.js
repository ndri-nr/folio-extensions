// 98Novels for Folio.
// A Fictioneer (WordPress) site. The story page lists every chapter, oldest first, in
// .chapter-group__list (groups are folded with CSS, but all links are in the page). Titles carry
// the novel's initials ("WTNL Chapter 12"), which are dropped.
(function () {
  const TEXT = '#chapter-content .chapter-formatting';

  folioExt({
    id: 'id.artivy.ext.98novels',

    async series(arg, ctx) {
      const g = await ctx.generic.series(arg);
      const chapters = [...document.querySelectorAll('.story__chapters a.chapter-group__list-item-link[href]')]
        .map(a => ({
          u: ctx.util.abs(a.getAttribute('href'), location.href),
          t: ctx.util.txt(a).replace(/^[A-Z]{2,}\s+(?=Chap)/, ''),
        }))
        .filter(c => c.u);
      if (!chapters.length) return g;
      const summary = document.querySelector('.story__summary');
      // The byline is the translator; the summary names the original author.
      const author = summary && /Author:\s*([^\n]+)/.exec(summary.innerText || '');
      return {
        ...g,
        title: ctx.util.txt(document.querySelector('.story__identity-title')) || g.title,
        author: (author && author[1].trim()) || g.author,
        cover: ctx.util.abs(document.querySelector('.story__thumbnail img')?.getAttribute('src') || '', location.href) || g.cover,
        synopsis: ctx.util.txt(summary) || g.synopsis,
        chapters,
        nextPage: null,
      };
    },

    // The whole list is on the story page: no pages to click through.
    tocControl() { return { kind: '', options: 0, links: [] }; },

    chapter(arg, ctx) {
      return ctx.generic.chapter({ ...arg, contentSel: arg.contentSel || TEXT });
    },

    // Drop the AdSense blocks inside the text.
    prepare(doc) {
      doc.querySelectorAll(TEXT + ' .code-block').forEach(e => e.remove());
    },

    // Its search page (manifest "search") lists results in #search-result-list; story pages are /story/<slug>/.
    search(arg, ctx) {
      return ctx.generic.search({ ...arg, link: '^/story/[^/]+/?$', scope: '#search-result-list' });
    },
  });
})();

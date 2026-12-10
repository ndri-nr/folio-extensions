// ReadTheDrama for Folio.
// Its pages are built by script; Folio reads them in the browser. The novel page has "Start
// Reading" and "Read the Ending" buttons above the chapter list, which put the last chapter
// second; the list itself (.divide-y) is every chapter, oldest first. Chapter text has a
// zero-width space between many words; it is removed.
(function () {
  const LIST = '.divide-y';

  // "Chapter 12" + ": 12 - Chapter 12" -> "Chapter 12"; ": 12 - The Ball" -> "Chapter 12: The Ball".
  function title(a, ctx) {
    const spans = a.querySelectorAll('span');
    const head = ctx.util.txt(spans[0]) || ctx.util.txt(a);
    const rest = ctx.util.txt(spans[1]).replace(/^:\s*/, '').replace(/^\d+\s*-\s*/, '');
    return !rest || /^chapter\s*\d+$/i.test(rest) ? head : `${head}: ${rest}`;
  }

  folioExt({
    id: 'id.artivy.ext.readthedrama',

    async series(arg, ctx) {
      const g = await ctx.generic.series({ ...arg, tocSel: LIST });
      const seen = new Set();
      const chapters = [...document.querySelectorAll(`${LIST} a[href*="/chapters/"]`)]
        .map(a => ({ u: ctx.util.abs(a.getAttribute('href'), location.href), t: title(a, ctx) }))
        .filter(c => c.u && !seen.has(c.u) && seen.add(c.u));
      return chapters.length ? { ...g, tocSel: LIST, chapters, nextPage: null } : g;
    },

    // The whole list is on the page: nothing to page through.
    tocControl() { return { kind: '', options: 0, links: [] }; },

    prepare(doc) {
      const w = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
      while (w.nextNode()) if (w.currentNode.nodeValue.includes('​')) w.currentNode.nodeValue = w.currentNode.nodeValue.replace(/​/g, '');
    },

    // Its search page (manifest "search") is open: novel pages are ^/novels/[^/]+/?$.
    search(arg, ctx) {
      // The site lists every novel on one page: keep the titles that match.
      return ctx.generic.search({ ...arg, link: '^/novels/[^/]+/?$', filter: true });
    },
  });
})();

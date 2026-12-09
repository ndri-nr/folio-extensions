// ReadTheDrama for Folio.
// Its pages are built by script; Folio reads them in the browser.
// Read with Folio's generic reader for now: this extension marks the site as supported, and a
// fix for it, when the site changes, ships here instead of in a Folio update.
folioExt({
  id: 'id.artivy.ext.readthedrama',

  // Its search page (manifest "search") is open: novel pages are ^/novels/[^/]+/?$.
  search(arg, ctx) {
    // The site lists every novel on one page: keep the titles that match.
    return ctx.generic.search({ ...arg, link: '^/novels/[^/]+/?$', filter: true });
  },
});

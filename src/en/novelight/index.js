// Novelight for Folio.
// Chapter text arrives after the page loads; Folio reads it in the browser.
// Read with Folio's generic reader for now: this extension marks the site as supported, and a
// fix for it, when the site changes, ships here instead of in a Folio update.
folioExt({
  id: 'id.artivy.ext.novelight',

  // Its search page (manifest "search") is open: novel pages are ^/book/[^/]+/?$.
  search(arg, ctx) {
    return ctx.generic.search({ ...arg, link: '^/book/[^/]+/?$' });
  },
});

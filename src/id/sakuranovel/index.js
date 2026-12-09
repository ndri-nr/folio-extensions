// Sakuranovel for Folio.
// Behind a Cloudflare check; Folio shows it to the reader when it asks.
// Read with Folio's generic reader for now: this extension marks the site as supported, and a
// fix for it, when the site changes, ships here instead of in a Folio update.
folioExt({
  id: 'id.artivy.ext.sakuranovel',

  // Its search page (manifest "search") is open: novel pages are ^/series/[^/]+/?$.
  search(arg, ctx) {
    return ctx.generic.search({ ...arg, link: '^/series/[^/]+/?$' });
  },
});

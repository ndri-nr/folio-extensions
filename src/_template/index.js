// <Site name> for Folio. Copy this folder to src/<lang>/<slug>/, set manifest.json, and replace
// icon.png with the site's icon (96x96 PNG).
//
// Every function is optional: one you leave out is done by Folio's generic reader. Start from
// ctx.generic and change only what the site gets wrong. Contract: README.md.
(function () {
  folioExt({
    id: 'com.example.ext.site', // the same as manifest.json

    // The novel page the reader pasted is open in the browser.
    async series(arg, ctx) {
      const r = await ctx.generic.series(arg);
      // r.title = r.title.replace(/ Novel$/, '');
      return r;
    },

    // One chapter: arg.url fetched, or (arg.live) the page open in the browser.
    chapter(arg, ctx) {
      return ctx.generic.chapter({ ...arg, contentSel: arg.contentSel || '.chapter-content' });
    },
  });
})();

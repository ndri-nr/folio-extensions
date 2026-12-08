// MyDramaNovel for Folio.
// A Newspaper-theme WordPress site: the chapter text sits in the post's content block, next to
// share buttons, comments and "related" cards that general reading can mistake for it.
(function () {
  const CONTENT = '.tdb_single_content .tdb-block-inner';

  folioExt({
    id: 'id.artivy.ext.mydramanovel',

    chapter(arg, ctx) {
      return ctx.generic.chapter({ ...arg, contentSel: arg.contentSel || CONTENT });
    },
  });
})();

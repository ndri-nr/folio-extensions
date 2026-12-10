// Fenrir Realm for Folio.
// A script-built site: the novel page shows only a few chapters (the first and the latest); the
// whole list comes from its chapter API, oldest first, with each chapter's price. Paid chapters
// are left out until they are free (or bought, when signed in): "Check for new chapters" adds
// them then. A chapter page is read with Folio's generic reader. A visitor not signed in gets
// "Confirm you're human to continue reading" (reCAPTCHA) in place of the text: a gate, for the
// reader to pass on the shown page.
(function () {
  const GATE = /confirm you.re human to continue reading/i;
  const onChapter = () => /^\/series\/[^/]+\/[^/]+\/?$/.test(location.pathname);
  const gated = (doc) => GATE.test(((doc.querySelector('#reader-area') || doc.body || {}).textContent || '').slice(0, 3000));

  // "/series/this-assassin-is-too-wholesome" → "this-assassin-is-too-wholesome"
  const slug = () => (location.pathname.match(/^\/series\/([^/]+)\/?$/) || [])[1];

  folioExt({
    id: 'id.artivy.ext.fenrirealm',

    async series(arg, ctx) {
      const g = await ctx.generic.series(arg);
      const s = slug();
      if (!s) return g;
      const r = await fetch(`/api/new/v2/series/${s}/chapters`, { credentials: 'include' }).catch(() => null);
      if (!r || !r.ok) return g;
      const list = await r.json().catch(() => null);
      if (!Array.isArray(list)) return g;
      const chapters = list
        .filter(c => !c.locked || !c.locked.price || (c.bought && c.bought.bought_at))
        .sort((a, b) => (a.index ?? a.number) - (b.index ?? b.number))
        .map(c => ({ u: `${location.origin}/series/${s}/${c.slug}`, t: (c.name || `Chapter ${c.number}`).trim() }));
      return chapters.length ? { ...g, tocSel: 'fenrirealm-api', chapters, nextPage: null } : g;
    },

    // The list is whole from the API: no page-at-a-time steps.
    tocControl() { return { kind: '', options: 0, links: [] }; },

    state(arg, ctx) {
      const s = ctx.generic.state(arg);
      return onChapter() && gated(document) ? { ...s, gate: true } : s;
    },

    async chapter(arg, ctx) {
      if (arg.live) return gated(document) ? { status: 200, gate: true } : ctx.generic.chapter(arg);
      const r = await ctx.generic.chapter(arg);
      // A fetched page that carries the gate: read it in the browser instead, where the reader passes it.
      return r && r.html && GATE.test(r.html) ? { status: 200, gate: true } : r;
    },
  });
})();

// Azure Chronicles for Folio.
// The novel page shows its chapters 100 at a time, newest first, and loads the other pages with
// a button (admin-ajax "ac_novel_chapter_page"). Folio asks for those pages oldest first, one per
// step. Paid chapters are listed too; their page has no text, only "This chapter is locked", so
// the book stops there until they are free (Folio says it needs an account).
(function () {
  const PROSE = '#ac-chapter-prose';
  const LOCKED = /this chapter is locked/i;

  // Between calls: the novel, and every chapter read so far.
  let found = null;

  function novelId() {
    const m = [...document.scripts].map(s => s.textContent.match(/append\('novel_id',\s*'(\d+)'\)/)).find(Boolean);
    return (m && m[1]) || (document.querySelector('[data-post-id]') || {}).dataset?.postId || null;
  }

  // One page of the chapter list, oldest first: { status, chapters, max }.
  async function page(n, ctx) {
    const fd = new FormData();
    fd.append('action', 'ac_novel_chapter_page');
    fd.append('nonce', (window.acData && window.acData.nonce) || '');
    fd.append('novel_id', found.id);
    fd.append('chapter_page', String(n));
    fd.append('order', 'ASC');
    fd.append('search', '');
    const r = await fetch((window.acData && window.acData.ajaxUrl) || '/wp-admin/admin-ajax.php',
      { method: 'POST', body: fd, credentials: 'same-origin' });
    if (!r.ok) return { status: r.status, chapters: [], max: 0 };
    const res = await r.json();
    if (!res.success) return { status: 500, chapters: [], max: 0 };
    const doc = new DOMParser().parseFromString(`<body>${res.data.html || ''}</body>`, 'text/html');
    return { status: 200, chapters: rows(doc, ctx), max: parseInt(res.data.max_pages, 10) || 1 };
  }

  function rows(root, ctx) {
    return [...root.querySelectorAll('.chapter-row a[href]')].map(a => {
      const label = a.getAttribute('data-ac-chapter-label') || '';
      const shown = ctx.util.txt(a.querySelector('span')) || label;
      return { u: ctx.util.abs(a.getAttribute('href'), location.href), t: shown };
    }).filter(c => c.u);
  }

  folioExt({
    id: 'id.artivy.ext.azurechronicles',

    async series(arg, ctx) {
      const g = await ctx.generic.series(arg);
      const id = novelId();
      if (!id || !document.querySelector('#chapters')) return g;
      found = { id, chapters: [] };
      const first = await page(1, ctx).catch(() => null);
      // The list on screen (newest first), when the site's list request doesn't answer.
      if (!first || !first.chapters.length) return { ...g, chapters: rows(document, ctx).reverse(), nextPage: null };
      found.chapters = first.chapters;
      const synopsis = ctx.util.txt(document.querySelector('#synopsis-content'));
      return { ...g, synopsis: synopsis || g.synopsis, tocSel: '#chapters', chapters: first.chapters, nextPage: null, more: first.max - 1 };
    },

    async more(arg, ctx) {
      if (!found) return { done: true };
      const p = await page(arg.i + 1, ctx);
      found.chapters.push(...p.chapters);
      return { status: p.status, done: p.status === 200 && !p.chapters.length };
    },

    moreDone() {
      if (!found) return {};
      const seen = new Set();
      return { chapters: found.chapters.filter(c => !seen.has(c.u) && seen.add(c.u)) };
    },

    // The list comes from the site's own request: no pages to click through.
    tocControl() { return { kind: '', options: 0, links: [] }; },

    chapter(arg, ctx) {
      return ctx.generic.chapter({ ...arg, contentSel: arg.contentSel || PROSE });
    },

    // A paid chapter's page has no text block: leave only its lock notice, so it reads as locked
    // and never as some other text on the page (comments, the novel's synopsis).
    prepare(doc) {
      if (doc.querySelector(PROSE) || !doc.body || !LOCKED.test(doc.body.textContent)) return;
      doc.body.innerHTML = '<p>This chapter is locked.</p>';
    },

    // Its search page (manifest "search") is open: novel pages are ^/novel/[^/]+/?$.
    search(arg, ctx) {
      return ctx.generic.search({ ...arg, link: '^/novel/[^/]+/?$' });
    },
  });
})();

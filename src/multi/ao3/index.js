// Archive of Our Own (archiveofourown.org) for Folio.
// A work page carries its whole chapter list in the "Chapter Index" drop-down (#selected_id), so
// no further page is needed. A one-chapter work has no list: the work page is its only chapter.
// The adult-content warning is a gate the reader answers themselves; works open only to members
// need the reader logged in (manifest login).
(function () {
  // Multi-chapter works mark the text role="article"; one-chapter works put it right in #chapters.
  const CONTENT = '#chapters .userstuff[role="article"], #chapters > .userstuff';

  const workOf = (url) => { const m = /\/works\/(\d+)/.exec(url || ''); return m && m[1]; };

  // "1. A Title" -> "Chapter 1: A Title"; "3. Chapter 3" -> "Chapter 3".
  const title = (t) => {
    const m = /^(\d+)\.\s*(.*)$/.exec(t.trim());
    if (!m) return t.trim();
    const rest = m[2].trim();
    return !rest || /^chapter\s+\d+$/i.test(rest) ? `Chapter ${m[1]}` : `Chapter ${m[1]}: ${rest}`;
  };

  folioExt({
    id: 'id.artivy.ext.ao3',

    async series(arg, ctx) {
      const g = await ctx.generic.series(arg);
      const work = workOf(location.href);
      if (!work) return g;
      const origin = location.origin;
      const q = (sel) => document.querySelector(sel);
      let chapters = [...document.querySelectorAll('#selected_id option')]
        .map(o => ({ u: `${origin}/works/${work}/chapters/${o.value}`, t: title(ctx.util.txt(o)) }));
      // Opened as "Entire Work": each chapter's heading links to it.
      if (!chapters.length) chapters = [...document.querySelectorAll('#chapters > .chapter .chapter.preface h3.title a[href]')]
        .map((a, i) => ({ u: ctx.util.abs(a.getAttribute('href'), location.href).replace(/[?#].*$/, ''), t: title(`${i + 1}. ${ctx.util.txt(a.parentElement).replace(/^Chapter\s+\d+\s*:?\s*/i, '')}`) }));
      if (!chapters.length && q('#chapters .userstuff')) chapters = [{ u: `${origin}/works/${work}`, t: 'Chapter 1' }];
      const summary = q('.preface .summary .userstuff');
      return {
        ...g,
        url: `${origin}/works/${work}`,
        title: q('h2.title.heading') ? ctx.util.txt(q('h2.title.heading')) : g.title,
        author: [...document.querySelectorAll('h3.byline a[rel="author"]')].map(ctx.util.txt).join(', ') || g.author,
        synopsis: summary ? ([...summary.querySelectorAll('p')].map(ctx.util.txt).filter(Boolean).join('\n') || ctx.util.txt(summary)) : g.synopsis,
        lang: (q('dd.language') && q('dd.language').getAttribute('lang')) || g.lang,
        chapters: chapters.length ? chapters : g.chapters,
        nextPage: chapters.length ? null : g.nextPage,
      };
    },

    chapter(arg, ctx) {
      return ctx.generic.chapter({ ...arg, contentSel: arg.contentSel || CONTENT });
    },

    // The hidden "Chapter Text" heading screen readers get is not part of the story.
    prepare(doc) {
      doc.querySelectorAll('#chapters h3.landmark').forEach(e => e.remove());
    },

    // Its search page (manifest "search") is open: novel pages are ^/works/\d+/?$.
    search(arg, ctx) {
      return ctx.generic.search({ ...arg, link: '^/works/\\d+/?$' });
    },
  });
})();

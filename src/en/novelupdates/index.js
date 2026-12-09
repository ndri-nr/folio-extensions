// NovelUpdates for Folio.
// An index of other sites' chapters, often from more than one translation group (a full one and
// a newer retranslation), listed together. Its release table says whose each release is; the
// book follows the group with the most. Release links (/extnu/<id>/) jump to the translator's
// page, which only the browser can follow, so chapters are read live (see chapter).
(function () {
  const NU = /(?:^|\.)novelupdates\.com$/;
  // Saved as the book's list "selector"; matches no element (books added before extensions use it too).
  const TOC = 'novelupdates';
  const LOGIN = { url: 'https://www.novelupdates.com/login/', ask: 'Log in to NovelUpdates, then tap Done.',
    fail: 'Not logged in to NovelUpdates. Its chapter links show only after you log in.' };
  const title = (t) => t.replace(/^v(\d+)\s*c(?=\d)/i, 'Volume $1 Chapter ').replace(/^c(?=\d)/i, 'Chapter ')
    .replace(/^\p{Ll}/u, (c) => c.toUpperCase());
  const releaseId = (u) => ((u || '').match(/extnu\/(\d+)/) || [])[1];

  // Between calls (Folio paces the release-table pages): every release, and whose each one is.
  let found = null;

  // The group behind each release in one page of the release table ({extnu id: group}).
  const groupsIn = (d, txt) => Object.fromEntries([...d.querySelectorAll('#myTable tbody tr')]
    .map(tr => [releaseId((tr.querySelector('a.chp-release') || {}).href), txt(tr.querySelector('td:nth-child(2)'))])
    .filter(e => e[0]));

  folioExt({
    id: 'id.artivy.ext.novelupdates',

    async series(arg, ctx) {
      const g = await ctx.generic.series(arg);
      const { txt, abs } = ctx.util;
      const id = (document.querySelector('#mypostid') || {}).value;
      if (!id) return g; // not a series page
      // Release links show only to a signed-in reader.
      if (!document.querySelector('a[href*="logout"]')) return { ...g, chapters: [], nextPage: null, login: LOGIN };
      const r = await fetch('/wp-admin/admin-ajax.php', { method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: `action=nd_getchapters&mypostid=${id}&mygrr=0` });
      const list = new DOMParser().parseFromString(await r.text(), 'text/html');
      // Newest first there; a book reads oldest first.
      const chapters = [...list.querySelectorAll('a[href*="/extnu/"]')].reverse()
        .map(a => ({ u: abs(a.getAttribute('href'), location.href), t: title(txt(a)) }));
      const pages = Math.max(1, ...[...document.querySelectorAll('.digg_pagination a')]
        .map(a => +(((a.getAttribute('href') || '').match(/pg=(\d+)/) || [])[1] || 0)));
      found = { chapters, groups: groupsIn(document, txt) };
      // more: the other pages of the release table, one per call (the site answers 429 to a quick run).
      return { ...g, tocSel: TOC, chapters, nextPage: null, more: pages - 1 };
    },

    async more(arg, ctx) {
      const r = await fetch(`${location.pathname}?pg=${arg.i + 1}`, { credentials: 'include' });
      if (r.ok && found) Object.assign(found.groups, groupsIn(new DOMParser().parseFromString(await r.text(), 'text/html'), ctx.util.txt));
      return { status: r.status };
    },

    // The group with the most releases; its releases only.
    moreDone() {
      if (!found) return {};
      const count = {};
      Object.values(found.groups).forEach(g => { count[g] = (count[g] || 0) + 1; });
      const top = Object.keys(count).sort((a, b) => count[b] - count[a])[0];
      return { chapters: top ? found.chapters.filter(c => found.groups[releaseId(c.u)] === top) : found.chapters };
    },

    tocControl() { return { kind: '', options: 0, links: [] }; },

    // A release jumps to another site: only the browser follows it. An empty answer sends Folio
    // to read it live (and to stay live for the rest).
    chapter(arg, ctx) {
      const url = arg.url || location.href;
      if (!arg.live && NU.test(new URL(url).hostname)) return { status: 200, url, html: '', images: [], len: 0 };
      return ctx.generic.chapter(arg);
    },

    // Its search page (manifest "search") is open: novel pages are ^/series/[^/]+/?$.
    search(arg, ctx) {
      return ctx.generic.search({ ...arg, link: '^/series/[^/]+/?$' });
    },
  });
})();

// Archives Novel (archtranslation.com) for Folio.
// A Next.js site: the novel page carries every chapter (grouped in volumes) in its page data,
// not as links, so the list comes from there. A chapter page has its text in blocks of
// `.chapter-reader-body > .space-y-4`, with ads, a watermark image, reactions and the
// translator's card in between; only the text blocks are kept.
(function () {
  const BODY = '.chapter-reader-body';

  // The page data Next.js streams in `self.__next_f.push([1, "…"])` scripts, as one string.
  // Read from the script tags: Next.js empties self.__next_f once the page has started.
  function pageData() {
    return [...document.scripts].map(el => {
      const t = el.textContent;
      if (!t.startsWith('self.__next_f.push(')) return '';
      try { const a = JSON.parse(t.slice(19, t.lastIndexOf(')'))); return typeof a[1] === 'string' ? a[1] : ''; } catch (e) { return ''; }
    }).join('');
  }

  // The JSON array that starts at `from` (an index of "["), by matching brackets.
  function arrayAt(s, from) {
    let depth = 0, str = false;
    for (let i = from; i < s.length; i++) {
      const c = s[i];
      if (str) { if (c === '\\') i++; else if (c === '"') str = false; continue; }
      if (c === '"') str = true;
      else if (c === '[') depth++;
      else if (c === ']' && --depth === 0) return JSON.parse(s.slice(from, i + 1));
    }
    return null;
  }

  function volumes() {
    const s = pageData();
    const at = s.indexOf('"volumes":[');
    try { return at < 0 ? null : arrayAt(s, at + 10); } catch (e) { return null; }
  }

  function book() {
    for (const el of document.querySelectorAll('script[type="application/ld+json"]')) {
      try { const d = JSON.parse(el.textContent); if (d['@type'] === 'Book') return d; } catch (e) { /* not this one */ }
    }
    return {};
  }

  folioExt({
    id: 'id.artivy.ext.archtranslation',

    async series(arg, ctx) {
      const g = await ctx.generic.series(arg);
      const m = location.pathname.match(/^\/novel\/([^/]+)/);
      const vols = m && volumes();
      if (!vols) return g;
      const chapters = [];
      for (const v of vols) for (const c of (v.chapters || [])) {
        chapters.push({ u: `${location.origin}/novel/${m[1]}/chapter/${c.slug || c.id}`, t: c.title || c.subTitle || `Bab ${c.sort}` });
      }
      const b = book();
      const author = b.author && (Array.isArray(b.author) ? b.author[0] : b.author);
      return {
        ...g,
        title: b.name || g.title,
        author: (author && author.name) || g.author,
        cover: (Array.isArray(b.image) ? b.image[0] : b.image) || g.cover,
        tocSel: 'archtranslation-data', chapters, nextPage: null,
      };
    },

    // The list comes from the page data: no pages to click through.
    tocControl() { return { kind: '', options: 0, links: [] }; },

    // Some chapters are only an illustration (the "Bab Cover"): with its image, it is complete,
    // though it has almost no text. The caption gives it text: Folio up to 0.9.15 stops a
    // download at a chapter whose text equals the one before, and "no text" counted as equal.
    async chapter(arg, ctx) {
      const r = await ctx.generic.chapter({ ...arg, contentSel: arg.contentSel || '#folio-arch' });
      if (r.html && r.images && r.images.length && r.len < 200) {
        return { ...r, html: `${r.html}<p><em>(Ilustrasi)</em></p>`, len: 200, whole: true };
      }
      return r;
    },

    // Keep only the chapter's blocks (text and illustrations), without the watermark image.
    // Nothing else stays in the page: the site's menus mention login and Premium, which would
    // make a short chapter (an illustration only) look locked.
    prepare(doc) {
      const blocks = [...doc.querySelectorAll(`${BODY} > .space-y-4`)];
      if (!blocks.length || !doc.body) return;
      const keep = doc.createElement('div');
      keep.id = 'folio-arch';
      for (const b of blocks) {
        b.querySelectorAll('img[src*="wm_"], img[srcset*="wm_"], .adsense-container').forEach(x => (x.closest('div.my-8') || x).remove());
        keep.appendChild(b);
      }
      doc.body.replaceChildren(keep);
    },
  });
})();

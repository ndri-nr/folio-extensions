# Folio extensions

Site readers for [Folio](https://artivy.id/apps/folio/)'s web books. Each extension teaches
Folio how to read one site. When a site changes, the fix ships here as an extension update,
with no Folio release.

- Repository Folio reads: `https://ext.artivy.id/folio/index.json` (built from `src/` by
  `tools/build.mjs`, published by GitHub Pages on every push to `main`).
- Anyone can host another repository in the same format. Folio users add it in
  Settings › Web books › Extensions › Add repository.
- Sites without an extension are read by Folio's generic reader.

An extension is plain JavaScript that runs inside the WebView where Folio reads the site,
after Folio's own `folio-web.js`. It is not an APK, so it never touches Android APIs, files,
or other sites' cookies.

## Layout

```
src/<lang>/<slug>/manifest.json   id, name, lang, version, api, hosts, nsfw, login, loginRequired, search
src/<lang>/<slug>/index.js        folioExt({ ... })
src/<lang>/<slug>/icon.png        the site's icon, 96x96 PNG (shown in Folio's list)
src/_template/                    copy this to start
tools/build.mjs                   checks src/ and writes dist/
tools/serve.mjs                   build + local server for a Folio debug build
```

`manifest.json`:

```json
{
  "id": "id.artivy.ext.royalroad",
  "name": "Royal Road",
  "lang": "en",
  "version": 1,
  "api": 1,
  "hosts": ["royalroad.com"],
  "nsfw": false
}
```

Add `"login": "https://<host>/login/"` when the site has accounts; Folio shows a log-in button that
opens that page. Add `"loginRequired": true` too when it shows chapters only to a logged-in account:
Folio labels it "Login needed" and opens the login page right after it is installed.

Add `"search": "https://<host>/search?q={query}"` when the site has a search page. Folio's
Search novel sites opens it (the reader's words, URL-encoded, in place of `{query}`) and calls the
extension's `search` on that page. Sites without it are left out of the search.

## Contract (api 1)

```js
folioExt({
  id: 'id.artivy.ext.royalroad', // the same as manifest.json
  async series(arg, ctx) {},     // the pasted novel page
  async chapter(arg, ctx) {},    // one chapter
  async tocPage(arg, ctx) {},    // a further page of the chapter list
  tocControl(arg, ctx) {}, tocAct(arg, ctx) {}, tocLinks(arg, ctx) {}, // lists shown a part at a time
  state(arg, ctx) {},            // is the page ready (challenge, gate, loading)
  async more(arg, ctx) {}, moreDone(arg, ctx) {}, // a list read in several paced steps
  prepare(doc, ctx) {},          // clean a chapter page before it is read
  search(arg, ctx) {},           // the novels the open search page lists
});
```

Every function is optional. One you leave out is done by Folio's generic reader. Start from
`ctx.generic.<fn>(arg)` and change only what the site gets wrong.

- `ctx.generic`: Folio's own implementation of each function.
- `ctx.util`: helpers, so every extension produces the same shapes: `load(url)` (fetch +
  parse, `{ status, doc, url }`), `extract(doc, base, contentSel)`, `clean(node, base)`
  (`{ html, images }`), `abs(href, base)`, `txt(el)`, `meta(doc, ...names)`,
  `labelled(doc, re)`, `findCover`, `findToc`, `findNext`, `linksIn`, `isChallenge`,
  `isGate`, `isLocked`, `isChapterLink`, `ownWork`, `selectorFor`.

| Function | Gets | Returns |
|---|---|---|
| `series` | `{ tocSel }` (the selector that worked last time, or none) | `{ url, title, author, cover, synopsis, lang, tocSel, chapters: [{ u, t }], nextPage, login?, more? }` |
| `chapter` | `{ url, live, contentSel }`: `live` = read the page open in the browser instead of fetching `url` | `{ status, url, html, images, len, next, whole? }`, or `{ status, challenge: true }` / `{ gate: true }` / `{ locked: true }` / `{ wrongPage: true }`, or `status: 0` to have Folio open it in the browser |
| `tocPage` | `{ url, tocSel }` | `{ status, challenge, chapters, nextPage }` |
| `more` | `{ i }` (1, 2, … up to `series`' `more`) | `{ status, done? }`. Folio waits 1-2 s between calls and 20 s after a 429 |
| `moreDone` | `{}` | `{ chapters }`: the final list, replacing `series`' |
| `prepare` | the chapter's `Document` | nothing: change the document in place |
| `search` | `{ query }`, on the manifest's `search` page | `{ status, results: [{ url, title, author?, cover? }] }`, or `{ challenge: true }` |

- `search`: start from `ctx.generic.search({ ...arg, link: '^/novel/[^/]+/?$' })`. `link` is a
  pattern for a novel page's path; the generic search finds each result's card, title and cover
  around those links. Add `filter: true` when the page lists every novel (the search runs in the
  page's own script): only titles with every word of the query are kept. Add `scope` (a
  selector) when the page also lists other novels ("popular", "recommended"): only links inside
  its matches count, and no match means no results. Sidebars and widgets (`aside`, `.sidebar`,
  `.widget`) are always skipped. At most 30 results.

- `login: { url, ask, fail }`: the chapter list needs an account. Folio shows `url` to the
  reader with `ask` ("Log in to X, then tap Done."), then calls `series` again. `fail` is the
  message if they still aren't signed in.
- `whole: true`: the text is complete even if short (from an API), so Folio doesn't retry it
  in the browser.
- `html` uses Folio's `__IMG<n>__` placeholders for `images[n]` (absolute URLs). `ctx.util.clean`
  and `ctx.util.extract` produce exactly that.

## Rules (every extension here follows them; CI checks what it can)

1. **Identity.** `id` is reverse-domain of whoever publishes the repository plus a slug
   (`id.artivy.ext.wattpad`, `com.example.ext.site`). Never change it. `version` is a whole
   number and goes up with every change to `index.js`.
2. **Hosts.** Lower case, no scheme, no `www.`. Subdomains match on their own. One extension per
   host in a repository.
3. **Language.** `lang` is ISO 639-1 (`en`, `id`, `ko`, `zh`, `ja`) or `multi`, and the folder
   name under `src/`.
4. **Chapter order and identity.** `chapters` run oldest to newest. `u` is the chapter's stable,
   canonical URL: no session tokens, `utm_*` or `#`. Folio uses the URL to know a chapter; a URL
   that changes makes duplicate chapters.
5. **Chapter titles.** `Chapter 12: Title` (or the site's language, `Bab 12: Judul`), without the
   novel's or site's name.
6. **Chapter text.** Go through `ctx.util.extract` or `ctx.util.clean`. Leave out watermarks,
   navigation, comments and ads. Folio cleans the HTML again in any case.
7. **Failures are answers, not exceptions.** A check page: `{ challenge: true }`. Needs an
   account: `login` (list) or `{ gate: true }`. Paid chapter: `{ locked: true }`. Server error:
   its real status. `throw` only for bugs.
8. **Be kind to the site.** One request per call, unless the site's own API returns everything in
   one. No parallel requests. Pauses are Folio's job.
9. **No timers.** No `setTimeout`/`setInterval`: an off-screen WebView barely runs them. Work in
   steps (`more`, `tocControl`/`tocAct`) and let Folio call again.
10. **Only the site itself.** `fetch` only the hosts in `hosts` (other sites are blocked by the
    browser anyway; answer `status: 0` to have Folio open the page). Never: loading remote code,
    `eval`/`new Function`, analytics, sending anything to another server, storing data, reading or
    filling in passwords.
11. **Readable code.** Not minified or obfuscated, under 100 KB, no libraries beyond `ctx.util`.
12. **Accounts.** Never fill in a login form. Return `login` and the reader signs in themselves.

## Developing one

1. Copy `src/_template/` to `src/<lang>/<slug>/`. Fill in `manifest.json`, add `icon.png`
   (the site's icon, 96x96).
2. Write `index.js`. Start from the generic reader and override only what fails:

   ```js
   (function () {
     folioExt({
       id: 'com.example.ext.site',
       chapter(arg, ctx) {
         return ctx.generic.chapter({ ...arg, contentSel: arg.contentSel || '.chapter-content' });
       },
     });
   })();
   ```

3. `node tools/serve.mjs`: builds and serves `dist/` on port 8080, rebuilding whenever Folio
   asks for `index.json`.
4. In a Folio **debug** build: Settings › Web books › Extensions › Add repository:
   - emulator: `http://10.0.2.2:8080/folio/index.json`
   - phone over USB: `adb reverse tcp:8080 tcp:8080`, then `http://localhost:8080/folio/index.json`

   Install it, then add a novel from the site. After an edit, raise `version`, tap Refresh, then
   Update.
5. Debug in Chrome at `chrome://inspect` (debug builds allow it). In the page's console:
   `await folio.api.series({})` (generic) or `folio.run(0, 'series', {})`.
6. Before a pull request, try a new novel, a check for new chapters, a chapter with pictures, a
   locked chapter and the site's check page if it has one. Then run `node tools/build.mjs --check`.

Your own repository: the same layout, then host `dist/` on any https server and add its
`/folio/index.json` link in Folio.

## Publishing (this repository)

Pushing to `main` runs `.github/workflows/pages.yml`: check, build, and publish `dist/` to GitHub
Pages at `ext.artivy.id`. A pull request is checked, including the version bump of every
changed extension.

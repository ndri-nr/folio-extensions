#!/usr/bin/env node
// Builds dist/ (what ext.artivy.id serves) from src/, and checks every extension on the way.
//   node tools/build.mjs                  build dist/
//   node tools/build.mjs --check          check only (CI on pull requests)
//   node tools/build.mjs --base origin/main   also require a version bump for every changed extension
// No dependencies: Node 20+.
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';

// The extension contract this repository builds for; Folio refuses a newer one.
const API = 1;
const MAX_BYTES = 100 * 1024;
const ID = /^[a-z][a-z0-9_]*(\.[a-z0-9_]+){2,}$/;
const HOST = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/;
const LANG = /^(?:[a-z]{2}|multi)$/;
// What an extension must never do (README, rule 10). A check, not a sandbox: review still reads the code.
const FORBIDDEN = [
  [/\beval\s*\(/, 'eval()'],
  [/\bnew\s+Function\s*\(/, 'new Function()'],
  [/\bimportScripts\s*\(|\bimport\s*\(/, 'loading code'],
  [/createElement\s*\(\s*['"`]script/i, 'adding a <script>'],
  [/\bsetTimeout\s*\(|\bsetInterval\s*\(/, 'timers (an off-screen WebView barely runs them)'],
  [/\b(?:localStorage|sessionStorage|indexedDB)\b/, 'storing data in the site'],
  [/sendBeacon|XMLHttpRequest/, 'requests other than fetch()'],
];

const args = process.argv.slice(2);
const check = args.includes('--check');
const base = args.includes('--base') ? args[args.indexOf('--base') + 1] : null;
const root = fileURLToPath(new URL('..', import.meta.url));
const src = join(root, 'src');
const out = join(root, 'dist');
const errors = [];
const fail = (where, msg) => errors.push(`${where}: ${msg}`);

const dirs = readdirSync(src).filter(l => !l.startsWith('_') && statSync(join(src, l)).isDirectory())
  .flatMap(l => readdirSync(join(src, l)).filter(s => statSync(join(src, l, s)).isDirectory()).map(s => `${l}/${s}`)).sort();

const exts = [], ids = new Map(), hosts = new Map();
for (const dir of dirs) {
  const at = `src/${dir}`;
  const [lang, slug] = dir.split('/');
  let m;
  try { m = JSON.parse(readFileSync(join(src, dir, 'manifest.json'), 'utf8')); } catch (e) { fail(at, `manifest.json: ${e.message}`); continue; }
  const code = existsSync(join(src, dir, 'index.js')) ? readFileSync(join(src, dir, 'index.js'), 'utf8') : null;
  if (!code) { fail(at, 'index.js is missing'); continue; }
  if (!ID.test(m.id || '')) fail(at, `id "${m.id}" must be reverse-domain (com.example.ext.site)`);
  if (!m.name || typeof m.name !== 'string') fail(at, 'name is missing');
  if (m.lang !== lang || !LANG.test(lang)) fail(at, `lang "${m.lang}" must match its folder "${lang}" (ISO 639-1 or multi)`);
  if (!Number.isInteger(m.version) || m.version < 1) fail(at, 'version must be a whole number from 1');
  if (!Number.isInteger(m.api) || m.api < 1 || m.api > API) fail(at, `api must be 1..${API}`);
  if (!Array.isArray(m.hosts) || !m.hosts.length) fail(at, 'hosts is missing');
  for (const h of m.hosts || []) {
    if (!HOST.test(h) || h.startsWith('www.')) fail(at, `host "${h}": lower case, no scheme, no www.`);
    if (hosts.has(h)) fail(at, `host ${h} is already ${hosts.get(h)}'s`); else hosts.set(h, m.id);
  }
  if (m.login !== undefined) {
    let u = null; try { u = new URL(m.login); } catch {}
    if (!u || u.protocol !== 'https:' || !(m.hosts || []).some(h => u.hostname === h || u.hostname.endsWith('.' + h)))
      fail(at, 'login must be an https:// page on one of its hosts');
  }
  if (m.search !== undefined) {
    let u = null; try { u = new URL(String(m.search).replace('{query}', 'q')); } catch {}
    if (!u || u.protocol !== 'https:' || !String(m.search).includes('{query}') || !(m.hosts || []).some(h => u.hostname === h || u.hostname.endsWith('.' + h)))
      fail(at, 'search must be an https:// page on one of its hosts, with {query} where the words go');
  }
  if (m.loginRequired && !m.login) fail(at, 'loginRequired needs login (its login page)');
  if (ids.has(m.id)) fail(at, `id ${m.id} is already used by ${ids.get(m.id)}`); else ids.set(m.id, at);
  if (Buffer.byteLength(code) > MAX_BYTES) fail(at, `index.js is over ${MAX_BYTES / 1024} KB`);
  if (!code.includes(`'${m.id}'`) && !code.includes(`"${m.id}"`)) fail(at, `index.js must call folioExt({ id: '${m.id}' })`);
  if (code.split('\n').some(l => l.length > 300)) fail(at, 'index.js looks minified (a line over 300 characters); keep it readable');
  for (const [re, what] of FORBIDDEN) if (re.test(code)) fail(at, `not allowed: ${what}`);
  try { new vm.Script(code, { filename: `${at}/index.js` }); } catch (e) { fail(at, `syntax: ${e.message}`); }
  // Loads and registers itself the way Folio runs it.
  try {
    let got = null;
    vm.runInNewContext(code, { folioExt: (d) => { got = d; }, window: {}, location: { hostname: m.hosts?.[0] || '' } });
    if (!got || got.id !== m.id) fail(at, 'folioExt was not called with this id');
  } catch (e) { fail(at, `running it failed: ${e.message}`); }
  if (base) {
    const old = (p) => { try { return execFileSync('git', ['show', `${base}:${p}`], { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString(); } catch { return null; } };
    const oldCode = old(`${at}/index.js`), oldMan = old(`${at}/manifest.json`);
    if (oldCode !== null && oldMan !== null && oldCode !== code && JSON.parse(oldMan).version >= m.version)
      fail(at, `index.js changed: raise version above ${JSON.parse(oldMan).version}`);
  }
  const icon = existsSync(join(src, dir, 'icon.png')) ? `${lang}/${slug}.png` : null;
  exts.push({ dir, code, icon, entry: { id: m.id, name: m.name, lang, version: m.version, api: m.api, hosts: m.hosts,
    file: `${lang}/${slug}.js`, sha256: createHash('sha256').update(code).digest('hex'), icon, nsfw: !!m.nsfw, login: m.login || null, loginRequired: !!m.loginRequired,
    search: m.search || null } });
}

if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log(`${exts.length} extensions OK`);
if (check) process.exit(0);

rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'folio'), { recursive: true });
for (const e of exts) {
  mkdirSync(join(out, 'folio', e.dir.split('/')[0]), { recursive: true });
  writeFileSync(join(out, 'folio', e.entry.file), e.code);
  if (e.icon) copyFileSync(join(src, e.dir, 'icon.png'), join(out, 'folio', e.icon));
}
const index = { name: 'Artivy', api: API, extensions: exts.map(e => e.entry) };
writeFileSync(join(out, 'folio', 'index.json'), JSON.stringify(index, null, 2) + '\n');
copyFileSync(join(root, 'CNAME'), join(out, 'CNAME'));
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
writeFileSync(join(out, 'index.html'), `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Folio extensions</title>
<style>body{font:16px/1.5 system-ui,sans-serif;max-width:640px;margin:40px auto;padding:0 16px;color:#222;background:#fbf8f3}
li{display:flex;gap:12px;align-items:center;margin:10px 0}img{width:32px;height:32px;border-radius:8px}small{color:#777}
code{background:#eee;padding:2px 6px;border-radius:4px}@media(prefers-color-scheme:dark){body{background:#1b1a18;color:#eee}code{background:#333}small{color:#aaa}}</style>
<h1>Folio extensions</h1>
<p>Site readers for <a href="https://artivy.id/apps/folio/">Folio</a>'s web books. Folio already knows this repository:
Settings, Web books, Extensions. Its address is <code>https://ext.artivy.id/folio/index.json</code>.</p>
<ul style="list-style:none;padding:0">${exts.map(e => `<li>${e.icon ? `<img src="folio/${e.icon}" alt="">` : ''}<span>${esc(e.entry.name)}<br>
<small>${esc(e.entry.hosts.join(', '))} · ${esc(e.entry.lang)} · v${e.entry.version}${e.entry.search ? ' · search' : ''}${e.entry.loginRequired ? ' · login needed' : ''}</small></span></li>`).join('')}</ul>
<p><small>Write one: <a href="https://github.com/ndri-nr/folio-extensions">github.com/ndri-nr/folio-extensions</a></small></p>
`);
console.log(`dist/ written: ${exts.length} extensions`);

#!/usr/bin/env node
// Builds, then serves dist/ on port 8080 for Folio debug builds:
//   emulator:  http://10.0.2.2:8080/folio/index.json
//   phone:     adb reverse tcp:8080 tcp:8080, then http://localhost:8080/folio/index.json
// Rebuilds on every request to index.json, so an edit shows up after Refresh in Folio.
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = join(root, 'dist');
const port = +(process.env.PORT || 8080);
const types = { '.json': 'application/json', '.js': 'text/javascript', '.png': 'image/png', '.html': 'text/html' };
const build = () => { try { execFileSync(process.execPath, [join(root, 'tools/build.mjs')], { stdio: 'inherit' }); return true; } catch { return false; } };
build();
createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
  if (path.endsWith('/index.json') && !build()) { res.writeHead(500); res.end('build failed, see the terminal'); return; }
  let file = join(dist, path);
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!file.startsWith(dist) || !existsSync(file)) { res.writeHead(404); res.end(); return; }
  console.log(req.method, path);
  res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  createReadStream(file).pipe(res);
}).listen(port, () => console.log(`Serving dist/ on http://localhost:${port}/folio/index.json`));

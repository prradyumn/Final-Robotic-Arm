// Copies three.js (core + only the addons the game imports) and GSAP from node_modules into vendor/.
// vendor/ is committed, so the game runs with no install; run this only to update a library:
//   npm install three@latest gsap@latest && npm run vendor
// Every vendored .js is then minified in place with esbuild (same code: names shortened, comments and
// whitespace gone, licence comments kept), which roughly halves what a player downloads and parses.
// `npm run vendor -- --readable` keeps the plain copies for debugging inside three.js or GSAP.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'src');
const NM = path.join(ROOT, 'node_modules');
const OUT = ROOT;
const rel = (p) => path.relative(ROOT, p);
const mkdir = (d) => fs.mkdirSync(d, { recursive: true });
const copy = (from, to) => { mkdir(path.dirname(to)); fs.copyFileSync(from, to); };
if (!fs.existsSync(path.join(NM, 'three'))) throw new Error('Run npm install first.');
const jsFiles = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p); else if (e.name.endsWith('.js')) jsFiles.push(p);
  }
})(SRC);

// ---------- vendor: three.js (core + only the addons used, with their own imports) ----------
const VT = path.join(OUT, 'vendor', 'three');
for (const f of ['three.module.js', 'three.core.js']) copy(path.join(NM, 'three/build', f), path.join(VT, 'build', f));
copy(path.join(NM, 'three/LICENSE'), path.join(VT, 'LICENSE'));
const addonRoots = new Set();
for (const p of jsFiles) {
  for (const m of fs.readFileSync(p, 'utf8').matchAll(/from '(three\/examples\/jsm\/[^']+)'/g)) addonRoots.add(m[1]);
}
const seen = new Set();
function addAddon(file) {
  if (seen.has(file)) return;
  seen.add(file);
  copy(file, path.join(VT, path.relative(path.join(NM, 'three'), file)));
  const text = fs.readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  for (const m of text.matchAll(/(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\s*['"]([^'"]+)['"]/g)) {
    const spec = m[1] || m[2];
    if (spec === 'three') continue;
    if (spec.startsWith('three/addons/')) { addAddon(path.join(NM, 'three/examples/jsm', spec.slice(13))); continue; }
    if (!spec.startsWith('.')) throw new Error(`make_web: unexpected bare import "${spec}" in ${rel(file)}`);
    addAddon(path.resolve(path.dirname(file), spec));
  }
}
for (const spec of addonRoots) addAddon(path.join(NM, 'three', spec.slice('three/'.length)));

// ---------- vendor: GSAP (ES module build) ----------
const VG = path.join(OUT, 'vendor', 'gsap');
for (const f of ['index.js', 'gsap-core.js', 'CSSPlugin.js']) copy(path.join(NM, 'gsap', f), path.join(VG, f));
for (const f of ['LICENSE.md', 'README.md']) if (fs.existsSync(path.join(NM, 'gsap', f))) { copy(path.join(NM, 'gsap', f), path.join(VG, f)); break; }

// ---------- minify every vendored file in place ----------
const VD = path.join(OUT, 'vendor');
const vendored = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p); else if (e.name.endsWith('.js')) vendored.push(p);
  }
})(VD);
if (!process.argv.includes('--readable')) {
  execFileSync('npx', ['--yes', 'esbuild@0.27.0', ...vendored, '--minify', '--legal-comments=inline', '--charset=utf8',
    `--outbase=${VD}`, `--outdir=${VD}`, '--allow-overwrite', '--log-level=warning'], { stdio: 'inherit' });
}

const ver = (pkg) => JSON.parse(fs.readFileSync(path.join(NM, pkg, 'package.json'), 'utf8')).version;
console.log(`vendor/ ready: three ${ver('three')} (+${seen.size} addon files), gsap ${ver('gsap')}`);

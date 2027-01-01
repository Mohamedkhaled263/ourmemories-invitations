#!/usr/bin/env node
/* Static export for Cloudflare Workers with Static Assets.
 *
 * Copies the site into ./dist exactly as the live site serves it, leaving behind
 * everything that is not part of the site (git, database migrations, dev scripts,
 * dev previews, docs).
 *
 * Run:   node build/cf-export.mjs
 * Then:  npx wrangler deploy      (reads ./dist, see wrangler.jsonc)
 */
import { cpSync, rmSync, mkdirSync, readdirSync, statSync, writeFileSync, readFileSync } from 'node:fs';
import { join, dirname, relative, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'dist');

/* Not part of the public site. Anything not listed here is exported. */
const EXCLUDE_DIRS = new Set([
  '.git', '.github', 'node_modules', 'dist',
  'supabase',   // migrations, schema, seed
  'build',      // this script
  'tools',      // local capture scripts
  'preview',    // dev previews, nothing links to them
]);
const EXCLUDE_ROOT_FILES = new Set([
  '.gitignore', 'wrangler.jsonc', 'CF-CHECKLIST.md',
  'README.md', 'README-ADMIN.md', 'DESIGN-RULES.md',
  'MANIFEST.md', 'MANIFEST-fix.md', 'MANIFEST.txt',
]);

function keep(src) {
  const rel = relative(ROOT, src);
  if (rel === '') return true;
  const parts = rel.split('/');
  if (EXCLUDE_DIRS.has(parts[0])) return false;
  if (parts.length === 1 && EXCLUDE_ROOT_FILES.has(parts[0])) return false;
  return true;
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
for (const name of readdirSync(ROOT)) {
  const src = join(ROOT, name);
  if (!keep(src)) continue;
  cpSync(src, join(OUT, name), { recursive: true });
}

/* Belt and braces: even if something slips through the copy, it is not uploaded. */
writeFileSync(join(OUT, '.assetsignore'), [
  '.assetsignore',
  '.git/',
  'supabase/',
  'build/',
  'tools/',
  'preview/',
  '*.md',
  '!kit/CREDITS.md',
  'wrangler.jsonc',
  'CF-CHECKLIST.md',
  '',
].join('\n'));

/* ---- point the host-specific files at the copy, when we know its address ----
   sitemap.xml and robots.txt must carry an absolute URL, so they cannot be relative.
   Set CF_SITE_URL (e.g. CF_SITE_URL=https://om.example.com) and they are rewritten for
   the copy; without it they keep the old host and the run says so. */
const OLD_BASE = 'https://mohamedkhaled263.github.io/ourmemories-invitations/';
const NEW_BASE = process.env.CF_SITE_URL
  ? process.env.CF_SITE_URL.replace(/\/+$/, '') + '/'
  : null;
if (NEW_BASE) {
  for (const name of ['robots.txt', 'sitemap.xml']) {
    const p = join(OUT, name);
    try {
      const body = readFileSync(p, 'utf8');
      writeFileSync(p, body.split(OLD_BASE).join(NEW_BASE));
    } catch (e) { /* file not in the site */ }
  }
}

/* ---- report ---- */
const TEXT = new Set(['.html', '.js', '.css', '.json', '.xml', '.txt', '.webmanifest']);
const files = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p);
    else files.push({ p, size: st.size });
  }
})(OUT);

const bytes = files.reduce((a, f) => a + f.size, 0);
const pages = files.filter((f) => f.p.endsWith('.html')).length;

/* the old host must not survive in markup; it is a warning anywhere else */
const OLD = 'mohamedkhaled263.github.io';
const offenders = [];
const notes = [];
for (const f of files) {
  if (!TEXT.has(extname(f.p))) continue;
  const body = readFileSync(f.p, 'utf8');
  if (!body.includes(OLD)) continue;
  if (extname(f.p) === '.html') offenders.push(relative(OUT, f.p));
  else notes.push(relative(OUT, f.p));
}

/* nothing may be root-relative: the same files serve from a subpath too */
const rooted = [];
for (const f of files) {
  if (extname(f.p) !== '.html') continue;
  const body = readFileSync(f.p, 'utf8');
  const m = body.match(/(?:src|href)="\/[^"]*"/g);
  if (m) rooted.push(relative(OUT, f.p) + ' -> ' + m.slice(0, 3).join(' '));
}

const largest = files.slice().sort((a, b) => b.size - a.size).slice(0, 5);

console.log('exported to dist/');
console.log('  files   ', files.length);
console.log('  pages   ', pages);
console.log('  size    ', (bytes / 1024 / 1024).toFixed(1) + ' MB');
console.log('  largest ', largest.map((f) => relative(OUT, f.p) + ' ' + Math.round(f.size / 1024) + 'k').join(', '));
console.log('  old host in pages:', offenders.length ? offenders.join(', ') : 'none');
console.log('  old host elsewhere:', notes.length ? notes.join(', ') : 'none');
console.log('  host-specific files:', NEW_BASE ? 'pointed at ' + NEW_BASE : 'still on the old host (set CF_SITE_URL to rewrite robots.txt and sitemap.xml)');
console.log('  root-relative links:', rooted.length ? rooted.join(' | ') : 'none');
if (offenders.length) {
  console.error('\nFAIL: the old domain is still in a page.');
  process.exit(1);
}

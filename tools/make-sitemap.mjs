// Usage (from the repo root): node tools/make-sitemap.mjs .
// Writes <repo-dir>/sitemap.xml listing every indexable HTML page with its
// canonical GitHub Pages URL and the date of its last commit.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const repo = process.argv[2];
const BASE = 'https://consult-ant.github.io/consult-ant/';
const git = (...args) => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8' });

// Tracked and new (untracked, not ignored) pages, so a page shows up before it's committed.
const files = git('ls-files', '-co', '--exclude-standard', '-z', '*.html').split('\0').filter(Boolean)
  // Skip noindexed pages and redirect pages left at old addresses.
  .filter((f) => !/<meta[^>]+(name="robots"[^>]+noindex|http-equiv="refresh")/i.test(readFileSync(join(repo, f), 'utf8')))
  .sort((a, b) => (a === 'index.html' ? -1 : b === 'index.html' ? 1 : a.localeCompare(b)));

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const entries = files.map((f) => {
  const path = f.endsWith('index.html') ? f.slice(0, -'index.html'.length) : f;
  const loc = BASE + path.split('/').map(encodeURIComponent).join('/');
  // Last commit date; today for a page that isn't committed yet.
  const lastmod = git('log', '-1', '--format=%cs', '--', f).trim() || new Date().toISOString().slice(0, 10);
  return `  <url>\n    <loc>${esc(loc)}</loc>\n    <lastmod>${lastmod}</lastmod>\n  </url>`;
});

writeFileSync(join(repo, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join('\n')}\n</urlset>\n`);
console.log(`${entries.length} URLs written`);

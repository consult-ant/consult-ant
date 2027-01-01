// Usage (from the repo root): node tools/make-feed.mjs
// Writes feed.xml, the RSS feed of new pages, from the dated cards
// (data-published) on the section indexes and the blog posts in POSTS below.
// Newest first, at most LIMIT items. feed.css styles it for anyone who opens it
// in a browser.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const BASE = 'https://consult-ant.github.io/consult-ant/';
const LIMIT = 30;

const SECTIONS = {
  visuals: 'Data Visualisations',
  looker: 'Looker',
  educational: 'Educational',
  apps: 'Apps',
  games: 'Games',
  music: 'Music',
};

// Blog posts have no cards, so list them here when they are published:
// { path: 'blog/my-post/', title: '', desc: '', image: 'blog/my-post/share.jpg', published: 'YYYY-MM-DDTHH:MM:SSZ' }
// Plain text, paths relative to the repo root; image is optional.
const POSTS = [];

const ENTITIES = { amp: '&', quot: '"', lt: '<', gt: '>', apos: "'", nbsp: ' ', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', ndash: '–', mdash: '—', hellip: '…' };
const plain = (html) => html.replace(/<[^>]+>/g, '').replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => {
  if (e[0] === '#') return String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
  if (!(e in ENTITIES)) throw new Error(`Unknown entity ${m}: add it to ENTITIES`);
  return ENTITIES[e];
}).replace(/\s+/g, ' ').trim();
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const urlFor = (path) => BASE + path.split('/').map((p) => encodeURIComponent(decodeURIComponent(p))).join('/');

const items = POSTS.map((post) => ({ ...post, category: 'Blog' }));
for (const [section, category] of Object.entries(SECTIONS)) {
  const html = readFileSync(`${section}/index.html`, 'utf8');
  for (const [, published, card] of html.matchAll(/<article class="project-card"[^>]*\sdata-published="([^"]+)"[^>]*>([\s\S]*?)<\/article>/g)) {
    const pick = (re) => (card.match(re) || [])[1];
    const href = pick(/<h2><a class="project-link" href="([^"]+)"/);
    const title = pick(/<h2>([\s\S]*?)<\/h2>/);
    const desc = pick(/<p>([\s\S]*?)<\/p>/);
    const image = pick(/<img src="([^"]+)"/);
    if (!href || !title || !desc) throw new Error(`Can't read the ${published} card in ${section}/index.html`);
    items.push({ path: `${section}/${href}`, title: plain(title), desc: plain(desc), image: image && `${section}/${image}`, published, category });
  }
}

for (const item of items) {
  item.date = new Date(item.published);
  if (Number.isNaN(item.date.getTime())) throw new Error(`Bad published date "${item.published}" for ${item.path}`);
  if (!existsSync(item.path.endsWith('/') ? `${item.path}index.html` : item.path)) throw new Error(`No page at ${item.path}`);
}
items.sort((a, b) => b.date - a.date);
const latest = items.slice(0, LIMIT);

const MIME = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
const entry = ({ path, title, desc, image, date, category }) => [
  '    <item>',
  `      <title>${esc(title)}</title>`,
  `      <link>${esc(urlFor(path))}</link>`,
  `      <guid isPermaLink="true">${esc(urlFor(path))}</guid>`,
  `      <pubDate>${date.toUTCString()}</pubDate>`,
  `      <category>${esc(category)}</category>`,
  `      <description>${esc(desc)}</description>`,
  ...(image ? [`      <media:content url="${esc(urlFor(image))}" medium="image" type="${MIME[image.split('.').pop().toLowerCase()]}"/>`] : []),
  '    </item>',
].join('\n');

writeFileSync('feed.xml', `<?xml version="1.0" encoding="UTF-8"?>
<?xml-stylesheet type="text/css" href="feed.css"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:media="http://search.yahoo.com/mrss/">
  <channel>
    <title>consult-ant</title>
    <link>${BASE}</link>
    <description>New data visualisations, games, apps, music and Looker projects by Ant Pulley.</description>
    <language>en-gb</language>
    <lastBuildDate>${latest[0].date.toUTCString()}</lastBuildDate>
    <atom:link href="${BASE}feed.xml" rel="self" type="application/rss+xml"/>
${latest.map(entry).join('\n')}
  </channel>
</rss>
`);
console.log(`${latest.length} of ${items.length} items written to feed.xml`);

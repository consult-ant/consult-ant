// Usage (from the repo root): node tools/installable.mjs [--check]
//
// Makes every page listed in APPS installable on a phone. For each one it writes
// manifest.webmanifest in the page's folder, and a block of head tags just before </head>.
// Re-running is safe: the block sits between marker comments and is replaced.
// With --check, only reports pages whose files are missing or out of date.
//
// Each folder also needs two icons made by hand, icon-192.png and icon-512.png: square, filling the
// whole canvas, with the subject inside the middle 80% (phones cut them to a circle or rounded square).
//
// Ant Gym is not listed. It has its own manifest and service worker, with its install steps in Settings.
// Nor is Ant Rider: its page links to the game on another site, which has its own manifest.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const START = '<!-- install:start -->';
const END = '<!-- install:end -->';

// name: the full name. short: the label under the icon, 12 characters or so.
// color: status bar and splash screen, from the page's own palette.
// landscape: open sideways. Only for games whose Full screen button turns the phone too.
// saves: the page keeps progress, scores or lists in the browser.
// later: files in the folder that only load part-way through, so they are saved for offline up front.
const APPS = {
  'games/ant_em_up': { name: 'Ant-em-up', short: 'Ant-em-up', color: '#24103a', landscape: true, saves: true },
  'games/flying_ant_simulator': { name: 'Flying Ant Simulator', short: 'Flying Ant', color: '#1f3d1c', landscape: true, saves: true, later: ['packets/free.jpg'] },
  'games/ice_rink': { name: 'Ice Rink', short: 'Ice Rink', color: '#4a1f40', saves: true },
  'games/brick_builder': { name: 'Brick Builder', short: 'Brick Builder', color: '#d01012', saves: true },
  'games/commute_simulator': { name: 'Ant’s Commute Simulator', short: 'Commute Sim', color: '#1e2a4a', saves: true },
  'games/colony_crawl_poc': { name: 'Colony Crawl', short: 'Colony Crawl', color: '#1a130c', saves: true, later: ['hero-archer.jpg', 'hero-valkyrie.jpg', 'hero-wizard.jpg'] },
  'games/ant_theft_auto': { name: 'Ant Theft Auto', short: 'Ant Theft', color: '#1c1d20', saves: true },
  'games/letchworth_walk': { name: 'A Walk Round Letchworth Garden City', short: 'Letchworth', color: '#8c3a26' },
  'games/festive_walk': { name: 'A Festive Walk Round My Portfolio', short: 'Festive Walk', color: '#0b1626', landscape: true },
  'games/frostmere_poc': { name: 'Frostmere', short: 'Frostmere', color: '#0b1018', landscape: true },
  'games/rpg_map_demo': { name: 'RPG Map Demo', short: 'RPG Map', color: '#3f7a3a' },
  'games/rpg_battle_prototype': { name: 'Turn-Based Combat Prototype', short: 'RPG Combat', color: '#243b6b' },
  'educational/periodic_table': { name: 'Periodic Table Explorer', short: 'Elements', color: '#3a241a' },
  'educational/solar_system': { name: 'Solar System Explorer', short: 'Solar System', color: '#080a0d' },
  'educational/spelling_app': { name: 'Spelling Practice', short: 'Spelling', color: '#1c2a4f', saves: true },
};

const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

function manifestFor(app) {
  const icon = (size, purpose) => ({ src: `icon-${size}.png`, sizes: `${size}x${size}`, type: 'image/png', purpose });
  // No "id": browsers then use start_url, which is different for every page. An id of "./" would be
  // read as the root of the whole domain, making every page count as the same app.
  return JSON.stringify({
    name: app.name,
    short_name: app.short,
    start_url: './',
    scope: './',
    display: 'standalone',
    ...(app.landscape && { orientation: 'landscape' }),
    background_color: app.color,
    theme_color: app.color,
    icons: [icon(192, 'any'), icon(512, 'any'), icon(512, 'maskable')],
  }, null, 2) + '\n';
}

function tagsFor(app, html) {
  const root = '../../';
  return [
    START,
    ...(/<meta name="theme-color"/.test(html) ? [] : [`<meta name="theme-color" content="${app.color}">`]),
    `<meta name="apple-mobile-web-app-title" content="${esc(app.short)}">`,
    '<link rel="manifest" href="manifest.webmanifest">',
    '<link rel="apple-touch-icon" href="icon-192.png">',
    `<link rel="stylesheet" href="${root}install-app.css"><script src="${root}install-app.js"${app.saves ? ' data-saves' : ''}${app.later ? ` data-later="${app.later.join(' ')}"` : ''} defer></script>`,
    END,
  ].join('\n');
}

const check = process.argv.includes('--check');
let problems = 0;

for (const [folder, app] of Object.entries(APPS)) {
  for (const size of [192, 512]) {
    if (!existsSync(`${folder}/icon-${size}.png`)) { console.error(`missing icon: ${folder}/icon-${size}.png`); problems++; }
  }
  const page = `${folder}/index.html`, manifest = `${folder}/manifest.webmanifest`;
  const html = readFileSync(page, 'utf8');
  const eol = html.includes('\r\n') ? '\r\n' : '\n';
  const bare = html.replace(new RegExp(`${START}[\\s\\S]*?${END}\\r?\\n`), '');
  const at = bare.indexOf('</head>');
  if (at < 0) { console.error(`no </head>: ${page}`); problems++; continue; }
  const next = bare.slice(0, at) + tagsFor(app, bare).replace(/\n/g, eol) + eol + bare.slice(at);
  const files = [[page, html, next], [manifest, existsSync(manifest) ? readFileSync(manifest, 'utf8') : '', manifestFor(app)]];
  for (const [path, was, now] of files) {
    if (was.replace(/\r\n/g, '\n') === now.replace(/\r\n/g, '\n')) continue;
    if (check) { console.error(`out of date: ${path}`); problems++; } else { writeFileSync(path, now); console.log(`updated ${path}`); }
  }
}
if (problems) process.exitCode = 1;
else console.log(`${Object.keys(APPS).length} installable pages ${check ? 'up to date' : 'done'}`);

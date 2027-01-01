// Usage (from the repo root): node tools/seo-meta.mjs [--check]
//
// Writes the SEO head block (title, description, canonical, Open Graph and
// Twitter tags) into every page listed in PAGES, straight after <title>.
// Re-running is safe: the block sits between marker comments and is replaced.
// With --check, only reports pages whose block is missing or out of date.
//
// Add a new page here when you publish it, then run the script and
// `node tools/make-sitemap.mjs .`.
import { readFileSync, writeFileSync } from 'node:fs';

const BASE = 'https://consult-ant.github.io/consult-ant/';
const SITE = 'consult-ant';
const DEFAULT_IMAGE = 'assets/og-default.jpg';
const START = '<!-- seo:start -->';
const END = '<!-- seo:end -->';

// title: the full <title> text (plain text, not HTML).
// desc: meta description, plain text, ideally 110–160 characters.
// image: share image, relative to the repo root (defaults to DEFAULT_IMAGE).
// type: og:type, 'article' for sub pages, 'website' for the front page and indexes.
const PAGES = {
  // Front page and section indexes
  'index.html': {
    title: 'Ant Pulley — Data Viz, Games, Looker & BI Portfolio | consult-ant',
    desc: 'Ant Pulley’s portfolio of browser games and data viz: 3D RPG prototypes, an ant colony adventure, a commute simulator, Looker data apps and interactive visuals.',
    type: 'website',
  },
  'visuals/index.html': {
    title: 'Data Visualisations — Ant Pulley | consult-ant',
    desc: 'Interactive data visualisations by Ant Pulley: a 3D lighthouse map, Sankey diagrams, Voronoi treemaps, scrolling data stories and an X-Men film explorer.',
    type: 'website',
  },
  'looker/index.html': {
    title: 'Looker Dashboards & Data Apps — Ant Pulley | consult-ant',
    desc: 'Looker projects by Ant Pulley: data apps, a build-your-own dashboard, comic-book KPI alerts, lightsaber KPIs, a virtual gallery walk and a Looker quiz game.',
    type: 'website',
  },
  'educational/index.html': {
    title: 'Educational Apps — Ant Pulley | consult-ant',
    desc: 'Educational web apps by Ant Pulley: an interactive periodic table, a 3D Solar System explorer linked to the school science curriculum, and spelling practice.',
    type: 'website',
  },
  'apps/index.html': {
    title: 'Apps — Ant Pulley | consult-ant',
    desc: 'Apps by Ant Pulley, including Ant Gym: a workout planner and log for the gym, home, runs and tennis, with an ant that gets stronger as you train.',
    type: 'website',
  },
  'games/index.html': {
    title: 'Browser Games & 3D Prototypes — Ant Pulley | consult-ant',
    desc: 'Play browser games by Ant Pulley: a London commuter simulator, an ant colony adventure, a 3D snowy RPG, a brick builder, ant dungeons and walkable 3D towns.',
    type: 'website',
  },
  'music/index.html': {
    title: 'Music Tools & Visualisations — Ant Pulley | consult-ant',
    desc: 'Music projects by Ant Pulley: a jazz improvisation helper, a saxophone fingering chart, visualised saxophone solos and animated carol sing-alongs.',
    type: 'website',
  },
  'blog/index.html': {
    title: 'Blog — Ant Pulley | consult-ant',
    desc: 'Ant Pulley’s blog, coming soon: posts on AI, visualisations, games and business intelligence, alongside a portfolio of apps, visuals and games.',
    type: 'website',
  },

  // Visualisations
  'visuals/skyrim_census/index.html': {
    title: 'Skyrim Census — consult-ant',
    desc: 'All 2,629 characters of Skyrim, counted: explore them by map, race, skill and stats, or ask AI Ant, who has read the whole ledger.',
    image: 'visuals/skyrim_census/skyrim-census-thumbnail.jpg',
  },
  // No card of its own: it opens from the Skyrim Census page.
  'visuals/skyrim_moot/index.html': {
    title: 'The Moot: Skyrim Census — consult-ant',
    desc: 'All 2,629 people in the Skyrim Census, one torch each. Ask where they live, how strong they are or who would marry you, and watch the crowd move to answer.',
    image: 'visuals/skyrim_moot/skyrim-moot-thumbnail.jpg',
  },
  'visuals/bee_swarm/index.html': {
    title: 'Bee Swarm — consult-ant',
    desc: 'More than 250 British bee species in one swarm, all drawn to the same scale: find the giants, the loners, the cuckoos and the bees that live underground.',
    image: 'visuals/bee_swarm/bee-swarm-thumbnail.jpg',
  },
  'visuals/vinyl/index.html': {
    title: 'Vinyl — consult-ant',
    desc: 'Five letters, five charts: how the record fell, came back and overtook the CD, drawn from US music data for 1973 to 2025.',
    image: 'visuals/vinyl/vinyl-thumbnail.jpg',
  },
  'visuals/tennis_serves/index.html': {
    title: 'Tennis Serves and Spin — consult-ant',
    desc: 'Flat, slice, kick, topspin-slice and the underarm: watch each serve’s flight, spin and bounce in slow motion, then open the 3D court and look round it.',
    image: 'visuals/tennis_serves/tennis-serves-thumbnail.jpg',
  },
  'visuals/x_men/x_men.html': {
    title: 'Mutant Perspectives: The X-Men films, one mutant at a time — consult-ant',
    image: 'visuals/x_men/x-men-thumbnail.jpg',
  },
  'visuals/star_songs/star_songs.html': {
    title: 'Star Songs Constellation — consult-ant',
    desc: 'Fourteen songs with ‘Star’ in the title become 3D star systems, orbited by their cover versions at a distance set by how many years later each one came.',
    image: 'visuals/star_songs/star-songs-thumbnail.jpg',
  },
  'visuals/sankey_pankey/sankey_pankey.html': {
    title: 'Sankey Pankey: Westerosi Entanglements — consult-ant',
    desc: 'Sankey Pankey: trace the alliances, affairs and doomed romances of Westeros from first spark to final body count, couple by couple.',
    image: 'visuals/sankey_pankey/sankey-pankey-thumbnail.jpg',
  },
  'visuals/lighthouses/keepers_of_the_rock_uk_ireland_3d_lighthouse_diorama.html': {
    title: 'Keepers of the Rock — UK & Ireland 3D Lighthouse Diorama — consult-ant',
    desc: 'Fly around 253 lighthouses and harbour lights of Britain and Ireland, flashing in their real light patterns, with shipwrecks and keepers at work.',
    image: 'visuals/lighthouses/lighthouses-thumbnail.jpg',
  },
  'visuals/final_fantasy_7/index.html': {
    title: 'Is Final Fantasy VII the best Final Fantasy? — consult-ant',
    desc: 'Weigh sales, reviews and staying power to crown the best Final Fantasy, then explore the party, materia and a playable battle.',
    image: 'visuals/final_fantasy_7/ff7-thumbnail.png',
  },
  'visuals/gta_v_vehicles/gta_vehicle_database.html': {
    title: 'Los Santos Vehicle Database — GTA V — consult-ant',
    desc: 'An interactive GTA V vehicle database: explore every class and manufacturer, and compare vehicles by overall rating, speed and handling.',
    image: 'visuals/gta_v_vehicles/gta-vehicle-database-thumbnail.png',
  },
  'visuals/hot_air_balloons/index.html': {
    title: 'The Great Balloon Registry — consult-ant',
    desc: 'Explore 7,235 registered hot-air balloons by manufacturer, decade and balloon shape.',
    image: 'visuals/hot_air_balloons/great-balloon-registry-thumbnail.png',
  },
  'visuals/what_does_likely_mean/index.html': {
    title: 'How likely is “likely”? — consult-ant',
    desc: '5,174 people cast 51,740 head-to-head votes to rank 19 everyday probability words, from “Will Happen” to “Almost No Chance”. See how much their meanings vary.',
    image: 'visuals/what_does_likely_mean/likely-thumbnail.png',
  },
  'visuals/cowbells/cowbell_infographic.html': {
    title: 'MM2026 Week 40: The Great Cowbell Census — consult-ant',
    desc: 'The Great Cowbell Census: 659 songs by 450 artists, from the Cowbell Hall of Fame to song-title trends.',
    image: 'visuals/cowbells/cowbell_infographic_thumbnail.png',
  },
  'visuals/cowbells/cowbell_story.html': {
    title: 'The Cowbell Chronicles — consult-ant',
    desc: 'The Cowbell Chronicles: scroll through 659 cowbell songs, an artist hall of fame and the cowbell canon.',
    image: 'visuals/cowbells/cowbell_story_thumbnail.png',
  },
  'visuals/coffee_imports/coffee_imports.html': {
    title: 'Top Coffee Importing Countries 2015–2019 — consult-ant',
    desc: 'A year-by-year Voronoi treemap of the top coffee importing countries from 2015 to 2019, sized by 60-kg bags.',
    image: 'visuals/coffee_imports/coffee_imports_thumbnail.jpg',
  },
  'visuals/minnesota_turkeys/index.html': {
    title: 'Minnesota Turkey Infographic — consult-ant',
    desc: 'A fact sheet on Minnesota’s turkey production from 2023 data: the poultry mix, the leading turkey states and exports.',
    image: 'visuals/minnesota_turkeys/minnesota_turkey_thumbnail.png',
  },

  // Looker
  'looker/gallery_walk/index.html': {
    title: 'Gallery Walk — Looker Project — consult-ant',
    desc: 'Why struggle with logistics? An example of a virtual Gallery Walk built in Looker, with a bit of an ‘Expo’ feel.',
    image: 'looker/gallery_walk/gallery-walk-thumbnail.jpg',
  },
  'looker/learning_game/index.html': {
    title: 'Looker Learning Game — consult-ant',
    desc: 'House of Looker Games: a game-show style quiz on Looker and conversational analytics, coded in Looker Data Apps.',
    image: 'looker/learning_game/learning-game-share.jpg',
  },
  'looker/build_your_own/index.html': {
    title: 'Build your Own Dashboard — Looker Project — consult-ant',
    desc: 'Your dashboard, your way: a Looker dashboard prototype where you choose your own KPIs and charts, then move and resize the tiles on a grid.',
    image: 'looker/build_your_own/build-your-own-share.jpg',
  },
  'looker/comic_book/index.html': {
    title: 'Looker Comic Book — consult-ant',
    desc: 'Do your KPIs pack a punch? A Looker KPI grid that pops up comic-book borders and words like POW! and KABOOM! whenever a KPI is trending the wrong way.',
    image: 'looker/comic_book/comic-book-share.jpg',
  },
  'looker/dataapps/index.html': {
    title: 'Looker Data Apps — consult-ant',
    desc: 'A fully functional dashboard built as a Looker data app, recreating features from a range of BI tools: KPI cards, trend and breakdown charts, filters and cross-filtering.',
    image: 'looker/dataapps/data-apps-share.jpg',
  },
  'looker/lightsabers/index.html': {
    title: 'Looker Light Sabers — consult-ant',
    desc: 'Six lightsabers, six live ecommerce KPIs: press a hilt to ignite its blade. A Looker recreation of an old Tableau viz, built with GitHub Copilot from a GIF.',
    image: 'looker/lightsabers/light-sabers-share.jpg',
  },

  // Educational
  'educational/periodic_table/index.html': {
    title: 'Periodic Table Explorer — consult-ant',
    desc: 'Explore all 118 elements: click any one to zoom in on its key facts, uses and discovery, or slide the temperature to see which ones melt and boil.',
    image: 'educational/periodic_table/periodic-table-thumbnail.jpg',
  },
  'educational/solar_system/index.html': {
    title: 'Solar System Explorer — consult-ant',
    image: 'educational/solar_system/solar_system-thumbnail.jpg',
  },
  'educational/spelling_app/index.html': {
    title: 'Spelling Practice — consult-ant',
    desc: 'Create your own spelling lists and practise them with drawing, word matching and written tests.',
    image: 'educational/spelling_app/spelling-app-thumbnail.png',
  },

  // Apps
  'apps/ant_gym/index.html': {
    title: 'Ant Gym — consult-ant',
    desc: 'Plan gym and home workouts, log sets, runs and tennis, and level up an ant that gets stronger as you do. Installs on your phone and works offline.',
    image: 'apps/ant_gym/ant-gym-thumbnail.jpg',
  },

  // Games
  'games/ant_rider/index.html': {
    title: 'Ant Rider — consult-ant',
    desc: 'Race ants on the backs of ladybirds, beetles and grasshoppers through a garden, a pond, a vegetable patch and a shed.',
    image: 'games/ant_rider/ant-rider-thumbnail.jpg',
  },
  'games/ant_em_up/index.html': {
    title: 'Ant-em-up — consult-ant',
    desc: 'Ant takes on Ladybird in a one-on-one fight on a neon rooftop, with acid sprays, shell rolls and a stampeding colony.',
    image: 'games/ant_em_up/ant-em-up-thumbnail.jpg',
  },
  'games/flying_ant_simulator/index.html': {
    title: 'Flying Ant Simulator — consult-ant',
    desc: 'A 3D ant flight simulator: eight missions and free flight in a giant back garden, with rings, rain, wasps, a hungry frog and Flying Ant Day itself.',
    image: 'games/flying_ant_simulator/flying-ant-simulator-thumbnail.jpg',
  },
  'games/ice_rink/index.html': {
    title: 'Ice Rink — consult-ant',
    desc: 'Land spins and jumps to earn stars, then spend them on new tricks, outfits, skates and hairstyles in the dressing room.',
    image: 'games/ice_rink/ice-rink-thumbnail.jpg',
  },
  'games/brick_builder/index.html': {
    title: 'Brick Builder — consult-ant',
    desc: 'Snap together studded bricks in 3D: pick a brick type, a colour and a baseplate, then orbit, pan and zoom around your build.',
    image: 'games/brick_builder/brick-builder-thumbnail.jpg',
  },
  'games/commute_simulator/index.html': {
    title: 'Ant’s Commute Simulator — consult-ant',
    image: 'games/commute_simulator/commute-simulator-thumbnail.jpg',
  },
  'games/colony_crawl_poc/index.html': {
    title: 'Colony Crawl – Ant Dungeon Proof of Concept — consult-ant',
    image: 'games/colony_crawl_poc/colony-crawl-thumbnail.jpg',
  },
  'games/ant_theft_auto/index.html': {
    title: 'Ant Theft Auto — consult-ant',
    desc: 'Grow the ant colony from one small ant: quest for the Queen, unlock new parts of the garden and dig new rooms in the anthill.',
    image: 'games/ant_theft_auto/ant-theft-auto-thumbnail.jpg',
  },
  'games/letchworth_walk/index.html': {
    title: 'A Walk Round Letchworth Garden City — consult-ant',
    image: 'games/letchworth_walk/letchworth-walk-thumbnail.png',
  },
  'games/festive_walk/index.html': {
    title: 'A Festive Walk Round My Portfolio — consult-ant',
    image: 'games/festive_walk/festive-walk-thumbnail.jpg',
  },
  'games/frostmere_poc/index.html': {
    title: 'Frostmere – 3D RPG Proof of Concept — consult-ant',
    image: 'games/frostmere_poc/frostmere-thumbnail.jpg',
  },
  'games/rpg_map_demo/index.html': {
    title: 'RPG Map Demo — consult-ant',
    desc: 'A prototype RPG map you can walk a character round, opening chests and fighting a troll.',
  },
  'games/rpg_battle_prototype/index.html': {
    title: 'Turn-Based Combat Prototype — consult-ant',
    desc: 'A quick prototype of a traditional turn-based RPG battle system, playable in the browser.',
    image: 'games/rpg_battle_prototype/turn-based-combat-thumbnail.png',
  },

  // Music
  'music/animatronic_reindeer_choir/animatronic_reindeer_choir.html': {
    title: 'Animatronic Reindeer Choir — consult-ant',
    desc: 'Four animatronic reindeer sing whole Christmas carols in four-part harmony, with the lyrics word by word and a live tracker for each part.',
    image: 'music/animatronic_reindeer_choir/reindeer-choir-thumbnail.jpg',
  },
  'music/sax_solos/index.html': {
    title: 'Six Saxophones After Midnight — consult-ant',
    image: 'music/sax_solos/sax-solos-thumbnail.jpg',
  },
  'music/jazz_improv/index.html': {
    title: 'Jazz Improv Helper — consult-ant',
    image: 'music/jazz_improv/jazz-improv-thumbnail.png',
  },
  'music/sax_fingering/index.html': {
    title: 'Saxophone Fingering Chart — consult-ant',
    image: 'music/sax_fingering/sax-fingering-thumbnail.png',
  },
  'music/carol_of_the_bells/elf_choir_carol_of_the_bells.html': {
    title: 'Elf Choir: Carol of the Bells — consult-ant',
    image: 'music/carol_of_the_bells/elf-choir-thumbnail.jpg',
  },
};

// Pages whose document is replaced at runtime by a bundled template: the block
// is written into the template's <head> as well, so it survives rendering.
const BUNDLED = new Set(['visuals/what_does_likely_mean/index.html']);

const decode = (s) => s.replace(/&(#\d+|#x[0-9a-f]+|amp|quot|lt|gt|apos|[lr]squo|[lr]dquo|ndash|mdash|hellip|nbsp);/gi, (m, e) => {
  const named = { amp: '&', quot: '"', lt: '<', gt: '>', apos: "'", lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', ndash: '–', mdash: '—', hellip: '…', nbsp: ' ' };
  if (e[0] === '#') return String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
  return named[e.toLowerCase()] ?? m;
});
const attr = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const text = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const urlFor = (file) => BASE + (file.endsWith('index.html') ? file.slice(0, -'index.html'.length) : file)
  .split('/').map(encodeURIComponent).join('/');
const shortTitle = (t) => t.replace(/\s+[—|]\s+consult-ant$/, '').replace(/\s+—\s+Ant Pulley$/, '');

// ---- Structured data (JSON-LD) ----
// Facts about Ant come from the front page's About section; keep them in step.
const PERSON_ID = BASE + '#person';
const WEBSITE_ID = BASE + '#website';
const PERSON = {
  '@type': 'Person',
  '@id': PERSON_ID,
  name: 'Ant Pulley',
  url: BASE,
  description: 'AI, data visualisation and BI professional. Works in AI and business intelligence at Lloyds Banking Group; former Tableau Ambassador and Vizzie award winner.',
  worksFor: { '@type': 'Organization', name: 'Lloyds Banking Group' },
  knowsAbout: ['Looker', 'Conversational analytics', 'Agentic BI', 'Business intelligence', 'Data visualisation', 'Tableau', 'Browser game development'],
  award: 'Vizzie award',
  sameAs: ['https://www.linkedin.com/in/antpulley/', 'https://public.tableau.com/app/profile/ant.pulley/vizzes'],
};
const WEBSITE = { '@type': 'WebSite', '@id': WEBSITE_ID, name: SITE, url: BASE, inLanguage: 'en-GB', publisher: { '@id': PERSON_ID } };

// Section folder → breadcrumb name and the genre given to its pages.
const SECTIONS = {
  visuals: { name: 'Data Visualisations', genre: 'Interactive data visualisation' },
  looker: { name: 'Looker', genre: 'Looker project' },
  educational: { name: 'Educational', genre: 'Educational web app' },
  apps: { name: 'Apps', genre: 'Web app' },
  games: { name: 'Games', genre: 'Browser game' },
  music: { name: 'Music', genre: 'Interactive music project' },
  blog: { name: 'Blog', genre: 'Blog post' },
};

// Card links and data-published dates from each section index, keyed by page path.
const cardsBySection = {};
const published = {};
for (const section of Object.keys(SECTIONS)) {
  const html = readFileSync(`${section}/index.html`, 'utf8');
  cardsBySection[section] = [];
  for (const m of html.matchAll(/<article class="project-card"([^>]*)>([\s\S]*?)<\/article>/g)) {
    const href = (m[2].match(/class="project-link"[^>]*href="([^"]+)"|href="([^"]+)"[^>]*class="project-link"/) || []).slice(1).find(Boolean);
    if (!href || /^https?:/.test(href)) continue;
    const file = `${section}/${decodeURIComponent(href)}`.replace(/\/$/, '/index.html');
    cardsBySection[section].push(file);
    const date = (m[1].match(/data-published="([^"]+)"/) || [])[1];
    if (date) published[file] = date;
  }
}

const crumb = (items) => ({
  '@type': 'BreadcrumbList',
  itemListElement: items.map(([name, url], i) => ({ '@type': 'ListItem', position: i + 1, name, item: url })),
});

function jsonLd(file, page, desc, ogTitle, url, image) {
  const graph = [];
  const section = file.split('/')[0];
  if (file === 'index.html') {
    graph.push(WEBSITE, PERSON, {
      '@type': 'ProfilePage', '@id': url + '#webpage', url, name: ogTitle, description: desc,
      isPartOf: { '@id': WEBSITE_ID }, mainEntity: { '@id': PERSON_ID }, about: { '@id': PERSON_ID },
      primaryImageOfPage: image, inLanguage: 'en-GB',
    });
  } else if (file === `${section}/index.html`) {
    const collection = {
      '@type': 'CollectionPage', '@id': url + '#webpage', url, name: ogTitle, description: desc,
      isPartOf: { '@id': WEBSITE_ID }, author: { '@id': PERSON_ID }, image, inLanguage: 'en-GB',
    };
    // The blog has no cards, so it gets no item list.
    if (cardsBySection[section].length) {
      collection.mainEntity = {
        '@type': 'ItemList',
        itemListElement: cardsBySection[section].map((f, i) => ({ '@type': 'ListItem', position: i + 1, url: urlFor(f) })),
      };
    }
    graph.push(collection);
    graph.push(crumb([['Home', BASE], [SECTIONS[section].name, url]]));
  } else {
    const work = {
      '@type': 'CreativeWork', '@id': url + '#work', url, name: ogTitle, headline: ogTitle, description: desc,
      genre: SECTIONS[section].genre, image, inLanguage: 'en-GB',
      author: { '@id': PERSON_ID }, isPartOf: { '@id': WEBSITE_ID },
    };
    if (published[file]) work.datePublished = published[file];
    graph.push(work);
    graph.push(crumb([['Home', BASE], [SECTIONS[section].name, urlFor(`${section}/index.html`)], [ogTitle, url]]));
  }
  // Person and WebSite are defined in full on the front page and referenced by @id elsewhere.
  const json = JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c');
  return `<script type="application/ld+json">${json}</script>`;
}

function block(file, page, desc) {
  const url = urlFor(file);
  const ogTitle = file === 'index.html' ? 'Ant Pulley — Data Viz, Games, Looker & BI Portfolio' : shortTitle(page.title);
  const image = urlFor(page.image || DEFAULT_IMAGE);
  return [
    START,
    `<meta name="description" content="${attr(desc)}">`,
    `<link rel="canonical" href="${url}">`,
    // Lets feed readers find the feed from the front page and section indexes.
    ...(page.type === 'website' ? [`<link rel="alternate" type="application/rss+xml" title="${SITE}" href="${BASE}feed.xml">`] : []),
    `<meta property="og:type" content="${page.type || 'article'}">`,
    `<meta property="og:site_name" content="${SITE}">`,
    `<meta property="og:title" content="${attr(ogTitle)}">`,
    `<meta property="og:description" content="${attr(desc)}">`,
    `<meta property="og:url" content="${url}">`,
    `<meta property="og:image" content="${image}">`,
    `<meta property="og:locale" content="en_GB">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    jsonLd(file, page, desc, ogTitle, url, image),
    END,
  ];
}

const check = process.argv.includes('--check');
let changed = 0, problems = 0;

for (const [file, page] of Object.entries(PAGES)) {
  let html = readFileSync(file, 'utf8');
  const original = html;

  // Take the description from the page itself when PAGES doesn't give one.
  const existing = html.match(/<meta\s+name="description"\s+content="([^"]*)"\s*\/?>/i);
  const desc = page.desc || (existing && decode(existing[1]));
  if (!desc) { console.error(`NO DESCRIPTION: ${file}`); problems++; continue; }

  // Remove an old block and any loose description tag outside it.
  html = html.replace(new RegExp(`[ \\t]*${START}[\\s\\S]*?${END}\\r?\\n?`), '');
  html = html.replace(/[ \t]*<meta\s+name="description"\s+content="[^"]*"\s*\/?>\r?\n?/i, '');

  const titleMatch = html.match(/^([ \t]*)<title>[\s\S]*?<\/title>[ \t]*\r?\n?/m);
  if (!titleMatch) { console.error(`NO <title>: ${file}`); problems++; continue; }
  const indent = titleMatch[1] || '  ';
  const eol = titleMatch[0].endsWith('\r\n') ? '\r\n' : '\n';
  const lines = block(file, page, desc);
  html = html.replace(titleMatch[0],
    `${indent}<title>${text(page.title)}</title>${eol}` + lines.map((l) => indent + l).join(eol) + eol);

  if (BUNDLED.has(file)) {
    // Outer document: language and viewport for crawlers that don't run JS.
    html = html.replace(/<html>/, '<html lang="en">');
    // (The template's own viewport tag is JSON-escaped, so this only matches the outer one.)
    html = html.replace(/[ \t]*<meta name="viewport"[^>]*>\r?\n/, '');
    html = html.replace(`${indent}${START}`, `${indent}<meta name="viewport" content="width=device-width, initial-scale=1">${eol}${indent}${START}`);
    // The template is a JSON string inside <script type="__bundler/template">,
    // with "</" written as "</". Edit the raw string text in place so the
    // rest of the template keeps its exact encoding.
    // "<!--" is also escaped: inside a <script> element it changes how the
    // browser finds the element's end.
    const enc = (s) => JSON.stringify(s).slice(1, -1).replace(/<\//g, '<\\u002F').replace(/<!--/g, '\\u003C!--');
    const raw = enc(`<title>${text(page.title)}</title>\n<meta name="viewport" content="width=device-width, initial-scale=1">\n` + lines.join('\n') + '\n');
    const tpl = html.match(/<script type="__bundler\/template">\s*"/);
    if (!tpl) { console.error(`NO TEMPLATE: ${file}`); problems++; continue; }
    const head = html.slice(tpl.index);
    const re = new RegExp(String.raw`<title>(?:(?!\\u002Ftitle>).)*?<\\u002Ftitle>\\n(?:<meta name=\\"viewport\\"[^>]*>\\n)?(?:\\u003C!-- seo:start -->.*?\\u003C!-- seo:end -->\\n)?`);
    const m = head.match(re);
    if (!m) { console.error(`NO TEMPLATE <title>: ${file}`); problems++; continue; }
    html = html.slice(0, tpl.index) + head.replace(m[0], () => raw);
  }

  if (html !== original) {
    changed++;
    if (check) console.log(`OUT OF DATE: ${file}`);
    else writeFileSync(file, html);
  }
}

console.log(`${Object.keys(PAGES).length} pages, ${changed} ${check ? 'out of date' : 'updated'}, ${problems} problems`);
if (problems || (check && changed)) process.exitCode = 1;

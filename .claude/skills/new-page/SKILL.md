---
name: new-page
description: Add a new sub page to the consult-ant site (an app, educational app, game, Looker detail page, music page or visualisation), including its section index card, front-page card and Latest Content fallback. Use whenever the user asks to build, add or publish a new page, game, app, Looker example or visualisation on the site.
---

# Adding a new page to consult-ant

The rules live in `AGENTS.md` and `DESIGN-SYSTEM.md`; this skill is the order to apply them in. If anything here disagrees with those files, they win, and this skill should be fixed.

## 1. Ask first, then wait

Before writing any code, ask the user these questions and wait for answers. Do not invent credits, card text or content.

1. **Section and location**: `educational/`, `apps/`, `games/`, `looker/`, `music/` or `visuals/`; the folder name; the page title. The page is `index.html` in its folder unless the user wants another file name. Folder and file names are lower case with no spaces (use `_` or `-`), because they become the page's URL.
2. **Info button ("i")**: yes or no (games and pages in `apps/` always have one, so for those only ask about the rows). If yes, exactly which rows the "How this page was built" dialog lists (for example Idea, Visual Design and Build, Data source, Images/assets) and who or what produced each.
3. **Theme**: colours for the Back button (`--site-back-bg`, `--site-back-fg`) and, if there is one, the info button and dialog (`--site-info-bg`, `--site-info-fg`, `--site-info-panel`, `--site-info-edge`), or "take them from the page's own palette".
4. **Section index card**: the kicker (e.g. `Interactive visualisation · 2026`), the one-sentence description, and the thumbnail image (file name and where it comes from).
5. **Viz mode** (for any page whose main content is a data visualisation, in any section): editorial (serious, analytical, journalistic) or playful (lighthearted, whimsical, game-like).


Ask them together in one message. If the user has already answered some in the conversation, only ask the rest.

## 2. Build the page

For a data visualisation, load the skill for the agreed viz mode first (`editorial-viz` or `playful-viz`) and follow it, along with the "Visual & Copy Craft Standards" in `AGENTS.md`.

Create `<section>/<folder>/index.html` (or the agreed file name). Paths to shared files go up two levels (`../../`).

Give the page exactly one `<h1>`: its visible title. If the title is drawn in SVG or canvas, add a visually hidden `<h1>` with the same words. Don't write a meta description, canonical, Open Graph or JSON-LD tags by hand: step 7 generates them.

In `<head>`:

```html
<link rel="stylesheet" href="../../back-button.css">
<script src="../../back-button.js" defer></script>
<!-- only with an info button -->
<link rel="stylesheet" href="../../info-button.css">
<script src="../../info-button.js" defer></script>
```

At the top of `<body>`, the Back button with the agreed colours and `href="../"`:

```html
<a class="site-back" href="../" aria-label="Back" style="--site-back-bg:#...;--site-back-fg:#..."><span class="site-back__icon" aria-hidden="true">&larr;</span><span class="site-back__label" aria-hidden="true">Back</span></a>
```

If it has an info button, the documented markup from `DESIGN-SYSTEM.md` ("Info button"), with exactly the rows the user gave. For a game or a page in `apps/`, put `<dt>Version</dt><dd>v1.0</dd>` first, before those rows (v1.0 marks the first release):

```html
<button type="button" class="site-info" aria-label="How this page was built" aria-haspopup="dialog" aria-controls="site-info-dialog" aria-expanded="false" style="--site-info-bg:#...;--site-info-fg:#..."><span aria-hidden="true">i</span></button>
<dialog id="site-info-dialog" class="site-info-dialog" aria-labelledby="site-info-title" style="--site-info-panel:...;--site-info-fg:#...;--site-info-edge:#...">
  <h2 id="site-info-title">How this page was built</h2>
  <dl>
    <dt>Idea</dt><dd>...</dd>
    <dt>Visual Design and Build</dt><dd>...</dd>
  </dl>
  <form method="dialog"><button type="submit" class="site-info-close">Close</button></form>
</dialog>
```

Immediately before `</body>`, the beacon, exactly once (copy it from `index.html` so the token matches):

```html
<!-- Cloudflare Web Analytics --><script type='module' src='https://static.cloudflareinsights.com/beacon.min.js' data-cf-beacon='{"token": "1360dffe57804f1eba78f4a3256f47e8"}'></script><!-- End Cloudflare Web Analytics -->
```

Section-specific points:

- **Games and visualisations** may have their own visual theme. They do not load `seasonal/seasonal.js` or the chat widget (see `AGENTS.md` for the Festive Walk and Letchworth Walk exceptions).
- **Looker detail pages** are portfolio pages: load `style.css`, then `../../seasonal/seasonal.js` straight after it, then `../../chat-widget.css` and `../../chat-widget.js` straight after that. Use `.video-embed` for YouTube videos.
- Keep keyboard focus visible, use semantic HTML, make it responsive and respect `prefers-reduced-motion`.

Put the thumbnail next to the page, e.g. `<section>/<folder>/<folder>-thumbnail.jpg`: 1200×720 (the 5:3 card shape), JPEG at quality 85, ideally under 150 KB. It is also the page's social share image, so don't use a GIF or SVG. For an animated demo (such as a Looker screen recording), the card gets a still frame and the page gets a muted looping MP4, not a GIF: see "Screen recordings" in `DESIGN-SYSTEM.md`.

Include 'Ant Pulley' in the pages footer credits, and any other contributors the user specified. Use the same credits in the section index card and front-page card.

## 3. Get the publish timestamp

Use one UTC timestamp for both cards:

```bash
date -u +%Y-%m-%dT%H:%M:%SZ
```

## 4. Section index card

In `<section>/index.html`, add the card as the **first** `article` in the `.project-grid`. Paths are relative to the section folder; the title is an `h2`:

```html
<article class="project-card" data-published="YYYY-MM-DDTHH:MM:SSZ">
  <a class="project-link" href="<folder>/" aria-label="Open <Title>">
    <figure class="thumb screenshot-thumb" aria-hidden="true"><img src="<folder>/<thumbnail>" alt=""></figure>
  </a>
  <p class="card-kicker"><Kicker></p>
  <h2><a class="project-link" href="<folder>/"><Title></a></h2>
  <p><Description></p>
</article>
```

Link to a folder's `index.html` as the folder (`<folder>/`), never `<folder>/index.html`; link to any other file by its name. Leave the `img` without `width`, `height` or `loading`: step 7 adds them.

## 5. Front-page category card

In the root `index.html`, find the matching `section.category` under "Explore my work". Add the same card as the **first** card, with:

- paths relative to the site root (`<section>/<folder>/...`),
- the same text, thumbnail and `data-published` value,
- the title as an `h4`.

Each category shows **exactly two** cards (one while its section only has one page): remove the oldest when adding a third (it stays on the section index).

## 6. Latest Content fallback

In the root `index.html`, update the static cards inside `[data-latest-content]` so they show the **two newest pages site-wide, other than the one in Ant's Pick**, newest first. Compare `data-published` values across all front-page categories to decide. These fallback cards:

- have **no** `data-published` attribute,
- use `h3` titles,
- otherwise copy the front-page card (root-relative paths).

Do not touch the **Ant's Pick** section (`.featured-post`) unless the user asks.

## 7. Search and sharing tags, card images, sitemap

1. Add the page to `PAGES` in `tools/seo-meta.mjs`, in its section's group:

   ```js
   '<section>/<folder>/index.html': {
     title: '<Title> — consult-ant',
     desc: '<one or two sentences, 110–160 characters, usually the card description>',
     image: '<section>/<folder>/<thumbnail>',
   },
   ```

   Base the description on the card text or the page itself; don't add claims the user hasn't made.
2. Run, from the repo root:

   ```bash
   node tools/seo-meta.mjs          # title, description, canonical, Open Graph, JSON-LD
   node tools/card-images.mjs       # card image sizes and lazy loading
   node tools/make-sitemap.mjs .    # sitemap.xml
   node tools/make-feed.mjs         # feed.xml, from the section card
   ```

   `seo-meta.mjs` writes the block between `<!-- seo:start -->` and `<!-- seo:end -->` straight after `<title>`; it takes the publish date for the JSON-LD from the section card's `data-published`.

3. For a game, an educational app or a page in `apps/`, make it installable on a phone: save `icon-192.png` and `icon-512.png` in its folder, add it to `APPS` in `tools/installable.mjs` and run `node tools/installable.mjs`. See "Install on a phone" in `DESIGN-SYSTEM.md`.

## 8. Check before finishing

Run these and fix anything that fails:

```bash
PAGE=<section>/<folder>/index.html
node tools/seo-meta.mjs --check                                      # 0 out of date, 0 problems
node tools/installable.mjs --check                                   # up to date, no missing icons
grep -c '<h1[ >]' "$PAGE"                                            # must be 1
grep -c '<folder>/' sitemap.xml                                      # page listed (1)
grep -c '<guid.*<folder>/' feed.xml                                    # in the RSS feed (1)
grep -c 'static.cloudflareinsights.com/beacon.min.js' "$PAGE"       # must be 1
tail -n 3 "$PAGE"                                                    # beacon just before </body>
grep -c 'class="site-back"' "$PAGE"                                  # must be 1
grep -o 'class="site-back" href="[^"]*"' "$PAGE"                     # href="../"
grep -c 'id="site-info-dialog"' "$PAGE"                              # 1 with info button (always for a game or app), else 0
grep -c '<dt>Version</dt><dd>v1.0</dd>' "$PAGE"                      # 1 for a game or app, else 0
grep -n '<folder>/' <section>/index.html index.html                  # card present in both
```

Then:

- open the root `index.html` and confirm the matching category has exactly two cards and the Latest Content fallback lists the right two pages;
- if possible, load the page in Playwright and check it renders, the Back button links to `../`, the info dialog opens and closes, and there are no console errors;
- tell the user which files changed and anything you could not check;
- remind the user that the "Ask AI Ant" chat only learns about the page when `consult-ant-chat` is next deployed (`npm run deploy` there, after this page is merged), and that they can ask Google to index it with URL inspection in Search Console.

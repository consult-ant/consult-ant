# consult-ant design system

This is the shared visual baseline for the portfolio and its collection pages. Use it for new pages that belong to the main site; standalone games and visualisations can keep their own art direction.

## Foundations

- Use the colors and fonts already defined in `style.css` under `:root`; add or change a token there rather than scattering new values through page styles.
- Use the `--space-*`, `--radius-*`, and `--text-*` scales for new UI spacing, corners, and control text.
- Use the shared `.wrap`, heading, navigation, and footer styles for portfolio pages.
- Keep the dark palette, light text, and blue accent. Check contrast whenever adding a color.
- Keep layouts responsive and use semantic HTML.

## Buttons

Load `style.css` and use `.button` with one of these variants:

- `.button--primary`: the main action in a section or form.
- `.button--secondary`: an alternative action that should remain clearly visible.
- `.button--quiet`: a lower-emphasis action.

Use an `<a>` for navigation and a `<button type="button">` or `<button type="submit">` for actions. Use the native `disabled` attribute for unavailable buttons. Keep labels short and descriptive; mark decorative icons as hidden from assistive technology. The shared styles provide a 44px minimum height, visible keyboard focus, and hover/disabled treatments.

Prefer one primary action per group. Do not make every link look like a button.

## Card status

Use `.card-status` as the first item in a `.project-card`, above the thumbnail, when visitors need to know something before opening it, such as that the content is archived. Put the status in `<strong>`, followed by a short explanation. Leave it off cards for current pages:

```html
<p class="card-status"><strong>Archived</strong> Read-only, no new posts</p>
```

## Back button

Every sub page (apps, educational apps, games, Looker details, music pages and visualisations) uses the shared floating Back button instead of its own back link. Load `back-button.css` and `back-button.js` from the site root in the page head, then add:

```html
<a class="site-back" href="../" aria-label="Back"><span class="site-back__icon" aria-hidden="true">&larr;</span><span class="site-back__label" aria-hidden="true">Back</span></a>
```

It sits fixed in the top-left corner above the page. At rest it is a translucent circle with a left arrow; on hover or keyboard focus it becomes fully opaque and shows "Back". Clicking it returns to the previous page when that page is on this site, and otherwise follows `href`, so set `href` to the section index. To match a page's theme, set `--site-back-bg` and `--site-back-fg` in the link's `style` attribute.

## Info button

A sub page can show how it was built with the shared floating "i" button in the top-right corner. Load `info-button.css` and `info-button.js` from the site root in the page head, then add the button and its dialog at the top of `<body>`:

```html
<button type="button" class="site-info" aria-label="How this page was built" aria-haspopup="dialog" aria-controls="site-info-dialog" aria-expanded="false"><span aria-hidden="true">i</span></button>
<dialog id="site-info-dialog" class="site-info-dialog" aria-labelledby="site-info-title">
  <h2 id="site-info-title">How this page was built</h2>
  <dl>
    <dt>Visual Design and Build</dt><dd>Claude</dd>
  </dl>
  <form method="dialog"><button type="submit" class="site-info-close">Close</button></form>
</dialog>
```

Like the Back button, it is a translucent circle that becomes opaque on hover or focus. The dialog closes with Close, Esc or a click outside it. Theme the button with `--site-info-bg` and `--site-info-fg`, and the dialog with `--site-info-panel` (any background, including gradients), `--site-info-fg` and `--site-info-edge`.

### Game and app versions

Every game and every page in `apps/` has an info button, and the first row of its dialog is the version number:

```html
<dt>Version</dt><dd>v1.0</dd>
```

v1.0 marks the first release, so every new game or app starts there. This row is the only place the number is kept.

## Install on a phone

Every game, every educational app and every page in `apps/` can be installed on a phone. Three shared files at the site root do the work:

- `install-app.js` adds an "Install on your phone" section to the info dialog, with an Install button where the browser offers one and written steps for Android and iPhone. A page without an info dialog marks the place with an empty `<div data-install-app></div>`.
- `install-app.css` styles that section from the dialog's `--site-info-*` colors, and hides it and the Back button in the installed app.
- `install-sw.js` is the one service worker for all of them. Each page registers it for its own folder. It fetches the site's files from the network first and falls back to saved copies offline, so a release needs no cache version to be changed.

To make a page installable:

1. Save `icon-192.png` and `icon-512.png` in its folder: square, filling the canvas, with the subject inside the middle 80%.
2. Add the folder to `APPS` in `tools/installable.mjs` with its name, short name and color. Set `saves` if it keeps progress in the browser, `landscape` if its Full screen button turns the phone, and `later` for any files it only loads part-way through.
3. Run `node tools/installable.mjs`. It writes `manifest.webmanifest` and the head tags between `<!-- install:start -->` and `<!-- install:end -->`; edit the `APPS` entry, not the generated files. `--check` reports pages that are out of date.

Leave `id` out of the manifests. Ant Gym (`apps/ant_gym/`) is separate: it has its own manifest and service worker, and its install steps are in Settings. Ant Rider (`games/ant_rider/`) is separate too: that page only introduces the game and links to it at `https://ant-rider.pages.dev/`, which has its own manifest, so the page is not in `APPS`.

## Full screen button

A game can offer full screen with the shared `fullscreen.js`. Load it from the site root in the page head with `defer`, then add a button, styled as the game's own, to its menus:

```html
<button type="button" data-fullscreen="landscape" hidden>Full screen</button>
```

For an icon button, put the icon inside the button and give it an `aria-label`: the script switches the label and `title` and leaves the icon alone. Mark any visible text beside the icon with `data-fullscreen-text`.

Keep `hidden`: the script reveals the button only where the browser supports full screen, and switches its text to "Exit full screen". If the page styles its buttons with `display`, add `[data-fullscreen][hidden]{display:none!important}` so they still start hidden. Use `data-fullscreen="landscape"` to ask phones to turn sideways, or plain `data-fullscreen` to leave the orientation alone. The browser's Esc key always leaves full screen, so a game that can be paused should pause on `fullscreenchange` when `document.fullscreenElement` is empty.

## Chat widget

Portfolio pages (the front page, section indexes and Looker detail pages) show the floating "Ask AI Ant" chat in the bottom-right corner. It answers visitors' questions about the site through the `consult-ant-chat` Cloudflare Worker, which calls Claude; the Worker's knowledge of the site is rebuilt from these pages each time it is deployed. Load it in `<head>` straight after the seasonal loader, with paths relative to the page:

```html
<link rel="stylesheet" href="chat-widget.css">
<script src="chat-widget.js" defer></script>
```

The script adds its own markup, so pages need nothing else. The chat opens from a round avatar button (`assets/ai-ant-cartoon.jpg`, found relative to the script, so it works at any page depth) with the site's 2px `--blue` border. It uses the design tokens and `.button` variants from `style.css`, sits above seasonal overlays and below the Back and info buttons, and keeps the conversation for the browser tab session. When the site is served from `localhost`, it talks to a local Worker at `http://localhost:8787` instead of the live one. Standalone games and visualisations do not load it, with three exceptions: the Festive Walk (`games/festive_walk/`), where visitors ask their questions by talking to an in-game Ant character, the Skyrim Census and The Moot (`visuals/skyrim_census/` and `visuals/skyrim_moot/`), described below, and the Letchworth Walk's Christmas overlay (`games/letchworth_walk/christmas-elf-choir.js`), which adds the same Ant character and loads the chat itself only while the overlay shows.

A page that opens the chat its own way loads the script with `data-launcher="none"`. The avatar button is then left out, and the page calls `window.siteChat.open()` (also `close()` and `isOpen()`) and listens for the `site-chat:close` event on `document`; its `detail.byEscape` says whether the chat was closed with Escape. A page that does not load `style.css` themes the panel by setting the design tokens (`--paper`, `--panel`, `--ink`, `--grid`, `--blue`, `--muted`, `--sage`, `--body`, `--head`) on `.site-chat` and styling `.site-chat .button` itself, as the Festive Walk does.

A page can give the chat its own agent, as the Skyrim Census and The Moot do. Those two share one agent and one conversation, and each turns the agent's actions into its own changes: the dashboard filters its charts, and The Moot moves and lights its crowd. Set these on the script tag; anything left out keeps the site chat's value:

- `data-path`: the Worker route that answers (`/census`, or `/census?page=moot` so the clerk knows it is in The Moot and what it can show there)
- `data-storage-key`: where the conversation is kept, so it stays apart from the site chat's
- `data-title`, `data-greeting`, `data-placeholder`, `data-pending`: the panel's words. The greeting must say it is an AI version of Ant
- `data-avatar`: an image, relative to the page

`window.siteChat.ask(question)` asks a question for the visitor. After every answer the widget sends a `site-chat:reply` event on `document`, whose `detail.actions` lists any changes the agent wants the page to make; the page must check each one and ignore what it doesn't recognise. The Skyrim Census data, for the page and the Worker alike, is generated by `tools/skyrim-census-data.py`.

## Seasonal overlays

Portfolio pages (the front page, section indexes and Looker detail pages) can show a decorative seasonal overlay. Each of these pages loads the loader in `<head>`, straight after `style.css`, with the path relative to the page:

```html
<script src="seasonal/seasonal.js"></script>
```

The loader picks an overlay, sets `data-overlay="<name>"` on `<html>` and loads `seasonal/<name>/overlay.css` and `seasonal/<name>/overlay.js`. Standalone games and visualisations do not load it.

- **Schedule**: edit `SCHEDULE` in `seasonal/seasonal.js` (inclusive `MM-DD` ranges, which may wrap over the new year).
- **Override**: set `FORCE` to an overlay name to always show it, or `'none'` to switch all overlays off.
- **Preview**: add `?overlay=<name>` to a URL. It sticks for the browser tab session; use `?overlay=none` to hide or `?overlay=auto` to go back to the schedule.

To add an overlay, create `seasonal/<name>/overlay.css` and `overlay.js` and add a `SCHEDULE` entry. Scope every rule to `html[data-overlay="<name>"]`. Keep decorations `aria-hidden="true"` and `pointer-events: none`, keep them below the Back and info buttons, and stop or hide all motion under `prefers-reduced-motion: reduce`.

## Video embeds

A Looker detail page can show a YouTube video in place of a screen recording. Wrap the iframe in `.video-embed`, which gives a responsive 16:9 frame with the site's rounded corners. Use the privacy-enhanced `youtube-nocookie.com` domain, a descriptive `title`, `loading="lazy"` and no autoplay:

```html
<div class="video-embed">
  <iframe src="https://www.youtube-nocookie.com/embed/VIDEO_ID" title="Video title (YouTube video)" loading="lazy" allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>
</div>
```

The card thumbnail is a still frame from the video, saved as a JPG next to the page.

## Screen recordings

Show an animated demo (such as a Looker screen recording) as a muted, looping MP4, not a GIF: it is a fraction of the size. Convert a recording or GIF with ffmpeg:

```bash
ffmpeg -i demo.gif -movflags +faststart -pix_fmt yuv420p -vf "scale=trunc(iw/2)*2:trunc(ih/2)*2" -c:v libx264 -preset slow -crf 26 -an demo.mp4
```

Save a still frame that shows the finished result as `<name>-share.jpg` next to it. That still is the video's `poster`, the card thumbnail and the share image. Give the video its real size, `controls` so visitors can pause it, and an `aria-label` that says what it shows:

```html
<video src="demo.mp4" poster="demo-share.jpg" width="1280" height="664" autoplay muted loop playsinline controls aria-label="Screen recording: ..."></video>
```

`.project-detail video` is styled like the page image. `site.js` turns autoplay off for visitors who prefer reduced motion; pages that don't load `site.js` must do the same.

## Search and sharing

The site is served by GitHub Pages at `https://consult-ant.github.io/consult-ant/`. Search and sharing tags come from scripts in `tools/`, not hand-written markup:

- **Head tags.** `tools/seo-meta.mjs` holds each public page's title, description and share image and writes the meta description, canonical URL, Open Graph and Twitter tags and JSON-LD (Ant as `Person` on the front page, `CollectionPage` for section indexes, `CreativeWork` with breadcrumbs for sub pages) between `<!-- seo:start -->` and `<!-- seo:end -->` after `<title>`. Edit the `PAGES` entry, not the generated block, then run `node tools/seo-meta.mjs`; `--check` reports pages that are out of date.
- **Titles.** `<Page title> — consult-ant`. The front page and section indexes name Ant Pulley.
- **Descriptions.** 110–160 characters, specific to the page, no claims the page doesn't make.
- **URLs.** Lower case, no spaces. A page is `index.html` in its folder where possible, and links to it use the folder form (`looker/comic_book/`), which matches its canonical URL.
- **Headings.** Exactly one `<h1>` per page.
- **Card images.** `tools/card-images.mjs` gives every card thumbnail on the front page and section indexes its `width` and `height`, lazy-loads cards below the first screen and loads Ant's Pick first. Rerun it after adding or changing cards.
- **Sitemap.** `node tools/make-sitemap.mjs .` rebuilds `sitemap.xml` from every page that is not `noindex` and not a redirect.
- **Internal pages** (`design-system.html`, `adventure.html`) carry `<meta name="robots" content="noindex">` and have no SEO block.
- **Moving a page.** GitHub Pages has no server redirects, so leave a redirect page at the old address: a canonical link to the new URL, `<meta http-equiv="refresh" content="0; url=...">`, a `location.replace(...)` fallback, a link to the new page and the analytics beacon (see `visuals/hot_air_balloons/The Great Balloon Registry.html`). Use `git mv` and commit the move before adding the redirect page, so git keeps the page's history.
- **Unpublished files.** `_config.yml` keeps the Markdown docs and `tools/` off the site; add any new non-site files there. `_redirects` only works on Cloudflare Pages and has no effect on GitHub Pages.

## RSS feed

Visitors can subscribe to new pages with any feed reader, using `feed.xml` at the site root. `node tools/make-feed.mjs` builds it from the section index cards that have a `data-published` date, plus the blog posts listed in `POSTS` in that script, and keeps the 30 newest. Rerun it after adding a page or post, or changing a card; never edit `feed.xml` by hand.

- Portfolio pages link to it as "Subscribe (RSS)" in the footer, and the front page also links to it from the blog line.
- `tools/seo-meta.mjs` adds the tag that lets feed readers find it to the front page and section indexes.
- `feed.css` styles it for visitors who open it in a browser, and tells them how to subscribe.
- A page's address identifies it in the feed, so moving a page shows it to subscribers as new.

## Blog line

The front page shows the latest blog post as one line of text between the intro and Ant's Pick. It is deliberately not a card: no thumbnail, background or box. Until the first post it is a placeholder that links to the blog page (`blog/`):

```html
<section class="latest-post" aria-labelledby="latest-post-title">
  <h2 class="eyebrow" id="latest-post-title">Blog</h2>
  <p>Coming soon: Posts on AI, Visualisations, Games and Business Intelligence</p>
  <a class="text-link" href="blog/">Visit the blog <span aria-hidden="true">→</span></a>
  <a class="text-link" href="feed.xml">Subscribe (RSS)</a>
</section>
```

When a post is published, edit this static markup: replace the paragraph with the post's short tag line, and make the link the post's title, pointing straight to the post. Blog posts are not `.project-card`s, so `site.js` never adds them to Latest Content. Keep the Subscribe link, and add the post to `POSTS` in `tools/make-feed.mjs` so subscribers get it (see "RSS feed").

## Daily game

The daily game, Every Last Crumb, sits at the top right of the front page, under the menu and beside the intro. On phones it drops below the intro. Both are inside `.home-top`. Like the blog line it is not a card. Its button opens the game in a popup over the front page, so the game has no page, card, sitemap entry or install step of its own.

- `games/every_last_crumb/daily-button.js` sets the button to "Play today’s level", "Finish today’s level" or "View your stats", and loads the rest only when it is used.
- `game.js` and `game.css` are the popup. It has its own theme, so every style is scoped to `.crumb`. The version number is in its Rules screen.
- `popup-opened.html` counts openings. Cloudflare Web Analytics only records page views, so `game.js` loads this page, which carries the beacon, in a hidden frame each time the popup opens. Look for its path in the reports. It is `noindex` and stays out of the sitemap.
- `store.js` keeps progress and stats in the visitor's browser.
- `levels.js` is generated: run `node tools/every_last_crumb/make-levels.mjs`, never edit it by hand. It holds a year of levels from 28 December 2026 and then starts again. Raise `WEEKS` in the script to add more; existing levels stay the same.

## Front page: Ant's Pick and Latest Content

Below the intro and the blog line, the front page has two highlight sections:

- **Ant's Pick** (`.featured-post`) is one hand-picked page, chosen by Ant rather than by date. To change it, edit the static markup in `index.html`: the `.featured-post-link` `href` and `aria-label` ("Open Ant’s pick: …"), the thumbnail `img`, the kicker, the `h3` title and the description. Copy the text and thumbnail from the page's section card, with paths relative to the site root.
- **Latest Content** (`.latest-content`) shows the two newest pages from the whole site as `.project-card`s in a `.project-grid`, like the categories below it. `site.js` fills `[data-latest-content]` at runtime with copies of the two newest `.project-card[data-published]` cards in "Explore my work", leaving out the page in Ant's Pick (matched by link) so it is not shown twice. The static cards inside `[data-latest-content]` are the fallback without JavaScript: keep them in step with the two newest pages other than Ant's Pick, with `h3` titles and no `data-published` attribute.

## Reference

Open [`design-system.html`](./design-system.html) to see the button variants and their states in context.

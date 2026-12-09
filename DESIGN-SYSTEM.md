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

## Back button

Every sub page (educational apps, games, Looker details, music pages and visualisations) uses the shared floating Back button instead of its own back link. Load `back-button.css` and `back-button.js` from the site root in the page head, then add:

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

## Chat widget

Portfolio pages (the front page, section indexes and Looker detail pages) show the floating "Ask AI Ant" chat in the bottom-right corner. It answers visitors' questions about the site through the `consult-ant-chat` Cloudflare Worker, which calls Claude; the Worker's knowledge of the site is rebuilt from these pages each time it is deployed. Load it in `<head>` straight after the seasonal loader, with paths relative to the page:

```html
<link rel="stylesheet" href="chat-widget.css">
<script src="chat-widget.js" defer></script>
```

The script adds its own markup, so pages need nothing else. The chat opens from a round avatar button (`assets/ai-ant-cartoon.jpg`, found relative to the script, so it works at any page depth) with the site's 2px `--blue` border. It uses the design tokens and `.button` variants from `style.css`, sits above seasonal overlays and below the Back and info buttons, and keeps the conversation for the browser tab session. When the site is served from `localhost`, it talks to a local Worker at `http://localhost:8787` instead of the live one. Standalone games and visualisations do not load it, with two exceptions: the Festive Walk (`games/festive_walk/`), where visitors ask their questions by talking to an in-game Ant character, and the Letchworth Walk's Christmas overlay (`games/letchworth_walk/christmas-elf-choir.js`), which adds the same Ant character and loads the chat itself only while the overlay shows.

A page that opens the chat its own way loads the script with `data-launcher="none"`. The avatar button is then left out, and the page calls `window.siteChat.open()` (also `close()` and `isOpen()`) and listens for the `site-chat:close` event on `document`; its `detail.byEscape` says whether the chat was closed with Escape. A page that does not load `style.css` themes the panel by setting the design tokens (`--paper`, `--panel`, `--ink`, `--grid`, `--blue`, `--muted`, `--sage`, `--body`, `--head`) on `.site-chat` and styling `.site-chat .button` itself, as the Festive Walk does.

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

A Looker detail page can show a YouTube video in place of its GIF. Wrap the iframe in `.video-embed`, which gives a responsive 16:9 frame with the site's rounded corners. Use the privacy-enhanced `youtube-nocookie.com` domain, a descriptive `title`, `loading="lazy"` and no autoplay:

```html
<div class="video-embed">
  <iframe src="https://www.youtube-nocookie.com/embed/VIDEO_ID" title="Video title (YouTube video)" loading="lazy" allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>
</div>
```

The card thumbnail is a still frame from the video, saved as a JPG next to the page.

## Front page: Ant's Pick and Latest Content

The front page opens with two highlight sections below the intro:

- **Ant's Pick** (`.featured-post`) is one hand-picked page, chosen by Ant rather than by date. To change it, edit the static markup in `index.html`: the `.featured-post-link` `href` and `aria-label` ("Open Ant’s pick: …"), the thumbnail `img`, the kicker, the `h3` title and the description. Copy the text and thumbnail from the page's section card, with paths relative to the site root.
- **Latest Content** (`.latest-content`) shows the two newest pages from the whole site as `.project-card`s in a `.project-grid`, like the categories below it. `site.js` fills `[data-latest-content]` at runtime with copies of the two newest `.project-card[data-published]` cards in "Explore my work", leaving out the page in Ant's Pick (matched by link) so it is not shown twice. The static cards inside `[data-latest-content]` are the fallback without JavaScript: keep them in step with the two newest pages other than Ant's Pick, with `h3` titles and no `data-published` attribute.

## Reference

Open [`design-system.html`](./design-system.html) to see the button variants and their states in context.

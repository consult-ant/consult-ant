# Project UI conventions

- For portfolio and collection pages, follow [`DESIGN-SYSTEM.md`](./DESIGN-SYSTEM.md) and reuse the tokens and components in `style.css`.
- Use `.button` with a documented variant instead of adding one-off button styles. Keep links as links and actions as buttons.
- Preserve visible keyboard focus, semantic HTML, responsive behavior, and the site's reduced-motion support.
- Standalone games and visualisations may have distinct visual themes; reuse shared styles only when they fit the experience.
- Portfolio pages that load `style.css` also load `seasonal/seasonal.js` straight after it, as documented in `DESIGN-SYSTEM.md`. Add or switch seasonal overlays in `seasonal/`, not in page markup.
- Portfolio pages (front page, section indexes and Looker detail pages) also load `chat-widget.css` and `chat-widget.js` straight after the seasonal loader, as documented in `DESIGN-SYSTEM.md`. Standalone games and visualisations do not, except the Festive Walk, which opens the chat from its Ant character (`data-launcher="none"`), and the Letchworth Walk's Christmas overlay (`games/letchworth_walk/christmas-elf-choir.js`), which loads it the same way only while the overlay shows.
- Include the configured Cloudflare Web Analytics beacon exactly once on every deployable HTML page, immediately before `</body>`. Do not add it to Markdown documentation.

# Adding a new page

Claude Code: follow the `new-page` skill (`.claude/skills/new-page/SKILL.md`), which walks through these rules in order.

Before building a new sub page (app, game, Looker detail or visualisation), ask the user clarifying questions and wait for answers. Do not invent credits or content. At minimum confirm:

- **Section**: which section it belongs to (`educational/`, `games/`, `looker/`, `music/`, `visuals/`), its folder and file name, and its title.
- **Info button ("i")**: whether the page gets one and, if so, exactly what the "How this page was built" dialog lists. For example: Idea, Visual Design and Build, Data source, Images/assets, and who or what produced each.
- **Theme**: the colors for the Back button (`--site-back-bg`, `--site-back-fg`) and the info button and dialog (`--site-info-bg`, `--site-info-fg`, `--site-info-panel`, `--site-info-edge`), or whether to take them from the page's own palette.
- **Section index card**: the card text and the thumbnail image to add to the section's `index.html`.

Every new sub page must then:

- Load `back-button.css` and `back-button.js` from the site root and include the shared `.site-back` link exactly as in `DESIGN-SYSTEM.md`, with `href="../"` (the section index).
- If it has an info button, load `info-button.css` and `info-button.js` and use the documented `.site-info` button and `#site-info-dialog` markup, with no one-off copies.
- Include the Cloudflare Web Analytics beacon once, immediately before `</body>`.
- Be added to its section's `index.html` as the first card (newest first), with a `data-published` UTC timestamp (`YYYY-MM-DDTHH:MM:SSZ`).
- Be added to the matching category on the front page (`index.html`) as the first card, with the same text, thumbnail and `data-published` value, and paths relative to the site root. Each front-page category shows exactly two cards: remove the oldest one when adding a new one (it stays on the section index).
- Update the front page's static "Latest Content" fallback markup so it shows the two newest pages other than the one in Ant's Pick, newest first (see `DESIGN-SYSTEM.md`). `site.js` picks the two newest dated cards (skipping Ant's Pick) at runtime, but the static markup is what shows without JavaScript.
- Leave the front page's "Ant's Pick" section alone unless the user asks to change it: it is hand-picked, not chosen by date.

# Visual & Copy Craft Standards

These standards apply to new or restyled standalone visualisations and games. Portfolio pages (front page, section indexes, Looker detail pages) follow `DESIGN-SYSTEM.md` instead. Do not retrofit existing pages to these standards unless the user asks.

## Anti-Default Rules (Always Apply)
- Never default to identical rounded bento cards with `border-l-4` coloured stripes.
- Never use generic dark-mode SaaS palettes (`#0f172a` slate + teal/amber/coral) unless explicitly requested.
- Avoid uniform 3-column grids for narrative takeaways; establish clear typographic hierarchy (one hero stat/anchor + supporting hierarchy).
- Do not default to `Inter` or system sans-serif for display headings—pair intentional fonts suited to the selected visual mode.

## Copywriting Rules
- No LLM punchline tropes (e.g., "...so it nearly missed the party").
- Verify all date, math, and edge-case logic explicitly before writing explanatory copy.
- Keep micro-copy tight, specific, and free of filler phrases.

## Available Viz Modes (Load Skill Before Building)
- When building a serious, analytical, or journalistic visualization, use the `editorial-viz` skill.
- When building a lighthearted, whimsical, or game-like visualization, use the `playful-viz` skill.

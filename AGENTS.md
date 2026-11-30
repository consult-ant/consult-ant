# Project UI conventions

- For portfolio and collection pages, follow [`DESIGN-SYSTEM.md`](./DESIGN-SYSTEM.md) and reuse the tokens and components in `style.css`.
- Use `.button` with a documented variant instead of adding one-off button styles. Keep links as links and actions as buttons.
- Preserve visible keyboard focus, semantic HTML, responsive behavior, and the site's reduced-motion support.
- Standalone games and visualisations may have distinct visual themes; reuse shared styles only when they fit the experience.
- Include the configured Cloudflare Web Analytics beacon exactly once on every deployable HTML page, immediately before `</body>`. Do not add it to Markdown documentation.

# Adding a new page

Before building a new sub page (app, game, Looker detail or visualisation), ask the user clarifying questions and wait for answers. Do not invent credits or content. At minimum confirm:

- **Section**: which section it belongs to (`apps/`, `games/`, `looker/`, `visuals/`), its folder and file name, and its title.
- **Info button ("i")**: whether the page gets one and, if so, exactly what the "How this page was built" dialog lists. For example: Idea, Visual Design and Build, Data source, Images/assets, and who or what produced each.
- **Theme**: the colors for the Back button (`--site-back-bg`, `--site-back-fg`) and the info button and dialog (`--site-info-bg`, `--site-info-fg`, `--site-info-panel`, `--site-info-edge`), or whether to take them from the page's own palette.
- **Section index card**: the card text and the thumbnail image to add to the section's `index.html`.

Every new sub page must then:

- Load `back-button.css` and `back-button.js` from the site root and include the shared `.site-back` link exactly as in `DESIGN-SYSTEM.md`, with `href="../"` (the section index).
- If it has an info button, load `info-button.css` and `info-button.js` and use the documented `.site-info` button and `#site-info-dialog` markup, with no one-off copies.
- Include the Cloudflare Web Analytics beacon once, immediately before `</body>`.

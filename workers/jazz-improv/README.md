# consult-ant-jazz-chords Worker

Backs the photo upload on `music/jazz_improv/`. The page sends a photo of a chord chart or lead
sheet; the Worker asks Claude (vision) to read the chord symbols and returns them as JSON:

```json
{ "title": "", "bars": [["Dm7"], ["G7"], ["Cmaj7"], ["Cmaj7"]], "inferred": false, "note": "" }
```

The page then works out the scales itself, in the browser. Visitors can also type chords without a
photo, so the page still works if this Worker is down.

## Deploy

```sh
cd workers/jazz-improv
npm install
npx wrangler secret put ANTHROPIC_API_KEY   # a Claude Console API key
npm run deploy
```

The live URL is expected to be `https://consult-ant-jazz-chords.consult-ant.workers.dev`
(set in `ENDPOINT` near the top of the page's script). Edit `ALLOWED_ORIGINS` in `wrangler.toml`
if the site moves.

## Local

Put `ANTHROPIC_API_KEY=...` in `.dev.vars`, run `npm run dev` (port 8788), and serve the site from
`localhost`: the page then calls `http://localhost:8788`.

## Limits

- Images up to about 5 MB (the page shrinks photos to 1600px on the long edge before sending).
- Only the origins in `ALLOWED_ORIGINS` get CORS headers. Consider adding a Cloudflare rate-limiting
  rule on the route, as each call costs API credits.

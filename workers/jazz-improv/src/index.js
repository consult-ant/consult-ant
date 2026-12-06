// consult-ant-jazz-chords: reads chord symbols from a photo of a chart, for music/jazz_improv/.
// POST JSON { image: "<base64>", mediaType: "image/jpeg" } -> { title, bars, inferred, note }.
import Anthropic from '@anthropic-ai/sdk';

const MAX_BASE64 = 7 * 1024 * 1024; // about 5 MB of image
const MEDIA_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

const SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string', description: 'Tune title if printed on the chart, else empty.' },
    bars: {
      type: 'array',
      description: 'One entry per bar, in playing order; each entry lists the chord symbols in that bar.',
      items: { type: 'array', items: { type: 'string' } }
    },
    inferred: {
      type: 'boolean',
      description: 'True if no chord symbols were written and the chords were worked out from the notes.'
    },
    note: { type: 'string', description: 'One short sentence about anything unclear, else empty.' }
  },
  required: ['title', 'bars', 'inferred', 'note'],
  additionalProperties: false
};

const PROMPT = `This is a photo of a piece of music: a chord chart, lead sheet, fake-book page or handwritten sketch.
Read the chord sequence a jazz musician would improvise over.

- List the bars in playing order. Write repeats out once (play a repeated section twice only if first and second endings differ, then include both endings).
- Write each chord in plain text: root A-G, then # or b, then the quality, e.g. C, Cm, C7, Cmaj7, Cm7, Cm7b5, Cdim7, C7b9, C7#11, C7alt, C7sus4, C6, Cm6, CmMaj7, C+, C/E. Turn symbols such as Δ, -, ø and ° into maj7, m, m7b5 and dim.
- A slash or % that means "same chord again" becomes the previous chord.
- If there are no chord symbols, work out a simple chord per bar from the melody and bass, and set inferred to true.
- If the photo holds no music, return no bars and say why in note.`;

export default {
  async fetch(request, env) {
    const cors = corsHeaders(request, env);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'POST') return json({ error: 'Use POST.' }, 405, cors);
    if (!cors['Access-Control-Allow-Origin']) return json({ error: 'Origin not allowed.' }, 403, cors);

    let body;
    try {
      body = await request.json();
    } catch {
      return json({ error: 'Send JSON.' }, 400, cors);
    }
    const image = typeof body.image === 'string' ? body.image.replace(/^data:[^,]*,/, '') : '';
    const mediaType = MEDIA_TYPES.includes(body.mediaType) ? body.mediaType : null;
    if (!image || !mediaType) return json({ error: 'Send a JPEG, PNG, WebP or GIF image.' }, 400, cors);
    if (image.length > MAX_BASE64) return json({ error: 'That image is too large.' }, 413, cors);

    const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
    try {
      const response = await client.beta.messages.create({
        model: 'claude-opus-5-5',
        max_tokens: 16000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: { effort: 'medium', format: { type: 'json_schema', schema: SCHEMA } },
        messages: [{
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: mediaType, data: image } },
            { type: 'text', text: PROMPT }
          ]
        }]
      });

      if (response.stop_reason === 'refusal') {
        return json({ error: 'Couldn’t read that image. Try typing the chords instead.' }, 422, cors);
      }
      if (response.stop_reason === 'max_tokens') {
        return json({ error: 'That chart was too long to read in one go.' }, 422, cors);
      }
      const text = response.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
      const result = JSON.parse(text);
      return json(clean(result), 200, cors);
    } catch (err) {
      if (err instanceof Anthropic.RateLimitError) {
        return json({ error: 'Busy right now. Please try again in a minute.' }, 429, cors);
      }
      if (err instanceof Anthropic.APIError) {
        console.error('Claude API error', err.status, err.message);
        return json({ error: 'The chord reader is unavailable. Try typing the chords instead.' }, 502, cors);
      }
      console.error(err);
      return json({ error: 'Something went wrong reading the chart.' }, 500, cors);
    }
  }
};

// Keep only short, chord-like strings so the page never renders anything unexpected.
function clean(result) {
  const chord = /^[A-G][#b]?[A-Za-z0-9#b+°ø()\/,-]{0,14}$/;
  const bars = Array.isArray(result.bars) ? result.bars : [];
  return {
    title: String(result.title || '').slice(0, 80),
    bars: bars.slice(0, 256).map((bar) =>
      (Array.isArray(bar) ? bar : []).map((c) => String(c).trim()).filter((c) => chord.test(c)).slice(0, 8)
    ).filter((bar) => bar.length),
    inferred: Boolean(result.inferred),
    note: String(result.note || '').slice(0, 200)
  };
}

function corsHeaders(request, env) {
  const origin = request.headers.get('Origin') || '';
  const allowed = String(env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  const headers = {
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin'
  };
  if (allowed.includes(origin)) headers['Access-Control-Allow-Origin'] = origin;
  return headers;
}

function json(data, status, headers) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' }
  });
}

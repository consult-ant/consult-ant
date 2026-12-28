// Usage (from the repo root): node tools/card-images.mjs
// Gives every card thumbnail on the front page and section indexes its real
// width and height (so the layout doesn't shift as images load) and lazy
// loading below the first screen. Rerunning is safe.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

// How many card images per page load straight away (visible on first screen).
const PAGES = { 'index.html': 1, 'visuals/index.html': 2, 'looker/index.html': 2, 'educational/index.html': 2, 'apps/index.html': 2, 'games/index.html': 2, 'music/index.html': 2 };

function size(file) {
  const b = readFileSync(file);
  if (b.toString('ascii', 1, 4) === 'PNG') return [b.readUInt32BE(16), b.readUInt32BE(20)];
  if (b[0] === 0xff && b[1] === 0xd8) {  // JPEG: find the start-of-frame marker
    for (let i = 2; i < b.length;) {
      const marker = b[i + 1], len = b.readUInt16BE(i + 2);
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
      i += 2 + len;
    }
  }
  const svg = b.toString('utf8', 0, 2000).match(/viewBox="[\d.]+ [\d.]+ ([\d.]+) ([\d.]+)"/);
  return svg ? [Math.round(+svg[1]), Math.round(+svg[2])] : null;
}

for (const [page, eager] of Object.entries(PAGES)) {
  let n = 0;
  const html = readFileSync(page, 'utf8').replace(/(<figure class="thumb[^"]*"[^>]*>\s*)<img ([^>]*?)\s*\/?>/g, (m, pre, attrs) => {
    const src = attrs.match(/src="([^"]+)"/)[1];
    const keep = attrs.replace(/\s*(width|height|loading|decoding|fetchpriority)="[^"]*"/g, '');
    const dims = size(join(dirname(page), decodeURIComponent(src)));
    const index = n++;
    const extra = [
      dims && `width="${dims[0]}" height="${dims[1]}"`,
      index < eager ? (page === 'index.html' && index === 0 ? 'fetchpriority="high"' : '') : 'loading="lazy"',
      'decoding="async"',
    ].filter(Boolean).join(' ');
    return `${pre}<img ${keep} ${extra}>`;
  });
  writeFileSync(page, html);
  console.log(`${page}: ${n} card images`);
}

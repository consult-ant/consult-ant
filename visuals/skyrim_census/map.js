// An original parchment map of Skyrim, drawn in code. Only the 16 place positions come from the census data;
// the coast, rivers, hills and trees are sketched here to suit them, not traced from the game's map.
(function () {
  'use strict';

  // The same "random" numbers every time, so the map always looks the same.
  function seeded(seed) {
    return function () {
      seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const COAST = [[75, 92], [130, 62], [190, 50], [250, 60], [264, 88], [246, 124], [268, 146], [302, 126], [335, 98], [375, 88],
    [410, 94], [450, 88], [490, 96], [530, 90], [562, 118], [592, 150], [586, 184], [614, 205], [640, 236], [632, 276], [656, 310],
    [650, 350], [668, 392], [654, 440], [615, 464], [570, 450], [530, 470], [480, 452], [430, 464], [385, 446], [345, 456],
    [300, 440], [250, 426], [232, 386], [198, 350], [150, 328], [100, 312], [50, 288], [38, 246], [60, 200], [80, 150], [60, 116]];
  const RIVERS = [
    [[300, 356], [336, 350], [371, 330], [392, 306], [420, 288], [452, 276], [476, 240], [506, 222], [536, 220], [566, 206], [590, 186]],
    [[522, 344], [500, 318], [488, 284], [476, 240]],
    [[616, 424], [566, 420], [534, 396], [522, 344]],
    [[116, 282], [126, 248], [142, 206], [168, 158], [198, 136], [230, 122], [250, 118]],
  ];
  const LAKES = [[288, 358, 26, 10], [606, 428, 25, 11], [488, 372, 15, 7], [118, 286, 9, 6]];
  const HILLS = [[430, 326, 58, 26, 15, 1.9], [104, 218, 46, 40, 12, 1.1], [158, 288, 50, 26, 10, 1], [452, 148, 60, 24, 12, 1.05],
    [558, 158, 26, 24, 6, .9], [612, 300, 26, 50, 9, 1.05], [420, 420, 90, 18, 14, 1], [545, 440, 70, 12, 8, .9], [330, 236, 34, 18, 5, .8],
    [150, 92, 50, 18, 7, .85], [636, 372, 14, 26, 4, .9]];
  const WOODS = [[322, 412, 40, 20, 16], [566, 372, 50, 22, 18], [238, 176, 34, 18, 9], [420, 204, 60, 14, 9]];

  const path = (points, close) => 'M' + points.map((p) => p.map((n) => n.toFixed(1)).join(' ')).join('L') + (close ? 'Z' : '');

  function roughen(points, close, amount, rounds, random) {
    let line = points;
    for (let i = 0; i < rounds; i++, amount *= .55) {
      const next = [];
      for (let j = 0; j < line.length; j++) {
        const a = line[j], b = line[(j + 1) % line.length];
        next.push(a);
        if (j === line.length - 1 && !close) break;
        const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const shift = (random() - .5) * 2 * Math.min(amount, length * .3);
        next.push([(a[0] + b[0]) / 2 - (b[1] - a[1]) / length * shift, (a[1] + b[1]) / 2 + (b[0] - a[0]) / length * shift]);
      }
      line = next;
    }
    return line;
  }

  // The bare outline and rivers, for The Moot's map of lights.
  window.SKYRIM_LAND = { coast: roughen(COAST, true, 9, 3, seeded(201)), rivers: RIVERS.map((r) => roughen(r, false, 5, 2, seeded(7))) };

  window.drawSkyrimMap = function (places) {
    const random = seeded(201);
    const coast = path(roughen(COAST, true, 9, 4, random), true);
    const clear = (x, y, gap) => places.every((p) => Math.hypot(p.x - x, (p.y - y) * 1.3) > gap && !(Math.abs(p.x - x) < 36 && y > p.y && y - p.y < 26));

    const scatter = (areas, gap, draw) => areas.flatMap(([cx, cy, rx, ry, count, size = 1]) =>
      Array.from({ length: count }, () => {
        const angle = random() * Math.PI * 2, far = Math.sqrt(random());
        return [cx + Math.cos(angle) * far * rx, cy + Math.sin(angle) * far * ry, size * (.75 + random() * .5)];
      })).filter(([x, y]) => clear(x, y, gap)).sort((a, b) => a[1] - b[1]).map(([x, y, s]) => draw(x, y, s)).join('');

    const hills = scatter(HILLS, 21, (x, y, s) => {
      const w = 11 * s, h = 13 * s, lean = (random() - .5) * w * .5;
      const slope = [[x - w, y], [x - w * .45, y - h * .55], [x + lean, y - h], [x + w * .5, y - h * .45], [x + w, y]];
      const shade = [.2, .45, .7].map((t) => `M${(x + lean + (w * .5 - lean) * t).toFixed(1)} ${(y - h + h * .55 * t).toFixed(1)}l${(-w * .12).toFixed(1)} ${(h * .32).toFixed(1)}`).join('');
      return `<path class="hill" d="${path(slope)}"/><path class="hill-shade" d="${shade}"/>`;
    });
    const woods = scatter(WOODS, 17, (x, y, s) => `<path class="tree" d="M${x.toFixed(1)} ${y.toFixed(1)}v${(-2 * s).toFixed(1)}m${(-2.6 * s).toFixed(1)} 0l${(2.6 * s).toFixed(1)} ${(-6 * s).toFixed(1)}l${(2.6 * s).toFixed(1)} ${(6 * s).toFixed(1)}z"/>`);
    const rivers = RIVERS.map((r) => `<path class="river" d="${path(roughen(r, false, 5, 3, random))}"/>`).join('');
    const lakes = LAKES.map(([x, y, rx, ry]) => {
      const ring = Array.from({ length: 10 }, (_, i) => [x + Math.cos(i * Math.PI / 5) * rx, y + Math.sin(i * Math.PI / 5) * ry]);
      return `<path class="lake" d="${path(roughen(ring, true, 4, 2, random), true)}"/>`;
    }).join('');
    const floes = Array.from({ length: 26 }, () => {
      const x = 300 + random() * 330, y = 54 + random() * 24 + Math.max(0, x - 540) * .35, r = 2 + random() * 6;
      const ring = Array.from({ length: 7 }, (_, i) => [x + Math.cos(i * .9) * r, y + Math.sin(i * .9) * r * .7]);
      return `<path class="floe" d="${path(roughen(ring, true, 2, 1, random), true)}"/>`;
    }).join('');
    const rays = Array.from({ length: 16 }, (_, i) => {
      const long = i % 4 === 0 ? 34 : i % 2 === 0 ? 24 : 15, a = i * Math.PI / 8, side = .16;
      return `<path class="${i % 2 ? 'ray ray--thin' : 'ray'}" d="M0 0L${(Math.sin(a - side) * 9).toFixed(1)} ${(-Math.cos(a - side) * 9).toFixed(1)}L${(Math.sin(a) * long).toFixed(1)} ${(-Math.cos(a) * long).toFixed(1)}Z"/>`;
    }).join('');

    return `
      <defs>
        <filter id="paper" x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency=".012 .018" numOctaves="5" seed="4" result="n"/>
          <feColorMatrix in="n" values="0 0 0 0 .30  0 0 0 0 .19  0 0 0 0 .08  0 0 0 1.5 -.55"/>
        </filter>
        <radialGradient id="paper-light" cx="50%" cy="48%" r="72%">
          <stop offset="0" stop-color="#d9c193"/><stop offset=".62" stop-color="#bd9f6a"/><stop offset="1" stop-color="#6f5530"/>
        </radialGradient>
        <clipPath id="land"><path d="${coast}"/></clipPath>
      </defs>
      <rect x="-200" y="-150" width="1096" height="822" fill="url(#paper-light)"/>
      <rect x="-200" y="-150" width="1096" height="822" filter="url(#paper)" opacity=".75"/>
      <g class="folds"><path d="M174-150V672M348-150V672M522-150V672M-200 174H896M-200 348H896"/></g>
      <g fill="none"><path class="shore shore--3" d="${coast}"/><path class="shore shore--2" d="${coast}"/><path class="shore shore--1" d="${coast}"/></g>
      ${floes}
      <path class="land" d="${coast}"/>
      <g clip-path="url(#land)">${rivers}${lakes}</g>
      ${hills}${woods}
      <text class="sea-name" x="392" y="38" text-anchor="middle">Sea of Ghosts</text>
      <g transform="translate(86 418)"><circle class="rose" r="21"/><circle class="rose" r="24"/>${rays}<text class="rose-n" y="-38" text-anchor="middle">N</text></g>
      <text class="map-title" x="52" y="482">The Province of Skyrim</text>
      <text class="map-note" x="54" y="497">as counted in the census of 4E 201</text>`;
  };
})();

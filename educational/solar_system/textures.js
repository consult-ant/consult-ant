// Procedural surface, cloud and ring textures, painted onto canvases.
// Each texel is sampled on the unit sphere in the same layout three.js uses for
// SphereGeometry, so a feature placed at a 3D direction lands where expected:
// +X is longitude 0 (the face a tidally locked moon turns to its planet), +Y is north.

export function rng(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Noise {
  constructor(seed) {
    const r = rng(seed);
    const perm = Array.from({ length: 256 }, (_, i) => i);
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [perm[i], perm[j]] = [perm[j], perm[i]];
    }
    this.p = new Uint16Array(512);
    for (let i = 0; i < 512; i++) this.p[i] = perm[i & 255];
    this.v = new Float32Array(256);
    for (let i = 0; i < 256; i++) this.v[i] = r();
  }

  // Smooth value noise in [0, 1].
  n3(x, y, z) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    let xf = x - xi, yf = y - yi, zf = z - zi;
    const X = xi & 255, Y = yi & 255, Z = zi & 255;
    xf = xf * xf * (3 - 2 * xf);
    yf = yf * yf * (3 - 2 * yf);
    zf = zf * zf * (3 - 2 * zf);
    const p = this.p, v = this.v;
    const a = p[X] + Y, aa = p[a] + Z, ab = p[a + 1] + Z;
    const b = p[X + 1] + Y, ba = p[b] + Z, bb = p[b + 1] + Z;
    const x00 = v[p[aa]] + (v[p[ba]] - v[p[aa]]) * xf;
    const x10 = v[p[ab]] + (v[p[bb]] - v[p[ab]]) * xf;
    const x01 = v[p[aa + 1]] + (v[p[ba + 1]] - v[p[aa + 1]]) * xf;
    const x11 = v[p[ab + 1]] + (v[p[bb + 1]] - v[p[ab + 1]]) * xf;
    const y0 = x00 + (x10 - x00) * yf;
    const y1 = x01 + (x11 - x01) * yf;
    return y0 + (y1 - y0) * zf;
  }

  fbm(x, y, z, oct = 5) {
    let sum = 0, amp = 0.5, norm = 0, f = 1;
    for (let i = 0; i < oct; i++) {
      sum += amp * this.n3(x * f + i * 17.1, y * f + i * 9.7, z * f + i * 3.3);
      norm += amp;
      amp *= 0.5;
      f *= 2.03;
    }
    return sum / norm;
  }

  // Sharp ridges where the noise crosses its midpoint: good for cracks and grooves.
  ridged(x, y, z, oct = 4) {
    let sum = 0, amp = 0.5, norm = 0, f = 1;
    for (let i = 0; i < oct; i++) {
      const n = 1 - Math.abs(2 * this.n3(x * f + i * 31.7, y * f, z * f) - 1);
      sum += amp * n * n;
      norm += amp;
      amp *= 0.5;
      f *= 2.1;
    }
    return sum / norm;
  }
}

export const hexRGB = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (e0, e1, x) => { const t = clamp01((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); };
const DEG = Math.PI / 180;

function mixInto(out, a, b, t) {
  out[0] = a[0] + (b[0] - a[0]) * t;
  out[1] = a[1] + (b[1] - a[1]) * t;
  out[2] = a[2] + (b[2] - a[2]) * t;
  return out;
}

function makeRamp(stops) {
  const s = stops.map(([t, c]) => [t, hexRGB(c)]);
  return (t, out) => {
    t = clamp01(t);
    for (let i = 1; i < s.length; i++) {
      if (t <= s[i][0]) {
        const k = (t - s[i - 1][0]) / (s[i][0] - s[i - 1][0] || 1);
        return mixInto(out, s[i - 1][1], s[i][1], k);
      }
    }
    const last = s[s.length - 1][1];
    out[0] = last[0]; out[1] = last[1]; out[2] = last[2];
    return out;
  };
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

// Calls fn(x, y, z, lat, lon, rgba, i, j) for every texel. lat/lon in radians.
function paint(w, h, fn) {
  const c = canvas(w, h);
  const g = c.getContext('2d');
  const img = g.createImageData(w, h);
  const d = img.data;
  const cu = new Float32Array(w), su = new Float32Array(w);
  for (let i = 0; i < w; i++) {
    const ph = ((i + 0.5) / w) * Math.PI * 2;
    cu[i] = Math.cos(ph);
    su[i] = Math.sin(ph);
  }
  const col = [0, 0, 0, 255];
  let k = 0;
  for (let j = 0; j < h; j++) {
    const th = ((j + 0.5) / h) * Math.PI;
    const st = Math.sin(th), ct = Math.cos(th);
    const lat = Math.PI / 2 - th;
    for (let i = 0; i < w; i++) {
      const x = -cu[i] * st, y = ct, z = su[i] * st;
      const lon = ((i + 0.5) / w) * Math.PI * 2 - Math.PI;
      col[3] = 255;
      fn(x, y, z, lat, lon, col, i, j);
      d[k++] = col[0]; d[k++] = col[1]; d[k++] = col[2]; d[k++] = col[3];
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

// Local direction for a latitude/longitude (degrees), matching paint().
export function dirFromLatLon(latDeg, lonDeg) {
  const la = latDeg * DEG, lo = lonDeg * DEG;
  return [Math.cos(la) * Math.cos(lo), Math.sin(la), -Math.cos(la) * Math.sin(lo)];
}

// Soft bowl-shaped craters with a light rim, drawn in 2D and stretched towards the poles.
function drawCraters(c, rand, count, { min = 0.006, max = 0.09, depth = 0.38, rim = 0.22, at = null } = {}) {
  const g = c.getContext('2d');
  const W = c.width, H = c.height;
  const list = at ? [at] : [];
  for (let n = 0; n < count; n++) {
    const lat = Math.asin(2 * rand() - 1);
    const lon = rand() * Math.PI * 2 - Math.PI;
    const r = min + (max - min) * Math.pow(rand(), 3.2);
    list.push({ lat, lon, r, depth: depth * (0.5 + rand() * 0.7) });
  }
  for (const k of list) {
    const x = ((k.lon + Math.PI) / (Math.PI * 2)) * W;
    const y = ((Math.PI / 2 - k.lat) / Math.PI) * H;
    const ry = (k.r / Math.PI) * H;
    const rx = ry / Math.max(Math.cos(k.lat), 0.12);
    for (const off of [-W, 0, W]) {
      const cx = x + off;
      if (cx + rx < 0 || cx - rx > W) continue;
      g.save();
      g.translate(cx, y);
      g.scale(rx / ry, 1);
      const gr = g.createRadialGradient(-ry * 0.12, -ry * 0.12, 0, 0, 0, ry);
      const dp = k.depth ?? depth;
      gr.addColorStop(0, `rgba(0,0,0,${dp})`);
      gr.addColorStop(0.62, `rgba(0,0,0,${dp * 0.55})`);
      gr.addColorStop(0.82, `rgba(255,255,255,${rim})`);
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.beginPath();
      g.arc(0, 0, ry, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
  }
}

function drawSpots(c, rand, count, colors, { min = 1, max = 4, alpha = 0.9 } = {}) {
  const g = c.getContext('2d');
  const W = c.width, H = c.height;
  for (let n = 0; n < count; n++) {
    const lat = Math.asin(2 * rand() - 1);
    const lon = rand() * Math.PI * 2 - Math.PI;
    const x = ((lon + Math.PI) / (Math.PI * 2)) * W;
    const y = ((Math.PI / 2 - lat) / Math.PI) * H;
    const r = min + (max - min) * rand() * rand();
    const col = colors[Math.floor(rand() * colors.length)];
    g.save();
    g.translate(x, y);
    g.scale(1 / Math.max(Math.cos(lat), 0.2), 1);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, r);
    gr.addColorStop(0, col.replace('A', alpha));
    gr.addColorStop(1, col.replace('A', 0));
    g.fillStyle = gr;
    g.beginPath();
    g.arc(0, 0, r, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }
}

// Latitude-band palettes for the giant planets: [top latitude, colour], north to south.
function bandSampler(bands, soft = 2) {
  const list = bands.map(([lat, c]) => [lat, hexRGB(c)]);
  return (latDeg, out) => {
    for (let i = 0; i < list.length - 1; i++) {
      const top = list[i][0], bottom = list[i + 1][0];
      if (latDeg <= top && latDeg >= bottom) {
        const cur = list[i][1];
        const nxt = list[i + 1][1];
        // blend halfway into the neighbouring band at each edge, so the colour runs on without a seam
        mixInto(out, cur, nxt, smooth(bottom + soft, bottom - soft, latDeg));
        if (i > 0) mixInto(out, out, list[i - 1][1], smooth(top - soft, top + soft, latDeg));
        return out;
      }
    }
    const last = list[list.length - 1][1];
    out[0] = last[0]; out[1] = last[1]; out[2] = last[2];
    return out;
  };
}

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

const SUN = makeRamp([[0, '#a33000'], [0.3, '#f26a0c'], [0.55, '#ffae33'], [0.8, '#ffdc80'], [1, '#fff6d6']]);

const PAINTERS = {
  sun(look, w, h) {
    const n = new Noise(7);
    return paint(w, h, (x, y, z, lat, lon, c) => {
      const big = n.fbm(x * 3, y * 3, z * 3, 4);
      const gran = n.fbm(x * 22 + 5, y * 22, z * 22, 3);
      SUN(0.22 + 0.6 * big + 0.42 * (gran - 0.5), c);
    });
  },

  rocky(look, w, h) {
    const n = new Noise(look.seed || 1);
    const dark = hexRGB(look.base[0]), light = hexRGB(look.base[1]);
    const c = paint(w, h, (x, y, z, lat, lon, col) => {
      const t = n.fbm(x * 2.2, y * 2.2, z * 2.2, 5);
      const t2 = n.fbm(x * 9, y * 9, z * 9, 3);
      const v = clamp01((0.6 * t + 0.4 * t2 - 0.5) * 2.2 + 0.5);
      mixInto(col, dark, light, v);
    });
    drawCraters(c, rng((look.seed || 1) * 7), look.craters || 80, { depth: look.smooth ? 0.18 : 0.38 });
    return c;
  },

  icy(look, w, h) {
    const n = new Noise(look.seed || 2);
    const dark = hexRGB(look.base[0]), light = hexRGB(look.base[1]);
    const streak = hexRGB('#f4f6f8');
    const c = paint(w, h, (x, y, z, lat, lon, col) => {
      const t = n.fbm(x * 2.5, y * 2.5, z * 2.5, 5);
      const v = clamp01((t - 0.5) * 1.8 + 0.62);
      mixInto(col, dark, light, v);
      if (look.streaks && z < 0.1) {
        const r = n.ridged(x * 3, y * 6, z * 3, 3);
        mixInto(col, col, streak, smooth(0.62, 0.85, r) * smooth(0.1, -0.5, z) * 0.85);
      }
    });
    const rand = rng((look.seed || 2) * 13);
    if (look.bigCrater) {
      drawCraters(c, rand, 0, { at: { lat: 0, lon: -Math.PI / 2, r: 0.33, depth: 0.45 }, rim: 0.3 });
    }
    drawCraters(c, rand, look.craters || 100, { depth: 0.28, rim: 0.2, max: 0.07 });
    if (look.brightRing) {
      const g = c.getContext('2d');
      const x = c.width * 0.5, y = c.height * 0.56, r = c.height * 0.035;
      g.strokeStyle = 'rgba(245,240,230,0.85)';
      g.lineWidth = Math.max(1.5, r * 0.35);
      g.beginPath();
      g.ellipse(x, y, r, r, 0, 0, Math.PI * 2);
      g.stroke();
    }
    return c;
  },

  plain(look, w, h) {
    const n = new Noise(look.seed || 3);
    const dark = hexRGB(look.base[0]), light = hexRGB(look.base[1]);
    const red = hexRGB('#7e3f33');
    const spot = dirFromLatLon(-10, 30);
    return paint(w, h, (x, y, z, lat, lon, col) => {
      const t = n.fbm(x * 2, y * 2, z * 2, 4);
      mixInto(col, dark, light, clamp01((t - 0.5) * 1.6 + 0.6));
      if (look.redSpot) {
        const d = x * spot[0] + y * spot[1] + z * spot[2];
        mixInto(col, col, red, smooth(0.9, 0.97, d + (n.n3(x * 6, y * 6, z * 6) - 0.5) * 0.06) * 0.8);
      }
    });
  },

  moon(look, w, h) {
    const n = new Noise(look.seed || 4);
    const m = new Noise((look.seed || 4) + 99);
    const highland = hexRGB('#b4afa7'), highland2 = hexRGB('#8f8a83');
    const mare = hexRGB('#5a5752'), mare2 = hexRGB('#6d6963');
    const tmp = [0, 0, 0], tmp2 = [0, 0, 0];
    const c = paint(w, h, (x, y, z, lat, lon, col) => {
      const t = n.fbm(x * 3, y * 3, z * 3, 5);
      mixInto(tmp, highland2, highland, clamp01((t - 0.5) * 2 + 0.6));
      // Maria are mostly on the near side (+X, facing Earth).
      const mv = m.fbm(x * 1.7, y * 1.7, z * 1.7, 4) + 0.22 * x - 0.05 * Math.abs(y) * 2;
      const k = smooth(0.56, 0.62, mv);
      mixInto(tmp2, mare, mare2, n.n3(x * 9, y * 9, z * 9));
      mixInto(col, tmp, tmp2, k * 0.92);
    });
    const rand = rng(1234);
    drawCraters(c, rand, 320, { depth: 0.3, rim: 0.2, max: 0.08 });
    // A bright young crater in the southern highlands, like Tycho.
    drawCraters(c, rand, 0, { at: { lat: -43 * DEG, lon: -11 * DEG, r: 0.025, depth: 0.05 }, rim: 0.7 });
    return c;
  },

  venus(look, w, h) {
    const n = new Noise(look.seed || 5);
    const ramp = makeRamp([[0, '#9a7238'], [0.35, '#caa15c'], [0.65, '#ead39a'], [1, '#fff2cf']]);
    return paint(w, h, (x, y, z, lat, lon, col) => {
      const q = n.fbm(x * 2, y * 2, z * 2, 3);
      const v = n.fbm(x * 2.5 + q * 2.2, y * 7 + q * 1.5, z * 2.5 + q * 2.2, 5);
      ramp(clamp01((v - 0.5) * 1.6 + 0.55), col);
    });
  },

  mars(look, w, h) {
    const n = new Noise(look.seed || 6);
    const ramp = makeRamp([[0, '#5a2a1a'], [0.35, '#8e4226'], [0.6, '#c2653a'], [0.85, '#dd8a55'], [1, '#e9a877']]);
    const ice = hexRGB('#f4eee6');
    const c = paint(w, h, (x, y, z, lat, lon, col) => {
      const t = n.fbm(x * 2, y * 2, z * 2, 6);
      const t2 = n.fbm(x * 7 + 3, y * 7, z * 7, 3);
      let v = 0.55 + (t - 0.5) * 1.9 + (t2 - 0.5) * 0.5;
      // A long dark scar near the equator, like Valles Marineris.
      const vm = Math.abs(lat * 57.3 + 8 + (n.n3(x * 8, y * 8, z * 8) - 0.5) * 3);
      if (lon > -1.7 && lon < -0.6 && vm < 1.6) v -= 0.25 * (1 - vm / 1.6);
      ramp(v, col);
      const latd = lat / DEG;
      const capN = smooth(76, 80, latd + (n.n3(x * 6, y * 6, z * 6) - 0.5) * 8);
      const capS = smooth(-80, -84, latd + (n.n3(x * 6, y * 6, z * 6) - 0.5) * 8);
      mixInto(col, col, ice, Math.max(capN, capS));
    });
    drawCraters(c, rng(4411), 90, { depth: 0.18, rim: 0.1, max: 0.05 });
    return c;
  },

  jupiter(look, w, h) {
    const n = new Noise(look.seed || 8);
    const bands = bandSampler([
      [90, '#7f8790'], [62, '#9a9a92'], [50, '#c4b498'], [42, '#a48868'], [35, '#e0d3bb'], [27, '#b88c62'],
      [21, '#efe5d2'], [17, '#9c6a46'], [7, '#f3eada'], [-6, '#e8dbc2'], [-8, '#a87048'], [-19, '#efe2cc'],
      [-27, '#b28b67'], [-35, '#dccfb6'], [-44, '#a6896c'], [-58, '#9c9a93'], [-90, '#7d858f']
    ], 1.6);
    const red = hexRGB('#c0583a'), core = hexRGB('#e39a74'), white = hexRGB('#f6efe2');
    const lon0 = 0.9, lat0 = -22.5 * DEG;
    return paint(w, h, (x, y, z, lat, lon, col) => {
      const warp = (n.fbm(x * 3, y * 3, z * 3, 4) - 0.5) * 6 + (n.fbm(x * 12, y * 30, z * 12, 3) - 0.5) * 2.2;
      bands(lat / DEG + warp, col);
      const s = 0.9 + 0.2 * n.fbm(x * 8, y * 40, z * 8, 3);
      col[0] *= s; col[1] *= s; col[2] *= s;
      const dl = wrapAngle(lon - lon0) * Math.cos(lat) / 0.2;
      const dy = (lat - lat0) / 0.11;
      const r2 = dl * dl + dy * dy + (n.n3(x * 20, y * 20, z * 20) - 0.5) * 0.25;
      if (r2 < 1.3) {
        mixInto(col, col, red, smooth(1.3, 0.7, r2) * 0.85);
        mixInto(col, col, core, smooth(0.35, 0.05, r2) * 0.5);
      }
      // a few white ovals in the south
      const ov = n.n3(x * 9, y * 9, z * 9);
      if (lat < -30 * DEG && lat > -42 * DEG && ov > 0.8) mixInto(col, col, white, smooth(0.8, 0.9, ov) * 0.7);
    });
  },

  saturn(look, w, h) {
    const n = new Noise(look.seed || 9);
    const bands = bandSampler([
      [90, '#8f9c9a'], [76, '#b6ae92'], [62, '#cbb98b'], [48, '#d8c48f'], [33, '#e6d3a3'], [20, '#d4b982'],
      [9, '#efdfb5'], [-9, '#eadab0'], [-20, '#d0b37c'], [-33, '#e2ce9c'], [-48, '#d1bc88'], [-62, '#c2ae82'], [-90, '#a59d88']
    ], 2.5);
    return paint(w, h, (x, y, z, lat, lon, col) => {
      const warp = (n.fbm(x * 3, y * 3, z * 3, 3) - 0.5) * 3 + (n.fbm(x * 10, y * 36, z * 10, 3) - 0.5) * 1.4;
      bands(lat / DEG + warp, col);
      const s = 0.94 + 0.12 * n.fbm(x * 6, y * 44, z * 6, 3);
      col[0] *= s; col[1] *= s; col[2] *= s;
    });
  },

  uranus(look, w, h) {
    const n = new Noise(look.seed || 10);
    const a = hexRGB('#9dd8df'), b = hexRGB('#c5eff1');
    return paint(w, h, (x, y, z, lat, lon, col) => {
      const v = 0.5 + 0.12 * Math.sin(lat * 7 + (n.fbm(x * 2, y * 2, z * 2, 3) - 0.5) * 1.5) + (n.fbm(x * 4, y * 18, z * 4, 3) - 0.5) * 0.12;
      mixInto(col, a, b, clamp01(v + smooth(-40, -80, lat / DEG) * 0.25));
    });
  },

  neptune(look, w, h) {
    const n = new Noise(look.seed || 11);
    const deep = hexRGB('#2a46b0'), mid = hexRGB('#3e66da'), light = hexRGB('#6f93ee'), white = hexRGB('#eef3ff');
    const tmp = [0, 0, 0];
    return paint(w, h, (x, y, z, lat, lon, col) => {
      const latd = lat / DEG;
      const v = 0.5 + 0.25 * Math.sin(lat * 5 + 0.6) + (n.fbm(x * 3, y * 12, z * 3, 4) - 0.5) * 0.4;
      mixInto(tmp, deep, mid, clamp01(v));
      mixInto(col, tmp, light, smooth(-55, -75, latd) * 0.5);
      // bright cirrus streaks
      const st = n.ridged(x * 4, y * 26, z * 4, 2);
      if ((latd > 20 && latd < 32) || (latd < -18 && latd > -28)) mixInto(col, col, white, smooth(0.78, 0.92, st) * 0.8);
      // the Great Dark Spot seen by Voyager 2
      const dl = wrapAngle(lon - 1.4) * Math.cos(lat) / 0.17, dy = (lat + 22 * DEG) / 0.09;
      const r2 = dl * dl + dy * dy;
      if (r2 < 1) mixInto(col, col, deep, smooth(1, 0.3, r2) * 0.9);
    });
  },

  io(look, w, h) {
    const n = new Noise(look.seed || 12);
    const yellow = hexRGB('#e6cf63'), orange = hexRGB('#d48a33'), pale = hexRGB('#f1ead0'), red = hexRGB('#a8452a');
    const c = paint(w, h, (x, y, z, lat, lon, col) => {
      const t = n.fbm(x * 3, y * 3, z * 3, 5);
      const t2 = n.fbm(x * 6 + 7, y * 6, z * 6, 3);
      col[0] = yellow[0]; col[1] = yellow[1]; col[2] = yellow[2];
      mixInto(col, col, orange, smooth(0.55, 0.68, t));
      mixInto(col, col, pale, smooth(0.42, 0.3, t) * 0.8);
      mixInto(col, col, red, smooth(0.62, 0.75, t2) * smooth(45, 75, Math.abs(lat / DEG)));
    });
    drawSpots(c, rng(777), 90, ['rgba(40,25,15,A)', 'rgba(150,60,30,A)', 'rgba(25,20,18,A)'], { min: 1.5, max: c.width / 90 });
    return c;
  },

  europa(look, w, h) {
    const n = new Noise(look.seed || 13);
    const ice = hexRGB('#ebe3d6'), mottle = hexRGB('#c6a687'), line = hexRGB('#94603f');
    return paint(w, h, (x, y, z, lat, lon, col) => {
      const t = n.fbm(x * 2.5, y * 2.5, z * 2.5, 5);
      mixInto(col, ice, mottle, smooth(0.52, 0.7, t) * 0.8);
      const r1 = n.ridged(x * 2.2, y * 2.2, z * 2.2, 2);
      const r2 = n.ridged(x * 5 + 3, y * 5, z * 5, 2);
      mixInto(col, col, line, Math.max(smooth(0.8, 0.92, r1), smooth(0.84, 0.95, r2) * 0.7) * 0.85);
    });
  },

  ganymede(look, w, h) {
    const n = new Noise(look.seed || 14);
    const dark = hexRGB('#5e564d'), light = hexRGB('#b3a897'), groove = hexRGB('#d2c8b8');
    const c = paint(w, h, (x, y, z, lat, lon, col) => {
      const region = n.fbm(x * 2, y * 2, z * 2, 4);
      mixInto(col, dark, light, smooth(0.47, 0.55, region));
      const g = n.ridged(x * 9, y * 9, z * 9, 2);
      mixInto(col, col, groove, smooth(0.6, 0.9, g) * smooth(0.5, 0.58, region) * 0.6);
      const polar = smooth(55, 75, Math.abs(lat / DEG));
      mixInto(col, col, groove, polar * 0.4);
    });
    drawCraters(c, rng(1414), 70, { depth: 0.15, rim: 0.35, max: 0.04 });
    return c;
  },

  callisto(look, w, h) {
    const n = new Noise(look.seed || 15);
    const dark = hexRGB('#3f362f'), light = hexRGB('#6c6056');
    const c = paint(w, h, (x, y, z, lat, lon, col) => {
      mixInto(col, dark, light, n.fbm(x * 3, y * 3, z * 3, 5));
    });
    drawSpots(c, rng(1515), 900, ['rgba(235,228,215,A)'], { min: 0.6, max: c.width / 160, alpha: 0.75 });
    drawCraters(c, rng(1516), 60, { depth: 0.25, rim: 0.3, max: 0.05 });
    return c;
  },

  titan(look, w, h) {
    const n = new Noise(look.seed || 16);
    const a = hexRGB('#b77a2e'), b = hexRGB('#e3aa5c'), dune = hexRGB('#8f5b22');
    return paint(w, h, (x, y, z, lat, lon, col) => {
      mixInto(col, a, b, clamp01(0.55 + (n.fbm(x * 2, y * 2, z * 2, 4) - 0.5) * 0.8));
      mixInto(col, col, dune, smooth(28, 12, Math.abs(lat / DEG)) * smooth(0.5, 0.65, n.fbm(x * 4, y * 4, z * 4, 3)) * 0.35);
    });
  },

  enceladus(look, w, h) {
    const n = new Noise(look.seed || 17);
    const a = hexRGB('#dfe8ec'), b = hexRGB('#f7fafb'), blue = hexRGB('#8fbfd4');
    const c = paint(w, h, (x, y, z, lat, lon, col) => {
      mixInto(col, a, b, n.fbm(x * 3, y * 3, z * 3, 4));
      const latd = lat / DEG;
      if (latd < -50) {
        const r = n.ridged(x * 5, y * 1.5, z * 5, 2);
        mixInto(col, col, blue, smooth(0.8, 0.95, r) * smooth(-50, -62, latd) * 0.9);
      }
    });
    drawCraters(c, rng(1717), 50, { depth: 0.12, rim: 0.15, max: 0.04 });
    return c;
  },

  iapetus(look, w, h) {
    const n = new Noise(look.seed || 18);
    const dark = hexRGB('#2f251c'), dark2 = hexRGB('#4b3b2c'), bright = hexRGB('#ddd5c7');
    const tmp = [0, 0, 0];
    const c = paint(w, h, (x, y, z, lat, lon, col) => {
      // the leading hemisphere (+Z, the direction of travel) is dark
      const s = z + (n.fbm(x * 3, y * 3, z * 3, 4) - 0.5) * 0.5 - Math.abs(y) * 0.35;
      mixInto(tmp, dark, dark2, n.n3(x * 8, y * 8, z * 8));
      mixInto(col, bright, tmp, smooth(0.0, 0.25, s));
    });
    drawCraters(c, rng(1818), 90, { depth: 0.25, rim: 0.15, max: 0.06 });
    return c;
  },

  miranda(look, w, h) {
    const n = new Noise(look.seed || 19);
    const a = hexRGB('#8c8985'), b = hexRGB('#cfccc8');
    const c = paint(w, h, (x, y, z, lat, lon, col) => {
      const region = n.fbm(x * 1.8, y * 1.8, z * 1.8, 3);
      const base = n.fbm(x * 4, y * 4, z * 4, 4);
      let v = base;
      if (region > 0.55) v = 0.5 + 0.5 * Math.sin((x * 3 + z * 2 + region * 4) * 9);
      mixInto(col, a, b, clamp01(v));
    });
    drawCraters(c, rng(1919), 60, { depth: 0.22, rim: 0.2, max: 0.05 });
    return c;
  },

  triton(look, w, h) {
    const n = new Noise(look.seed || 20);
    const base = hexRGB('#d3bcae'), net = hexRGB('#9f8a7c'), cap = hexRGB('#f0e4dc'), streak = hexRGB('#6e5a50');
    return paint(w, h, (x, y, z, lat, lon, col) => {
      const latd = lat / DEG;
      mixInto(col, base, cap, smooth(-5, -25, latd + (n.n3(x * 4, y * 4, z * 4) - 0.5) * 12));
      if (latd > -10) mixInto(col, col, net, smooth(0.55, 0.8, n.ridged(x * 9, y * 9, z * 9, 2)) * 0.6);
      if (latd < -20) mixInto(col, col, streak, smooth(0.86, 0.93, n.n3(x * 30, y * 8, z * 30)) * 0.6);
    });
  },

  pluto(look, w, h) {
    const n = new Noise(look.seed || 21);
    const tan = hexRGB('#c69c78'), dark = hexRGB('#5d2f22'), dark2 = hexRGB('#7c442e'), heart = hexRGB('#f3eadf'), cap = hexRGB('#e2cfbc');
    const hc = dirFromLatLon(20, 175);
    // local east and north at the heart's centre
    const east = [-Math.sin(175 * DEG), 0, -Math.cos(175 * DEG)];
    const north = [hc[1] * east[2] - hc[2] * east[1], hc[2] * east[0] - hc[0] * east[2], hc[0] * east[1] - hc[1] * east[0]];
    const tmp = [0, 0, 0];
    return paint(w, h, (x, y, z, lat, lon, col) => {
      const latd = lat / DEG;
      const t = n.fbm(x * 2.2, y * 2.2, z * 2.2, 5);
      mixInto(tmp, dark, dark2, n.n3(x * 7, y * 7, z * 7));
      const eq = smooth(38, 12, Math.abs(latd + 5));
      mixInto(col, tan, tmp, smooth(0.5, 0.58, t + eq * 0.15) * eq);
      mixInto(col, col, cap, smooth(45, 70, latd) * 0.6);
      // Tombaugh Regio, the heart
      const facing = x * hc[0] + y * hc[1] + z * hc[2];
      if (facing > 0.3) {
        const X = (x * east[0] + y * east[1] + z * east[2]) / 0.55 * 1.25;
        const Y = (x * north[0] + y * north[1] + z * north[2]) / 0.55 * 1.25 + 0.25;
        const f = Math.pow(X * X + Y * Y - 1, 3) - X * X * Y * Y * Y;
        const edge = (n.n3(x * 12, y * 12, z * 12) - 0.5) * 0.25;
        mixInto(col, col, heart, smooth(0.08, -0.08, f + edge) * 0.95);
      }
    });
  },

  charon(look, w, h) {
    const n = new Noise(look.seed || 22);
    const a = hexRGB('#86807a'), b = hexRGB('#b0aaa3'), red = hexRGB('#6d3d2c');
    const c = paint(w, h, (x, y, z, lat, lon, col) => {
      mixInto(col, a, b, n.fbm(x * 3, y * 3, z * 3, 5));
      mixInto(col, col, red, smooth(55, 72, lat / DEG + (n.n3(x * 5, y * 5, z * 5) - 0.5) * 10) * 0.85);
    });
    drawCraters(c, rng(2222), 50, { depth: 0.22, rim: 0.2, max: 0.04 });
    return c;
  },

  ceres(look, w, h) {
    const c = PAINTERS.rocky({ base: ['#4f4c48', '#7b7873'], craters: 160, seed: look.seed }, w, h);
    const g = c.getContext('2d');
    // the bright salt deposits of Occator crater
    const x = c.width * ((239 / 360 + 0.5) % 1), y = c.height * (70 / 180);
    for (const [dx, dy, r] of [[0, 0, 0.009], [c.width * 0.006, c.height * 0.004, 0.005]]) {
      const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, c.width * r);
      gr.addColorStop(0, 'rgba(255,255,255,0.95)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.beginPath();
      g.arc(x + dx, y + dy, c.width * r, 0, Math.PI * 2);
      g.fill();
    }
    return c;
  }
};

export function bodyTexture(look, w, h) {
  const fn = PAINTERS[look.kind] || PAINTERS.rocky;
  return fn(look, w, h);
}

// ---------------- Earth ----------------

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

// Builds Earth's day map, roughness map and cloud layer from the land mask.
export async function earthTextures(maskSrc, w, h) {
  const img = await loadImage(maskSrc);
  const MW = img.width, MH = img.height;
  const mc = canvas(MW, MH);
  const mg = mc.getContext('2d');
  mg.drawImage(img, 0, 0);
  const md = mg.getImageData(0, 0, MW, MH).data;
  const land = new Uint8Array(MW * MH);
  for (let i = 0; i < MW * MH; i++) land[i] = md[i * 4] > 127 ? 1 : 0;

  // Low-resolution blurred land fraction, used as "how far inland" and "how near the coast".
  const LW = 256, LH = 128;
  let blur = new Float32Array(LW * LH);
  const sx = MW / LW, sy = MH / LH;
  for (let j = 0; j < LH; j++) {
    for (let i = 0; i < LW; i++) {
      let s = 0;
      for (let y = 0; y < sy; y++) for (let x = 0; x < sx; x++) s += land[(j * sy + y) * MW + i * sx + x];
      blur[j * LW + i] = s / (sx * sy);
    }
  }
  const R = 3;
  for (let pass = 0; pass < 3; pass++) {
    const out = new Float32Array(LW * LH);
    for (let j = 0; j < LH; j++) {
      for (let i = 0; i < LW; i++) {
        let s = 0, k = 0;
        for (let dy = -R; dy <= R; dy++) {
          const y = Math.min(LH - 1, Math.max(0, j + dy));
          for (let dx = -R; dx <= R; dx++) {
            s += blur[y * LW + ((i + dx + LW) % LW)];
            k++;
          }
        }
        out[j * LW + i] = s / k;
      }
    }
    blur = out;
  }
  const inlandAt = (u, v) => {
    const x = u * LW - 0.5, y = v * LH - 0.5;
    const x0 = Math.floor(x), y0 = Math.max(0, Math.min(LH - 2, Math.floor(y)));
    const fx = x - x0, fy = Math.min(1, Math.max(0, y - y0));
    const i0 = (x0 + LW) % LW, i1 = (x0 + 1 + LW) % LW;
    const a = blur[y0 * LW + i0] * (1 - fx) + blur[y0 * LW + i1] * fx;
    const b = blur[(y0 + 1) * LW + i0] * (1 - fx) + blur[(y0 + 1) * LW + i1] * fx;
    return a * (1 - fy) + b * fy;
  };

  const n = new Noise(2026);
  const C = (h) => hexRGB(h);
  const deep = C('#0a2556'), shallow = C('#1c5f96'), seaIce = C('#dde7ee');
  const temperate = C('#4a7534'), tropical = C('#1f5a27'), boreal = C('#2e4a2b'), tundra = C('#77745e');
  const savanna = C('#9e9550'), desert = C('#d3b47c'), desert2 = C('#b98f5c'), ice = C('#f1f4f6'), ice2 = C('#cfd9e1'), high = C('#86796a');
  const tmp = [0, 0, 0];
  const isLand = [];

  const map = paint(w, h, (x, y, z, lat, lon, col, i, j) => {
    const u = (i + 0.5) / w, v = (j + 0.5) / h;
    const L = land[Math.min(MH - 1, Math.floor(v * MH)) * MW + Math.min(MW - 1, Math.floor(u * MW))];
    isLand[j * w + i] = L;
    const latd = lat / DEG, lond = lon / DEG, alat = Math.abs(latd);
    const inland = inlandAt(u, v);
    const tex = n.fbm(x * 6, y * 6, z * 6, 4);
    if (!L) {
      mixInto(col, deep, shallow, smooth(0.0, 0.55, inland) * 0.75 + (tex - 0.5) * 0.15);
      const iceLine = latd > 0 ? 74 : 67;
      mixInto(col, col, seaIce, smooth(iceLine, iceLine + 4, alat + (tex - 0.5) * 10) * 0.95);
      return;
    }
    const greenland = latd > 59 && lond > -74 && lond < -11;
    if (latd < -60 || (greenland && inland > 0.35) || latd > 78) {
      mixInto(col, ice2, ice, clamp01(tex * 1.4 - 0.1));
      return;
    }
    // soft-edged regions with wobbly borders, so no straight lines show on the globe
    const jx = (n.n3(x * 9 + 5, y * 9, z * 9) - 0.5) * 2.4, jy = (n.n3(x * 9, y * 9 + 7, z * 9) - 0.5) * 2.4;
    const R = (lo0, lo1, la0, la1, soft = 3) => {
      const lo = lond + jx * soft, la = latd + jy * soft;
      return smooth(lo0 - soft, lo0 + soft, lo) * smooth(lo1 + soft, lo1 - soft, lo) * smooth(la0 - soft, la0 + soft, la) * smooth(la1 + soft, la1 - soft, la);
    };
    let des = Math.exp(-Math.pow((alat - 23) / 8.5, 2)) * smooth(0.42, 0.85, inland);
    des *= 1 - 0.85 * R(68, 125, -10, 32) * (1 - R(66, 77, 23, 40, 2)); // monsoon Asia is green, the Thar is not
    des *= 1 - 0.9 * R(-100, -60, 24, 50);
    des *= 1 - 0.8 * R(-62, -34, -30, 6);
    des = Math.max(des, 0.7 * smooth(0.4, 0.8, inland) * R(50, 112, 35, 50));
    des = Math.max(des, 0.55 * R(-122, -103, 30, 43));
    des = Math.max(des, 0.7 * R(-72, -68.5, -28, -17, 1.5)); // Atacama
    des = Math.max(des, 0.7 * R(11, 16, -28, -17, 1.5)); // Namib
    des = clamp01(des + (tex - 0.5) * 0.25);

    col[0] = temperate[0]; col[1] = temperate[1]; col[2] = temperate[2];
    mixInto(col, col, tropical, 1 - smooth(8, 20, alat));
    const tun = smooth(60, 68, latd);
    mixInto(col, col, boreal, smooth(46, 54, latd) * (1 - tun));
    mixInto(col, col, tundra, tun);
    mixInto(tmp, desert2, desert, n.n3(x * 14, y * 14, z * 14));
    mixInto(col, col, savanna, smooth(0.15, 0.42, des) * 0.85);
    mixInto(col, col, tmp, smooth(0.42, 0.7, des));
    mixInto(col, col, high, 0.65 * R(76, 102, 28, 38)); // the Tibetan Plateau
    mixInto(col, col, high, 0.45 * R(-79, -66, -40, 5, 2) * smooth(0.8, 0.55, inland)); // the Andes
    const s = 0.85 + 0.3 * n.fbm(x * 16, y * 16, z * 16, 3);
    col[0] *= s; col[1] *= s; col[2] *= s;
  });

  // Roughness (green channel): shiny oceans, matte land.
  const rough = canvas(w, h);
  {
    const g = rough.getContext('2d');
    const img2 = g.createImageData(w, h);
    for (let k = 0; k < w * h; k++) {
      const r = isLand[k] ? 235 : 105;
      img2.data[k * 4] = r; img2.data[k * 4 + 1] = r; img2.data[k * 4 + 2] = r; img2.data[k * 4 + 3] = 255;
    }
    g.putImageData(img2, 0, 0);
  }

  const cn = new Noise(77);
  const cw = Math.max(256, w / 2), ch = cw / 2;
  const clouds = paint(cw, ch, (x, y, z, lat, lon, col) => {
    const alat = Math.abs(lat / DEG);
    const q = cn.fbm(x * 2, y * 2, z * 2, 3);
    const v = cn.fbm(x * 3 + q * 1.6, y * 5 + q, z * 3 + q * 1.6, 5);
    const bias = 0.09 * Math.exp(-Math.pow((alat - 58) / 10, 2)) + 0.06 * Math.exp(-Math.pow(alat / 7, 2)) - 0.1 * Math.exp(-Math.pow((alat - 24) / 8, 2));
    const cover = smooth(0.5, 0.72, v + bias);
    col[0] = 255; col[1] = 255; col[2] = 255;
    col[3] = Math.round(cover * 235);
  });

  return { map, rough, clouds };
}

// ---------------- Rings and sprites ----------------

// Radial ring profile: u runs from the inner to the outer edge.
export function ringTexture(spec) {
  const W = 1024;
  const c = canvas(W, 4);
  const g = c.getContext('2d');
  const img = g.createImageData(W, 4);
  const n = new Noise(4242);
  const base = hexRGB(spec.color || '#d8c7a0');
  for (let i = 0; i < W; i++) {
    const u = (i + 0.5) / W;
    let r = base[0], gg = base[1], b = base[2], a = 0;
    if (spec.kind === 'saturn') {
      const x = spec.inner + u * (spec.outer - spec.inner); // in planet radii
      const fine = n.n3(x * 140, 0.5, 0.5) * 0.35 + n.n3(x * 37, 1.5, 0.5) * 0.25;
      // icy grey-white, so the rings stand out against the butterscotch planet behind them
      if (x < 1.53) { a = 0.2 + 0.2 * fine; [r, gg, b] = [120, 112, 102]; } // C ring
      else if (x < 1.95) { a = 0.86 + 0.14 * fine; [r, gg, b] = [244, 238, 224]; } // B ring
      else if (x < 2.03) { a = 0.08; [r, gg, b] = [90, 86, 80]; } // Cassini Division
      else { a = 0.62 + 0.25 * fine; [r, gg, b] = [196, 192, 182]; } // A ring
      if (Math.abs(x - 2.214) < 0.006) a *= 0.15; // Encke Gap
      a *= smooth(0, 0.01, u) * smooth(1, 0.985, u);
    } else if (spec.kind === 'narrow') {
      const lines = spec.lines || [0.03, 0.1, 0.2, 0.32, 0.45, 0.56, 0.7, 0.82, 0.97];
      for (const p of lines) a = Math.max(a, Math.exp(-Math.pow((u - p) / 0.006, 2)));
      a *= 0.8;
    } else {
      a = smooth(0, 0.2, u) * smooth(1, 0.7, u) * (0.6 + 0.4 * n.n3(u * 60, 0.5, 0.5));
    }
    a *= spec.opacity ?? 1;
    for (let row = 0; row < 4; row++) {
      const k = (row * W + i) * 4;
      img.data[k] = r; img.data[k + 1] = gg; img.data[k + 2] = b; img.data[k + 3] = Math.round(clamp01(a) * 255);
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

export function glowTexture(inner = 'rgba(255,240,200,1)', mid = 'rgba(255,170,60,0.35)') {
  const c = canvas(256, 256);
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  gr.addColorStop(0, inner);
  gr.addColorStop(0.18, mid);
  gr.addColorStop(0.45, 'rgba(255,120,30,0.08)');
  gr.addColorStop(1, 'rgba(255,100,20,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 256, 256);
  return c;
}

export function dotTexture() {
  const c = canvas(64, 64);
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.45, 'rgba(255,255,255,0.9)');
  gr.addColorStop(0.7, 'rgba(255,255,255,0.25)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  return c;
}

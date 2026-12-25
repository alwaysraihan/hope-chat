/* A small painter for the realistic scenes: every call works in 1080 x 2340 units on one float picture.
 * Light, clouds, water, leaves and petals are computed, so nothing here comes from a photo. */
const { Buffer } = require('buffer');
const sharp = require('sharp');
const W = 1080, H = 2340;
const rng = seed => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const hash = (x, y) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
const noise = (x, y) => { const a = Math.floor(x), b = Math.floor(y); let u = x - a, v = y - b; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const p = hash(a, b), q = hash(a + 1, b), r = hash(a, b + 1), s = hash(a + 1, b + 1); return p + (q - p) * u + (r - p) * v + (p - q - r + s) * u * v; };
/* Turned a little at each step, so no grid shows. The result stays within 0 and 1. */
const fbm = (x, y, n) => { let s = 0, a = 0.5, t = 0; for (let i = 0; i < n; i++) { s += a * noise(x, y); t += a; const q = x * 1.62 + y * 1.18 + 17.3; y = y * 1.62 - x * 1.18 + 9.1; x = q; a *= 0.5; } return s / t; };
const mix = (a, b, t) => a + (b - a) * t;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const step = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const mixc = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
/* Colour along a list of [place, '#hex']. */
const ramp = stops => { const s = stops.map(([p, c]) => [p, hex(c)]); return t => { if (t <= s[0][0]) return s[0][1]; for (let i = 1; i < s.length; i++) if (t <= s[i][0]) return mixc(s[i - 1][1], s[i][1], step(s[i - 1][0], s[i][0], t)); return s[s.length - 1][1]; }; };
const round = v => Math.sqrt(Math.max(0, 1 - (2 * v - 1) ** 2)), pointed = v => Math.sin(Math.PI * v ** 0.85), petalShape = v => Math.sin(Math.PI * v ** 1.25) ** 0.7;

class Paint {
  constructor(scale = 1.25) { this.s = scale; this.w = Math.round(W * scale); this.h = Math.round(H * scale); this.px = new Float32Array(this.w * this.h * 3); }

  /** fn(x, y) gives [r, g, b] or [r, g, b, alpha]; returning null leaves the pixel alone. */
  area(x0, y0, x1, y1, fn) {
    const { s, w, h, px } = this;
    for (let y = Math.max(0, Math.floor(y0 * s)); y < Math.min(h, y1 * s); y++) for (let x = Math.max(0, Math.floor(x0 * s)); x < Math.min(w, x1 * s); x++) {
      const c = fn(x / s, y / s); if (!c) continue;
      const i = (y * w + x) * 3, a = c.length > 3 ? c[3] : 1; if (a <= 0) continue;
      px[i] += (c[0] - px[i]) * a; px[i + 1] += (c[1] - px[i + 1]) * a; px[i + 2] += (c[2] - px[i + 2]) * a;
    }
    return this;
  }
  all(fn) { return this.area(0, 0, W, H, fn); }
  at(x, y) { const X = clamp(Math.round(x * this.s), 0, this.w - 1), Y = clamp(Math.round(y * this.s), 0, this.h - 1), i = (Y * this.w + X) * 3; return [this.px[i], this.px[i + 1], this.px[i + 2]]; }
  /** Soft light, added the way light adds. */
  glow(x, y, r, c, power = 1, fall = 2) {
    const { s, w, h, px } = this, k = typeof c === 'string' ? hex(c) : c;
    for (let Y = Math.max(0, Math.floor((y - r) * s)); Y < Math.min(h, (y + r) * s); Y++) for (let X = Math.max(0, Math.floor((x - r) * s)); X < Math.min(w, (x + r) * s); X++) {
      const d = Math.hypot(X / s - x, Y / s - y) / r; if (d >= 1) continue;
      const a = power * (1 - d) ** fall, i = (Y * w + X) * 3; for (let j = 0; j < 3; j++) px[i + j] = 255 - (255 - Math.min(255, px[i + j])) * (1 - (a * k[j]) / 255);
    }
    return this;
  }
  /** A leaf, petal or needle: grows from (x, y) for `len`, turned `deg` from straight up. `colour(u, v)`: u is -1..1 across, v 0..1 along. */
  dab(x, y, len, wide, deg, shape, colour, alpha = 1, bend = 0) {
    const { s, w, h, px } = this, a = (deg * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a), L = len * s, B = wide * s, X = x * s, Y = y * s, R = Math.abs(bend) * L + B + 1;
    const ex = X + sa * L, ey = Y - ca * L;
    for (let j = Math.max(0, Math.floor(Math.min(Y, ey) - R)); j <= Math.min(h - 1, Math.max(Y, ey) + R); j++) for (let i = Math.max(0, Math.floor(Math.min(X, ex) - R)); i <= Math.min(w - 1, Math.max(X, ex) + R); i++) {
      const dx = i - X, dy = j - Y, v = (dx * sa - dy * ca) / L; if (v < 0 || v > 1) continue;
      const u = dx * ca + dy * sa - bend * L * v * v, half = B * shape(v), cover = clamp(half - Math.abs(u) + 0.5) * alpha; if (cover <= 0) continue;
      const c = colour(u / Math.max(half, 0.5), v), k = (j * w + i) * 3; px[k] += (c[0] - px[k]) * cover; px[k + 1] += (c[1] - px[k + 1]) * cover; px[k + 2] += (c[2] - px[k + 2]) * cover;
    }
  }
  /** A tapering line along a curve; colour(u, t) with u -1..1 across. */
  limb(x0, y0, x1, y1, x2, y2, r0, r1, colour, alpha = 1) {
    const { s, w, h, px } = this, len = (Math.hypot(x1 - x0, y1 - y0) + Math.hypot(x2 - x1, y2 - y1)) * s, n = Math.max(2, Math.ceil(len / 0.8)), f = typeof colour === 'function' ? colour : () => colour;
    let lx = x0 * s, ly = y0 * s;
    for (let i = 1; i <= n; i++) {
      const t = i / n, q = 1 - t, X = (q * q * x0 + 2 * q * t * x1 + t * t * x2) * s, Y = (q * q * y0 + 2 * q * t * y1 + t * t * y2) * s, r = Math.max(0.25, mix(r0, r1, t) * s);
      const dx = X - lx, dy = Y - ly, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L, m = Math.ceil(r + 0.5);
      if (r < 0.9) { const fx = Math.floor(X), fy = Math.floor(Y); for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) { const I = fx + a, J = fy + b; if (I < 0 || J < 0 || I >= w || J >= h) continue; const cover = (1 - Math.abs(X - I)) * (1 - Math.abs(Y - J)) * Math.min(1, r * 1.4) * alpha, k = (J * w + I) * 3, c = f(0, t); for (let j = 0; j < 3; j++) px[k + j] += (c[j] - px[k + j]) * cover; } }
      else for (let o = -m; o <= m; o += 0.7) { const I = Math.round(X + nx * o), J = Math.round(Y + ny * o); if (I < 0 || J < 0 || I >= w || J >= h) continue; const cover = clamp(r - Math.abs(o) + 0.5) * alpha, k = (J * w + I) * 3, c = f(o / r, t); for (let j = 0; j < 3; j++) px[k + j] += (c[j] - px[k + j]) * cover; }
      lx = X; ly = Y;
    }
  }
  disc(x, y, r, colour, alpha = 1, soft = 1) { this.area(x - r - soft, y - r - soft, x + r + soft, y + r + soft, (X, Y) => { const d = Math.hypot(X - x, Y - y), a = clamp((r - d) / soft + 0.5) * alpha; return a > 0 ? [...(typeof colour === 'function' ? colour((X - x) / r, (Y - y) / r) : colour), a] : null; }); }
  shadow(x, y, rx, ry, a, c = [30, 20, 20]) { this.area(x - rx, y - ry, x + rx, y + ry, (X, Y) => { const d = Math.hypot((X - x) / rx, (Y - y) / ry); return d < 1 ? [...c, a * (1 - d) ** 1.4] : null; }); }
  stars(seed, n, y1, bright = 1) { const r = rng(seed); for (let i = 0; i < n; i++) { const x = r() * W, y = r() * y1, k = r() ** 5, warm = r(); this.glow(x, y, 1.6 + k * 5, [mix(200, 255, warm), 232, mix(255, 205, warm)], (0.35 + 0.65 * r()) * bright * (1 - 0.6 * (y / y1) ** 3), 1.4); } }

  /** Clouds on a layer above us, lit from `sun`. */
  clouds({ hor, seed = 1, cover = 0.5, soft = 0.2, lit, shade, sun, size = 1, depth = 1, alpha = 1, flat = 1, top = 0 }) {
    const L = hex(lit), S = hex(shade);
    return this.area(0, top, W, hor, (x, y) => {
      const t = (hor - y) / hor, p = 1 / (t * depth + 0.2), u = ((x - 540) / 540) * p * 1.15 / size + seed * 7.3, v = (p * 2.3 * flat) / size + seed * 3.1;
      const wx = fbm(u * 1.3 + 5, v * 1.3, 3) - 0.5, d = fbm(u + wx * 0.8, v + wx * 0.5, 7), m = step(cover, cover + soft, d); if (m <= 0.002) return null;
      const sx = (sun[0] - x) / 1080, sy = (sun[1] - y) / 1080, k = 0.11 / (Math.hypot(sx, sy) + 0.25), d2 = fbm(u + wx * 0.8 + sx * k, v + wx * 0.5 - sy * k, 5);
      const light = clamp(0.52 + (d - d2) * 4.2 + (1 - m) * 0.35), c = mixc(S, L, light);
      return [...c, m * alpha * step(0, 0.05, t) * (top ? step(top, top + 260, y) : 1)];
    });
  }
  /** A heaped cloud: round lumps on a flat base, bright on the sunny side. */
  heap(cx, cy, rx, ry, seed, lit = '#FFFFFE', shade = '#9DBBD6', alpha = 0.96) {
    const L = hex(lit), S = hex(shade), f = (a, b) => fbm(a * 2.1 + seed, b * 1.7 + seed * 2, 6);
    return this.area(cx - rx * 1.25, cy - ry * 1.4, cx + rx * 1.25, cy + ry * 0.4, (x, y) => { const u = (x - cx) / rx, v = (cy - y) / ry, n = f(u, v), dome = 1 - u * u * 0.95 - (v > 0 ? v * v * 0.8 : v * v * 24), m = step(0, 0.3, dome + (n - 0.5) * 2.1 - 0.12); return m ? [...mixc(S, L, clamp(0.5 + (n - f(u - 0.09, v + 0.13)) * 3.4 + v * 0.34)), m * alpha] : null; });
  }
  /** Still or rippled water below `hor`, mirroring what is already painted above it. */
  water(hor, { tint, deep = tint, amount = 0.35, ripple = 1, squash = 1, bottom = H, seed = 3, glitter }) {
    const T = hex(tint), D = hex(deep);
    return this.area(0, hor, W, bottom, (x, y) => {
      const q = (y - hor) / (H - hor), z = 1 / (q + 0.035), n = fbm(x / (30 + 210 * q) + seed, z * 5.2 + seed, 4) - 0.5, f = fbm(x / (11 + 70 * q), z * 15 + 9, 3) - 0.5;
      const c = this.at(x + n * 60 * ripple * (0.2 + q), hor - Math.min(hor - 2, (y - hor) * squash + 2 + (n * 150 + f * 50) * ripple * (0.15 + q)));
      let o = mixc(c, mixc(T, D, q), clamp(amount + q * 0.38 + n * 0.35 * ripple));
      const s = (n * 0.8 + f) * ripple; o = [o[0] + s * 22, o[1] + s * 24, o[2] + s * 26];
      if (glitter) { const g = Math.exp(-(((x - glitter.x) / (glitter.w * (0.35 + q * 1.5))) ** 2)) * step(0.02, 0.2, f + n * 0.5) * glitter.power * (1 - q * 0.45); o = mixc(o, hex(glitter.c), clamp(g)); }
      return o;
    });
  }
  /** Land with a natural edge: colour(x, y, d) gets the depth below the edge. */
  land(edge, colour, soft = 1.2) { const e = []; for (let x = 0; x <= W + 1; x += 0.5) e.push(edge(x)); const min = Math.min(...e); return this.area(0, min - 2, W, H, (x, y) => { const d = y - e[Math.round(x * 2)]; if (d < -soft) return null; const c = colour(x, y, d); return [c[0], c[1], c[2], (c.length > 3 ? c[3] : 1) * clamp(d / soft + 0.5)]; }); }
  mist(y, r, c, a, seed = 2) { const k = hex(c); return this.area(0, y - r, W, y + r, (X, Y) => [...k, a * (1 - ((Y - y) / r) ** 2) ** 2 * (0.45 + 0.9 * fbm(X / 420 + seed, Y / 120 + seed, 4))]); }
  /** Puts a drawing on top; `fx` can shade it: fx(x, y, [r, g, b]). */
  async svg(body, fx) {
    const raw = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${this.w}" height="${this.h}" viewBox="0 0 ${W} ${H}">${body}</svg>`)).ensureAlpha().raw().toBuffer();
    const { px, w, s } = this; for (let i = 0, k = 0, n = 0; k < raw.length; i += 3, k += 4, n++) { const a = raw[k + 3] / 255; if (!a) continue; let c = [raw[k], raw[k + 1], raw[k + 2]]; if (fx) c = fx((n % w) / s, Math.floor(n / w) / s, c); for (let j = 0; j < 3; j++) px[i + j] += (c[j] - px[i + j]) * a; }
  }
  grade(fn) { return this.all((x, y) => fn(this.at(x, y), x, y)); }
  async done({ vignette = 0.1, sharpen = 0.5 } = {}) {
    const out = Buffer.alloc(this.px.length), { w, h } = this;
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = 1 - vignette * (((x / w - 0.5) * 1.5) ** 2 + ((y / h - 0.5) * 1.3) ** 2); for (let k = 0; k < 3; k++, i++) out[i] = clamp(this.px[i] * v, 0, 255); }
    return sharp(out, { raw: { width: w, height: h, channels: 3 } }).resize(W, H, { kernel: 'lanczos3' }).sharpen({ sigma: sharpen }).png().toBuffer();
  }

  /* ── Plants ── */
  /** A crown of many leaves in clumps. */
  crown(x, y, rx, ry, r, { n = 900, size = 9, dark, light, sun = [-0.4, -0.9], alpha = 1 }) {
    const D = hex(dark), L = hex(light), clumps = Array.from({ length: 16 }, () => { const a = r() * 6.283, d = Math.sqrt(r()); return [Math.cos(a) * d * 0.8, Math.sin(a) * d * 0.75, 0.24 + r() * 0.24]; }).sort((a, b) => a[1] - b[1]).reverse();
    for (const [cx, cy, k] of clumps) for (let i = 0; i < n / 16; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * k, lx = Math.cos(a) * d, ly = Math.sin(a) * d; const lit = clamp(0.38 + ((lx * sun[0] + ly * sun[1]) / k) * 0.42 + (cx * sun[0] + cy * sun[1]) * 0.25 + (r() - 0.5) * 0.35), c = mixc(D, L, lit); this.dab(x + (cx + lx) * rx, y + (cy + ly) * ry, size * (0.7 + r() * 0.7), size * 0.3, r() * 360, pointed, () => c, alpha); }
  }
  palm(x, y, h, lean, r, dark, light) {
    const D = hex(dark), L = hex(light), tx = x + lean, ty = y - h;
    this.limb(x, y, x + lean * 0.15, y - h * 0.6, tx, ty, h * 0.021, h * 0.011, u => mixc(D, L, clamp(0.35 - u * 0.4)));
    for (let i = 0; i < 17; i++) {
      const a = ((i / 17) * 360 + r() * 14 - 90) * (Math.PI / 180), up = Math.sin(a) < 0 ? 1 : 0.55, R = h * (0.36 + r() * 0.1), ex = tx + Math.cos(a) * R, ey = ty + Math.sin(a) * R * 0.55 * up + R * 0.32, mx = tx + Math.cos(a) * R * 0.55, my = ty + Math.sin(a) * R * 0.75 * up - R * 0.16;
      this.limb(tx, ty, mx, my, ex, ey, h * 0.004, h * 0.0015, D);
      for (let k = 2; k < 40; k++) { const t = k / 40, q = 1 - t, X = q * q * tx + 2 * q * t * mx + t * t * ex, Y = q * q * ty + 2 * q * t * my + t * t * ey, dir = Math.atan2(2 * q * (mx - tx) + 2 * t * (ex - mx), -(2 * q * (my - ty) + 2 * t * (ey - my))) * 57.3, l = h * 0.105 * Math.sin(Math.PI * (0.12 + t * 0.8)); for (const sd of [-1, 1]) { const c = mixc(D, L, clamp(0.25 + (sd * Math.cos(a) < 0 ? 0.35 : 0) + r() * 0.25)); this.dab(X, Y, l, h * 0.0042, dir + sd * (48 + r() * 12), pointed, () => c); } }
    }
  }
  grass(r, n, y0, y1, h, dark, light, { lean = 0.2, x0 = 0, x1 = W } = {}) { const D = hex(dark), L = hex(light), b = Array.from({ length: n }, () => [x0 + r() * (x1 - x0), y0 + r() * (y1 - y0), r(), r()]).sort((a, c) => a[1] - c[1]); for (const [x, y, k, q] of b) { const near = 0.6 + (0.6 * (y - y0)) / (y1 - y0 || 1), l = h * near * (0.6 + k * 0.7), c = mixc(D, L, q), bx = (lean + (k - 0.5) * 0.7) * l * 0.6; this.limb(x, y, x + bx * 0.15, y - l * 0.6, x + bx, y - l, 2.6 * near, 0.5, (u, t) => mixc(mixc(D, c, 0.4), c, t)); } }
}
module.exports = { Paint, W, H, rng, noise, fbm, mix, clamp, step, hex, mixc, ramp, round, pointed, petalShape };

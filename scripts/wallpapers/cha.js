/* Cha Bagan: a rendered landscape, not a flat drawing. Hills packed with tea bushes are walked from near to far,
 * column by column, and lit by a low morning sun through mist. The shade trees are built from thousands of small leaves. */
const { Worker, isMainThread, workerData } = require('worker_threads');
const sharp = require('sharp');
const PARTS = 4;

/* `job` is set in a worker: it walks its share of the columns into the shared picture and stops there. */
const draw = async ({ W, H, rng, scale = 1.5 }, job) => {
  const w = Math.round(W * scale), h = Math.round(H * scale), F = 1750 * scale, HOR = 790 * scale, CAM = 12.5;
  const hash = (x, y) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  const noise = (x, y) => { const a = Math.floor(x), b = Math.floor(y); let u = x - a, v = y - b; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const p = hash(a, b), q = hash(a + 1, b), r = hash(a, b + 1), s = hash(a + 1, b + 1); return p + (q - p) * u + (r - p) * v + (p - q - r + s) * u * v; };
  const fbm = (x, y, n) => { let s = 0, a = 0.5; for (let i = 0; i < n; i++) { s += a * noise(x, y); x = x * 2.03 + 17; y = y * 2.03 + 9; a *= 0.5; } return s; };
  const mix = (a, b, t) => a + (b - a) * t;
  const step = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  /* Rolling ground: a shallow valley in front, hills rising behind and to the sides. */
  const ground = (x, z) => {
    const near = Math.exp(-((z - 30) ** 2) / 900) * 2.2 * Math.sin(x / 9 + 0.6);
    const roll = (noise(x / 46 + 3.1, z / 52 + 7.7) - 0.45) * 17 * step(18, 95, z);
    const back = step(90, 330, z) * (6 + 15 * noise(x / 120 + 9, z / 150 + 2));
    return near + roll + back + step(12, 70, Math.abs(x + 4)) * 5 * step(20, 90, z);
  };
  const S = 1.12;
  const out = { t: 0, id: 0, path: 0 };
  /* Plucked tea: flat round tops set close together in bending rows, with a walking path now and then. */
  const bush = (x, z) => {
    const u = (x + 7 * noise(x / 34 + 40, z / 34) + 0.12 * z) / S, v = (z + 9 * noise(x / 40, z / 44 + 80)) / S;
    const row = Math.floor(v);
    let best = 9, id = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const r2 = row + j, sh = (r2 & 1) * 0.5, c = Math.floor(u + sh) + i, k = hash(c, r2 + 999);
      const dx = u + sh - (c + 0.5 + (k - 0.5) * 0.26), dz = v - (r2 + 0.5 + (hash(c + 71, r2) - 0.5) * 0.24);
      const d = Math.sqrt(dx * dx + dz * dz) / (0.63 + 0.08 * k); if (d < best) { best = d; id = k; }
    }
    const lane = Math.min(Math.abs(((row % 11) + 11) % 11 - 5 + (v - row) - 0.5), Math.abs(((Math.floor(u) % 23) + 23) % 23 - 11 + (u - Math.floor(u)) - 0.5));
    const path = 1 - step(0.32, 0.62, lane);
    const t = Math.max(0, 1 - best ** 5) ** 0.6 * (1 - path);
    out.t = t; out.id = id; out.path = path;
    return t * (0.56 + 0.13 * id);
  };
  const leafy = (x, z, far) => (far > 1 ? 0 : (1 - far) * (0.1 * noise(x * 7.5, z * 7.5) + 0.075 * noise(x * 19, z * 19) + 0.04 * noise(x * 43, z * 43)));
  const surf = (x, z) => ground(x, z) + bush(x, z) + leafy(x, z, z / 120) * Math.min(1, out.t * 2);

  const pxMem = job ? job.pxMem : new SharedArrayBuffer(w * h * 3), zMem = job ? job.zMem : new SharedArrayBuffer(w * h * 4);
  const px = Buffer.from(pxMem), depth = new Float32Array(zMem), L = [0.5, 0.52, 0.69];
  const sunX = 0.66 * w, sunY = 560 * scale;
  const skyAt = (sx, sy) => {
    const t = Math.min(1, sy / HOR), g = Math.exp(-(((sx - sunX) / (520 * scale)) ** 2 + ((sy - sunY) / (430 * scale)) ** 2));
    const c = step(0.44, 0.78, fbm(sx / (520 * scale) + 4, sy / (150 * scale), 5)) * (0.75 - 0.35 * t);
    const b = [mix(158, 244, t ** 1.25), mix(196, 233, t ** 1.25), mix(218, 205, t ** 1.25)];
    return [mix(mix(b[0], 255, c * 0.8), 255, g * 0.85), mix(mix(b[1], 250, c * 0.8), 243, g * 0.85), mix(mix(b[2], 242, c * 0.8), 212, g * 0.7)];
  };
  if (!job) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = skyAt(x, Math.min(y, HOR * 1.08)); const i = (y * w + x) * 3; px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; }
  const fogOf = z => 1 - Math.exp(-((z / 235) ** 1.35));
  /* Hazy blue hills on the horizon. */
  if (!job) for (const [y0, amp, seed, col] of [[730, 70, 12, [204, 212, 202]], [765, 60, 31, [184, 200, 182]]]) for (let x = 0; x < w; x++) {
    const y1 = Math.round((y0 - amp * (fbm(x / (330 * scale) + seed, seed, 5) - 0.42) * 1.6) * scale);
    for (let y = y1; y < HOR * 1.15; y++) { const i = (y * w + x) * 3, m = 0.8 * (1 - step(y1, y1 + 210 * scale, y) * 0.8); for (let k = 0; k < 3; k++) px[i + k] = mix(px[i + k], col[k], m); }
  }
  if (!job) {
    depth.fill(1e9);
    await Promise.all(Array.from({ length: PARTS }, (_, part) => new Promise((ok, no) => new Worker(__filename, { workerData: { W, H, scale, part, pxMem, zMem } }).on('error', no).on('exit', c => (c ? no(new Error(`worker ${c}`)) : ok())))));
  } else for (let sx = job.part; sx < w; sx += PARTS) {
    let yMin = h; const kx = (sx - w / 2) / F;
    for (let z = 7; z < 640; z += z * 0.0011 + 0.002) {
      const x = kx * z, hh = surf(x, z), sy = Math.max(0, Math.round(HOR + ((CAM - hh) * F) / z));
      if (sy >= yMin) continue;
      const { t, id, path } = out, e = 0.03 + z * 0.0009;
      const dx = (surf(x + e, z) - hh) / e, dz = (surf(x, z + e) - hh) / e, n = 1 / Math.sqrt(dx * dx + dz * dz + 1);
      const E = 2.4, gx = (ground(x + E, z) - ground(x - E, z)) / (2 * E), gz = (ground(x, z + E) - ground(x, z - E)) / (2 * E), gn = 1 / Math.sqrt(gx * gx + gz * gz + 1);
      const fine = Math.max(0, (-dx * L[0] + L[1] - dz * L[2] * -0.35) * n), big = Math.max(0, (-gx * L[0] * 1.5 + L[1] + gz * 0.5) * gn);
      const light = 0.3 + 0.62 * fine + 0.55 * big * step(0.25, 0.95, t);
      const sp = noise(x * 13 + hh * 9, z * 13 + hh * 17), young = step(0.55, 1, t) * (0.42 + 0.58 * sp) * (0.7 + 0.5 * id);
      const patch = noise(x / 13 + 5, z / 13);
      let r = mix(mix(17, 62, t), 158, young * 0.74), g = mix(mix(34, 104, t), 188, young * 0.74), b = mix(mix(16, 34, t), 66, young * 0.7);
      r = mix(r, 92, path * 0.62) + (patch - 0.5) * 20; g = mix(g, 84, path * 0.62) + (patch - 0.5) * 10; b = mix(b, 50, path * 0.62);
      const f = fogOf(z), warm = Math.exp(-(((sx - sunX) / (560 * scale)) ** 2)), low = step(2, -7, hh - 2) * 0.16 * step(40, 120, z);
      const q = Math.min(0.97, f + low), l = light * 1.12;
      const c = [mix(Math.min(255, r * l * 1.05), mix(222, 250, warm), q), mix(Math.min(255, g * l), mix(228, 238, warm), q), mix(Math.min(255, b * l * 0.95), mix(206, 204, warm), q)];
      for (let y = Math.max(0, sy); y < yMin; y++) { const i = (y * w + sx) * 3; px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; depth[y * w + sx] = z; }
      yMin = sy; if (yMin <= 0) break;
    }
  }

  if (job) return null;

  /* Paints one small shape straight into the picture: `half(v)` is its half width at v, from 0 to 1 along its length. */
  const dab = (X, Y, len, wide, deg, half, colour, alpha = 1) => {
    const a = (deg * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a), R = len + wide + 1;
    for (let y = Math.max(0, Math.floor(Y - R)); y <= Math.min(h - 1, Y + R); y++) for (let x = Math.max(0, Math.floor(X - R)); x <= Math.min(w - 1, X + R); x++) {
      const dx = x - X, dy = y - Y, u = dx * ca + dy * sa, v = (dx * sa - dy * ca) / len; if (v < 0 || v > 1 || Math.abs(u) > wide * half(v)) continue;
      const c = colour(u), i = (y * w + x) * 3; for (let k = 0; k < 3; k++) px[i + k] = mix(px[i + k], c[k], alpha);
    }
  };
  const round = v => Math.sqrt(Math.max(0, 1 - (2 * v - 1) ** 2)), pointed = v => Math.sin(Math.PI * v ** 0.85);
  /* A tapering limb along a curve. */
  const limb = (x0, y0, x1, y1, x2, y2, r0, r1, c) => { const n = Math.ceil((Math.abs(x2 - x0) + Math.abs(y2 - y0)) / Math.max(0.6, r1)); for (let i = 0; i <= n; i++) { const t = i / n, q = 1 - t, k = Math.max(0.6, mix(r0, r1, t)); const X = q * q * x0 + 2 * q * t * x1 + t * t * x2, Y = q * q * y0 + 2 * q * t * y1 + t * t * y2; dab(X, Y + k, 2 * k, k, 0, round, c); } };

  /* Shade trees: slim trunk, open feathery crown, lit from the sun's side. */
  const r = rng(12); const list = [];
  for (const [x, z, k] of [[-9.5, 47, 1], [15, 78, 1.05], [-25, 104, 1.1], [31, 122, 1], [3, 168, 1], [-44, 178, 1.1], [52, 196, 1.1], [22, 216, 1], [-17, 236, 1], [70, 262, 1.1], [-66, 270, 1], [40, 300, 1], [-36, 320, 1]]) {
    const s = F / z, X = w / 2 + x * s, Y = HOR + (CAM - ground(x, z) - 0.5) * s; list.push({ X, Y, s: s * k, f: Math.min(0.9, fogOf(z)) });
  }
  const tint = (c, f) => c.map((v, i) => mix(v, [240, 236, 210][i], f));
  const tree = ({ X, Y, s, f }) => {
    const T = 11.5 * s, lean = (r() - 0.5) * 1.2 * s, bark = tint([92, 78, 62], f), barkL = tint([160, 140, 112], f), dark = [16, 36, 15];
    dab(X - 1.6 * s, Y + 0.45 * s, 0.7 * s, 2.6 * s, 0, round, () => dark, 0.3 * (1 - f));
    limb(X, Y, X + lean * 0.2, Y - T * 0.5, X + lean, Y - T, 0.18 * s, 0.05 * s, u => (u > 0.05 * s ? barkL : bark));
    /* Branches that fork twice, each twig carrying its own loose handful of tiny leaves. */
    const clumps = [], fork = (bx, by, dir, len, wd, left) => {
      const ex = bx + Math.cos(dir) * len, ey = by + Math.sin(dir) * len; limb(bx, by, mix(bx, ex, 0.5), mix(by, ey, 0.5) + len * 0.1, ex, ey, wd, wd * 0.55, () => bark);
      if (!left) { clumps.push([ex, ey, 0.5 + r() * 0.42]); return; }
      clumps.push([mix(bx, ex, 0.75), mix(by, ey, 0.75) - 0.15 * s, 0.4 + r() * 0.3]); for (let i = 0; i < 3; i++) fork(mix(bx, ex, 0.55 + i * 0.22), mix(by, ey, 0.55 + i * 0.22), dir + (i - 1) * 0.55 + (r() - 0.5) * 0.4, len * (0.48 + r() * 0.2), wd * 0.6, left - 1);
    };
    for (let i = 0; i < 9; i++) { const t = 0.5 + (i / 9) * 0.48, side = i % 2 ? 0 : Math.PI, up = 0.3 + r() * 0.35 + (t - 0.5) * 1.1; fork(X + lean * t, Y - T * t, side ? Math.PI + up : -up, (2.7 - 1.7 * ((t - 0.5) / 0.5)) * (0.75 + r() * 0.45) * s, 0.055 * s, 2); }
    fork(X + lean, Y - T, -Math.PI / 2, 0.8 * s, 0.05 * s, 2);
    clumps.sort((a, b) => b[1] - a[1]);
    const n = Math.round(Math.min(64, 9 + s * 1.1));
    for (const [cx, cy, k] of clumps) for (let i = 0; i < n; i++) { const a = r() * 6.283, d = r() ** 0.7, lx = Math.cos(a) * d * k * 1.15, ly = Math.sin(a) * d * k * 0.62; const lit = Math.max(0, Math.min(1, 0.4 + lx * 0.3 - (ly / k) * 0.42 + (r() - 0.5) * 0.55)); const c = tint([mix(34, 172, lit), mix(60, 188, lit), mix(26, 84, lit)], f), len = Math.max(1.5, (0.1 + r() * 0.1) * s); dab(cx + lx * s, cy + ly * s, len, Math.max(0.65, len * 0.24), 90 + (r() - 0.5) * 120, round, () => c, 0.75 + r() * 0.25); }
  };
  /* Single leaves on the near bushes: pointed, shiny, brightest where the new shoots are. */
  const lr = rng(77), spots = [];
  for (let i = 0; i < 52000; i++) { const z = 8 + 44 * lr() ** 1.25, x = (lr() - 0.5) * 1.06 * (w / F) * z; spots.push([x, z]); }
  spots.sort((a, b) => b[1] - a[1]);
  for (const [x, z] of spots) {
    const hh = surf(x, z), t = out.t; if (t < 0.3) continue;
    const s = F / z, X = w / 2 + x * s, Y = HOR + (CAM - hh) * s, ix = Math.round(X), iy = Math.round(Y); if (ix < 0 || ix >= w || iy < 0 || iy >= h || depth[iy * w + ix] < z - 0.35) continue;
    const young = step(0.7, 1, t) * lr(), side = lr(), len = (0.075 + 0.055 * lr()) * s, wd = len * 0.3, a = Math.round((lr() - 0.5) * 150), f = fogOf(z), lit = 0.55 + 0.45 * t + (side - 0.5) * 0.3;
    const c = [mix(48, 172, young) * lit, mix(94, 204, young) * lit, mix(30, 84, young) * lit].map((v, k) => mix(Math.min(255, v), [240, 236, 210][k], f));
    const d = c.map(v => v * 0.8);
    dab(X, Y, len, wd * 0.8, a, pointed, u => (u > 0 && z < 24 ? d : c));
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 3, dx = x - sunX, dy = y - sunY, z = Math.min(400, depth[y * w + x]), ang = Math.atan2(dx, dy), ray = dy > 0 ? step(0.42, 0.75, noise(ang * 9 + 40, 3)) * Math.exp(-Math.hypot(dx, dy) / (900 * scale)) * 0.2 * Math.min(1, z / 60) : 0;
    const valley = depth[y * w + x] < 1e8 ? step(40, 130, z) * 0.34 * noise(x / (190 * scale) + 3, y / (26 * scale)) : 0, a = Math.min(0.6, ray + valley); px[i] = mix(px[i], 255, a); px[i + 1] = mix(px[i + 1], 243, a); px[i + 2] = mix(px[i + 2], 208, a);
  }
  const svg = b => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${b}</svg>`);
  list.reverse().forEach(tree);
  const glow = svg(`<defs><radialGradient id="g"><stop offset="0" stop-color="#FFF6D6" stop-opacity=".95"/><stop offset=".1" stop-color="#FFEFC0" stop-opacity=".6"/><stop offset=".45" stop-color="#FFE6AC" stop-opacity=".2"/><stop offset="1" stop-color="#FFE6AC" stop-opacity="0"/></radialGradient></defs><circle cx="${sunX}" cy="${sunY}" r="${720 * scale}" fill="url(#g)"/>`);
  const full = await sharp(px, { raw: { width: w, height: h, channels: 3 } }).composite([{ input: glow, blend: 'screen' }]).png().toBuffer();
  return sharp(full).resize(W, H, { kernel: 'lanczos3' }).png().toBuffer();
};

if (isMainThread) module.exports = opts => draw(opts);
else draw(workerData, workerData);

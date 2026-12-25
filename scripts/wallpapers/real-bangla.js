/* Realistic scenes of the Bangla year, painted with paint.js: flowers, water, rain, paper and clay. */
const { Paint, W, H, rng, noise, fbm, mix, clamp, step, hex, mixc, ramp, pointed, petalShape } = require('./paint');
const wide = v => Math.sin(Math.PI * Math.min(1, v * 0.86 + 0.05)) ** 0.55;

/** Out-of-focus garden light: soft blobs and round highlights. */
const bokeh = (p, r, n, colours, { y0 = 0, y1 = H, min = 24, max = 90, a = 0.2 } = {}) => { for (let i = 0; i < n; i++) { const x = r() * W, y = y0 + r() * (y1 - y0), R = min + r() ** 2 * (max - min), c = hex(colours[Math.floor(r() * colours.length)]), k = a * (0.4 + r() * 0.6); p.disc(x, y, R, (u, v) => { const d = Math.hypot(u, v), e = 0.12 * step(0.75, 0.97, d); return [c[0] + e * 90, c[1] + e * 90, c[2] + e * 90]; }, k, 5); } };

/** A glossy leaf with a midrib and side veins. */
const leaf = (p, x, y, len, wd, deg, dark, light, bend = 0.12, alpha = 1) => { const D = hex(dark), L = hex(light); p.dab(x, y, len, wd, deg, v => Math.sin(Math.PI * v ** 0.8) ** 0.85, (u, v) => { const vein = Math.abs((((v * 9 - Math.abs(u) * 2.1) % 1) + 1) % 1 - 0.5), rib = Math.abs(u) < 0.045 ? 0.35 : 0, l = (u < 0 ? 0.62 : 0.3) + 0.2 * Math.cos(u * 3) * (1 - v) + rib - step(0.1, 0, vein) * 0.12 + (noise(u * 9 + x, v * 22) - 0.5) * 0.1 + 0.25 * Math.exp(-(((u + 0.45) / 0.16) ** 2)) * Math.sin(v * 3.1); return mixc(D, L, clamp(l)); }, alpha, bend); };

/** Marigold: ring over ring of ruffled petals, dark in the folds. */
const marigold = (p, x, y, R, r, tone = 0, squash = 1) => {
  const [deep, mid, tip] = [['#A63A00', '#F07A08', '#FFB02E'], ['#B06A00', '#F9B010', '#FFE05A']][tone].map(hex);
  p.shadow(x + R * 0.12, y + R * 0.22, R * 1.35, R * 1.3 * squash, 0.5, [70, 28, 6]);
  for (let ring = 0; ring < 8; ring++) { const k = 1 - ring / 8, n = Math.round(9 + 15 * k), off = r() * 360; for (let i = 0; i < n; i++) { const deg = off + (i / n) * 360 + (r() - 0.5) * 14, a = (deg * Math.PI) / 180, base = R * (k * 0.62), len = R * (0.3 + 0.1 * r()) * (0.75 + k * 0.4), lit = clamp(0.62 - Math.cos(a - 0.6) * -0.24 + (r() - 0.5) * 0.24 - k * 0.08), ph = r() * 6; p.dab(x + Math.sin(a) * base, y - Math.cos(a) * base * squash, len, R * 0.15, deg, v => wide(v) * (1 + 0.1 * Math.sin(v * 16 + ph)), (u, v) => { const c = v < 0.5 ? mixc(deep, mid, step(0, 0.5, v)) : mixc(mid, tip, step(0.5, 1, v)); const f = 0.72 + lit * 0.42 - Math.abs(u) * 0.12 + (Math.abs(u) < 0.14 ? 0.06 : 0); return [c[0] * f, c[1] * f, c[2] * f]; }); } }
};

/* ── Falgun: marigold garlands in warm spring light ── */
const falgun = async () => {
  const p = new Paint(), r = rng(7), sky = ramp([[0, '#F6B93B'], [0.3, '#FBD67A'], [0.6, '#FCE7AE'], [0.82, '#EBCF7E'], [1, '#B9A344']]);
  p.all((x, y) => { const n = fbm(x / 520 + 1, y / 520, 3) - 0.5, c = sky(y / H + n * 0.3); return [c[0] + n * 26, c[1] + n * 30, c[2] + n * 10]; });
  p.glow(640, 760, 900, '#FFF1C4', 0.55, 1.8); bokeh(p, r, 46, ['#FFF3C2', '#FFE08A', '#FFFFFF', '#FFC95C'], { max: 110, a: 0.2 }); bokeh(p, r, 24, ['#7E9A35', '#D8862B', '#F4B63F'], { y0: 1800, max: 130, a: 0.26 });
  for (let i = 0; i < 5; i++) p.area(0, 0, W, 1700, (x, y) => { const d = (x - 1180 + y * 0.52 + i * 250) / (56 + i * 12); return [255, 246, 206, 0.1 * Math.exp(-d * d) * (1 - y / 1700)]; });
  /* The garlands: far threads first, then the near ones. */
  const swag = (x0, y0, x1, y1, sag, R, tone) => { const n = Math.round(Math.hypot(x1 - x0, sag * 1.6) / (R * 1.02)), pts = []; for (let i = 0; i <= n; i++) { const t = i / n; pts.push([mix(x0, x1, t), mix(y0, y1, t) + 4 * sag * t * (1 - t), (i + tone) % 5 === 0 ? 1 : 0]); } pts.forEach(q => marigold(p, q[0] + (r() - 0.5) * 5, q[1] + (r() - 0.5) * 5, R * (0.94 + r() * 0.14), r, tone ? 1 - q[2] : q[2], 0.95)); };
  const hang = (x, y0, y1, R, tone) => { for (let y = y0; y < y1; y += R * 1.08) marigold(p, x + Math.sin(y / 160 + x) * 5, y, R * (0.94 + r() * 0.14), r, (Math.round((y - y0) / (R * 1.08)) % 4 === 3 ? 1 - tone : tone), 0.9); for (const d of [-26, 0, 26]) leaf(p, x, y1 + R * 0.2, 104, 21, 180 + d, '#1E4A14', '#7FAE3C'); };
  swag(-40, -30, 1120, -30, 150, 34, 1);
  hang(196, 40, 520, 33, 1); hang(884, 40, 560, 33, 1);
  swag(-40, -10, 540, 40, 210, 47, 0); swag(540, 40, 1120, -10, 210, 47, 0); hang(52, 60, 900, 45, 0); hang(1030, 60, 1000, 45, 0); hang(540, 60, 330, 45, 1);
  for (let i = 0; i < 18; i++) { const x = 160 + r() * 760, y = 620 + r() * 1250, c = hex(r() < 0.5 ? '#F28A12' : '#FFC52E'), f = 0.8 + r() * 0.3; p.dab(x, y, 24 + r() * 16, 8 + r() * 5, r() * 360, wide, (u, v) => mixc(c, [255, 236, 160], v * 0.5 + u * 0.15).map(k => k * f), 0.88, (r() - 0.5) * 0.5); }
  const heapUp = [[60, 2260, 100, 0], [205, 2330, 92, 1], [1015, 2250, 104, 1], [880, 2335, 90, 0], [340, 2368, 76, 0], [750, 2372, 72, 1], [130, 2150, 70, 1], [950, 2140, 72, 0], [28, 2080, 58, 0], [1052, 2072, 60, 1]];
  for (const [x, y, k] of heapUp) for (let i = 0; i < 3; i++) leaf(p, x, y, k * 1.9, k * 0.36, (x < 540 ? 24 : -24) + (i - 1) * 46 + r() * 14, '#1C4514', '#86B442');
  heapUp.sort((a, b) => a[1] - b[1]).forEach(([x, y, k, t]) => marigold(p, x, y, k, r, t));
  return p.done({ vignette: 0.12 });
};

/** A water lily seen a little from above; R is its half width. */
const lily = (p, x, y, R, r, [base, mid, tip] = ['#F58DB2', '#FFDDE9', '#FFFFFF']) => {
  const B = hex(base), M = hex(mid), T = hex(tip); p.shadow(x, y + R * 0.22, R * 1.25, R * 0.42, 0.55, [8, 36, 38]);
  const petal = (a, reach, lift, wd) => { const tx = Math.cos(a) * reach, ty = Math.sin(a) * reach * 0.42 - lift, len = Math.hypot(tx, ty), deg = (Math.atan2(tx, -ty) * 180) / Math.PI, back = Math.sin(a) < 0, sun = clamp(0.93 + Math.cos(a + 2.2) * 0.1, 0, 1.03); p.dab(x + Math.cos(a) * R * 0.08, y + Math.sin(a) * R * 0.05, len, wd, deg, petalShape, (u, v) => { let c = v < 0.45 ? mixc(B, M, step(0, 0.45, v)) : mixc(M, T, step(0.45, 1, v)); const vein = 0.035 * Math.sin(u * 26) * (1 - v), f = sun * (back ? 0.94 : 1.02) + vein - 0.17 * Math.abs(u) ** 3 - (Math.abs(u) < 0.06 ? 0.04 : 0) + 0.06 * v; return [c[0] * Math.min(1, f + 0.06), c[1] * f, c[2] * Math.min(1, f + 0.02)]; }, 1, Math.cos(a) * 0.07); };
  const rings = [[14, 1, 0.12, 0.17], [13, 0.86, 0.34, 0.17], [11, 0.64, 0.54, 0.16], [9, 0.4, 0.62, 0.14]];
  rings.forEach(([n, reach, lift, wd], k) => { const o = k * 0.23 + r() * 0.1, list = Array.from({ length: n }, (_, i) => o + (i / n) * 6.283).sort((a, b) => Math.sin(a) - Math.sin(b)); for (const a of list) petal(a, R * reach * (0.94 + r() * 0.12), R * lift * (0.92 + r() * 0.16), R * wd); });
  for (let i = 0; i < 40; i++) { const a = r() * 6.283, l = R * (0.16 + r() * 0.12), c = mixc([222, 140, 20], [255, 224, 96], r()); p.limb(x + Math.cos(a) * R * 0.05, y - R * 0.2, x + Math.cos(a) * R * 0.14, y - R * 0.24 - l * 0.7, x + Math.cos(a) * R * 0.12, y - R * 0.24 - l, 2.2, 1.6, c); }
};
/** A floating leaf: round, cut to the middle, veined, with a rim that catches light. */
const pad = (p, x, y, R, cut, r, { flat = 0.42, dark = '#1D5A3C', light = '#7DB65E', old = 0 } = {}) => {
  const D = hex(dark), L = hex(light), sd = r() * 50; p.shadow(x + R * 0.06, y + R * 0.12, R * 1.12, R * flat * 1.2, 0.6, [4, 34, 36]);
  p.area(x - R * 1.1, y - R * flat * 1.1, x + R * 1.1, y + R * flat * 1.1, (X, Y) => {
    const u = (X - x) / R, v = (Y - y) / (R * flat), d = Math.hypot(u, v), a = Math.atan2(v, u); let g = Math.abs(((a - cut + 9.42478) % 6.28318) - 3.14159); if (g < 0.16 * d + 0.02) return null; const edge = 1 - 0.035 * noise(a * 5 + sd, 2) - 0.02 * Math.sin(a * 9 + sd); if (d > edge) return null;
    const vein = Math.abs((((a * 17) / 6.28318) % 1 + 1) % 1 - 0.5) * d, l = 0.42 + (fbm(u * 3 + sd, v * 3, 4) - 0.5) * 0.6 - v * 0.14 - u * 0.1 + step(0.035, 0.008, vein) * 0.17 * (1 - d * 0.4) + step(edge - 0.05, edge - 0.01, d) * (v < 0 ? 0.32 : -0.24) + Math.exp(-(((u + 0.3) / 0.34) ** 2 + ((v + 0.35) / 0.3) ** 2)) * 0.26;
    const spot = old * step(0.6, 0.78, fbm(u * 5 + sd, v * 5 + 3, 4)); return [...mixc(mixc(D, L, clamp(l)), [150, 104, 44], spot), clamp((edge - d) * R * 0.8)];
  });
  for (let i = 0; i < 4; i++) { const a = r() * 6.28, d = r() * 0.7, dx = x + Math.cos(a) * d * R, dy = y + Math.sin(a) * d * R * flat, k = 2.5 + r() * 4.5; p.disc(dx, dy, k, (u, v) => mixc(D, [226, 246, 230], clamp(0.35 + v * 0.45)), 0.75, 1.4); p.disc(dx - k * 0.3, dy - k * 0.35, k * 0.28, [255, 255, 255], 0.95); }
};

/* ── Shapla: water lilies on a quiet beel in the morning ── */
const shapla = async () => {
  const p = new Paint(), hor = 720, r = rng(8), sky = ramp([[0, '#7FBFD8'], [0.5, '#B9DEDF'], [0.85, '#F1EBD3'], [1, '#F8E8C6']]);
  p.area(0, 0, W, hor + 2, (x, y) => sky(y / hor)); p.glow(700, 560, 700, '#FFF0C4', 0.55, 2); p.clouds({ hor, seed: 5, cover: 0.5, soft: 0.26, lit: '#FFFDF4', shade: '#A9CBD0', sun: [700, 500], size: 1.4, alpha: 0.7 });
  p.land(x => 664 - 40 * fbm(x / 160 + 3, 2, 5), () => [146, 184, 168, 0.85], 4); for (let i = 0; i < 15; i++) { const x = i * 80 - 20 + r() * 30, far = 1 - Math.abs(x - 600) / 620; p.crown(x, 690 - r() * 14 + far * 12, 70, 52 - far * 26, r, { n: 700, size: 8, dark: '#40705A', light: '#A9C78E', sun: [0.4, -0.8] }); } p.palm(150, 716, 210, 18, r, '#3A6652', '#8FB07E'); p.palm(236, 716, 160, -10, r, '#4A7560', '#9ABA88');
  p.mist(700, 74, '#FFF6DF', 0.7);
  p.water(hor, { tint: '#6FB2A6', deep: '#1E6A66', amount: 0.14, ripple: 0.42, squash: 0.6, glitter: { x: 700, w: 60, c: '#FFF7DA', power: 0.4 } });
  /* Leaves get larger towards us; the middle is left mostly open for the chat. */
  const list = []; for (let i = 0; i < 90; i++) { const q = r(), y = 770 + q ** 1.5 * 760, side = r() < 0.5 ? -1 : 1, x = 540 + side * (170 + r() * 420) + (y < 900 ? (r() - 0.5) * 500 : 0); list.push([x, y, 14 + (y - 740) * 0.105 * (0.7 + r() * 0.6)]); }
  for (const [x, y, k] of [[110, 1650, 150], [985, 1590, 140], [330, 1800, 135], [40, 1880, 170], [820, 1770, 150], [1060, 1800, 130], [230, 2050, 215], [890, 2020, 220], [560, 1960, 120], [560, 2210, 200], [40, 2290, 220], [1050, 2290, 230]]) list.push([x, y, k]);
  const kept = []; for (const q of list.sort((a, b) => a[1] - b[1])) if (q[2] > 110 || kept.every(k => Math.hypot(q[0] - k[0], (q[1] - k[1]) * 2.4) > (q[2] + k[2]) * 0.93)) kept.push(q);
  const flowers = [[236, 1000, 46], [905, 960, 40], [760, 838, 24], [120, 1250, 74], [975, 1330, 84], [215, 1975, 178], [880, 1890, 166], [600, 2175, 150]];
  const things = [...kept.map(q => ({ y: q[1], d: () => pad(p, q[0], q[1], q[2], r() * 6.28, r, { flat: 0.34 + 0.12 * step(800, 2200, q[1]), old: r() < 0.3 ? 1 : 0, dark: q[1] < 1100 ? '#3B7A5C' : '#1D5A3C', light: q[1] < 1100 ? '#A3C88A' : '#7DB65E' }) })), ...flowers.map(q => ({ y: q[1] + 40, d: () => lily(p, ...q, r) }))];
  things.sort((a, b) => a.y - b.y).forEach(t => t.d());
  for (const [x, y, h] of [[430, 2120, 170], [1010, 1700, 130]]) { p.limb(x + 8, y, x - 10, y - h * 0.5, x, y - h, 6, 5, (u) => mixc([70, 96, 50], [150, 160, 96], 0.5 - u * 0.5)); for (const [d, c] of [[-13, '#F39ABB'], [13, '#E77FA6'], [0, '#FFD9E6']]) p.dab(x, y - h + 12, 84, 17, d, petalShape, (u, v) => mixc(hex(c), [255, 246, 250], v * 0.7 - u * 0.2)); for (const d of [-20, 20]) p.dab(x, y - h + 14, 58, 11, d, pointed, u => mixc([74, 104, 52], [150, 172, 92], 0.5 - u * 0.5)); }
  p.mist(960, 190, '#FFFBEA', 0.16, 6);
  return p.done({ vignette: 0.1 });
};

/** One stem of kash with its silky head. */
const kashStem = (p, x, y, h, lean, r, light, shade) => {
  const L = hex(light), S = hex(shade), tx = x + lean * 1.25, ty = y - h * 0.94, mx = x + lean * 0.12, my = y - h * 0.74; p.limb(x, y, mx, my, tx, ty, h * 0.0052, h * 0.0022, u => mixc([86, 118, 48], [190, 196, 110], 0.5 - u * 0.5));
  const n = Math.round(clamp(h * 1.05, 70, 760)); for (let i = 0; i < n; i++) { const k = i / n, t = 0.56 + 0.44 * k, q = 1 - t, X = q * q * x + 2 * q * t * mx + t * t * tx, Y = q * q * y + 2 * q * t * my + t * t * ty, sd = r() < 0.5 ? -1 : 1, dir = Math.atan2(2 * q * (mx - x) + 2 * t * (tx - mx), 2 * q * (y - my) + 2 * t * (my - ty)), l = Math.min(h * 0.12, 62 + h * 0.015) * Math.sin(Math.PI * (0.12 + 0.84 * k ** 0.8)) * (0.45 + r() * 0.8), a = dir + sd * (0.12 + r() ** 1.6 * 0.75) + (lean / h) * (0.7 + k * 1.6), c = mixc(S, L, clamp(0.4 + r() * 0.6 - (sd < 0 ? 0.22 : 0))); const ex = X + Math.sin(a) * l, ey = Y - Math.cos(a) * l; p.limb(X, Y, X + Math.sin(a - sd * 0.2) * l * 0.5, Y - Math.cos(a - sd * 0.2) * l * 0.55, ex + lean * 0.05, ey + l * 0.3, 1.2 + h * 0.0007, 0.4, c, 0.46); }
};
/* ── Kash Phul: autumn on the river bank ── */
const kash = async () => {
  const p = new Paint(), hor = 1120, r = rng(13), sky = ramp([[0, '#1F78CF'], [0.45, '#5FAAE6'], [0.8, '#B0D9F3'], [1, '#E8F1EC']]);
  p.area(0, 0, W, hor + 2, (x, y) => sky(y / hor)); p.glow(900, 260, 900, '#FFFFFF', 0.28, 2);
  p.heap(300, 560, 330, 190, 6); p.heap(870, 760, 300, 150, 14); p.heap(820, 300, 210, 90, 22); p.heap(130, 880, 230, 74, 31); p.heap(560, 960, 260, 60, 41); p.heap(90, 190, 180, 62, 51); p.mist(1080, 80, '#F2F6EE', 0.55);
  p.land(x => 1092 - 34 * fbm(x / 180 + 2, 1, 5), () => [128, 168, 158, 0.85], 3); for (let i = 0; i < 9; i++) p.crown(620 + i * 62, 1098 - r() * 14, 48, 32, r, { n: 420, size: 7, dark: '#3F6E4C', light: '#94B878', sun: [0.7, -0.7] });
  p.water(hor, { tint: '#6FB1DA', deep: '#2C78B4', amount: 0.16, ripple: 0.6, squash: 0.7, bottom: 1560, glitter: { x: 880, w: 110, c: '#FFFFFF', power: 0.5 } });
  p.land(x => 1420 - 60 * Math.sin(x / 330 + 0.5) - 40 * fbm(x / 120, 5, 3), (x, y, d) => mixc(mixc([132, 164, 84], [170, 190, 104], fbm(x / 18, y / 9, 4)), [58, 92, 38], step(0, 760, d)), 5);
  for (const [n, y0, y1, h0, h1, lt, sh, gd, gl, gh] of [[150, 1420, 1500, 90, 150, '#F6F6F0', '#C9D2CC', '#7F9C4E', '#C2CC84', 60], [120, 1530, 1680, 200, 310, '#FBFAF4', '#C4C8BC', '#668A3C', '#B8C872', 130], [72, 1790, 2010, 330, 500, '#FFFDF7', '#BFBBA8', '#4A742C', '#A8BE5E', 230], [30, 2200, 2460, 560, 860, '#FFFEFA', '#B8B19A', '#2F5A20', '#93B04C', 420]]) { p.grass(r, n * 12, y0, y1 + 40, gh, gd, gl, { lean: 0.35 }); const s = Array.from({ length: n }, () => { let x = r() * W; if (h0 > 600 && Math.abs(x - 540) < 190) x = x < 540 ? x - 200 : x + 200; return [x, y0 + r() * (y1 - y0), h0 + r() * (h1 - h0)]; }).sort((a, b) => a[1] - b[1]); for (const [x, y, h] of s) kashStem(p, x, y, h, h * (0.1 + r() * 0.16), r, lt, sh); }
  p.grass(r, 420, 2330, 2480, 360, '#224816', '#86A644', { lean: 0.35 });
  for (let i = 0; i < 26; i++) p.glow(r() * W, 1000 + r() * 900, 5 + r() * 5, '#FFFFFF', 0.8, 1.5);
  return p.done({ vignette: 0.08 });
};

/** Kadam: a ball of golden florets with white tips standing out all round. */
const kadam = (p, x, y, R, r) => {
  p.shadow(x + R * 0.1, y + R * 0.25, R * 1.5, R * 1.45, 0.45, [4, 18, 22]); p.disc(x, y, R * 0.74, (u, v) => mixc([112, 52, 6], [214, 120, 18], clamp(0.6 - (u + v) * 0.4)), 1, 2);
  const N = Math.round(300 + R * 5), s = []; for (let i = 0; i < N; i++) { const z = 1 - (2 * (i + 0.5)) / N, a = i * 2.39996, q = Math.sqrt(1 - z * z); if (z > -0.24) s.push([Math.cos(a) * q, Math.sin(a) * q, z]); } s.sort((a, b) => a[2] - b[2]);
  for (const [a, b, z] of s) { const k = 0.72 * R, l = R * (0.3 + r() * 0.05), lit = clamp(0.55 - a * 0.22 - b * 0.4 + z * 0.12), x0 = x + a * k, y0 = y + b * k, x1 = x + a * (k + l), y1 = y + b * (k + l); p.limb(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2, x1, y1, R * 0.026, R * 0.019, mixc([176, 88, 8], [255, 190, 52], lit)); p.limb(x1, y1, x1, y1, x1 + a * R * 0.07, y1 + b * R * 0.07, R * 0.011, R * 0.009, mixc([196, 190, 170], [255, 254, 244], lit)); p.disc(x1 + a * R * 0.08, y1 + b * R * 0.08, R * 0.021, mixc([206, 204, 186], [255, 255, 250], lit), 1, 1); }
};
const drop = (p, x, y, k) => { p.disc(x, y, k, (u, v) => mixc([20, 60, 48], [190, 226, 216], clamp(0.3 + v * 0.5 + u * 0.1)), 0.8, 1.3); p.disc(x - k * 0.32, y - k * 0.36, k * 0.26, [255, 255, 255], 0.95); };

/* ── Monsoon: rain on the river, kadam in front ── */
const monsoon = async () => {
  const p = new Paint(), hor = 1230, r = rng(10), sky = ramp([[0, '#22333F'], [0.45, '#3E5865'], [0.8, '#7E9BA0'], [1, '#AFC2BD']]);
  p.area(0, 0, W, hor + 2, (x, y) => sky(y / hor)); p.clouds({ hor, seed: 14, cover: 0.34, soft: 0.34, lit: '#9DB3B7', shade: '#1F303C', sun: [760, 980], size: 1.7, alpha: 0.92 }); p.clouds({ hor, seed: 23, cover: 0.5, soft: 0.2, lit: '#C2D0CD', shade: '#33484F', sun: [760, 1000], size: 0.9, alpha: 0.6 });
  p.glow(720, 1060, 520, '#E6EEDD', 0.35, 2);
  p.land(x => 1170 - 60 * fbm(x / 200 + 7, 1, 5), () => [98, 128, 126, 0.75], 6); for (let i = 0; i < 12; i++) { const x = i * 100 - 10 + r() * 40, side = Math.abs(x - 560) / 560; p.crown(x, 1204 - side * 34, 80, 26 + side * 60, r, { n: 760, size: 10, dark: '#1E3F38', light: '#5F8A70', sun: [0.2, -0.9], alpha: 0.9 }); } p.palm(170, 1230, 300, 40, r, '#1B3B35', '#4F7A66'); p.palm(958, 1230, 250, -30, r, '#1F413A', '#567F6B');
  p.mist(1190, 120, '#B9CBC6', 0.62, 9);
  p.water(hor, { tint: '#5B8286', deep: '#17343E', amount: 0.24, ripple: 0.85, squash: 0.62 });
  /* Rings where drops land. */
  for (let i = 0; i < 150; i++) { const q = r() ** 0.75, y = hor + 14 + q * 1080, x = r() * W, R = 8 + q * (24 + r() * 74); for (const [k, a] of [[1, 0.5], [0.58, 0.65], [0.25, 0.5]]) p.area(x - R * k - 4, y - R * k * 0.34 - 4, x + R * k + 4, y + R * k * 0.34 + 4, (X, Y) => { const d = Math.hypot((X - x) / (R * k), (Y - y) / (R * k * 0.3)), e = Math.exp(-(((d - 1) * R * k * 0.4) ** 2) / 3); return e > 0.03 ? (Y < y ? [18, 44, 52, e * a * 0.6] : [214, 232, 230, e * a]) : null; }); if (r() < 0.4) p.limb(x, y, x, y - 6 - q * 9, x, y - 12 - q * 18, 1.6, 0.8, [226, 240, 238], 0.7); }
  await p.svg(`<g transform="translate(690 1300) scale(.52)"><path d="M-178-46C-110-6-60 6 0 6S120-8 196-66C166 2 110 26 20 28-70 30-140 12-178-46Z" fill="#17282B"/><path d="M-178-46C-110-6-60 6 0 6S120-8 196-66L190-56C120 0 60 13 0 13S-118 2-172-38Z" fill="#6E8580"/><path d="M-66 6C-70-60-34-76 6-76S76-58 70 4C30 12-30 12-66 6Z" fill="#3A3F33"/></g>`); p.shadow(690, 1318, 110, 16, 0.5, [10, 26, 32]);
  /* Rain: far drizzle, then nearer, longer streaks. */
  for (const [n, l, k, a] of [[1500, 34, 0.7, 0.22], [520, 80, 1.1, 0.3], [90, 170, 1.8, 0.3]]) for (let i = 0; i < n; i++) { const x = r() * (W + 100), y = r() * H, L = l * (0.6 + r() * 0.8); p.limb(x, y, x - L * 0.06, y + L * 0.5, x - L * 0.12, y + L, k, k * 0.5, [212, 228, 230], a * (0.5 + r() * 0.5)); }
  /* The branch at the top right and one at the bottom left, wet and close. */
  const spray = (list, fl) => { for (const [x, y, l, w, d] of list) leaf(p, x, y, l, w, d, '#0C3524', '#5FA257', 0.1); for (const [x, y, R] of fl) kadam(p, x, y, R, r); };
  p.limb(1100, -20, 960, 90, 850, 200, 13, 7, u => mixc([44, 40, 28], [120, 110, 78], 0.5 - u * 0.5));
  spray([[1040, 30, 330, 88, 238], [960, 60, 340, 92, 262], [900, 120, 300, 82, 214], [1010, 60, 360, 96, 196], [1070, 150, 320, 84, 182], [860, 180, 280, 74, 236]], [[800, 330, 92], [1000, 440, 104]]);
  spray([[40, 2380, 380, 104, 22], [-10, 2300, 360, 96, 52], [120, 2400, 360, 96, 62], [10, 2390, 420, 104, -4], [230, 2420, 300, 84, 48]], [[150, 2150, 112], [370, 2262, 88]]);
  for (const [x0, y0, x1, y1, n] of [[700, 60, 1070, 330, 34], [20, 2060, 420, 2330, 30]]) for (let i = 0; i < n; i++) { const x = mix(x0, x1, r()), y = mix(y0, y1, r()), c = p.at(x, y); if (c[1] > c[0] * 1.25 && c[1] > c[2] * 1.15) drop(p, x, y, 3 + r() * 6); }
  return p.done({ vignette: 0.16 });
};

/* ── Chithi: a letter on old paper, with its envelope, stamp and pen ── */
const chithi = async () => {
  const p = new Paint(), r = rng(20);
  const paper = (x, y, base, k = 1) => { const f = fbm(x / 260, y / 260, 4) - 0.5, g = fbm(x / 7, y / 7, 3) - 0.5, fib = noise(x / 34 + fbm(x / 60, y / 60, 2) * 4, y / 1.6) - 0.5, s = f * 26 * k + g * 13 + fib * 5; return [base[0] + s, base[1] + s * 1.05, base[2] + s * 1.3]; };
  p.all((x, y) => { const e = Math.min(x, W - x, y * 0.6, (H - y) * 0.6), age = step(150, 0, e + (fbm(x / 90, y / 90, 4) - 0.5) * 130) * 0.5; let c = mixc(paper(x, y, hex('#F6EAD0')), [206, 168, 112], age * 0.6); const st = step(0.63, 0.7, fbm(x / 210 + 40, y / 210 + 8, 5)); c = mixc(c, [214, 182, 128], st * 0.2); return c; });
  /* Folds: a dark valley beside a lit edge. */
  for (const [v, at] of [[0, 790], [0, 1580], [1, 540]]) p.all((x, y) => { const d = (v ? x : y) - at - (noise((v ? y : x) / 140, at) - 0.5) * 5; if (Math.abs(d) > 60) return null; return d > 0 ? [255, 250, 234, 0.55 * Math.exp(-((d / 13) ** 2)) + 0.1 * Math.exp(-d / 26)] : [138, 104, 60, 0.34 * Math.exp(-((d / 5) ** 2)) + 0.12 * Math.exp(d / 24)]; });
  for (let y = 300; y < 2020; y += 62) p.limb(70, y, 540, y + (r() - 0.5) * 2, W - 70, y, 0.9, 0.9, [112, 138, 168], 0.26);
  p.limb(150, 60, 151, 1100, 150, 2050, 1, 1, [196, 84, 84], 0.3);
  const tint = (x, y, c) => { const g = (fbm(x / 8, y / 8, 3) - 0.5) * 16 + (fbm(x / 170, y / 170, 3) - 0.5) * 22; return [c[0] + g, c[1] + g, c[2] + g]; };
  /* Stamp with a shapla, and its postmark. */
  let teeth = ''; for (let i = 0; i <= 12; i++) teeth += `<circle cx="${i * 15}" cy="0" r="5"/><circle cx="${i * 15}" cy="220" r="5"/>`; for (let i = 0; i <= 14; i++) teeth += `<circle cx="0" cy="${(i * 220) / 14}" r="5"/><circle cx="180" cy="${(i * 220) / 14}" r="5"/>`;
  p.shadow(916, 176, 140, 160, 0.4, [80, 54, 24]);
  await p.svg(`<defs><mask id="m"><rect width="180" height="220" fill="#fff"/><g fill="#000">${teeth}</g></mask><linearGradient id="sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2D7F86"/><stop offset="1" stop-color="#8EC3AE"/></linearGradient></defs><g transform="translate(832 56) rotate(4)"><g mask="url(#m)"><rect width="180" height="220" fill="#FBF6E8"/><rect x="15" y="15" width="150" height="190" fill="url(#sk)"/><g transform="translate(90 138)">${[-72, 72, -50, 50, -26, 26, 0].map((d, i) => `<path d="M0 0C-17-24-13-56 0-74 13-56 17-24 0 0Z" transform="rotate(${d})" fill="${i % 2 ? '#F7B9CE' : '#FFF1F5'}" stroke="#D9799B" stroke-width="1.4"/>`).join('')}<path d="M-64 6C-30 22 30 22 64 6 40 34-40 34-64 6Z" fill="#1F5F4A"/></g><rect x="15" y="184" width="150" height="21" fill="#FBF6E8" opacity=".9"/><path d="M34 195H146" stroke="#2D5F62" stroke-width="5" stroke-dasharray="12 5 20 5 8 5"/></g></g>`, tint);
  await p.svg(`<g transform="translate(800 236) rotate(-14)" fill="none" stroke="#3B3A44" stroke-opacity=".5" stroke-width="5"><circle r="84"/><circle r="56" stroke-width="3"/><path d="M-50-8H50M-50 12H50" stroke-width="3"/>${[-34, -12, 10, 32].map(y => `<path d="M88 ${y}q26-14 52 0t52 0 52 0"/>`).join('')}</g>`, tint);
  /* Envelope with an airmail edge and a wax seal, tucked in at the bottom. */
  p.shadow(560, 2230, 640, 240, 0.6, [70, 46, 22]);
  let air = ''; for (let i = -1; i < 24; i++) air += `<path d="M${i * 52} 0h26l-14 24h-26Z" fill="${i % 2 ? '#C8323C' : '#2F5F9E'}"/>`;
  await p.svg(`<defs><linearGradient id="fl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F3E3C2"/><stop offset="1" stop-color="#D9BE8E"/></linearGradient></defs><g transform="translate(-30 2090) rotate(-3)"><path d="M0 0H1140V420H0Z" fill="#EBD6AE"/>${air}<path d="M0 26 540 262Q570 274 600 262L1140 26V420H0Z" fill="#E6CFA4"/><path d="M0 24H1140L604 252Q570 268 536 252Z" fill="url(#fl)"/><path d="M0 26 536 256Q570 272 604 256L1140 26" stroke="#8F6A38" stroke-opacity=".55" stroke-width="3.5" fill="none"/></g>`, tint);
  const wax = (x, y, R) => { p.shadow(x + 5, y + 12, R * 1.35, R * 1.3, 0.6, [60, 24, 10]); p.area(x - R * 1.2, y - R * 1.2, x + R * 1.2, y + R * 1.2, (X, Y) => { const u = (X - x) / R, v = (Y - y) / R, a = Math.atan2(v, u), e = 1 + 0.07 * Math.sin(a * 5 + 1) + 0.05 * Math.sin(a * 9), d = Math.hypot(u, v); if (d > e) return null; const inHeart = (q, w) => { const X1 = q * 1.9, Y1 = -w * 1.9 + 0.2, t = X1 * X1 + Y1 * Y1 - 1; return t * t * t - X1 * X1 * Y1 * Y1 * Y1 < 0 ? 1 : 0; }; const hgt = (q, w) => { const D = Math.hypot(q, w); return step(1, 0.86, D) - step(0.8, 0.72, D) * 0.6 + inHeart(q, w) * 0.5; }, s = 0.03, l = clamp(0.42 + (hgt(u, v) - hgt(u - s, v - s)) * 0.75 + Math.exp(-(((u + 0.4) / 0.2) ** 2 + ((v + 0.66) / 0.1) ** 2)) * 0.5 + (fbm(u * 4, v * 4, 3) - 0.5) * 0.18); return [...mixc([92, 8, 18], [232, 78, 82], l), clamp((e - d) * R * 0.8)]; }); };
  wax(546, 2336 - 4, 62);
  /* A fountain pen lying across, gold nib towards the page. */
  const pen = [[930, 2300], [650, 2020]], dx = pen[1][0] - pen[0][0], dy = pen[1][1] - pen[0][1], at = t => [pen[0][0] + dx * t, pen[0][1] + dy * t], metal = (a, b) => u => mixc(hex(a), hex(b), clamp(0.18 + 0.75 * Math.exp(-(((u + 0.35) / 0.22) ** 2)) + 0.25 * Math.exp(-(((u - 0.62) / 0.2) ** 2)))), seg = (a, b, r0, r1, c) => { const [x0, y0] = at(a), [x1, y1] = at(b); p.limb(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2, x1, y1, r0, r1, c); };
  for (let i = 0; i < 9; i++) { const [x, y] = at(i / 8); p.shadow(x + 10, y + 26, 62, 46, 0.2, [60, 38, 16]); }
  seg(-0.3, 0.66, 25, 25, metal('#3A1220', '#D98A94')); seg(0.2, 0.235, 27, 27, metal('#8A6420', '#FFF0B4')); seg(0.66, 0.84, 22, 17, metal('#1E1016', '#A08088')); seg(0.655, 0.675, 24, 24, metal('#8A6420', '#FFF0B4')); seg(0.84, 1, 15, 1, metal('#A8781E', '#FFF3BE')); seg(0.9, 0.995, 0.9, 0.7, [70, 44, 10]);
  /* Pressed flowers at the corner. */
  p.limb(30, 2130, 60, 1960, 150, 1850, 3, 2, [104, 112, 62]); p.limb(56, 2010, 40, 1930, 58, 1850, 2.4, 1.6, [104, 112, 62]);
  for (const [x, y, l, d] of [[52, 2050, 92, 60], [44, 2090, 84, -34], [76, 1960, 72, 100]]) leaf(p, x, y, l, l * 0.2, d, '#4F5E2E', '#A9B070');
  for (const [x, y, R] of [[156, 1842, 40], [58, 1842, 32], [100, 1920, 30]]) { p.shadow(x + 4, y + 8, R * 1.2, R * 1.1, 0.35, [90, 60, 30]); for (let i = 0; i < 6; i++) p.dab(x, y, R, R * 0.36, i * 60 + r() * 14, petalShape, (u, v) => { const k = 0.86 + (noise(u * 6, v * 9 + i) - 0.5) * 0.24; return mixc([176, 84, 96], [236, 176, 170], v).map(c => c * k); }); p.disc(x, y, R * 0.17, [214, 150, 50], 1, 2); }
  return p.done({ vignette: 0.1 });
};

module.exports = { falgun, shapla, kash, monsoon, chithi };

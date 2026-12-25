/* Realistic scenes of the Bangla year, painted with paint.js: flowers, water, rain, paper and clay. */
const { Paint, W, H, rng, noise, fbm, mix, clamp, step, hex, mixc, ramp, pointed, petalShape } = require('./paint');
const wide = v => Math.sin(Math.PI * Math.min(1, v * 0.86 + 0.05)) ** 0.55;

/** A glossy leaf with a midrib and side veins. */
const leaf = (p, x, y, len, wd, deg, dark, light, bend = 0.12, alpha = 1) => { const D = hex(dark), L = hex(light); p.dab(x, y, len, wd, deg, v => Math.sin(Math.PI * v ** 0.8) ** 0.85, (u, v) => { const vein = Math.abs((((v * 9 - Math.abs(u) * 2.1) % 1) + 1) % 1 - 0.5), rib = Math.abs(u) < 0.045 ? 0.35 : 0, l = (u < 0 ? 0.62 : 0.3) + 0.2 * Math.cos(u * 3) * (1 - v) + rib - step(0.1, 0, vein) * 0.12 + (noise(u * 9 + x, v * 22) - 0.5) * 0.1 + 0.25 * Math.exp(-(((u + 0.45) / 0.16) ** 2)) * Math.sin(v * 3.1); return mixc(D, L, clamp(l)); }, alpha, bend); };

/** One palash flower: a dark velvet cup, a broad petal folded back and a long keel curved like a beak. */
const palash = (p, x, y, L, deg, r) => {
  const sd = r() < 0.5 ? -1 : 1, f = 0.86 + r() * 0.2, D = hex('#A81E06'), M = hex('#F0480F'), T = hex('#FF9A45');
  const petal = (len, wd, d, bend, k) => p.dab(x, y, len, wd, d, v => Math.sin(Math.PI * Math.min(1, v * 0.9 + 0.07)) ** 0.75, (u, v) => { const l = clamp(0.5 - u * 0.32 * sd + v * 0.26 + k), c = l < 0.5 ? mixc(D, M, l * 2) : mixc(M, T, l * 2 - 1), q = f * (1 - 0.12 * (Math.abs(u) < 0.08 ? 1 : 0) + 0.05 * Math.sin(u * 20)); return [Math.min(255, c[0] * q), c[1] * q, c[2] * q]; }, 1, bend);
  petal(L * 0.74, L * 0.21, deg - sd * 46, -sd * 0.3, 0.16); petal(L * 0.8, L * 0.13, deg + sd * 30, sd * 0.2, -0.16); petal(L * 0.82, L * 0.13, deg - sd * 10, sd * 0.24, 0.02); petal(L, L * 0.15, deg + sd * 8, sd * 0.36, 0.08);
  p.dab(x - Math.sin((deg * Math.PI) / 180) * L * 0.13, y + Math.cos((deg * Math.PI) / 180) * L * 0.13, L * 0.33, L * 0.115, deg, v => Math.sin(Math.PI * Math.min(1, v * 0.7 + 0.12)) ** 0.6, (u, v) => mixc([34, 22, 14], [112, 84, 46], clamp(0.42 - u * 0.4 + v * 0.2)));
};

/* ── Falgun: palash in flower along a village path, and a kokil ── */
const falgun = async () => {
  const p = new Paint(), r = rng(9), hor = 1180, sun = [330, 700], sky = ramp([[0, '#6FB3DC'], [0.4, '#A9D3E6'], [0.72, '#F5E6C8'], [1, '#FFDFA8']]);
  p.area(0, 0, W, hor + 2, (x, y) => sky(y / hor)); p.glow(...sun, 1000, '#FFEDBE', 0.6, 2); p.clouds({ hor, seed: 9, cover: 0.52, soft: 0.26, lit: '#FFFDF4', shade: '#C9D5DA', sun, size: 1.3, alpha: 0.7 });
  p.land(x => 1120 - 46 * fbm(x / 190 + 5, 1, 5), () => [168, 184, 150, 0.8], 5); for (let i = 0; i < 14; i++) p.crown(i * 84 - 10, 1152 - r() * 16, 74, 42, r, { n: 700, size: 8, dark: '#6F8A58', light: '#C6CF92', sun: [-0.5, -0.8] }); p.mist(1150, 90, '#FFEFCB', 0.7);
  /* The ground: young grass, a pale earth path, and petals lying thicker under the trees. */
  const mid = q => 560 + 70 * Math.sin(q * 3.4) - 20 * q, half = q => 14 + 235 * q ** 1.15;
  p.area(0, hor, W, H, (x, y) => { const q = (y - hor) / (H - hor), s = 1 / (0.05 + q), g = fbm(x * s / 26, s * 22, 4) - 0.5, big = fbm(x / 200, y / 90, 4) - 0.5; let c = mixc([176, 186, 98], [92, 128, 50], clamp(q * 0.9 + big * 0.7)); c = [c[0] + g * 46, c[1] + g * 46, c[2] + g * 28]; const d = Math.abs(x - mid(q)) / half(q) + (fbm(x / 34, y / 16, 4) - 0.5) * 0.5, e = [226 + g * 30 + big * 26, 194 + g * 28 + big * 24, 146 + g * 26 + big * 20]; return mixc(e, c, step(0.82, 1.12, d)); });
  for (const [x, y, rx] of [[120, 1290, 330], [1000, 1330, 360], [60, 1560, 420], [1050, 1640, 430]]) p.shadow(x, y, rx, rx * 0.2, 0.34, [62, 60, 30]);
  for (const [n, y0, y1, h, a, b] of [[900, 1200, 1480, 22, -20, 510], [800, 1200, 1480, 22, 690, 1100], [700, 1480, 1760, 44, -20, 430], [560, 1480, 1760, 44, 765, 1100], [900, 1760, 2400, 78, -20, 350], [700, 1760, 2400, 78, 850, 1100]]) p.grass(r, n, y0, y1, h, '#4A7826', '#B7CC66', { x0: a, x1: b });
  const petals = Array.from({ length: 1500 }, () => { const q = r() ** 1.35, side = r() < 0.82, o = (r() + r()) / 2; return [side ? (r() < 0.5 ? o * 400 : W - o * 400) : r() * W, hor + 40 + q * 1130, r()]; }).sort((a, b) => a[1] - b[1]);
  for (const [x, y, k] of petals) { const q = (y - hor) / (H - hor), l = 5 + q * 34 * (0.7 + k * 0.5), c = mixc([186, 40, 10], [255, 142, 58], k); if (q > 0.3) p.shadow(x + 2, y + l * 0.16, l * 0.8, l * 0.3, 0.3, [50, 34, 14]); p.dab(x - l / 2, y, l, l * 0.17, 62 + r() * 56, wide, (u, v) => mixc(c, [255, 188, 112], clamp(v * 0.35 - u * 0.25)), 0.95, (r() - 0.5) * 0.7); }
  /* Palash trees: crooked trunks, bare of leaves, crowned in flame. */
  const tree = (x, y, h, haze) => {
    const B = mixc([58, 44, 34], [236, 216, 176], haze), BL = mixc([150, 124, 94], [246, 228, 190], haze), bark = u => mixc(BL, B, clamp(0.5 + u * 0.55)), tips = [], fork = (a, b, dir, len, wd, left) => { const ex = a + Math.cos(dir) * len, ey = b + Math.sin(dir) * len, k = (r() - 0.5) * len * 0.4; p.limb(a, b, (a + ex) / 2 + k, (b + ey) / 2 + Math.abs(k) * 0.4, ex, ey, wd, wd * 0.62, bark); tips.push([ex, ey]); if (left) for (const d of [-0.55, 0.12, 0.62]) fork(ex, ey, dir + d + (r() - 0.5) * 0.4, len * (0.62 + r() * 0.2), wd * 0.6, left - 1); };
    fork(x, y, -1.57 + (x < 540 ? 0.14 : -0.14), h * 0.38, h * 0.034, 3);
    const hx = c => `#${mixc(hex(c), [250, 222, 172], haze).map(v => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
    tips.sort((a, b) => b[1] - a[1]).forEach(([a, b], i) => { if (i > 1) p.crown(a, b - h * 0.02, h * 0.11, h * 0.075, r, { n: Math.round(clamp(h * 0.5, 80, 380)), size: clamp(h * 0.017, 3.4, 13), dark: hx('#C2300A'), light: hx('#FFAA52'), sun: [x > sun[0] ? -0.7 : 0.6, -0.7], alpha: 0.95 }); });
  };
  for (const t of [[430, 1206, 190, 0.5], [690, 1210, 210, 0.48], [330, 1226, 290, 0.32], [800, 1236, 330, 0.28], [170, 1300, 520, 0.12], [960, 1330, 580, 0.08]]) tree(...t);
  p.mist(1186, 80, '#FBECC6', 0.7, 8);
  for (let i = 0; i < 4; i++) p.area(0, 500, W, 1900, (x, y) => { const d = (x - 60 - (y - 500) * 0.5 - i * 190) / (44 + i * 10); return [255, 240, 196, 0.1 * Math.exp(-d * d) * step(500, 800, y) * step(1900, 1300, y)]; });
  /* The near branch, heavy with flowers, where the kokil sits. */
  const bark = u => mixc([44, 33, 26], [146, 120, 92], clamp(0.42 - u * 0.5)), knots = (x0, y0, x1, y1, x2, y2, a, b, n, L, from = 0) => { p.limb(x0, y0, x1, y1, x2, y2, a, b, bark); const at = t => { const q = 1 - t; return [q * q * x0 + 2 * q * t * x1 + t * t * x2, q * q * y0 + 2 * q * t * y1 + t * t * y2]; }; const l = []; n *= 2; for (let i = 0; i < n; i++) { const t = from + (1 - from) * (i + r()) / n, [x, y] = at(t), up = r() < 0.72; l.push([x + (r() - 0.5) * 22, y + (up ? -1 : 1) * r() * 16, L * (0.66 + r() * 0.34), up ? (r() - 0.5) * 150 : 180 + (r() - 0.5) * 100]); } const [ex, ey] = at(1), dir = (Math.atan2(ex - x1, y1 - ey) * 180) / Math.PI; for (let i = 0; i < 8; i++) l.push([ex - Math.sin(dir / 57.3) * i * 9, ey + Math.cos(dir / 57.3) * i * 9, L * (0.62 + i * 0.05), dir + (i % 2 ? 1 : -1) * (12 + i * 9) + r() * 16]); if (n) for (let i = 0; i < 5; i++) { const a = dir + (r() - 0.5) * 60, k = 20 + r() * 26, bx = ex + Math.sin(a / 57.3) * k, by = ey - Math.cos(a / 57.3) * k; p.limb(ex, ey, (ex + bx) / 2, (ey + by) / 2, bx, by, 3, 2.4, bark); p.dab(bx, by, 22, 7.5, a, wide, (u, v) => mixc([52, 34, 20], v > 0.55 ? [232, 92, 30] : [122, 92, 50], clamp(0.5 - u * 0.4 + v * 0.3))); } if (n) l.sort((a, b) => b[2] - a[2]).forEach(q => palash(p, ...q, r)); };
  knots(1110, 250, 900, 330, 770, 300, 15, 7, 8, 84, 0.2); knots(1000, 296, 960, 420, 850, 520, 8, 4, 10, 80, 0.25); knots(1110, 420, 1040, 520, 1010, 660, 9, 4, 9, 80, 0.15); knots(1100, 60, 900, 120, 700, 90, 13, 6, 9, 84, 0.1);
  knots(-30, 640, 160, 600, 330, 612, 17, 9, 0, 1); knots(318, 611, 410, 618, 480, 540, 9.4, 4, 6, 76, 0.45); knots(40, 626, 60, 720, 130, 800, 9, 4, 8, 78, 0.3); knots(-30, 330, 90, 350, 210, 290, 12, 5, 9, 82, 0.2);
  /* Kokil: glossy black with a red eye and a pale bill. */
  await p.svg(`<defs><linearGradient id="k" x1="0" y1="0" x2=".5" y2="1"><stop offset="0" stop-color="#3C4C66"/><stop offset=".35" stop-color="#1A2233"/><stop offset="1" stop-color="#07090F"/></linearGradient></defs><g transform="translate(232 602)"><path d="M-22-36C-58 10-78 74-86 150L-62 158-48 146C-34 92-14 34 14 0Z" fill="#0B0E17"/><path d="M-60 92-78 150M-46 88-60 152" stroke="#33415A" stroke-width="2.4"/><path d="M52-150C70-146 80-132 78-114 76-98 70-88 70-74 70-36 44 2 4 4-24 4-38-14-32-44-24-86 0-108 10-128 18-146 34-154 52-150Z" fill="url(#k)"/><path d="M-30-46C-10-84 16-88 30-66 36-34 8-4-26 30-44 38-44-14-30-46Z" fill="#10151F"/><path d="M-26-36C-8-64 10-70 22-58M-32-12C-12-38 8-46 24-40M-36 10C-18-10-2-20 14-20" stroke="#4A5C7C" stroke-width="3" fill="none" stroke-linecap="round" opacity=".75"/><path d="M76-130C94-130 108-122 116-110 102-108 88-108 77-112Z" fill="#B9C7A0"/><path d="M78-120 114-110" stroke="#6F7D5C" stroke-width="2"/><circle cx="58" cy="-128" r="7.5" fill="#D9231C"/><circle cx="59" cy="-128" r="3.6" fill="#120406"/><circle cx="61" cy="-130.500" r="1.500" fill="#fff"/><path d="M4 2 0 16M18 0 18 14" stroke="#4A4F58" stroke-width="6" stroke-linecap="round"/></g>`, (x, y, c) => { const g = (noise(x / 2.5, y / 7) - 0.5) * 12; return [c[0] + g, c[1] + g, c[2] + g]; });
  /* A few flowers drifting down, and whole ones resting in the grass close to us. */
  for (let i = 0; i < 9; i++) palash(p, 120 + r() * 840, 820 + r() * 700, 30 + r() * 16, r() * 360, r);
  for (const [x, y, L] of [[86, 2130, 112], [214, 2236, 120], [40, 2262, 104], [990, 2110, 112], [880, 2236, 122], [1046, 2256, 108], [330, 2304, 92], [760, 2312, 92]]) { p.shadow(x + 10, y + 22, L, L * 0.32, 0.5, [40, 34, 12]); palash(p, x - L * 0.4, y, L, 74 + r() * 40, r); }
  return p.done({ vignette: 0.1 });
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

/* ── Chithi: a letter on old paper, with its envelope and pen ── */
const chithi = async () => {
  const p = new Paint(), r = rng(20);
  const paper = (x, y, base, k = 1) => { const f = fbm(x / 260, y / 260, 4) - 0.5, g = fbm(x / 7, y / 7, 3) - 0.5, fib = noise(x / 34 + fbm(x / 60, y / 60, 2) * 4, y / 1.6) - 0.5, s = f * 26 * k + g * 13 + fib * 5; return [base[0] + s, base[1] + s * 1.05, base[2] + s * 1.3]; };
  p.all((x, y) => { const e = Math.min(x, W - x, y * 0.6, (H - y) * 0.6), age = step(150, 0, e + (fbm(x / 90, y / 90, 4) - 0.5) * 130) * 0.5; let c = mixc(paper(x, y, hex('#F6EAD0')), [206, 168, 112], age * 0.6); const st = step(0.63, 0.7, fbm(x / 210 + 40, y / 210 + 8, 5)); c = mixc(c, [214, 182, 128], st * 0.2); return c; });
  /* Folds: a dark valley beside a lit edge. */
  for (const [v, at] of [[0, 790], [0, 1580], [1, 540]]) p.all((x, y) => { const d = (v ? x : y) - at - (noise((v ? y : x) / 140, at) - 0.5) * 5; if (Math.abs(d) > 60) return null; return d > 0 ? [255, 250, 234, 0.55 * Math.exp(-((d / 13) ** 2)) + 0.1 * Math.exp(-d / 26)] : [138, 104, 60, 0.34 * Math.exp(-((d / 5) ** 2)) + 0.12 * Math.exp(d / 24)]; });
  for (let y = 300; y < 2020; y += 62) p.limb(70, y, 540, y + (r() - 0.5) * 2, W - 70, y, 0.9, 0.9, [112, 138, 168], 0.26);
  p.limb(150, 60, 151, 1100, 150, 2050, 1, 1, [196, 84, 84], 0.3);
  const tint = (x, y, c) => { const g = (fbm(x / 8, y / 8, 3) - 0.5) * 16 + (fbm(x / 170, y / 170, 3) - 0.5) * 22; return [c[0] + g, c[1] + g, c[2] + g]; };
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

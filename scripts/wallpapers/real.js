/* The realistic scenes, painted with paint.js. Calm middle, horizon in the upper half, detail near the edges. */
const { Paint, W, H, rng, noise, fbm, mix, clamp, step, hex, mixc, ramp, pointed } = require('./paint');

/* A country boat seen from the side, about 300 wide, waterline at 0,0. */
const boat = (x, y, k, hull, light, hood, man = true) => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M-178-46C-110-6-60 6 0 6S120-8 196-66C166 2 110 26 20 28-70 30-140 12-178-46Z" fill="${hull}"/><path d="M-178-46C-110-6-60 6 0 6S120-8 196-66L190-56C120 0 60 13 0 13S-118 2-172-38Z" fill="${light}"/><path d="M-66 6C-70-60-34-76 6-76S76-58 70 4C30 12-30 12-66 6Z" fill="${hood}"/><path d="M-52-46C-20-58 34-58 58-44M-62-24C-20-36 40-36 66-22" stroke="${light}" stroke-width="3" fill="none" opacity=".6"/>${man ? `<path d="M122-30C116-60 118-86 128-104 140-104 148-92 146-66L148-34Z" fill="${hull}"/><circle cx="135" cy="-116" r="12" fill="${hull}"/><path d="M136-92 178 40" stroke="${hull}" stroke-width="6" stroke-linecap="round"/>` : ''}</g>`;

/* ── Sunset over the Padma ── */
const sunset = async () => {
  const p = new Paint(), hor = 1010, sun = [610, 905], sky = ramp([[0, '#4C4A86'], [0.24, '#8F5F9C'], [0.46, '#DE7F92'], [0.68, '#FDA880'], [0.88, '#FFCF8E'], [1, '#FFE0A6']]);
  p.area(0, 0, W, hor + 2, (x, y) => sky(y / hor));
  p.glow(...sun, 900, '#FFB066', 0.55, 2.2);
  p.clouds({ hor, seed: 3, cover: 0.5, soft: 0.2, lit: '#FFC08A', shade: '#8A5A8E', sun, size: 1.25, alpha: 0.9 });
  p.clouds({ hor, seed: 8, cover: 0.56, soft: 0.16, lit: '#FFE3AE', shade: '#C06A86', sun, size: 0.6, alpha: 0.75, top: 300, flat: 1.7 });
  p.glow(...sun, 420, '#FFD592', 0.75, 2.4); p.disc(...sun, 62, (u, v) => mixc([255, 250, 224], [255, 226, 158], step(-0.6, 1, v)), 1, 3); p.glow(...sun, 150, '#FFF3CB', 0.7, 2);
  p.land(x => 968 - 26 * fbm(x / 260 + 4, 1, 4) - 8 * noise(x / 24, 3), () => [203, 124, 134, 0.75], 3);
  const r = rng(6); p.land(x => 994 - 15 * fbm(x / 90 + 9, 2, 4) * step(620, 120, x), () => [126, 74, 104], 1.5);
  for (let i = 0; i < 9; i++) p.crown(20 + i * 44 + r() * 20, 972 - r() * 14 * (1 - i / 9), 30, 22 * (1.15 - i / 11), r, { n: 260, size: 5, dark: '#593456', light: '#A9607A', sun: [0.8, -0.3] });
  p.palm(96, 990, 128, 14, r, '#4F2E50', '#8C4E6B'); p.palm(212, 994, 98, -10, r, '#5A3558', '#8C4E6B');
  p.water(hor, { tint: '#C9708A', deep: '#4B3F78', amount: 0.12, ripple: 0.62, squash: 0.62, glitter: { x: sun[0], w: 84, c: '#FFE7AE', power: 1.1 } });
  p.shadow(300, 1326, 230, 34, 0.5, [70, 35, 70]);
  await p.svg(`${boat(300, 1300, 1.02, '#3B2342', '#A65E6C', '#54304F')}${boat(850, 1090, 0.34, '#5E3555', '#B86E78', '#6B3F5C')}`);
  p.area(110, 1326, 520, 1440, (x, y) => [59, 38, 70, 0.42 * (1 - (y - 1326) / 114) * step(0.42, 0.6, fbm(x / 60, y / 9, 3)) * Math.exp(-(((x - 300) / 140) ** 2))]);
  return p.done();
};

/* ── Ocean: a clear day at Cox's Bazar ── */
const ocean = async () => {
  const p = new Paint(), hor = 860, sun = [250, 120], sky = ramp([[0, '#2E86D6'], [0.45, '#6DB6EC'], [0.8, '#B4DDF5'], [1, '#E2F2F6']]);
  p.area(0, 0, W, hor + 2, (x, y) => sky(y / hor)); p.glow(...sun, 900, '#FFFFFF', 0.35, 2);
  p.heap(860, 760, 330, 210, 4); p.heap(230, 800, 270, 120, 9); p.heap(560, 812, 220, 70, 13); p.heap(170, 400, 210, 90, 21); p.heap(930, 330, 180, 62, 33);
  p.mist(850, 60, '#EAF6F8', 0.5);
  const sea = ramp([[0, '#1F78B4'], [0.12, '#1C8AC0'], [0.34, '#22A8C4'], [0.52, '#4FC9CB'], [0.66, '#93DED2'], [1, '#C6E9D8']]);
  const shore = x => 1905 + 60 * Math.sin(x / 250 + 0.6) + 34 * (fbm(x / 120, 4, 4) - 0.5) * 2;
  p.area(0, hor, W, H, (x, y) => {
    const q = (y - hor) / (H - hor), z = 1 / (q + 0.05), n = fbm(x / (40 + 260 * q), z * 5.5, 5) - 0.5, f = fbm(x / (12 + 80 * q) + 3, z * 17, 4) - 0.5, up = fbm(x / (40 + 260 * q), z * 5.5 - 0.35, 4) - 0.5;
    const c = sea(q + n * 0.1), l = (n - up) * 150 + f * 34, web = Math.abs(fbm(x / 58 + n * 2, y / 34, 3) - 0.5), caustic = step(0.05, 0, web) * step(0.3, 0.6, q) * 26, cap = step(0.17, 0.27, f + n * 0.35) * step(0.02, 0.16, q) * (1 - step(0.3, 0.5, q));
    return mixc([c[0] + l + caustic, c[1] + l + caustic, c[2] + l * 0.8 + caustic], [245, 252, 252], cap * 0.75);
  });
  /* Rolling breakers, then the wash on wet sand. */
  for (const [y0, k, seed] of [[1395, 0.5, 2], [1545, 0.8, 5], [1712, 1.15, 8]]) p.area(0, y0 - 80 * k, W, y0 + 100 * k, (x, y) => { const e = y0 + 26 * k * Math.sin(x / 210 + seed) + 40 * k * (fbm(x / 170 + seed, seed, 3) - 0.5), d = (y - e) / k, run = step(0.36, 0.56, fbm(x / 330 + seed * 3, 1, 2)); if (d < -9) { const a = step(-62, -12, d) * 0.45 * run; return a > 0 ? [27, 132, 158, a] : null; } const lace = fbm(x / (26 * k + 8), y / (11 * k + 5) + seed, 5), a = step(0.36, 0.62, lace + 0.3 * (1 - d / 62)) * step(100, 18, d) * step(-9, 5, d + (lace - 0.5) * 22) * run; return [250, 254, 253, a * 0.96]; });
  p.land(shore, (x, y, d) => { const wet = step(210, 20, d), g = noise(x * 0.9, y * 0.9) * 13 + noise(x / 3, y / 3) * 9 + (fbm(x / 90, y / 34, 4) - 0.5) * 34; const c = mixc(hex('#F0D8AE'), hex('#C9A97C'), wet * 0.85); return [c[0] + g - 10, c[1] + g - 10, c[2] + g - 10]; }, 6);
  p.area(0, 1780, W, 2110, (x, y) => { const d = y - shore(x); if (d < -40 || d > 60) return null; const lace = fbm(x / 30, y / 16, 5), edge = Math.exp(-(((d - 14) / 7) ** 2)); return [255, 255, 252, clamp(step(0.44, 0.66, lace + 0.12) * step(46, -10, d) * step(-40, -14, d) * 0.85 + edge * 0.7 * step(0.3, 0.5, lace))]; });
  const r = rng(12); for (let i = 0; i < 26; i++) { const x = r() * W, y = 2110 + r() * 210, k = 3 + r() * 6; p.shadow(x + 2, y + k * 0.7, k * 1.7, k, 0.3, [96, 70, 44]); p.disc(x, y, k * 0.8, (u, v) => mixc([255, 247, 234], [205, 166, 140], clamp(0.5 + v * 0.5)), 1, 1.5); }
  p.shadow(770, 1010, 90, 10, 0.4, [15, 70, 100]); await p.svg(boat(770, 1002, 0.42, '#5A3B2B', '#E7B45E', '#8A5A35'));
  return p.done({ vignette: 0.05 });
};

/* A full moon: grey seas, bright rays and small craters with real shading. */
const moonDisc = (p, cx, cy, R, light, dark, seed) => p.disc(cx, cy, R, (u, v) => {
  const z = Math.sqrt(Math.max(0, 1 - u * u - v * v)), k = 1 / (0.55 + 0.45 * z), x = u * k, y = v * k, wob = fbm(x * 3 + seed, y * 3, 4) - 0.5, seas = step(0.47, 0.62, fbm(x * 1.35 + seed + wob * 0.5, y * 1.35 + seed * 2 + wob * 0.4, 6) + 0.05 - 0.16 * step(0.5, 1, Math.hypot(u, v)));
  let l = 1 - seas * 0.48 + (fbm(x * 9 + 3, y * 9, 5) - 0.5) * 0.34, rim = 0;
  for (const g of [6, 13]) { const a = Math.floor(x * g), b = Math.floor(y * g); for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const h1 = noise((a + i) * 7.3 + 0.01, (b + j) * 5.1 + seed), h2 = noise((a + i) * 3.7, (b + j) * 9.9 + 4); if (h1 < 0.52) continue; const dx = x * g - a - i - 0.2 - h1 * 0.6, dy = y * g - b - j - 0.2 - h2 * 0.6, rr = 0.12 + h2 * 0.24, d = Math.hypot(dx, dy) / rr; if (d < 1.25) rim += (step(0.55, 1, d) * step(1.25, 1, d)) * (-(dx * 0.6 + dy * 0.8) / rr) * 0.17 - step(1, 0.2, d) * 0.045; } }
  const tx = x - 0.18, ty = y - 0.62, ray = step(0.6, 0.9, noise(Math.atan2(ty, tx) * 4.4 + 9, 2)) * step(0.95, 0.1, Math.hypot(tx, ty)) * 0.13;
  l = clamp(l + rim + ray) * (0.7 + 0.3 * z ** 0.55);
  return mixc(hex(dark), hex(light), l);
}, 1, 2);

const BACK = 'M-74 0C-108-52-92-138-50-180-68-198-72-226-64-252-62-276-58-296-50-314-38-302-26-288-18-276-6-280 6-280 18-276 26-288 38-302 50-314 58-296 62-276 64-252 72-226 68-198 50-180 92-138 108-52 74 0Z';

/* ── Night: the cat, the roof and the moon ── */
const night = async () => {
  const p = new Paint(), M = [540, 1400, 400], ridge = 1806, sky = ramp([[0, '#070B1D'], [0.45, '#121A38'], [0.8, '#2B2C52'], [1, '#4A3E5E']]);
  p.area(0, 0, W, ridge + 10, (x, y) => sky(y / ridge)); p.stars(5, 520, 1500);
  p.glow(M[0], M[1], 1050, '#E7BE84', 0.42, 2.3);
  for (const [x, y, k] of [[860, 300, 26], [180, 760, 17], [330, 220, 13], [960, 800, 14]]) { p.glow(x, y, k * 1.6, '#FFF3DA', 0.8, 3); p.limb(x - k, y, x, y, x + k, y, 0.5, 0.5, [255, 246, 226], 0.6); p.limb(x, y - k, x, y, x, y + k, 0.5, 0.5, [255, 246, 226], 0.6); }
  moonDisc(p, ...M, '#FFF4DC', '#7E6A55', 3); p.glow(M[0], M[1], 560, '#FFE2AE', 0.2, 1.1);
  p.area(0, 900, W, ridge, (x, y) => { const d = fbm(x / 520 + 3 + y / 900, y / 74, 6), band = Math.exp(-(((y - 1610) / 120) ** 2)) + 0.6 * Math.exp(-(((y - 1210) / 60) ** 2)), a = step(0.5, 0.74, d) * band; if (a < 0.01) return null; const near = Math.exp(-(((x - M[0]) / 520) ** 2)); return [...mixc([70, 66, 98], [232, 200, 160], near * 0.8), a * 0.62]; });
  /* Clay tiles: rounded, worn, wet with moonlight at the top. */
  p.area(0, ridge, W, H, (x, y) => {
    const q = (y - ridge) / (H - ridge), rowH = 74, row = Math.floor((y - ridge) / rowH), v = (y - ridge) / rowH - row, off = row % 2 ? 0.5 : 0, cx = (x - 540) / (84 * (1 + q * 0.16)) + off, col = Math.floor(cx), u = (cx - col) * 2 - 1;
    const curve = Math.sqrt(1 - u * u * 0.92), lip = v - 0.86 - 0.12 * curve, id = noise(col * 3.7 + 0.5, row * 5.3 + 0.5), grit = fbm(x / 9, y / 9, 4) - 0.5;
    const moonlight = Math.exp(-(((x - 540) / 430) ** 2)) * (1 - q) ** 1.6; let l = (0.16 + 0.3 * curve ** 2 + 0.16 * (-u * 0.4)) * (0.7 + 0.5 * id) * (1 - 0.55 * q) + moonlight * (0.55 * curve ** 3 * (1 - v * 0.5)) + grit * 0.12;
    l *= mix(0.32, 1, step(0.0, 0.16, v)) * (lip > 0 ? 0.28 : 1) * mix(0.35, 1, step(1, 0.86, Math.abs(u)));
    return mixc([12, 9, 17], mixc([150, 84, 72], [236, 172, 128], moonlight), clamp(l * 1.1));
  });
  p.area(0, ridge - 14, W, ridge + 24, (x, y) => { const k = (x / 118) % 1, l = 1 - (y - ridge + 14) / 38, near = Math.exp(-(((x - 540) / 430) ** 2)); return mixc([26, 17, 26], mixc([128, 80, 76], [255, 214, 160], near), clamp(l ** 1.4 * (0.45 + 0.6 * near) * (k < 0.045 ? 0.3 : 1) + (noise(x / 5, y / 4) - 0.5) * 0.12)); });
  p.shadow(622, ridge + 40, 150, 90, 0.75, [6, 5, 12]);
  await p.svg(`<g transform="translate(622 ${ridge - 4}) scale(1.15)"><path d="M56-14C120-4 128 60 88 98 70 116 46 104 54 86" stroke="#0B0A12" stroke-width="25" fill="none" stroke-linecap="round"/><path d="${BACK}" fill="#0B0A12"/></g>`);
  /* Fur: short hairs around the outline, catching the light. */
  const r = rng(31), pts = [[-74, 0, -98], [-96, -60, -95], [-90, -110, -80], [-72, -150, -60], [-50, -180, -70], [-66, -215, -95], [-64, -252, -85], [-57, -290, -70], [-34, -298, 40], [-18, -276, 10], [0, -279, 0], [18, -276, -10], [34, -298, -40], [57, -290, 70], [64, -252, 85], [66, -215, 95], [50, -180, 70], [72, -150, 60], [90, -110, 80], [96, -60, 95], [74, 0, 98]];
  for (let i = 0; i < 2600; i++) { const t = r() * (pts.length - 1), a = Math.floor(t), f = t - a, A = pts[a], B = pts[a + 1], x = 622 + 1.15 * mix(A[0], B[0], f), y = ridge - 4 + 1.15 * mix(A[1], B[1], f), rim = r() < 0.12; const c = rim ? [214, 172, 122] : [13, 11, 19]; const dg = mix(A[2], B[2], f), q = (dg * Math.PI) / 180; p.dab(x - Math.sin(q) * 5, y + Math.cos(q) * 5, 6 + r() * 5, 0.8, dg + (r() - 0.5) * 34 + (x > 622 ? 24 : -24), pointed, () => c, rim ? 0.22 : 0.8); }
  return p.done({ vignette: 0.2 });
};

/* ── Jonaki: fireflies by a village pond ── */
const jonaki = async () => {
  const p = new Paint(), hor = 1190, r = rng(52), sky = ramp([[0, '#06122B'], [0.4, '#0E2B4A'], [0.75, '#1F5563'], [1, '#4B8379']]);
  p.area(0, 0, W, hor + 2, (x, y) => sky(y / hor)); p.stars(21, 620, 1000);
  p.glow(800, 420, 620, '#A8C8D8', 0.34, 2.2); p.clouds({ hor, seed: 12, cover: 0.55, soft: 0.25, lit: '#7FA6B4', shade: '#173A50', sun: [800, 420], size: 1.3, alpha: 0.45 });
  moonDisc(p, 800, 420, 92, '#FFF6E0', '#9C9384', 7); p.glow(800, 420, 210, '#FFF0CC', 0.36, 1.6);
  p.land(x => 1108 - 70 * fbm(x / 190 + 2, 1, 5) - 10 * noise(x / 13, 2), () => [38, 86, 88, 0.85], 3); p.mist(1130, 90, '#9CC4B8', 0.42);
  for (const [x, y, w, h] of [[70, 1080, 150, 130], [250, 1120, 110, 80], [980, 1070, 170, 150], [820, 1130, 100, 62]]) p.crown(x, y, w, h, r, { n: 2400, size: 11, dark: '#041A20', light: '#20535160'.slice(0, 7), sun: [x > 540 ? -0.3 : 0.8, -0.6] });
  p.palm(200, 1190, 420, 46, r, '#031319', '#1D4B4B'); p.palm(880, 1190, 340, -40, r, '#031319', '#1D4B4B'); p.palm(80, 1190, 300, -26, r, '#031319', '#17403F');
  /* A thatched house with a lamp lit. */
  p.shadow(560, 1196, 190, 26, 0.8, [2, 12, 14]);
  await p.svg(`<g transform="translate(560 1186)"><path d="M-104 0V-74H104V0Z" fill="#1B2A28"/><path d="M-22 0V-58H18V0Z" fill="#FFC465"/><path d="M-22 0V-58H-4V0Z" fill="#8A4F22"/><rect x="50" y="-56" width="30" height="26" fill="#FFCF7A"/><path d="M65-56V-30M50-43H80" stroke="#5A3517" stroke-width="3"/><path d="M-150-62C-110-90-88-146-66-166H66C88-146 110-90 150-62 100-72-100-72-150-62Z" fill="#132423"/></g>`);
  for (let i = 0; i < 700; i++) { const x = (r() - 0.5) * 2, y = r(), X = 560 + x * mix(66, 146, y), Y = 1022 + y * 98, c = mixc([18, 36, 36], [70, 100, 88], r() * (x > 0 ? 0.9 : 0.4)); p.limb(X, Y, X + x * 6, Y + 8, X + x * 13, Y + 18, 0.8, 0.5, c, 0.75); }
  p.glow(558, 1158, 150, '#FFB347', 0.6, 2.2); p.glow(625, 1143, 90, '#FFB347', 0.5, 2.2);
  p.water(hor, { tint: '#143F4A', deep: '#04161E', amount: 0.26, ripple: 0.42, squash: 0.8, glitter: { x: 560, w: 34, c: '#FFC670', power: 0.55 } });
  p.mist(1225, 70, '#8FBBAF', 0.34, 5);
  p.grass(r, 1500, 2080, 2420, 300, '#020D10', '#134038'); p.grass(r, 220, 1250, 1330, 60, '#031418', '#1B4B45', { x0: -20, x1: 260 }); p.grass(r, 220, 1250, 1330, 60, '#031418', '#1B4B45', { x0: 820, x1: 1100 });
  for (let i = 0; i < 88; i++) { const y = 760 + r() ** 0.8 * 1480, k = r() ** 2.4, x = r() < 0.72 ? (r() < 0.5 ? r() * 360 : W - r() * 360) : r() * W; p.glow(x, y, 20 + k * 74, '#D9EE5A', 0.5 + r() * 0.35, 2.6); p.glow(x, y, 6 + k * 9, '#FDFFC4', 1, 1.2); if (r() < 0.25) p.limb(x, y, x + 20 + r() * 30, y - 26, x + 60 + r() * 40, y + (r() - 0.5) * 50, 1, 0.3, [214, 234, 110], 0.32); }
  return p.done({ vignette: 0.24 });
};

/* ── Mountains: Kanchenjunga from Panchagarh, at first light ── */
const mountains = async () => {
  const p = new Paint(), hor = 1010, sky = ramp([[0, '#4D86C6'], [0.4, '#8DB9E2'], [0.72, '#E5D7DA'], [1, '#FFDCC0']]), { s, w, px } = p;
  p.area(0, 0, W, H, (x, y) => sky(y / hor)); p.clouds({ hor: 900, seed: 31, cover: 0.56, soft: 0.24, lit: '#FFF1E6', shade: '#A9BCD8', sun: [80, 700], size: 1.4, alpha: 0.6, flat: 1.4 });
  const ridged = (x, z) => { let a = 0.5, v = 0, t = 0, k = 1; for (let i = 0; i < 9; i++) { const n = 1 - Math.abs(2 * noise(x, z) - 1); v += a * n * n * k; k = clamp(n * 1.5); t += a; const q = x * 1.62 + z * 1.18 + 5.7; z = z * 1.62 - x * 1.18 + 3.1; x = q; a *= 0.5; } return v / t; };
  const F = 1500, cam = 0.4, top = (x, z) => { const peak = 0.75 * Math.exp(-(Math.abs((x - 0.5 + 0.9 * (noise(z * 0.8, 4) - 0.5)) / 2.7) ** 2.6)) + 0.55 * Math.exp(-(((x + 3.3) / 1.6) ** 2)) + 0.5 * Math.exp(-(((x - 4.6) / 1.6) ** 2)); return step(8.5, 15, z) * (0.35 + (0.5 + peak) * (0.5 + 2.5 * ridged(x * 0.33 + 7.35, z * 0.33 + 2.6))) - 0.4; };
  for (let sx = 0; sx < w; sx++) { const kx = (sx / s - 540) / F; let yMin = Math.round((hor + 70) * s); for (let z = 8; z < 24; z += 0.012) { const x = kx * z, y = top(x, z), sy = Math.round((hor - ((y - cam) * F) / z) * s); if (sy >= yMin) continue; const e = 0.012, dx = (top(x + e, z) - y) / e, dz = (top(x, z + e) - y) / e, n = 1 / Math.sqrt(dx * dx + dz * dz + 1), sun = clamp((dx * 0.86 + 0.42 + dz * 0.3) * n * 1.05), slope = n, snow = step(0.24, 0.42, slope + (noise(x * 9, z * 9) - 0.5) * 0.14 + (y - 1.2) * 0.1) * step(0.3, 1.2, y + (noise(x * 4, z * 4) - 0.5) * 0.7);
    const rock = mixc([64, 78, 112], [205, 150, 132], sun), ice = mixc([122, 152, 202], [255, 236, 218], sun ** 0.8), haze = clamp(0.2 + step(1.6, -0.2, y) * 0.75); const c = mixc(mixc(rock, ice, snow), [222, 214, 222], haze); for (let Y = Math.max(0, sy); Y < yMin; Y++) { const i = (Y * w + sx) * 3; px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; } yMin = sy; } }
  p.mist(1010, 150, '#FFEDE2', 0.95); p.area(0, 960, W, 1330, (x, y) => [247, 234, 230, step(960, 1075, y)]);
  /* Forest ridges, one behind another, with morning mist between. */
  const r = rng(40), fir = (x, y, h, dark, light) => { const D = hex(dark), L = hex(light); p.limb(x, y, x, y - h * 0.5, x, y - h, h * 0.012, h * 0.002, D); const n = Math.round(clamp(h / 7, 14, 46)); for (let i = 0; i < n; i++) { const t = i / n, Y = y - h * (0.99 - t * 0.97), wd = h * (0.018 + 0.2 * t ** 0.85) * (0.75 + r() * 0.45); for (const sd of [-1, 1]) for (let k = 0; k < 3; k++) { const c = mixc(D, L, clamp((sd < 0 ? 0.5 : 0.12) + r() * 0.4 - k * 0.14)); p.dab(x, Y + k * h * 0.009, wd * (1 - k * 0.26) * (0.8 + r() * 0.35), h * 0.0085, sd * (106 + r() * 24 + k * 10), pointed, (u, v) => mixc(D, c, 0.35 + v * 0.65), 1, -sd * 0.18); } } };
  const layer = (y, amp, seed, n, h, dark, light, base, fog, a) => { const e = x => y - amp * fbm(x / 300 + seed, seed, 4); for (let i = 0; i < n; i++) { const x = ((i + r()) / n) * (W + 60) - 30; fir(x, e(x) + 8, h * (0.65 + r() * 0.6), dark, light); } p.land(e, (x, Y, d) => { const g = fbm(x / 12, Y / 12, 3); return mixc(mixc(hex(dark), hex(light), g * 0.6), hex(base), step(0, 170, d) * 0.4); }, 4); if (a) p.mist(y + 130, 150, fog, a, seed); };
  layer(1200, 120, 3, 150, 46, '#7F9FBC', '#A9BFD0', '#C9D5E0', '#F3EBEA', 0.95); layer(1395, 130, 7, 96, 92, '#52799A', '#86A6BC', '#A8C0D0', '#EAEAEE', 0.9);
  layer(1620, 150, 11, 58, 170, '#2F5771', '#5F8799', '#6F95A8', '#D6E0E8', 0.72); layer(1900, 170, 17, 34, 300, '#173B4C', '#44707A', '#2F5A68', '#A9C0CC', 0.4); layer(2230, 120, 23, 17, 470, '#0B2632', '#2B5359', '#0B2632', '#000000', 0);
  return p.done({ vignette: 0.14 });
};

/* ── Bijoy: the National Martyrs' Memorial at dawn ── */
const bijoy = async () => {
  const p = new Paint(), base = 1180, sun = [540, 720], sky = ramp([[0, '#0A3B33'], [0.35, '#1C6250'], [0.62, '#7E9A6B'], [0.84, '#E9B66D'], [1, '#F9D491']]), r = rng(16);
  p.area(0, 0, W, base + 2, (x, y) => sky(y / base)); p.glow(...sun, 900, '#FF7A4A', 0.5, 2);
  p.clouds({ hor: base, seed: 17, cover: 0.52, soft: 0.22, lit: '#FFB27C', shade: '#2E5B50', sun, size: 1.3, alpha: 0.72 });
  p.disc(...sun, 262, (u, v) => { const l = 1 - 0.3 * (u * u + v * v); return mixc([176, 18, 38], [240, 62, 62], clamp(l - v * 0.2)); }, 1, 3); p.glow(...sun, 430, '#FF5B4A', 0.3, 1.4);
  p.area(200, 640, 880, 1010, (x, y) => { const a = step(0.52, 0.72, fbm(x / 230 + 9, y / 34 + 2, 5)) * 0.55 * step(700, 900, y); return a > 0.01 ? [250, 190, 130, a] : null; });
  p.land(x => base - 62 - 44 * fbm(x / 140 + 3, 1, 4), () => [92, 122, 84, 0.8], 3); p.mist(base - 40, 80, '#FBE0AE', 0.6);
  for (const x of [20, 120, 215, 865, 960, 1062]) p.crown(x, base - 46 + Math.abs(x - 540) * -0.06, 84, 74, r, { n: 1500, size: 10, dark: '#0D3324', light: '#4E8148', sun: [x < 540 ? 0.8 : -0.8, -0.5] });
  /* Seven pairs of concrete walls, each lower and wider than the one behind. */
  let m = '', defs = '';
  for (let i = 0; i < 7; i++) {
    const h = 640 - i * 82, wd = 78 + i * 46, half = sd => `M0 ${-h}C${sd * wd * 0.16} ${-h * 0.56} ${sd * wd * 0.5} ${-h * 0.2} ${sd * wd} 0H0Z`, g = (id, a, b) => `<linearGradient id="${id}${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
    defs += g('l', '#FFF3D6', '#9C9678') + g('d', '#A79A7C', '#4C5746');
    m += `<g transform="translate(0 0)"><path d="${half(-1)}" fill="url(#l${i})"/><path d="${half(1)}" fill="url(#d${i})"/><path d="M0 ${-h}C${-wd * 0.16} ${-h * 0.56} ${-wd * 0.5} ${-h * 0.2} ${-wd} 0" stroke="#FFF8E4" stroke-width="3" fill="none"/><path d="M0 ${-h}C${wd * 0.16} ${-h * 0.56} ${wd * 0.5} ${-h * 0.2} ${wd} 0" stroke="#D8C79C" stroke-opacity=".7" stroke-width="2.4" fill="none"/></g>`;
  }
  await p.svg(`<defs>${defs}</defs><g transform="translate(540 ${base - 6})">${m}</g><path d="M130 ${base - 8}H950V${base + 4}H130Z" fill="#B9AE8E"/><path d="M130 ${base - 8}H950V${base - 5}H130Z" fill="#F4E3B8"/>`, (x, y, c) => { const g = (fbm(x / 7, y / 26, 4) - 0.5) * 26 + (noise(x, y) - 0.5) * 8; return [c[0] + g, c[1] + g, c[2] + g]; });
  p.water(base + 4, { tint: '#3F7A5E', deep: '#062D22', amount: 0.3, ripple: 0.3, squash: 0.78, glitter: { x: 540, w: 120, c: '#FFC08A', power: 0.35 } });
  /* Lawns on both sides and flowers at the front. */
  p.grass(r, 1500, 2150, 2400, 170, '#032018', '#2E7A45'); for (let i = 0; i < 34; i++) { const x = r() * W, y = 2120 + r() * 190, k = 0.7 + r() * 0.7; p.limb(x, y + 80, x + 4, y + 40, x, y, 1.8, 1.4, [40, 100, 58]); for (let j = 0; j < 9; j++) { const c = mixc([150, 14, 32], [238, 62, 66], r()); p.dab(x, y, 17 * k, 6 * k, j * 40 + r() * 20, pointed, (u, v) => mixc([110, 8, 24], c, v)); } p.disc(x, y, 4 * k, [255, 206, 96]); }
  return p.done({ vignette: 0.2 });
};

module.exports = { sunset, beach: ocean, 'moon-cat': night, jonaki, mountains, bijoy };

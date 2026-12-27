/* Draws the pictures of the word effects and "Send with effect". `node scripts/effect-art.js` writes them to
 * src/assets/effects, and with a path as argument one overview picture to look at. Run it after changing a drawing. */
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const root = path.join(__dirname, '..');

const PINK = ['#FFB3CF', '#FF4E8C', '#D61F66'], GOLD = ['#FFF0A8', '#FFC42E', '#E88A00'], VIOLET = ['#CFC0FF', '#8B63FF', '#5A32D6'],
  SKY = ['#BDE6FF', '#3FA9FF', '#1670D6'], MINT = ['#BDF7DC', '#2CCB90', '#0E9464'], RED = ['#FF9AA2', '#F5324A', '#B50E2C'], ORANGE = ['#FFD79A', '#FF9326', '#DE5B00'];
const stops = c => `<stop offset="0" stop-color="${c[0]}"/><stop offset=".45" stop-color="${c[1]}"/><stop offset="1" stop-color="${c[2]}"/>`;
let n = 0;
/** A round, lit shape: light from the upper left, a soft bounce at the lower right. */
const lit = (d, c, more = '') => { const id = `g${n++}`; return `<radialGradient id="${id}" cx=".34" cy=".26" r=".85">${stops(c)}</radialGradient><path d="${d}" fill="url(#${id})" ${more}/>`; };
const grad = (d, c, more = '') => { const id = `l${n++}`; return `<linearGradient id="${id}" x1=".2" y1="0" x2=".8" y2="1">${stops(c)}</linearGradient><path d="${d}" fill="url(#${id})" ${more}/>`; };
const soft = (x, y, rx, ry, turn, o = 0.8, blur = 1.6) => { const id = `b${n++}`; return `<filter id="${id}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${blur}"/></filter><ellipse rx="${rx}" ry="${ry}" fill="#fff" opacity="${o}" transform="translate(${x} ${y}) rotate(${turn})" filter="url(#${id})"/>`; };
const glow = (x, y, r, c, o = 0.6) => { const id = `w${n++}`; return `<radialGradient id="${id}"><stop offset="0" stop-color="${c}" stop-opacity="${o}"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient><circle cx="${x}" cy="${y}" r="${r}" fill="url(#${id})"/>`; };
const g = (x, y, s, inner, turn = 0) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${s})">${inner}</g>`;
const cord = (d, c, w = 2) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;

/* Pieces, each around its own origin or in its own box */
const balloonBody = c => lit('M53 124l-6 11q13 5 26 0l-6-11z', c) + lit('M60 6c31 0 49 23 49 53 0 33-27 60-49 68C38 119 11 92 11 59 11 29 29 6 60 6z', c)
  + `<path d="M98 68c-3 21-17 38-31 47" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".28"/>` + soft(38, 38, 9, 18, 32, 0.85) + soft(28, 64, 3.6, 5, 15, 0.6, 1);
const balloon = c => cord('M60 136c-10 16 9 24 1 40s-9 22 0 38', c[2], 2.2) + balloonBody(c);
const HEART = 'M60 108C20 80 6 60 6 38 6 20 20 7 36 7c11 0 19 5 24 14C65 12 73 7 84 7c16 0 30 13 30 31 0 22-14 42-54 70z';
const heart = c => lit(HEART, c) + `<path d="M104 46c-3 14-14 28-32 42" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".28"/>` + soft(30, 32, 9, 14, 38, 0.85) + soft(21, 53, 3.4, 5, 0, 0.55, 1);
const heartBalloon = c => cord('M60 122c-10 16 9 26 1 44s-8 26 0 46', c[2], 2.2) + g(0, 6, 1, lit('M54 104l-6 11q12 5 24 0l-6-11z', c) + heart(c));
const STAR = 'M0-27c3 0 4 2 5 5l4 10c1 2 2 3 4 3l11 1c6 1 7 5 3 9l-8 7c-2 2-2 3-2 5l3 11c1 6-2 8-7 5l-9-6c-3-2-5-2-8 0l-9 6c-5 3-8 1-7-5l3-11c0-2 0-3-2-5l-8-7c-4-4-3-8 3-9l11-1c2 0 3-1 4-3l4-10c1-3 2-5 5-5z';
const star = c => lit(STAR, c) + soft(-7, -9, 3, 7, 35, 0.75, 1);
const twinkle = c => lit('M0-30C3-8 8-3 30 0 8 3 3 8 0 30-3 8-8 3-30 0-8-3-3-8 0-30z', c);
const MOON = 'M72 10C36 14 10 42 12 74c2 32 30 54 60 50 20-2 34-14 40-28-40 10-62-12-62-42 0-20 8-34 22-44z';
const moon = () => glow(62, 68, 62, '#FFD75A', 0.35) + lit(MOON, GOLD) + `<path d="M24 92c10 18 28 25 48 23" fill="none" stroke="#fff" stroke-width="4.500" stroke-linecap="round" opacity=".4"/>` + soft(30, 52, 5, 15, 28, 0.8);
const lantern = c => {
  const id = `c${n++}`;
  return glow(50, 92, 50, c[0], 0.55) + cord('M50 0v16', '#C98A12', 3) + `<circle cx="50" cy="18" r="6" fill="none" stroke="#E8A41E" stroke-width="4"/>`
    + grad('M32 50q2-22 18-28 16 6 18 28z', GOLD) + grad('M24 48h52q4 0 4 5t-4 5H24q-4 0-4-5t4-5z', GOLD)
    + `<clipPath id="${id}"><path d="M25 58h50l7 34-14 34H32L18 92z"/></clipPath>` + lit('M25 58h50l7 34-14 34H32L18 92z', c)
    + `<g clip-path="url(#${id})">${glow(50, 94, 32, '#FFF6C8', 0.95)}${cord('M41 56L34 92l8 36M59 56l7 36-8 36M16 92h68', '#E8A41E', 3)}${soft(29, 80, 3, 14, 10, 0.5)}</g>`
    + cord('M25 58h50l7 34-14 34H32L18 92z', '#E8A41E', 3.4) + grad('M29 124h42q4 0 4 5t-4 5H29q-4 0-4-5t4-5z', GOLD) + grad('M42 134h16l-4 9h-8z', GOLD) + cord('M50 143v10M45 145l-2 9M55 145l2 9', '#E8A41E', 2.6);
};
const petal = c => grad('M0-34C20-24 24 8 6 32c-3 4-9 4-12 0C-24 8-18-22-8-30c3-2 5 2 8-4z', c) + cord('M0-18Q4 4-1 26', '#fff', 2).replace('/>', ' opacity=".4"/>');
const blossom = () => Array.from({ length: 5 }, (_, i) => g(0, 0, 1, grad('M0-4C-22-16-25-42-10-50c4-2 6 2 10 5 4-3 6-7 10-5C25-42 22-16 0-4z', ['#FFF1F6', '#FFB1CF', '#FF6FA3']), i * 72)).join('')
  + Array.from({ length: 5 }, (_, i) => g(0, 0, 1, cord('M0-8V-22', '#E0487F', 2) + '<circle cy="-24" r="2.800" fill="#FFC42E"/>', i * 72 + 36)).join('') + lit('M0-9a9 9 0 1 1 0 18 9 9 0 0 1 0-18z', GOLD);
const marigold = () => [[14, 44, 15], [12, 30, 14], [9, 17, 12]].map(([k, r, s], j) => Array.from({ length: k }, (_, i) => g(0, 0, 1, g(0, -r + 6, 1, lit(`M0 ${s * 0.7}C-${s} ${s * 0.4}-${s}-${s * 0.7} 0-${s * 0.8} ${s}-${s * 0.7} ${s} ${s * 0.4} 0 ${s * 0.7}z`, j === 0 ? ['#FFC46B', '#FF8A1C', '#E05A00'] : j === 1 ? ['#FFD98A', '#FFA22B', '#F07400'] : ['#FFE9A6', '#FFBE3C', '#F59300'])), (360 / k) * i + j * 13)).join('')).join('') + lit('M0-8a8 8 0 1 1 0 16 8 8 0 0 1 0-16z', GOLD);
const popper = () => {
  const id = `c${n++}`; const cone = 'M10 128L44 46c4-9 42 28 34 34L16 134c-4 3-8-1-6-6z';
  return grad(cone, PINK) + `<clipPath id="${id}"><path d="${cone}"/></clipPath><g clip-path="url(#${id})">${cord('M34 60q22 12 34 34M22 88q16 8 24 24M12 112q10 4 12 16', '#FFD23B', 8)}${cord('M40 54L14 126', '#fff', 5).replace('/>', ' opacity=".45"/>')}</g>`
    + g(61, 63, 1, `<ellipse rx="25" ry="9.500" fill="#A80F4C"/><ellipse rx="25" ry="9.500" fill="none" stroke="#FFB3CF" stroke-width="3.500"/>`, 45);
};
const streamer = c => cord('M10 8q24 6 12 20T34 48 22 70t14 22', c[2], 9) + cord('M10 7q24 6 12 20T34 47 22 69t14 22', c[1], 6.5) + cord('M11 5.500q20 5 10 18', c[0], 2);
const bit = (x, y, c, turn) => g(x, y, 1, `<rect x="-6" y="-3.500" width="12" height="7" rx="1.800" fill="${c}"/>`, turn);

/* Icons, 128 by 128 */
const popperIcon = () => g(2, 10, 0.86, popper()) + g(84, 4, 0.5, streamer(VIOLET), 38) + g(88, 66, 0.36, streamer(MINT), -60) + g(56, 26, 0.36, star(GOLD), -12) + g(113, 24, 0.3, star(PINK), 14)
  + bit(78, 14, '#3FA9FF', 25) + bit(108, 52, '#FFC42E', -30) + bit(36, 22, '#FF4E8C', 50) + bit(95, 92, '#FF9326', 15) + bit(118, 82, '#8B63FF', 60) + bit(64, 8, '#2CCB90', -20);
const birthdayIcon = () => cord('M34 80Q48 104 60 122M96 78Q78 104 64 122M64 92v32', '#B9A9C9', 2) + g(2, 20, 0.52, balloonBody(SKY), -12) + g(70, 6, 0.52, balloonBody(GOLD), 12) + g(27, 0, 0.66, balloonBody(PINK), -1) + lit('M62 122c-8-9-15-6-14 0s8 6 14 0c6 6 14 6 14 0s-6-9-14 0z', PINK);
const eidIcon = () => g(2, 2, 0.96, moon()) + g(88, 48, 0.68, star(GOLD), 10) + g(108, 20, 0.3, twinkle(GOLD)) + g(66, 76, 0.2, twinkle(GOLD));
const noboIcon = () => g(82, 86, 0.8, marigold()) + g(48, 52, 0.92, blossom(), -8) + g(104, 30, 0.42, petal(PINK), 48) + g(22, 108, 0.4, petal(PINK), -50);
const loveIcon = () => g(66, 2, 0.5, heart(PINK), 16) + g(0, 38, 0.76, heart(RED), -10);
const slamIcon = () => lit('M64 4l12 24 24-16-3 28 28 3-20 20 20 20-28 3 3 28-24-15-12 25-12-25-24 15 3-28-28-3 20-20L3 43l28-3-3-28 24 16z', ORANGE) + lit('M44 40h40q14 0 14 14v14q0 14-14 14H62L46 96v-14h-2q-14 0-14-14V54q0-14 14-14z', PINK) + soft(48, 50, 9, 3, -8, 0.7, 1.2) + cord('M54 60v5M74 60v5', '#fff', 6);
const gentleIcon = () => `<g transform="rotate(8 64 64)">${grad('M108 10C62 10 26 38 24 84c0 8 2 13 6 17 40 6 78-24 82-80 0-6-1-11-4-11z', MINT)}${cord('M12 120C34 84 62 54 96 28', '#fff', 5)}${cord('M46 78l-4-24M62 61l-3-24M52 72l28 2M68 55l27 0', '#fff', 3).replace('/>', ' opacity=".7"/>')}</g>` + g(100, 98, 0.4, twinkle(MINT));
const inkIcon = () => lit('M34 22h60q22 0 22 22v28q0 22-22 22H60L38 114V94h-4Q12 94 12 72V44q0-22 22-22z', VIOLET) + soft(38, 38, 14, 4.500, -10, 0.55)
  + [[36, 52, 4], [50, 44, 3], [48, 66, 5], [64, 56, 6], [62, 74, 3], [78, 46, 4], [80, 70, 5], [92, 58, 3.500], [94, 76, 3], [34, 74, 3]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" opacity="${0.55 + (r % 2) * 0.4}"/>`).join('') + g(102, 22, 0.5, twinkle(GOLD));

/** name: [viewBox, drawing, width in points it is shown at (largest)] */
const mid = r => `${-r} ${-r} ${2 * r} ${2 * r}`;
const ART = {
  'balloon-pink': ['0 0 120 220', () => balloon(PINK), 84], 'balloon-gold': ['0 0 120 220', () => balloon(GOLD), 84], 'balloon-violet': ['0 0 120 220', () => balloon(VIOLET), 84],
  'balloon-sky': ['0 0 120 220', () => balloon(SKY), 84], 'balloon-heart': ['0 0 120 220', () => heartBalloon(RED), 84],
  'moon': ['0 0 128 136', moon, 120], 'lantern-teal': ['0 0 100 158', () => lantern(['#A9FBE8', '#17B79A', '#07705F']), 64], 'lantern-pink': ['0 0 100 158', () => lantern(PINK), 64],
  'star': [mid(34), () => star(GOLD), 40], 'twinkle': [mid(32), () => twinkle(GOLD), 30],
  'petal-pink': [mid(38), () => petal(['#FFF1F6', '#FFA3C6', '#FF5E98']), 34], 'petal-red': [mid(38), () => petal(RED), 34], 'petal-gold': [mid(38), () => petal(ORANGE), 34],
  'blossom': [mid(54), blossom, 44], 'marigold': [mid(54), marigold, 44],
  'heart-pink': ['0 0 120 116', () => heart(PINK), 60], 'heart-red': ['0 0 120 116', () => heart(RED), 60], 'heart-soft': ['0 0 120 116', () => heart(['#FFE3EE', '#FF9DC1', '#FF6A9E']), 60],
  'popper': ['0 34 92 104', popper, 92], 'streamer-violet': ['0 0 54 100', () => streamer(VIOLET), 22], 'streamer-gold': ['0 0 54 100', () => streamer(GOLD), 22], 'streamer-mint': ['0 0 54 100', () => streamer(MINT), 22],
  'icon-birthday': ['0 0 128 128', birthdayIcon, 60], 'icon-eid': ['0 0 128 128', eidIcon, 60], 'icon-congrats': ['0 0 128 128', popperIcon, 60], 'icon-boishakh': ['0 0 128 128', noboIcon, 60], 'icon-love': ['0 0 128 128', loveIcon, 60],
  'icon-slam': ['0 0 128 128', slamIcon, 60], 'icon-gentle': ['0 0 128 128', gentleIcon, 60], 'icon-ink': ['0 0 128 128', inkIcon, 60],
};
const png = async (name, scale = 3) => {
  const [vb, draw, pt] = ART[name]; const [, , w, h] = vb.split(' ').map(Number); const W = Math.round(pt * scale), H = Math.round((W * h) / w);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" width="${W}" height="${H}">${draw()}</svg>`;
  return sharp(Buffer.from(svg)).png({ palette: true, quality: 95, effort: 10, dither: 1 }).toBuffer({ resolveWithObject: true });
};
(async () => {
  const names = Object.keys(ART);
  if (process.argv[2]) {
    const cell = 200, cols = 8;
    const tiles = await Promise.all(names.map(async (k, i) => ({ input: await sharp((await png(k)).data).resize(180, 180, { fit: 'inside', withoutEnlargement: false }).png().toBuffer(), left: (i % cols) * cell + 10, top: Math.floor(i / cols) * cell + 10 })));
    const rows = Math.ceil(names.length / cols);
    await sharp({ create: { width: cols * cell, height: rows * cell, channels: 3, background: '#FFFFFF' } }).composite(tiles).png().toFile(process.argv[2]);
    return;
  }
  const dir = path.join(root, 'src/assets/effects');
  fs.mkdirSync(dir, { recursive: true });
  const made = await Promise.all(names.map(async k => { const { data, info } = await png(k); fs.writeFileSync(path.join(dir, `${k}.png`), data); return [k, (info.height / info.width).toFixed(3), data.length]; }));
  fs.writeFileSync(path.join(root, 'src/components/expression/effectPictures.ts'),
    `/** Made by scripts/effect-art.js. Do not edit. \`tall\` is height divided by width. */\nexport const EFFECT_PICTURES = {\n${made.map(([k, t]) => `  '${k}': { src: require('../../assets/effects/${k}.png') as number, tall: ${+t} },`).join('\n')}\n};\nexport type EffectPicture = keyof typeof EFFECT_PICTURES;\n`);
  console.log(made.length, 'pictures,', Math.round(made.reduce((a, m) => a + m[2], 0) / 1024), 'KB');
})();

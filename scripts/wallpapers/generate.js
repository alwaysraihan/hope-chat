/* Draws HopeChat's own chat wallpapers (original art, no stock). Run: node scripts/wallpapers/generate.js [id ...]
 * Rules: calm middle, low contrast against the base colour, detail at the edges, so bubbles stay easy to read. */
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const W = 1080, H = 2340;
const OUT = path.join(__dirname, '../../src/assets/wallpapers');
const rng = seed => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const svg = body => `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${body}</svg>`;
const lin = (id, stops, x2 = 0, y2 = 1) => `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join('')}</linearGradient>`;
const fill = f => `<rect width="${W}" height="${H}" fill="${f}"/>`;
const g = (x, y, r, s, body) => `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${r.toFixed(1)}) scale(${s})">${body}</g>`;

/* Soft mesh gradient: big fading blobs over a base. */
const mesh = (base, blobs) => `<defs>${blobs.map(([, , , , c, o = 1], i) => `<radialGradient id="m${i}">${[0, 0.2, 0.4, 0.6, 0.8, 1].map(t => `<stop offset="${t}" stop-color="${c}" stop-opacity="${(o * Math.cos((t * Math.PI) / 2) ** 2).toFixed(3)}"/>`).join('')}</radialGradient>`).join('')}</defs>${fill(base)}${blobs.map(([x, y, rx, ry], i) => `<ellipse cx="${x * W}" cy="${y * H}" rx="${rx * W * 1.6}" ry="${ry * W * 1.6}" fill="url(#m${i})"/>`).join('')}`;

/* Line doodles, drawn in a box of about 100 around 0,0. */
const D = {
  hoppi: '<path d="M0-34C24-34 38-18 38 2S22 34 0 34c-6 0-11-1-16-3l-16 8 4-17C-35 15-38 9-38 2-38-18-24-34 0-34Z"/><path d="M0-34C0-44 6-50 14-50M0-38C-3-46-9-49-15-47"/><path d="M-13-4v7M13-4v7M-9 14c5 6 13 6 18 0"/>',
  chithi: '<rect x="-38" y="-26" width="76" height="52" rx="8"/><path d="M-36-21 0 6 36-21"/><path d="M0 22c-8-6-10-9-10-13 0-5 7-7 10-2 3-5 10-3 10 2 0 4-2 7-10 13Z" transform="translate(0 -4) scale(.7)"/>',
  heart: '<path d="M0 30C-30 8-36-2-36-13-36-30-12-36 0-17 12-36 36-30 36-13 36-2 30 8 0 30Z"/>',
  bubble: '<path d="M-26-28H26A12 12 0 0 1 38-16V8A12 12 0 0 1 26 20H-4L-22 34V20H-26A12 12 0 0 1-38 8V-16A12 12 0 0 1-26-28Z"/><path d="M-16-4h.1M0-4h.1M16-4h.1" stroke-width="9"/>',
  mic: '<rect x="-12" y="-38" width="24" height="44" rx="12"/><path d="M-24-6a24 24 0 0 0 48 0M0 18v16M-13 34h26"/>',
  star: '<path d="M0-34 9-11 34-9 15 7 21 31 0 18-21 31-15 7-34-9-9-11Z"/>',
  moon: '<path d="M14-32A34 34 0 1 0 32 14 27 27 0 0 1 14-32Z"/><path d="M26-26l3 7 7 3-7 3-3 7-3-7-7-3 7-3Z"/>',
  cha: '<path d="M-26-10H22V12A20 20 0 0 1 2 32H-6A20 20 0 0 1-26 12ZM22-4h6a10 10 0 0 1 0 20h-7"/><path d="M-12-20c-5-6 5-9 0-16M6-20c-5-6 5-9 0-16"/>',
  rickshaw: '<circle cx="-24" cy="22" r="14"/><circle cx="30" cy="24" r="12"/><path d="M-24 22H2L30 24M30 24 20-10h-9M2 22-2-2h-34c0-20 10-32 28-32C2-34 6-22 6-12"/><path d="M-36-2v10h38"/>',
  kite: '<path d="M0-36 26-6 0 24-26-6ZM0-36V24M-26-6H26M0 24c10 6-8 10 2 18"/>',
  boat: '<path d="M-42 8C-24 22 24 22 42 8 34 28 20 32 0 32S-34 28-42 8ZM-4 14V-36C22-28 26-8 20 4H-4"/><path d="M-30 42c8-5 12 5 20 0s12 5 20 0 12 5 20 0"/>',
  shapla: '<path d="M0 22C-14 6-12-18 0-34 12-18 14 6 0 22ZM0 22C-22 18-32-2-30-20-16-14-6 0 0 22ZM0 22C22 18 32-2 30-20 16-14 6 0 0 22Z"/><path d="M-36 24c12 10 60 10 72 0"/>',
  ilish: '<path d="M-38 2C-20-22 12-22 28 0 12 22-20 24-38 2ZM28 0 44-16V16ZM-22-1h.1"/><path d="M-6-12c6 8 6 18 0 26M8-10c5 6 5 14 0 20"/>',
  note: '<circle cx="-16" cy="22" r="10"/><circle cx="20" cy="14" r="10"/><path d="M-6 22V-24L30-32V14M-6-12 30-20"/>',
  camera: '<rect x="-36" y="-20" width="72" height="48" rx="10"/><path d="M-14-20l6-11H8l6 11"/><circle cx="0" cy="4" r="13"/>',
  leaf: '<path d="M-28 28C-34-10-4-32 32-32 34 6 12 34-28 28ZM-28 28 10-10M-12 12l-2-16M0 0 18-2"/>',
  /* World doodles for the everyday patterns. */
  plane: '<path d="M-36 4 36-30 14 32 0 8ZM0 8 36-30"/>',
  phone: '<rect x="-19" y="-36" width="38" height="72" rx="8"/><path d="M-5 26H5"/>',
  gift: '<rect x="-32" y="-12" width="64" height="44" rx="5"/><path d="M-36-12H36M0-12V32M0-12C-26-14-22-38-8-32-2-29 0-20 0-12 0-20 2-29 8-32 22-38 26-14 0-12"/>',
  sun: '<circle r="15"/><path d="M0-25V-36M0 25V36M-25 0H-36M25 0H36M-18-18-26-26M18 18 26 26M-18 18-26 26M18-18 26-26"/>',
  cloud: '<path d="M-22 20A16 16 0 0 1-22-12 22 22 0 0 1 20-14 17 17 0 0 1 22 20Z"/>',
  pizza: '<path d="M-32-20C-12-32 12-32 32-20L0 36ZM-26-10C-10-18 10-18 26-10"/><circle cx="-7" cy="2" r="4"/><circle cx="8" cy="0" r="4"/><circle cx="0" cy="16" r="4"/>',
  ball: '<circle r="32"/><path d="M0-13 13-4 8 11H-8L-13-4ZM0-13V-32M13-4 30-10M8 11 19 26M-8 11-19 26M-13-4-30-10"/>',
  cat: '<path d="M-28-8V-34L-12-22H12L28-34V-8C34 16 18 30 0 30S-34 16-28-8Z"/><path d="M-11-2v5M11-2v5M-6 13c3 4 9 4 12 0M-40 8h14M26 8h14"/>',
  bulb: '<path d="M-12 18C-12 8-26 2-26-12A26 26 0 0 1 26-12C26 2 12 8 12 18ZM-10 26H10M-5 34H5"/>',
  book: '<path d="M0-20C-12-30-28-28-36-24V24C-28 20-12 18 0 28 12 18 28 20 36 24V-24C28-28 12-30 0-20ZM0-20V28"/>',
  key: '<circle cx="-18" r="15"/><path d="M-3 0H36V14M22 0V10"/>',
  bike: '<circle cx="-24" cy="12" r="15"/><circle cx="24" cy="12" r="15"/><path d="M-24 12-10-14H14L24 12M-10-14 2 12H-24M2 12 14-14M14-14 10-26H18M-16-20H-4"/>',
  smile: '<circle r="32"/><path d="M-11-9v6M11-9v6M-15 8C-8 20 8 20 15 8"/>',
  crown: '<path d="M-32 22V-18L-14 0 0-28 14 0 32-18V22Z"/>',
  flower: '<circle r="9"/><path d="M0-9C-16-34 16-34 0-9M9 0C34-16 34 16 9 0M0 9C16 34-16 34 0 9M-9 0C-34 16-34-16-9 0"/>',
  spark: '<path d="M0-22C2-6 6-2 22 0 6 2 2 6 0 22-2 6-6 2-22 0-6-2-2-6 0-22Z"/>',
};
const WORLD = ['plane', 'phone', 'gift', 'sun', 'cloud', 'pizza', 'ball', 'cat', 'bulb', 'book', 'key', 'bike', 'smile', 'crown', 'flower', 'heart', 'bubble', 'camera', 'note', 'cha', 'mic', 'star'];
const KEYS = Object.keys(D).filter(k => !WORLD.includes(k) || ['heart', 'bubble', 'camera', 'note', 'cha', 'mic', 'star'].includes(k));
function doodles({ color, opacity, seed, keys = KEYS, step = 176, scale = 1.12, width = 4.4 }) {
  const r = rng(seed); let out = ''; let row = 0; let last = [];
  for (let y = 40; y < H + step; y += step * 0.86, row++) {
    const now = [];
    for (let x = row % 2 ? -10 : step / 2 - 10, col = 0; x < W + step; x += step, col++) {
      let k; do k = keys[Math.floor(r() * keys.length)]; while (keys.length > 5 && (now.includes(k) || last[col] === k || last[col + 1] === k));
      now.push(k);
      out += g(x + (r() - 0.5) * 26, y + (r() - 0.5) * 26, (r() - 0.5) * 44, (scale * (0.88 + r() * 0.2)).toFixed(2), D[k]);
      out += g(x + step / 2, y + (r() - 0.5) * 50, 0, 1, r() > 0.5 ? '<circle r="4"/>' : '<path d="M-6 0H6M0-6V6"/>');
    }
    last = now;
  }
  return `<g fill="none" stroke="${color}" stroke-opacity="${opacity}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round">${out}</g>`;
}

/* Layered land or water. */
function ridge(y, amp, wave, phase, f, extra = 0) {
  let d = `M0 ${H}V${y}`;
  for (let x = 0; x <= W + 20; x += 20) d += `L${x} ${(y + Math.sin(x / wave + phase) * amp + Math.sin(x / (wave * 0.43) + phase * 2.1) * amp * extra).toFixed(1)}`;
  return `<path d="${d}V${H}Z" fill="${f}"/>`;
}
const petal = (len, w) => `M0 0C${w} ${-len * 0.35} ${w * 0.8} ${-len * 0.8} 0 ${-len}C${-w * 0.8} ${-len * 0.8} ${-w} ${-len * 0.35} 0 0Z`;
const ringOf = (n, r0, body, turn = 0) => Array.from({ length: n }, (_, i) => `<g transform="rotate(${(360 / n) * i + turn}) translate(0 ${-r0})">${body}</g>`).join('');

/* Alpona: hand-painted white rings, as on a Boishakh street. */
const alpona = (c, r) => `<g fill="none" stroke="${c}" stroke-width="7" stroke-linecap="round">
<circle r="${r * 0.12}"/>${ringOf(8, r * 0.14, `<path d="${petal(r * 0.2, r * 0.07)}"/>`)}<circle r="${r * 0.38}"/>
${ringOf(16, r * 0.4, `<path d="${petal(r * 0.17, r * 0.055)}" fill="${c}" fill-opacity=".35"/>`)}<circle r="${r * 0.61}" stroke-dasharray="2 20" stroke-width="12"/>
${ringOf(12, r * 0.65, `<path d="M${-r * 0.09} 0C${-r * 0.1} ${-r * 0.16} ${r * 0.1} ${-r * 0.16} ${r * 0.09} 0"/><path d="M0 ${-r * 0.02}C${r * 0.05} ${-r * 0.07} ${-r * 0.02} ${-r * 0.1} ${-r * 0.02} ${-r * 0.05}"/>`)}<circle r="${r * 0.82}"/>
${ringOf(24, r * 0.84, `<path d="${petal(r * 0.15, r * 0.045)}"/>`)}${ringOf(24, r * 1.03, '<circle r="7" fill="' + c + '" stroke="none"/>', 7.5)}</g>`;

/* Nakshi kantha: running stitches echoing around a lotus. */
function kantha(cols, bg) {
  let out = '';
  const cx = W / 2, cy = H * 0.5;
  for (let r = 130, i = 0; r < 1500; r += 34, i++) {
    let d = '';
    for (let a = 0; a <= 360; a += 3) { const t = (a * Math.PI) / 180, k = r * (1 + 0.075 * Math.cos(t * 8)); d += `${a ? 'L' : 'M'}${(cx + Math.sin(t) * k).toFixed(1)} ${(cy - Math.cos(t) * k).toFixed(1)}`; }
    out += `<path d="${d}Z" stroke="${cols[i % cols.length]}" stroke-dasharray="17 13" stroke-dashoffset="${(i * 11) % 30}" opacity="${i % 5 === 4 ? 0.62 : 0.34}"/>`;
  }
  const lotus = `<g transform="translate(${cx} ${cy})">${ringOf(8, 22, `<path d="${petal(88, 34)}" stroke="${cols[0]}" stroke-dasharray="12 8" opacity=".6"/>`)}</g>`;
  return `${fill(bg)}<g fill="none" stroke-width="5" stroke-linecap="round">${out}${lotus}</g>`;
}

/* Jamdani: stepped flowers floating on fine cloth. */
function jamdani(bg, c, accent) {
  const px = 9; const M = ['...#...', '..#.#..', '.#.#.#.', '#.#o#.#', '.#.#.#.', '..#.#..', '...#...'];
  const buti = M.flatMap((l, y) => [...l].map((ch, x) => (ch === '.' ? '' : `<rect x="${(x - 3.5) * px}" y="${(y - 3.5) * px}" width="${px - 1.5}" height="${px - 1.5}" fill="${ch === 'o' ? accent : c}"/>`))).join('');
  let out = '';
  for (let y = 0, r = 0; y < H + 90; y += 78, r++) for (let x = r % 2 ? 0 : 78; x < W + 90; x += 156) out += `<g transform="translate(${x} ${y})" opacity=".5">${buti}</g>`;
  let border = '';
  for (const x0 of [0, W]) for (let y = 0; y < H; y += 72) border += `<g transform="translate(${x0} ${y + 36})"><path d="M0-34 34 0 0 34-34 0Z" fill="${c}" opacity=".55"/><path d="M0-18 18 0 0 18-18 0Z" fill="${accent}" opacity=".8"/></g>`;
  let weave = ''; for (let y = 0; y < H; y += 6) weave += `M0 ${y}H${W}`;
  return `${fill(bg)}<path d="${weave}" stroke="${c}" stroke-width="1" opacity=".1"/>${out}${border}`;
}

/* Rickshaw art: bold painted flowers in the corners. */
const flower = (p1, p2, mid, s) => `<g transform="scale(${s})">${ringOf(10, 26, `<path d="${petal(98, 42)}" fill="${p1}"/>`)}${ringOf(10, 22, `<path d="${petal(70, 27)}" fill="${p2}"/>`, 18)}${ringOf(10, 26, `<path d="M0 0V-58" stroke="${p1}" stroke-width="3"/>`)}<circle r="28" fill="${mid}"/>${ringOf(9, 16, '<circle r="4" fill="' + p1 + '"/>')}</g>`;
const leafy = (c, vein, s, r) => `<g transform="rotate(${r}) scale(${s})"><path d="${petal(190, 58)}" fill="${c}"/><path d="M0-8V-172M0-60l26-24M0-60l-26-24M0-104l22-20M0-104l-22-20" stroke="${vein}" stroke-width="4" fill="none" stroke-linecap="round"/></g>`;
const bouquet = pal => `${[-70, -38, 0, 38, 72, 110, 150, 205, 250].map((r, i) => leafy(pal.leaf[i % 2], pal.vein, 1.35 + (i % 3) * 0.16, r)).join('')}${flower(pal.p[0], pal.p[1], pal.mid, 1.55)}<g transform="translate(200 -118)">${flower(pal.p[2], pal.p[3], pal.mid, 0.86)}</g><g transform="translate(-196 -92)">${flower(pal.p[3], pal.p[0], pal.mid, 0.78)}</g>`;

const pads = (r, cols) => Array.from({ length: 13 }, () => { const x = r() * W, y = H * (0.06 + r() * 0.92), s = 90 + r() * 110; return `<g transform="translate(${x.toFixed(0)} ${y.toFixed(0)}) scale(1 .62) rotate(${(r() * 360).toFixed(0)})"><path d="M0 0 ${(s * 0.98).toFixed(0)} ${(-s * 0.2).toFixed(0)}A${s.toFixed(0)} ${s.toFixed(0)} 0 1 0 ${(s * 0.98).toFixed(0)} ${(s * 0.2).toFixed(0)}Z" fill="${cols[Math.floor(r() * cols.length)]}"/>${ringOf(7, 8, `<path d="M0 0V${(-s * 0.72).toFixed(0)}" stroke="#fff" stroke-opacity=".28" stroke-width="3"/>`, 30)}</g>`; }).join('');
const waterlily = (s, a, b) => `<g transform="scale(${s})">${[-78, 78, -54, 54, -28, 28, 0].map((r, i) => `<path d="${petal(124 - Math.abs(r) * 0.42, 31)}" transform="rotate(${r})" fill="${i % 2 ? a : b}"/>`).join('')}<ellipse cy="-14" rx="24" ry="13" fill="#F5B83D"/></g>`;

/* Shiuli: five notched petals set like a pinwheel around an orange heart. */
const shiuliFlower = `${ringOf(5, 8, '<path d="M-4 0C-22-16-27-44-17-60-11-67-4-66 0-61 6-67 14-66 19-58 27-42 17-14 4 0Z" fill="#FFFFFF"/><path d="M0-8C-3-22-3-34 0-46" stroke="#F3D9E2" stroke-width="2.5" fill="none" stroke-linecap="round"/>')}<circle r="14" fill="#F9812A"/><circle r="6" fill="#D95F10"/>`;

/* Painted owl mask, as carried in the Boishakh morning procession. */
const owl = `<g stroke-linejoin="round" stroke-linecap="round"><path d="M-120-150C-150-60-160 60-96 140-50 192 50 192 96 140 160 60 150-60 120-150 84-128 40-122 0-122S-84-128-120-150Z" fill="#F6B32C"/><path d="M-120-150C-104-100-70-86-34-92L0-60 34-92C70-86 104-100 120-150 84-128 40-122 0-122S-84-128-120-150Z" fill="#C8202F"/>
${[-56, 56].map(x => `<g transform="translate(${x} -20)"><circle r="54" fill="#FFF7E8"/>${ringOf(14, 40, `<path d="${petal(15, 6)}" fill="#C8202F"/>`)}<circle r="31" fill="#177E72"/><circle r="17" fill="#1C1B22"/><circle cx="-6" cy="-6" r="5" fill="#fff"/></g>`).join('')}
<path d="M-17 4H17L0 48Z" fill="#E4572E"/>${[0, 1, 2].map(r => Array.from({ length: 5 - r }, (_, i) => `<path d="M${(i - (4 - r) / 2) * 40 - 17} ${70 + r * 32}a17 20 0 0 0 34 0Z" fill="${['#C8202F', '#177E72', '#FFF7E8'][(i + r) % 3]}"/>`).join('')).join('')}</g>`;
/* Palm-leaf hand fan with a painted rim. */
const fan = `<g><path d="M-9 80H9L15 300H-15Z" fill="#9A5B2B"/><circle r="128" fill="#C8202F"/><circle r="110" fill="#FFF3DC"/>${ringOf(24, 92, `<path d="${petal(24, 10)}" fill="#177E72"/>`)}<circle r="80" fill="#F6B32C"/>${ringOf(12, 30, `<path d="${petal(46, 17)}" fill="#C8202F"/>`)}<circle r="26" fill="#FFF3DC"/><circle r="13" fill="#177E72"/></g>`;
/* Paper pennants on a sagging string. */
const pennants = (y, sag, n, cols) => { let o = `<path d="M-20 ${y}Q540 ${y + sag * 2} 1100 ${y}" fill="none" stroke="#9A5B2B" stroke-width="5"/>`; for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, x = -20 + 1120 * t, yy = y + 4 * sag * t * (1 - t), a = (Math.atan((4 * sag * (1 - 2 * t)) / 1120) * 180) / Math.PI; o += `<g transform="translate(${x.toFixed(0)} ${yy.toFixed(0)}) rotate(${a.toFixed(1)})"><path d="M-37 0H37V62L18 84 0 62-18 84-37 62Z" fill="${cols[i % cols.length]}"/><circle cy="32" r="11" fill="#FFF6E6"/></g>`; } return o; };

/* Krishnachura: fern leaves and flame-red flowers. */
const fern = (n, len, c1, c2) => Array.from({ length: n }, (_, i) => { const t = i / (n - 1), y = -t * len, k = 62 * (1 - t * 0.62); return `<path d="M0 ${y.toFixed(0)}l${k.toFixed(0)} ${(-k * 0.42).toFixed(0)}M0 ${y.toFixed(0)}l${(-k).toFixed(0)} ${(-k * 0.42).toFixed(0)}" stroke="${i % 2 ? c1 : c2}" stroke-width="13"/>`; }).join('') + `<path d="M0 20V${-len - 14}" stroke="${c1}" stroke-width="6"/>`;
const flame = `${ringOf(5, 6, `<path d="${petal(66, 34)}" fill="#E8391F"/><path d="M0-10V-48" stroke="#FF8A5B" stroke-width="4" stroke-linecap="round"/>`)}<g transform="rotate(36)"><path d="${petal(60, 28)}" fill="#FFD9A0"/></g>${ringOf(7, 0, '<path d="M0 0Q8-24 3-42" stroke="#9E1B12" stroke-width="3" fill="none"/><circle cx="3" cy="-43" r="5" fill="#FFC94D"/>', 12)}`;

/* Kash: a bending stem with a soft white plume. */
const kash = (h, lean, seed) => { const r = rng(seed); const top = [lean, -h]; const at = t => [2 * (1 - t) * t * lean * 0.15 + t * t * top[0], -(2 * (1 - t) * t * h * 0.62 + t * t * h)]; let o = `<path d="M0 0Q${(lean * 0.15).toFixed(0)} ${(-h * 0.62).toFixed(0)} ${top[0].toFixed(0)} ${top[1].toFixed(0)}" stroke="#7FA05A" stroke-width="6" fill="none"/>`; for (let i = 0; i < 64; i++) { const t = 0.56 + (i / 64) * 0.46, [x, y] = at(t), l = 74 * Math.sin(Math.min(1, (1.04 - t) / 0.3) * 1.5) + 12, side = i % 2 ? 1 : -1; o += `<path d="M${x.toFixed(0)} ${y.toFixed(0)}q${(side * l * 0.3).toFixed(0)} ${(-l * 0.72).toFixed(0)} ${(side * l * (0.34 + r() * 0.3) + lean * 0.12).toFixed(0)} ${(-l * (0.75 + r() * 0.3)).toFixed(0)}" stroke="${r() > 0.35 ? '#FFFFFF' : '#EFE6DC'}" stroke-width="${(5 + r() * 5).toFixed(1)}" fill="none" opacity=".92"/>`; } return `<g stroke-linecap="round">${o}</g>`; };
const puff = (x, y, s, o) => `<g transform="translate(${x} ${y}) scale(${s})" fill="#fff" opacity="${o}"><ellipse rx="190" ry="52"/><circle cx="-80" cy="-34" r="66"/><circle cx="14" cy="-62" r="88"/><circle cx="104" cy="-26" r="58"/></g>`;
const palm = (h, lean) => `<path d="M-13 0Q${lean * 0.2} ${-h * 0.6} ${lean - 6} ${-h}H${lean + 6}Q${lean * 0.2 + 22} ${-h * 0.6} 15 0Z"/><g transform="translate(${lean} ${-h})">${[-98, -66, -30, 8, 44, 78, 106].map(a => `<path d="M0 0C30-60 24-130 0-190-8-130-22-60 0 0Z" transform="rotate(${a})"/>`).join('')}</g>`;
const dove = '<path d="M-70 6C-40-8-22-6-8 2-18-34-8-66 26-92 24-58 36-30 40-10 54-20 72-18 82-6L100 0 82 6C70 34 30 42-4 30-30 24-52 18-70 6Z"/>';

const ART = {
  hoppi: () => svg(`<defs>${lin('a', [[0, '#FFF3F7'], [0.55, '#FFE9F1'], [1, '#FFE1EC']], 0.6)}</defs>${fill('url(#a)')}${doodles({ color: '#FF4E8C', opacity: 0.2, seed: 7 })}`),
  'hoppi-night': () => svg(`<defs>${lin('a', [[0, '#17141F'], [0.6, '#15131D'], [1, '#1F1524']], 0.6)}</defs>${fill('url(#a)')}${doodles({ color: '#FF8FB5', opacity: 0.17, seed: 7 })}`),
  chithi: () => svg(`${fill('#FBF3E4')}<g stroke="#D9C6A5" stroke-opacity=".45" stroke-width="2">${Array.from({ length: 34 }, (_, i) => `<path d="M0 ${i * 72 + 30}H${W}"/>`).join('')}</g><path d="M112 0V${H}" stroke="#E58A9F" stroke-opacity=".45" stroke-width="3"/>${doodles({ color: '#9A6B3F', opacity: 0.17, seed: 21, keys: ['chithi', 'heart', 'leaf', 'spark', 'shapla', 'hoppi'], step: 236, scale: 1.35 })}`),
  aurora: () => svg(mesh('#FFE3EE', [[0.05, 0.05, 0.75, 0.6, '#FFC2D9'], [1, 0.18, 0.7, 0.7, '#E3D2FF'], [0.1, 0.55, 0.7, 0.7, '#FFE2C9'], [0.95, 0.68, 0.7, 0.7, '#FFBAD3'], [0.3, 1, 0.8, 0.55, '#D6DCFF']])),
  'aurora-night': () => svg(mesh('#14111F', [[0.05, 0.08, 0.7, 0.6, '#5B1E48', 0.9], [1, 0.3, 0.65, 0.75, '#2B2368'], [0.05, 0.66, 0.65, 0.65, '#1B2B5A', 0.9], [0.9, 0.95, 0.75, 0.6, '#5A1C45', 0.85]])),
  mint: () => svg(mesh('#DFF5EE', [[0, 0.1, 0.7, 0.7, '#BFEBDD'], [1, 0.3, 0.65, 0.7, '#D9F0FF'], [0.1, 0.72, 0.7, 0.7, '#E6F7D9'], [1, 0.95, 0.75, 0.6, '#B5E6DA']])),
  sunset: () => svg(`<defs>${lin('s', [[0, '#FFD9B8'], [0.42, '#FFC3BF'], [0.7, '#FFB3C9'], [1, '#E8A6D0']])}<radialGradient id="u"><stop offset="0" stop-color="#FFF6E0"/><stop offset=".34" stop-color="#FFE7C2" stop-opacity=".85"/><stop offset="1" stop-color="#FFE0C0" stop-opacity="0"/></radialGradient></defs>${fill('url(#s)')}<circle cx="540" cy="1500" r="420" fill="url(#u)"/><circle cx="540" cy="1500" r="128" fill="#FFF3D9"/>${ridge(1640, 26, 210, 0.6, '#F49DB9', 0.4)}${ridge(1800, 34, 260, 2.4, '#E486AE', 0.4)}${ridge(1980, 30, 190, 4.1, '#CC6F9F', 0.35)}${ridge(2150, 26, 240, 1.2, '#A9568B', 0.3)}`),
  padma: () => { const r = rng(5); let w = ''; for (let i = 0; i < 70; i++) { const y = 1430 + r() * 880, l = 40 + ((y - 1400) / 900) * 170; w += `<path d="M${(r() * W).toFixed(0)} ${y.toFixed(0)}h${l.toFixed(0)}" stroke-width="${(3 + (y - 1400) / 200).toFixed(1)}"/>`; }
    const boat = '<path d="M-150 0C-90 46 90 46 160-14 120 74 60 84 0 84S-110 66-150 0Z" fill="#1D5B86"/><path d="M-12 18V-210C98-176 122-76 96 4H-12Z" fill="#F7FBFF"/><path d="M-20 24V-216" stroke="#1D5B86" stroke-width="8"/><path d="M-78 14c4-40 60-40 64 2Z" fill="#2F78A8"/>';
    return svg(`<defs>${lin('s', [[0, '#CDE9FF'], [0.45, '#E3F3FF'], [0.6, '#F3F8FA']])}${lin('w', [[0, '#BFE0F5'], [1, '#7FBBE0']])}</defs>${fill('url(#s)')}<circle cx="800" cy="1190" r="92" fill="#FFF4D6"/>${ridge(1370, 14, 170, 1, '#A9D0DC', 0.8)}<rect y="1400" width="${W}" height="${H}" fill="url(#w)"/><g stroke="#fff" stroke-opacity=".5" stroke-linecap="round">${w}</g><g transform="translate(330 1640) scale(1.1)">${boat}</g><g transform="translate(850 1470) scale(.42)">${boat}</g>`); },
  shapla: () => { const r = rng(12); return svg(`<defs>${lin('s', [[0, '#DDF1E8'], [1, '#BFE2D6']])}</defs>${fill('url(#s)')}<g opacity=".62">${pads(r, ['#A8D6C4', '#97CCB8', '#B4DDCB'])}</g><g opacity=".95">${[[170, 520, 1.1], [900, 900, 0.95], [260, 1560, 0.95], [860, 2080, 1.45]].map(([x, y, s]) => g(x, y, 0, 1, waterlily(s, '#FFFFFF', '#FBE3EC'))).join('')}</g>`); },
  monsoon: () => { const r = rng(3); let d = ''; for (let i = 0; i < 260; i++) { const x = r() * (W + 300) - 100, y = r() * H, l = 40 + r() * 90; d += `<path d="M${x.toFixed(0)} ${y.toFixed(0)}l${(-l * 0.2).toFixed(0)} ${l.toFixed(0)}" stroke-opacity="${(0.1 + r() * 0.24).toFixed(2)}"/>`; }
    return svg(`<defs>${lin('s', [[0, '#2C3D50'], [0.6, '#40566B'], [1, '#33505A']])}</defs>${fill('url(#s)')}${ridge(1500, 60, 230, 0.4, '#38505F', 0.5)}${ridge(1720, 54, 280, 2.2, '#2F4A53', 0.5)}${ridge(1960, 44, 210, 4.4, '#264244', 0.5)}<g stroke="#D5E6F2" stroke-width="3" stroke-linecap="round">${d}</g>`); },
  cha: () => { let rows = ''; for (let k = 0; k < 9; k++) rows += ridge(1240 + k * 128, 34 + k * 3, 260 - k * 8, k * 1.25, ['#BFDDA8', '#AFD398', '#9FC888', '#8FBC79', '#80B06C', '#71A35F', '#639553', '#568748', '#4A793E'][k], 0.35) + `<g opacity=".28">${Array.from({ length: 28 }, (_, i) => { const x = i * 40 + (k % 2) * 20; const y = 1262 + k * 128 + Math.sin(x / (260 - k * 8) + k * 1.25) * (34 + k * 3); return `<ellipse cx="${x}" cy="${y.toFixed(0)}" rx="18" ry="12" fill="#fff"/>`; }).join('')}</g>`;
    return svg(`<defs>${lin('s', [[0, '#EAF6E6'], [0.5, '#F8FBE8'], [1, '#F8FBE8']])}</defs>${fill('url(#s)')}<circle cx="250" cy="830" r="96" fill="#FFF0C2"/>${ridge(1080, 90, 200, 1.2, '#DCECD2', 0.5)}${rows}`); },
  alpona: () => svg(`<defs>${lin('s', [[0, '#FFF7EA'], [1, '#FFEBD6']])}</defs>${fill('url(#s)')}<g opacity=".34">${g(W, 150, 0, 1, alpona('#C8102E', 470))}${g(0, 2180, 0, 1, alpona('#C8102E', 520))}</g><g opacity=".2">${g(90, 1060, 0, 1, alpona('#C8102E', 250))}${g(960, 1420, 0, 1, alpona('#C8102E', 280))}</g>`),
  eid: () => { const r = rng(9); let st = ''; for (let i = 0; i < 90; i++) st += `<g transform="translate(${(r() * W).toFixed(0)} ${(r() * 1700).toFixed(0)}) scale(${(0.18 + r() * 0.5).toFixed(2)})" opacity="${(0.25 + r() * 0.55).toFixed(2)}">${D.spark}</g>`;
    const dome = (x, s, c) => `<g transform="translate(${x} ${H}) scale(${s})" fill="${c}"><path d="M-150 0V-230C-190-330-60-400 0-470 60-400 190-330 150-230V0Z"/><rect x="-4" y="-530" width="8" height="70"/><path d="M-240 0V-520l28-60 28 60V0ZM184 0V-520l28-60 28 60V0Z"/><rect x="-250" y="-440" width="76" height="14"/><rect x="174" y="-440" width="76" height="14"/></g>`;
    const lamp = (x, l, s) => `<g transform="translate(${x} 0)"><path d="M0 0V${l}" stroke="#E3BC5E" stroke-width="3" opacity=".7"/><g transform="translate(0 ${l}) scale(${s})"><path d="M-22 0H22L34 26V84L0 118-34 84V26Z" fill="#E3BC5E" opacity=".85"/><path d="M-20 32H20V80L0 100-20 80Z" fill="#FFF3C4"/></g></g>`;
    return svg(`<defs>${lin('s', [[0, '#0A2F2B'], [0.6, '#0F4A42'], [1, '#17665A']])}</defs>${fill('url(#s)')}<g fill="#F4DFA0">${st}</g><path d="M850 330A150 150 0 1 0 960 560 122 122 0 0 1 850 330Z" fill="#F1D58A"/>${lamp(130, 250, 1)}${lamp(290, 130, 0.72)}<g opacity=".55">${dome(180, 0.95, '#0C3A34')}${dome(930, 0.85, '#0C3A34')}</g>${dome(540, 1.25, '#09302B')}`); },
  falgun: () => { const r = rng(31); const fl = s => `<g transform="scale(${s})">${ringOf(14, 8, `<path d="${petal(62, 17)}" fill="#F59E0B"/>`)}${ringOf(12, 6, `<path d="${petal(44, 14)}" fill="#FBBF24"/>`, 13)}${ringOf(8, 3, `<path d="${petal(24, 10)}" fill="#FDE68A"/>`, 7)}</g>`; let o = '';
    for (const x of [30, 200, 880, 1050]) { const n = x === 200 || x === 880 ? 5 : 11; for (let i = 0; i < n; i++) o += g(x + Math.sin(i) * 10, 20 + i * 108, r() * 60, 1, fl(0.92)); }
    let p = ''; for (let i = 0; i < 26; i++) p += g(r() * W, 700 + r() * 1600, r() * 360, 1, `<path d="${petal(46, 15)}" fill="#F59E0B" opacity="${(0.25 + r() * 0.35).toFixed(2)}"/>`);
    return svg(`<defs>${lin('s', [[0, '#FFF1C2'], [1, '#FFE6A3']])}</defs>${fill('url(#s)')}${p}<g opacity=".8">${o}</g>`); },
  shiuli: () => { const r = rng(44); let o = ''; const pts = [];
    for (let i = 0; i < 400 && pts.length < 40; i++) { const x = r() * W, y = r() * H; if (pts.every(([a, b]) => Math.hypot(a - x, b - y) > 190)) { pts.push([x, y]); o += g(x, y, r() * 360, (0.62 + r() * 0.6).toFixed(2), shiuliFlower); } }
    return svg(`<defs>${lin('s', [[0, '#FFEAF0'], [1, '#FFD9E4']])}<filter id="sh"><feDropShadow dx="0" dy="6" stdDeviation="8" flood-color="#C2185B" flood-opacity=".14"/></filter></defs>${fill('url(#s)')}<g filter="url(#sh)">${o}</g>`); },
  boishakh: () => svg(`<defs>${lin('s', [[0, '#FFF8EA'], [0.6, '#FFF0DA'], [1, '#FFE2BF']])}</defs>${fill('url(#s)')}<g opacity=".1">${g(540, 1130, 0, 1, alpona('#C8102E', 400))}</g>
${pennants(300, 62, 13, ['#C8202F', '#F6B32C', '#177E72', '#E4572E'])}<g transform="translate(540 2440)" opacity=".42"><circle r="640" fill="#F6B32C" opacity=".5"/><circle r="560" fill="#D8412F"/>${alpona('#FFF3DC', 500)}</g>
<g opacity=".88">${g(168, 1800, -9, 0.98, owl)}${g(930, 1760, 14, 0.86, fan)}</g>${[[90, 700, 0.42], [985, 640, 0.5], [985, 1330, 0.4], [80, 1350, 0.46]].map(([x, y, k]) => `<g opacity=".3">${g(x, y, 0, k, alpona('#C8102E', 250))}</g>`).join('')}`),
  krishnachura: () => { const r = rng(15); const spray = (x, y, turn, k) => g(x, y, turn, k, `<g stroke-linecap="round" fill="none">${[[-60, 420], [-24, 520], [14, 480], [52, 400]].map(([a, l]) => `<g transform="rotate(${a})">${fern(17, l, '#5E9C4B', '#7DB85F')}</g>`).join('')}</g>${[[0, -30, 1.5], [96, -128, 1.2], [-104, -118, 1.25], [18, -224, 1.15], [150, -10, 1], [-150, 4, 0.95], [-70, -260, 0.85], [120, -270, 0.8]].map(([fx, fy, fk], i) => g(fx, fy, i * 47, fk, flame)).join('')}`);
    let p = ''; for (let i = 0; i < 24; i++) p += g(60 + r() * 960, 760 + r() * 1100, r() * 360, (0.4 + r() * 0.35).toFixed(2), `<path d="${petal(66, 34)}" fill="#E8391F" opacity="${(0.2 + r() * 0.3).toFixed(2)}"/>`);
    return svg(`<defs>${lin('s', [[0, '#FFF6EA'], [0.6, '#FFEBDD'], [1, '#FFDCCB']])}</defs>${fill('url(#s)')}${p}${spray(40, 210, 152, 1)}${spray(1060, 330, 212, 0.8)}${spray(1050, 2230, -34, 1.02)}${spray(20, 2300, 36, 0.72)}`); },
  kash: () => { const r = rng(28); let back = '', front = ''; for (let i = 0; i < 15; i++) back += g(i * 80 - 20, 2360, 0, 1, kash(560 + r() * 260, 60 + r() * 70, i + 3)); for (let i = 0; i < 11; i++) front += g(i * 112 - 60, 2380, 0, 1.12, kash(360 + r() * 260, 70 + r() * 80, i + 40));
    return svg(`<defs>${lin('s', [[0, '#8CC6F2'], [0.5, '#BFE0F8'], [0.85, '#EAF5FB']])}</defs>${fill('url(#s)')}${puff(250, 520, 1, 0.75)}${puff(860, 800, 0.8, 0.62)}${puff(180, 1180, 0.62, 0.5)}${puff(900, 1330, 0.5, 0.45)}${ridge(2050, 22, 260, 1, '#C5DDAA', 0.5)}<g opacity=".72">${back}</g>${ridge(2240, 16, 210, 3, '#9CC07A', 0.5)}${front}`); },
  jonaki: () => { const r = rng(52); let f = ''; for (let i = 0; i < 46; i++) { const x = r() * W, y = 620 + r() * 1560, k = 0.45 + r() * 0.9; f += `<g transform="translate(${x.toFixed(0)} ${y.toFixed(0)}) scale(${k.toFixed(2)})"><circle r="44" fill="url(#gl)"/><circle r="6" fill="#FFF7B8"/></g>`; }
    const hut = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M-150 0V-96H150V0ZM-196-84C-120-120-90-190-70-214H70C90-190 120-120 196-84Z" fill="#061A20"/><rect x="-32" y="-74" width="42" height="46" rx="4" fill="#FFC766" opacity=".9"/></g>`;
    return svg(`<defs>${lin('s', [[0, '#0B1F3A'], [0.55, '#12394B'], [1, '#17504F']])}<radialGradient id="gl"><stop offset="0" stop-color="#F6F08A" stop-opacity=".75"/><stop offset="1" stop-color="#D6F06A" stop-opacity="0"/></radialGradient></defs>${fill('url(#s)')}${Array.from({ length: 80 }, () => `<circle cx="${(r() * W).toFixed(0)}" cy="${(r() * 1200).toFixed(0)}" r="${(1 + r() * 2.2).toFixed(1)}" fill="#fff" opacity="${(0.25 + r() * 0.5).toFixed(2)}"/>`).join('')}<circle cx="800" cy="500" r="190" fill="#FFF3CC" opacity=".08"/><circle cx="800" cy="500" r="104" fill="#FBEFC6"/>${ridge(1880, 34, 240, 1, '#0F3740', 0.6)}<g fill="#0B2A33">${g(140, 1960, 0, 1.15, palm(520, 60))}${g(300, 1990, 0, 0.8, palm(480, -50))}${g(990, 1950, 0, 1.05, palm(560, -70))}</g>${hut(720, 2010, 0.9)}${ridge(1998, 18, 200, 2.6, '#061A20', 0.6)}${f}`); },
  bijoy: () => { const r = rng(16); let gr = ''; for (let i = 0; i < 150; i++) { const x = r() * W, h = 70 + r() * 170, b = (r() - 0.5) * 80; gr += `<path d="M${x.toFixed(0)} 2360q${(b * 0.2).toFixed(0)} ${(-h * 0.7).toFixed(0)} ${b.toFixed(0)} ${(-h).toFixed(0)}" stroke="${r() > 0.5 ? '#04351F' : '#06422A'}" stroke-width="${(7 + r() * 7).toFixed(0)}" fill="none"/>`; }
    return svg(`<defs>${lin('s', [[0, '#0A5A3C'], [0.6, '#0B6B47'], [1, '#0A5236']])}<radialGradient id="h"><stop offset=".55" stop-color="#E1303F" stop-opacity=".35"/><stop offset="1" stop-color="#E1303F" stop-opacity="0"/></radialGradient></defs>${fill('url(#s)')}<circle cx="540" cy="1720" r="620" fill="url(#h)"/><circle cx="540" cy="1720" r="350" fill="#D32A3A"/>${ridge(1900, 40, 240, 0.8, '#08482F', 0.5)}${ridge(2070, 30, 200, 3, '#063B26', 0.5)}<g fill="#FFFFFF">${[[250, 620, -12, 1, 0.9], [560, 470, -20, 0.72, 0.75], [820, 700, -8, 0.86, 0.85], [420, 930, -16, 0.55, 0.6], [900, 1080, -14, 0.5, 0.55], [150, 1130, -10, 0.46, 0.5]].map(([x, y, t, k, o]) => `<g opacity="${o}">${g(x, y, t, k, dove)}</g>`).join('')}</g><g stroke-linecap="round">${gr}</g>`); },
  nakshi: () => svg(kantha(['#C2344D', '#2F6F8F', '#D08A1D', '#3F7D4E'], '#FBF4E8')),
  jamdani: () => svg(jamdani('#1D2A52', '#8FA3E0', '#F0C36A')),
  rickshaw: () => { const pal = { leaf: ['#2FA08A', '#1F8A76'], vein: '#BDEBDD', p: ['#F0447F', '#FF9BBE', '#F5A524', '#FFD666'], mid: '#FFE9A8' };
    return svg(`<defs><radialGradient id="s" cx=".5" cy=".5" r=".75"><stop offset="0" stop-color="#12665F"/><stop offset="1" stop-color="#0B4A47"/></radialGradient></defs>${fill('url(#s)')}<g opacity=".07" fill="none" stroke="#fff" stroke-width="5">${Array.from({ length: 26 }, (_, i) => `<circle cx="540" cy="1170" r="${120 + i * 62}"/>`).join('')}</g><g opacity=".9">${g(60, 150, 135, 1.05, bouquet(pal))}${g(1030, 2220, -40, 1.15, bouquet(pal))}</g><g opacity=".5">${g(1070, 260, 215, 0.55, bouquet(pal))}${g(10, 2060, 40, 0.55, bouquet(pal))}</g>`); },
  /* ── Popular: the everyday messenger styles, drawn by us ── */
  classic: () => svg(`${fill('#EFE7DD')}${doodles({ color: '#8A7A62', opacity: 0.2, seed: 101, keys: WORLD, step: 150, scale: 0.98, width: 4 })}`),
  'classic-dark': () => svg(`${fill('#0E1418')}${doodles({ color: '#AEBFC7', opacity: 0.1, seed: 101, keys: WORLD, step: 150, scale: 0.98, width: 4 })}`),
  meadow: () => svg(`${mesh('#C9DFA8', [[0, 0.05, 0.7, 0.7, '#E7E9A6'], [1, 0.25, 0.7, 0.75, '#9CCB9A'], [0, 0.6, 0.7, 0.75, '#8FC5A4'], [1, 0.85, 0.75, 0.7, '#DDE5A0']])}${doodles({ color: '#2F6B45', opacity: 0.18, seed: 57, keys: WORLD, step: 162, scale: 1.02, width: 4 })}`),
  sky: () => svg(`${mesh('#BFE0FA', [[0, 0.05, 0.75, 0.7, '#E2F3FF'], [1, 0.3, 0.7, 0.75, '#9CCBF5'], [0, 0.65, 0.7, 0.75, '#B9D3FB'], [1, 0.95, 0.75, 0.6, '#D5ECFF']])}${doodles({ color: '#1F6FB2', opacity: 0.16, seed: 83, keys: WORLD, step: 162, scale: 1.02, width: 4 })}`),
  hearts: () => { const r = rng(66); let o = ''; for (let i = 0; i < 120; i++) { const y = r() * H; o += g(r() * W, y, (r() - 0.5) * 50, (0.25 + r() * r() * 1.5).toFixed(2), `<path d="M0 30C-30 8-36-2-36-13-36-30-12-36 0-17 12-36 36-30 36-13 36-2 30 8 0 30Z" fill="${['#FF7FA8', '#FF4E8C', '#FFFFFF'][i % 3]}" opacity="${(0.18 + r() * 0.3).toFixed(2)}"/>`); }
    return svg(`<defs>${lin('s', [[0, '#FFD3E1'], [1, '#FFB4CC']], 0.4)}</defs>${fill('url(#s)')}${o}`); },
  violet: () => svg(mesh('#6A5AE0', [[0, 0, 0.8, 0.75, '#8E7BFF'], [1, 0.25, 0.75, 0.8, '#4B4ACF'], [0, 0.65, 0.75, 0.8, '#A45BE0'], [1, 1, 0.8, 0.7, '#E0609F']])),
  ocean: () => svg(mesh('#1477D4', [[0, 0, 0.8, 0.75, '#2FB5F0'], [1, 0.3, 0.75, 0.8, '#0F5FC4'], [0, 0.7, 0.75, 0.8, '#1A8FD8'], [1, 1, 0.8, 0.7, '#0B3F9A']])),
  coral: () => svg(mesh('#FFAE96', [[0, 0, 0.8, 0.75, '#FFD08A'], [1, 0.3, 0.75, 0.8, '#FF9A9E'], [0, 0.7, 0.75, 0.8, '#FFB199'], [1, 1, 0.8, 0.7, '#F78CB0']])),
  graphite: () => svg(mesh('#17181C', [[0.1, 0.05, 0.9, 0.8, '#2A2C33'], [1, 0.9, 0.8, 0.8, '#22242B']])),
  black: () => svg(fill('#000000')),
  mountains: () => svg(`<defs>${lin('s', [[0, '#8FB8DE'], [0.4, '#C9DDEE'], [0.62, '#F6E3D3']])}</defs>${fill('url(#s)')}<circle cx="760" cy="980" r="84" fill="#FFF6E6"/>${[[1180, 190, '#B4C8DC', 9], [1380, 170, '#8FAAC6', 23], [1600, 150, '#6484A6', 5], [1840, 130, '#436485', 71], [2080, 110, '#2B4A69', 37]].map(([y, a, c, seed]) => { const r = rng(seed); let d = `M0 ${H}V${y}`; let x = 0; let up = r() > 0.5; while (x < W) { x += 90 + r() * 150; d += `L${x.toFixed(0)} ${(y + (up ? -1 : 0.35) * a * (0.5 + r() * 0.6)).toFixed(0)}`; up = !up; } return `<path d="${d}L${W + 200} ${H}Z" fill="${c}"/>`; }).join('')}`),
  city: () => { const r = rng(18); const row = (base, c, win, minH, maxH) => { let o = ''; for (let x = -20; x < W;) { const w = 80 + r() * 90, h = minH + r() * (maxH - minH); o += `<rect x="${x.toFixed(0)}" y="${(base - h).toFixed(0)}" width="${w.toFixed(0)}" height="${(h + H).toFixed(0)}" fill="${c}"/>`; if (win) for (let wy = base - h + 26; wy < H; wy += 40) for (let wx = x + 14; wx < x + w - 20; wx += 26) if (r() > 0.62) o += `<rect x="${wx.toFixed(0)}" y="${wy.toFixed(0)}" width="11" height="16" fill="#FFD98A" opacity="${(0.25 + r() * 0.5).toFixed(2)}"/>`; x += w + 3; } return o; };
    return svg(`<defs>${lin('s', [[0, '#141B3C'], [0.45, '#33306B'], [0.75, '#8A4A86']])}</defs>${fill('url(#s)')}<circle cx="230" cy="520" r="78" fill="#F6E9C8" opacity=".9"/>${Array.from({ length: 70 }, () => `<circle cx="${(r() * W).toFixed(0)}" cy="${(r() * 1100).toFixed(0)}" r="${(1 + r() * 2.4).toFixed(1)}" fill="#fff" opacity="${(0.3 + r() * 0.5).toFixed(2)}"/>`).join('')}${row(1880, '#4A3570', false, 120, 420)}${row(2060, '#2A2350', true, 120, 460)}${row(2220, '#15142F', true, 60, 300)}`); },
  space: () => { const r = rng(77); return svg(`${mesh('#090B1E', [[0.9, 0.12, 0.7, 0.6, '#3A2470', 0.9], [0.1, 0.5, 0.7, 0.6, '#123A6B', 0.8], [0.9, 0.9, 0.7, 0.6, '#4B1D5E', 0.8]])}${Array.from({ length: 230 }, () => `<circle cx="${(r() * W).toFixed(0)}" cy="${(r() * H).toFixed(0)}" r="${(0.8 + r() * r() * 3.6).toFixed(1)}" fill="#fff" opacity="${(0.25 + r() * 0.65).toFixed(2)}"/>`).join('')}<g transform="translate(830 430) rotate(-20)"><path d="M-205 0A205 46 0 0 1 205 0" fill="none" stroke="#C9B6FF" stroke-width="16" opacity=".5"/><circle r="112" fill="#8E77E0"/><path d="M-108-30C-40-10 50-50 106-36M-110 24C-40 46 40 6 111 14" stroke="#B4A2F2" stroke-width="13" fill="none" opacity=".6"/><path d="M-205 0A205 46 0 0 0 205 0" fill="none" stroke="#DCCFFF" stroke-width="16"/></g><circle cx="200" cy="1960" r="60" fill="#E58FA8" opacity=".8"/>`); },
  beach: () => { const wave = (y, c, o, ph) => { let d = `M0 0H${W}V${y}`; for (let x = W; x >= -20; x -= 20) d += `L${x} ${(y + Math.sin(x / 150 + ph) * 34 + Math.sin(x / 61 + ph) * 10).toFixed(1)}`; return `<path d="${d}Z" fill="${c}" opacity="${o}"/>`; }; const r = rng(8);
    return svg(`<defs>${lin('w', [[0, '#3FB8C6'], [1, '#8ADBDB']])}${lin('b', [[0, '#F6E3BF'], [1, '#EFD3A2']])}</defs>${fill('url(#b)')}${Array.from({ length: 420 }, () => `<circle cx="${(r() * W).toFixed(0)}" cy="${(1200 + r() * 1140).toFixed(0)}" r="${(1 + r() * 2).toFixed(1)}" fill="#B98F55" opacity=".3"/>`).join('')}${wave(1330, '#D9B982', 0.55, 0.9)}${wave(1290, '#FFFFFF', 0.85, 0.7)}${wave(1240, '#A9E5E2', 1, 0.9)}${wave(1120, '#FFFFFF', 0.5, 2)}${wave(1090, '#7FD5D8', 1, 2.1)}${wave(820, '#5CC5CF', 1, 3.6)}${wave(520, '#45B4C4', 1, 5)}`); },
  geo: () => { const r = rng(29); const c = ['#E7ECF5', '#DDE5F2', '#D2DDEF', '#EEF1F7', '#C9D6EC']; const t = 180; let o = ''; for (let y = -1; y < H / (t * 0.866) + 1; y++) for (let x = -1; x < W / t + 2; x++) { const X = x * t + (y % 2 ? t / 2 : 0), Y = y * t * 0.866, h = t * 0.866; o += `<path d="M${X} ${Y}h${t}l${-t / 2} ${h.toFixed(1)}Z" fill="${c[Math.floor(r() * 5)]}"/><path d="M${X + t} ${Y}l${t / 2} ${h.toFixed(1)}h${-t}Z" fill="${c[Math.floor(r() * 5)]}"/>`; } return svg(fill('#E7ECF5') + o); },
};

(async () => {
  fs.mkdirSync(path.join(OUT, 'thumbs'), { recursive: true });
  const ids = process.argv.slice(2).filter(a => ART[a]);
  await Promise.all((ids.length ? ids : Object.keys(ART)).map(async id => {
    const file = path.join(OUT, `${id}.jpg`);
    // A little grain hides banding in the gradients.
    const grain = await sharp({ create: { width: W, height: H, channels: 3, background: '#808080', noise: { type: 'gaussian', mean: 128, sigma: 5 } } }).png().toBuffer();
    await sharp(Buffer.from(ART[id]())).composite([{ input: grain, blend: 'soft-light' }]).jpeg({ quality: 78, mozjpeg: true }).toFile(file);
    await sharp(file).resize(240).jpeg({ quality: 80, mozjpeg: true }).toFile(path.join(OUT, 'thumbs', `${id}.jpg`));
    console.log(id, Math.round(fs.statSync(file).size / 1024) + ' KB');
  }));
})();

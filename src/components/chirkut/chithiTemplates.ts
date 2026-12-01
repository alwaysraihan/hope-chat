/**
 * চিঠি templates: complete letter designs (paper + decoration + ink + layout), drawn as vector art.
 * The same file is copied to Hopenity, HopeChat and the backend's envelope generator, so a template
 * looks the same everywhere. Pure TypeScript, no imports: `decorSvg` returns an SVG string for a sheet
 * of W×H (web: inline <svg>; React Native: <SvgXml>).
 *
 * All artwork here is original, drawn from simple shapes (petals, leaves, paisley, stripes, stamps).
 * A template's key is also its row in chithi_themes (kind 'paper'); the row holds the base paper image.
 */

export type TemplateCategory = 'love' | 'friends' | 'family' | 'festive' | 'vintage';

export const TEMPLATE_CATEGORIES: Array<{ key: TemplateCategory | 'all'; bn: string; en: string }> = [
  { key: 'all', bn: 'সব', en: 'All' },
  { key: 'love', bn: 'ভালোবাসা', en: 'Love' },
  { key: 'friends', bn: 'বন্ধুত্ব', en: 'Friends' },
  { key: 'family', bn: 'পরিবার', en: 'Family' },
  { key: 'festive', bn: 'উৎসব', en: 'Festive' },
  { key: 'vintage', bn: 'পুরনো দিন', en: 'Vintage' },
];

export type TemplateMeta = {
  key: string;
  nameBn: string;
  categories: TemplateCategory[];
  decor: string;
  /** Room the writing leaves for the decoration, as fractions of the sheet width. */
  inset: { top: number; right: number; bottom: number; left: number };
  /** Shown on the card in the gallery. */
  sample: string;
  /** Same as its chithi_themes row (so it draws before the list arrives): base paper, colour, ink, matching envelope. */
  paper: string;
  paperColor: string;
  ink: string;
  cutout?: boolean;
  cover: string;
};

const I = (top = 0, right = 0, bottom = 0, left = 0) => ({ top, right, bottom, left });

export const PAPER_TEMPLATES: TemplateMeta[] = [
  { key: 'tpl-phul-lata', nameBn: 'ফুল-লতা', categories: ['love', 'family'], decor: 'vine-margin', inset: I(0, 0, 0, 0.14), sample: 'তোমাকে অনেক দিন পর লিখছি…', paper: 'p-butter-clean', paperColor: '#FBF1D2', ink: '#3B2A1A', cover: 'env-phul-lata' },
  { key: 'tpl-airmail', nameBn: 'বিমান ডাক', categories: ['vintage', 'friends', 'family'], decor: 'airmail', inset: I(0.17, 0.06, 0.05, 0.06), sample: 'দূর থেকে অনেক ভালোবাসা…', paper: 'p-ivory-clean', paperColor: '#F6EFDE', ink: '#1C3F72', cover: 'env-airmail' },
  { key: 'tpl-shukno-phul', nameBn: 'শুকনো ফুল', categories: ['love'], decor: 'pressed-flower', inset: I(0.06, 0.1, 0, 0), sample: 'এই ফুলটা তোমার জন্য রেখেছিলাম…', paper: 'p-cream-clean', paperColor: '#F8EFDD', ink: '#22306E', cover: 'env-shukno-phul' },
  { key: 'tpl-mehendi', nameBn: 'মেহেদি', categories: ['love', 'festive'], decor: 'paisley', inset: I(0.08, 0, 0.06, 0.04), sample: 'হাতের মেহেদির মতো রঙিন থেকো…', paper: 'p-parchment-clean', paperColor: '#EFDDB8', ink: '#5A2A12', cover: 'env-mehendi' },
  { key: 'tpl-diary', nameBn: 'ডায়েরির পাতা', categories: ['friends'], decor: 'diary', inset: I(0, 0, 0, 0.13), sample: 'আজ সারাদিন তোর কথা ভাবলাম…', paper: 'p-ivory-clean', paperColor: '#FBF8F0', ink: '#1C2E5C', cover: 'env-airmail' },
  { key: 'tpl-eid', nameBn: 'ঈদ মোবারক', categories: ['festive', 'family'], decor: 'eid', inset: I(0.1, 0.05, 0.05, 0.05), sample: 'ঈদের অনেক অনেক শুভেচ্ছা…', paper: 'p-ivory-clean', paperColor: '#F6EFDE', ink: '#14532D', cover: 'env-eid' },
  { key: 'tpl-jonmodin', nameBn: 'জন্মদিন', categories: ['festive', 'friends', 'family'], decor: 'confetti', inset: I(0.12, 0, 0.06, 0), sample: 'শুভ জন্মদিন! অনেক বড় হও…', paper: 'p-blush-clean', paperColor: '#F8E1E4', ink: '#7A1F4C', cover: 'env-jonmodin' },
  { key: 'tpl-borsha', nameBn: 'বর্ষা', categories: ['love', 'friends'], decor: 'rain', inset: I(0.1, 0, 0, 0), sample: 'আজ খুব বৃষ্টি, তোমার কথা মনে পড়ছে…', paper: 'p-sky-clean', paperColor: '#E2ECF6', ink: '#1C3F72', cover: 'env-airmail' },
  { key: 'tpl-lace', nameBn: 'লেসের পাড়', categories: ['love'], decor: 'lace', inset: I(0.06, 0, 0.06, 0), sample: 'প্রিয় মানুষটার জন্য…', paper: 'p-blush-clean', paperColor: '#F8E1E4', ink: '#6B2340', cover: 'env-jonmodin' },
  { key: 'tpl-washi', nameBn: 'টেপ আর হৃদয়', categories: ['friends', 'love'], decor: 'washi', inset: I(0.05, 0, 0.06, 0), sample: 'তুই আমার সবচেয়ে কাছের…', paper: 'p-cream-clean', paperColor: '#F8EFDD', ink: '#2B2B2B', cover: 'env-kraft-sutli' },
  { key: 'tpl-ma', nameBn: 'মায়ের জন্য', categories: ['family'], decor: 'twig', inset: I(0.1, 0.08, 0, 0), sample: 'মা, তোমাকে খুব মনে পড়ে…', paper: 'p-butter-clean', paperColor: '#FBF1D2', ink: '#3E2A16', cover: 'env-phul-lata' },
  { key: 'tpl-kobita', nameBn: 'কবিতার পাতা', categories: ['love', 'vintage'], decor: 'poem', inset: I(0.08, 0.02, 0.08, 0.02), sample: 'তুমি আমার প্রতিদিনের কবিতা…', paper: 'p-ivory-clean', paperColor: '#F6EFDE', ink: '#2B2B2B', cover: 'env-mehendi' },
  { key: 'tpl-purono', nameBn: 'পুরনো চিঠি', categories: ['vintage', 'family'], decor: 'postmark', inset: I(0.08, 0.05, 0, 0), sample: 'অনেক বছর পর আবার লিখছি…', paper: 'p-tea-aged', paperColor: '#E6D2AC', ink: '#3E2A16', cutout: true, cover: 'env-kraft-sutli' },
  { key: 'tpl-raat', nameBn: 'তারার রাত', categories: ['love'], decor: 'stars', inset: I(0.08, 0, 0.04, 0), sample: 'চাঁদটা আজ তোমার মতো সুন্দর…', paper: 'p-navy-clean', paperColor: '#1E2A4A', ink: '#F6E7C8', cover: 'env-raat' },
];

export const COVER_TEMPLATES: Array<{ key: string; nameBn: string; decor: string; base: string }> = [
  { key: 'env-phul-lata', nameBn: 'ফুল-লতা খাম', decor: 'env-vine', base: '#F4EBDC' },
  { key: 'env-airmail', nameBn: 'বিমান ডাক খাম', decor: 'env-airmail', base: '#FBF8F1' },
  { key: 'env-shukno-phul', nameBn: 'শুকনো ফুলের খাম', decor: 'env-pressed', base: '#F8EDC8' },
  { key: 'env-mehendi', nameBn: 'মেহেদি খাম', decor: 'env-paisley', base: '#7A2E22' },
  { key: 'env-kraft-sutli', nameBn: 'সুতলি বাঁধা খাম', decor: 'env-twine', base: '#C9A577' },
  { key: 'env-eid', nameBn: 'ঈদের খাম', decor: 'env-eid', base: '#1F4D3A' },
  { key: 'env-jonmodin', nameBn: 'জন্মদিনের খাম', decor: 'env-confetti', base: '#FCE4EC' },
  { key: 'env-raat', nameBn: 'তারার রাতের খাম', decor: 'env-stars', base: '#1E2A4A' },
];

/** Where the shared paper and envelope images live. */
export const CHITHI_ASSET_BASE = 'https://hopenity.com/chithi-paper/';

export const templateMeta = (key: string | null | undefined): TemplateMeta | null =>
  (key && PAPER_TEMPLATES.find((t) => t.key === key)) || null;

// ── drawing helpers ─────────────────────────────────────────────────────────

const f = (n: number) => Math.round(n * 10) / 10;

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** A pointed petal from the centre out to length `len` along angle `a` (degrees). */
function petal(cx: number, cy: number, len: number, wid: number, a: number) {
  const r = (a * Math.PI) / 180;
  const tx = cx + Math.cos(r) * len;
  const ty = cy + Math.sin(r) * len;
  const nx = -Math.sin(r) * wid;
  const ny = Math.cos(r) * wid;
  const mx = cx + Math.cos(r) * len * 0.5;
  const my = cy + Math.sin(r) * len * 0.5;
  return `M${f(cx)},${f(cy)} Q${f(mx + nx)},${f(my + ny)} ${f(tx)},${f(ty)} Q${f(mx - nx)},${f(my - ny)} ${f(cx)},${f(cy)}Z`;
}

/** A five-petal star flower in line art, with veins: the brown hand-drawn kind. */
function starFlower(cx: number, cy: number, r: number, rot: number, stroke: string, fill: string, sw = 1.2) {
  let out = '';
  for (let i = 0; i < 5; i++) {
    const a = rot + i * 72;
    out += `<path d="${petal(cx, cy, r, r * 0.32, a)}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"/>`;
    const rr = (a * Math.PI) / 180;
    for (const k of [-0.12, 0, 0.12]) {
      const ex = cx + Math.cos(rr + k) * r * 0.72;
      const ey = cy + Math.sin(rr + k) * r * 0.72;
      out += `<path d="M${f(cx)},${f(cy)} L${f(ex)},${f(ey)}" stroke="${stroke}" stroke-width="${sw * 0.5}" opacity="0.7"/>`;
    }
  }
  out += `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r * 0.1)}" fill="${stroke}"/>`;
  return out;
}

/** An almond leaf with a midrib. */
function leaf(x: number, y: number, len: number, a: number, stroke: string, fill: string, sw = 1) {
  return `<path d="${petal(x, y, len, len * 0.28, a)}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>` +
    `<path d="M${f(x)},${f(y)} L${f(x + Math.cos((a * Math.PI) / 180) * len * 0.85)},${f(y + Math.sin((a * Math.PI) / 180) * len * 0.85)}" stroke="${stroke}" stroke-width="${sw * 0.6}"/>`;
}

/** A small curl (tendril) ending in a spiral. */
function curl(x: number, y: number, s: number, dir: 1 | -1, stroke: string, sw = 1) {
  return `<path d="M${f(x)},${f(y)} c${f(dir * s * 0.6)},${f(-s * 0.2)} ${f(dir * s)},${f(-s * 0.9)} ${f(dir * s * 0.5)},${f(-s * 1.1)} c${f(-dir * s * 0.35)},${f(-s * 0.1)} ${f(-dir * s * 0.4)},${f(s * 0.35)} ${f(-dir * s * 0.1)},${f(s * 0.4)}" fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round"/>`;
}

/** A paisley (buta) with inner outline and dots, centred at (x,y), size s, rotated. */
function paisley(x: number, y: number, s: number, rot: number, c: string) {
  const outer = 'M0,26 C-17,26 -24,8 -17,-6 C-10,-21 9,-28 15,-17 C19,-9 13,-3 8,-7 C4,-10 6,-15 10,-14';
  const inner = 'M0,17 C-10,17 -15,6 -10,-3 C-6,-12 5,-16 9,-10';
  let dots = '';
  for (let i = 0; i < 9; i++) {
    const t = i / 8;
    const ang = Math.PI * (0.6 + t * 1.35);
    dots += `<circle cx="${f(Math.cos(ang) * 21)}" cy="${f(4 + Math.sin(ang) * 21)}" r="1.1" fill="${c}"/>`;
  }
  return `<g transform="translate(${f(x)},${f(y)}) rotate(${rot}) scale(${f(s / 30)})">` +
    `<path d="${outer}" fill="none" stroke="${c}" stroke-width="1.6" stroke-linecap="round"/>` +
    `<path d="${inner}" fill="none" stroke="${c}" stroke-width="1.1"/>` +
    `<circle cx="-4" cy="6" r="3" fill="none" stroke="${c}" stroke-width="1"/><circle cx="-4" cy="6" r="1" fill="${c}"/>${dots}</g>`;
}

/** A postage stamp with perforated edges, a boat drawn on it, and a round postmark beside it. */
function stampAndPostmark(x: number, y: number, w: number, id: string, withMark = true) {
  const h = w * 1.22;
  const r = Math.max(2, w * 0.045);
  let holes = '';
  const nx = Math.round(w / (r * 3));
  const ny = Math.round(h / (r * 3));
  for (let i = 0; i <= nx; i++) holes += `<circle cx="${f((i * w) / nx)}" cy="0" r="${f(r)}"/><circle cx="${f((i * w) / nx)}" cy="${f(h)}" r="${f(r)}"/>`;
  for (let i = 0; i <= ny; i++) holes += `<circle cx="0" cy="${f((i * h) / ny)}" r="${f(r)}"/><circle cx="${f(w)}" cy="${f((i * h) / ny)}" r="${f(r)}"/>`;
  const p = w * 0.12;
  const iw = w - p * 2;
  const ih = h - p * 2;
  // A country boat on the river: hull, mast, sail, waves.
  const boat =
    `<path d="M${f(p + iw * 0.18)},${f(p + ih * 0.62)} Q${f(p + iw * 0.5)},${f(p + ih * 0.8)} ${f(p + iw * 0.84)},${f(p + ih * 0.6)}" fill="none" stroke="#7A3B1E" stroke-width="${f(w * 0.025)}" stroke-linecap="round"/>` +
    `<path d="M${f(p + iw * 0.5)},${f(p + ih * 0.66)} L${f(p + iw * 0.5)},${f(p + ih * 0.2)}" stroke="#7A3B1E" stroke-width="${f(w * 0.018)}"/>` +
    `<path d="M${f(p + iw * 0.52)},${f(p + ih * 0.22)} Q${f(p + iw * 0.78)},${f(p + ih * 0.38)} ${f(p + iw * 0.54)},${f(p + ih * 0.56)} Z" fill="#C8553D" opacity="0.85"/>` +
    `<path d="M${f(p + iw * 0.06)},${f(p + ih * 0.78)} q${f(iw * 0.11)},${f(-ih * 0.05)} ${f(iw * 0.22)},0 t${f(iw * 0.22)},0 t${f(iw * 0.22)},0 t${f(iw * 0.22)},0" fill="none" stroke="#2F6690" stroke-width="${f(w * 0.015)}"/>` +
    `<circle cx="${f(p + iw * 0.2)}" cy="${f(p + ih * 0.2)}" r="${f(iw * 0.09)}" fill="#E9A23B" opacity="0.85"/>`;
  const stamp =
    `<g transform="translate(${f(x)},${f(y)}) rotate(4 ${f(w / 2)} ${f(h / 2)})">` +
    `<defs><mask id="${id}m"><rect x="-1" y="-1" width="${f(w + 2)}" height="${f(h + 2)}" fill="#fff"/><g fill="#000">${holes}</g></mask></defs>` +
    `<rect width="${f(w)}" height="${f(h)}" fill="#FFFDF7" mask="url(#${id}m)"/>` +
    `<rect x="${f(p)}" y="${f(p)}" width="${f(iw)}" height="${f(ih)}" fill="#F3E3C3"/>${boat}` +
    `<text x="${f(p + iw * 0.06)}" y="${f(p + ih * 0.97)}" font-size="${f(w * 0.1)}" font-family="Georgia, serif" fill="#7A3B1E">BANGLADESH</text>` +
    `<text x="${f(p + iw * 0.94)}" y="${f(p + ih * 0.14)}" text-anchor="end" font-size="${f(w * 0.14)}" font-family="Georgia, serif" font-weight="bold" fill="#7A3B1E">10</text></g>`;
  if (!withMark) return stamp;
  const cx = x - w * 0.05;
  const cy = y + h * 0.72;
  const R = w * 0.42;
  let waves = '';
  for (let i = 0; i < 4; i++) {
    const yy = cy - R * 0.45 + i * R * 0.3;
    waves += `<path d="M${f(cx - R * 2.4)},${f(yy)} q${f(R * 0.25)},${f(-R * 0.12)} ${f(R * 0.5)},0 t${f(R * 0.5)},0 t${f(R * 0.5)},0 t${f(R * 0.5)},0" fill="none" stroke="#3B3B5C" stroke-width="1.2"/>`;
  }
  const mark =
    `<g opacity="0.55">${waves}<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(R)}" fill="none" stroke="#3B3B5C" stroke-width="1.6"/>` +
    `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(R * 0.72)}" fill="none" stroke="#3B3B5C" stroke-width="0.9"/>` +
    `<text x="${f(cx)}" y="${f(cy - R * 0.08)}" text-anchor="middle" font-size="${f(R * 0.34)}" font-family="Georgia, serif" fill="#3B3B5C">DHAKA</text>` +
    `<text x="${f(cx)}" y="${f(cy + R * 0.34)}" text-anchor="middle" font-size="${f(R * 0.26)}" font-family="Georgia, serif" fill="#3B3B5C">HOPENITY</text></g>`;
  return stamp + mark;
}

/** Red-and-blue diagonal airmail stripes around the edge. */
function airmailBorder(W: number, H: number, b: number, id: string) {
  return `<defs><pattern id="${id}" width="34" height="34" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">` +
    `<rect width="11" height="34" fill="#C8243B"/><rect x="17" width="11" height="34" fill="#1F4E99"/></pattern></defs>` +
    `<path fill-rule="evenodd" fill="url(#${id})" d="M0,0 H${W} V${H} H0 Z M${b},${b} V${H - b} H${W - b} V${b} Z"/>`;
}

// ── paper decorations ───────────────────────────────────────────────────────

function decorBody(decor: string, W: number, H: number): string {
  const brown = '#8A5A35';
  switch (decor) {
    case 'vine-margin': {
      const x0 = W * 0.065;
      let path = `M${f(x0)},${f(H * 0.03)}`;
      const n = 10;
      for (let i = 1; i <= n; i++) {
        const y = H * 0.03 + (H * 0.94 * i) / n;
        const x = x0 + (i % 2 ? W * 0.025 : -W * 0.02);
        path += ` S${f(x)},${f(y - (H * 0.94) / n / 2)} ${f(x0)},${f(y)}`;
      }
      let out = `<path d="${path}" fill="none" stroke="${brown}" stroke-width="1.3" stroke-linecap="round"/>`;
      const fr = W * 0.042;
      for (let i = 0; i < 6; i++) {
        const y = H * (0.09 + i * 0.165);
        const side = i % 2 ? 1 : -1;
        out += leaf(x0, y - H * 0.03, W * 0.04, side > 0 ? -35 : 215, brown, '#EAD9BF');
        out += leaf(x0, y + H * 0.045, W * 0.035, side > 0 ? 30 : 150, brown, '#EAD9BF');
        out += curl(x0 + side * W * 0.01, y + H * 0.07, W * 0.03, side > 0 ? 1 : -1, brown);
        out += starFlower(x0 + side * W * 0.022, y, fr * (i % 3 === 1 ? 0.8 : 1), i * 17, brown, '#F2E3CC');
      }
      return out;
    }
    case 'airmail': {
      const b = Math.round(W * 0.026);
      return airmailBorder(W, H, b, 'am') + stampAndPostmark(W - b - W * 0.2, b + W * 0.05, W * 0.15, 'st') +
        `<g transform="translate(${f(b + W * 0.05)},${f(b + W * 0.05)})"><rect width="${f(W * 0.24)}" height="${f(W * 0.075)}" fill="none" stroke="#1F4E99" stroke-width="1.3" rx="2"/>` +
        `<text x="${f(W * 0.12)}" y="${f(W * 0.05)}" text-anchor="middle" font-size="${f(W * 0.03)}" font-family="Georgia, serif" font-weight="bold" fill="#1F4E99" letter-spacing="1">BY AIR MAIL</text></g>`;
    }
    case 'pressed-flower': {
      const cx = W * 0.8;
      const cy = W * 0.15;
      const r = W * 0.11;
      let petals = '';
      for (let i = 0; i < 5; i++) {
        const a = i * 72 - 90 + 8;
        const rr = (a * Math.PI) / 180;
        const px = cx + Math.cos(rr) * r * 0.62;
        const py = cy + Math.sin(rr) * r * 0.62;
        petals += `<ellipse cx="${f(px)}" cy="${f(py)}" rx="${f(r * 0.62)}" ry="${f(r * 0.44)}" transform="rotate(${f(a)} ${f(px)} ${f(py)})" fill="url(#pf)" stroke="#4D6FA8" stroke-width="0.6" opacity="0.9"/>`;
      }
      const stem = `<path d="M${f(cx - r * 0.3)},${f(cy + r * 0.6)} Q${f(cx - r * 1.2)},${f(cy + r * 2.2)} ${f(cx - r * 2.4)},${f(cy + r * 2.9)}" fill="none" stroke="#6B8E5A" stroke-width="1.4"/>`;
      return `<defs><radialGradient id="pf" cx="50%" cy="50%" r="60%"><stop offset="0" stop-color="#E8EEF8"/><stop offset="0.55" stop-color="#8FB0DE"/><stop offset="1" stop-color="#4F78B8"/></radialGradient></defs>` +
        stem + leaf(cx - r * 1.3, cy + r * 2.0, r * 0.9, 200, '#6B8E5A', '#B9CDA2') + leaf(cx - r * 1.9, cy + r * 2.55, r * 0.7, 120, '#6B8E5A', '#B9CDA2') +
        petals + `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r * 0.2)}" fill="#E9A23B"/>` +
        `<circle cx="${f(cx - r * 0.07)}" cy="${f(cy - r * 0.05)}" r="${f(r * 0.06)}" fill="#C4561E"/><circle cx="${f(cx + r * 0.08)}" cy="${f(cy + r * 0.04)}" r="${f(r * 0.05)}" fill="#C4561E"/>` +
        // a closed bud on its own stem
        `<path d="M${f(cx + r * 0.9)},${f(cy + r * 0.9)} Q${f(cx + r * 1.3)},${f(cy + r * 2)} ${f(cx + r * 0.7)},${f(cy + r * 3.1)}" fill="none" stroke="#6B8E5A" stroke-width="1.2"/>` +
        `<ellipse cx="${f(cx + r * 0.88)}" cy="${f(cy + r * 0.78)}" rx="${f(r * 0.2)}" ry="${f(r * 0.32)}" transform="rotate(-20 ${f(cx + r * 0.88)} ${f(cy + r * 0.78)})" fill="url(#pf)" stroke="#4D6FA8" stroke-width="0.6"/>`;
    }
    case 'paisley': {
      const c = '#9A4A1E';
      let out = '';
      const corner = (x: number, y: number, rot: number) => {
        out += `<g transform="rotate(${rot} ${f(x)} ${f(y)})">`;
        out += paisley(x + W * 0.1, y + W * 0.11, W * 0.12, 30, c);
        out += paisley(x + W * 0.24, y + W * 0.06, W * 0.07, 75, c);
        out += paisley(x + W * 0.06, y + W * 0.25, W * 0.07, -10, c);
        out += starFlower(x + W * 0.2, y + W * 0.2, W * 0.035, 10, c, 'none', 1);
        for (let i = 0; i < 14; i++) {
          const a = (i / 13) * (Math.PI / 2);
          out += `<circle cx="${f(x + Math.cos(a) * W * 0.33)}" cy="${f(y + Math.sin(a) * W * 0.33)}" r="1.3" fill="${c}"/>`;
        }
        out += `<path d="M${f(x + W * 0.37)},${f(y)} A${f(W * 0.37)},${f(W * 0.37)} 0 0 1 ${f(x)},${f(y + W * 0.37)}" fill="none" stroke="${c}" stroke-width="1"/>`;
        out += '</g>';
      };
      corner(0, 0, 0);
      corner(W, H, 180);
      return out;
    }
    case 'diary': {
      let out = '';
      const top = W * 0.18;
      for (let y = top; y < H - 10; y += 30) out += `<line x1="0" y1="${f(y)}" x2="${f(W)}" y2="${f(y)}" stroke="rgba(70,110,200,0.22)" stroke-width="1"/>`;
      out += `<line x1="${f(W * 0.12)}" y1="0" x2="${f(W * 0.12)}" y2="${f(H)}" stroke="rgba(220,70,80,0.5)" stroke-width="1.2"/>`;
      out += `<line x1="${f(W * 0.12 + 3)}" y1="0" x2="${f(W * 0.12 + 3)}" y2="${f(H)}" stroke="rgba(220,70,80,0.35)" stroke-width="0.8"/>`;
      for (const t of [0.18, 0.5, 0.82]) {
        out += `<circle cx="${f(W * 0.05)}" cy="${f(H * t)}" r="${f(W * 0.018)}" fill="rgba(60,50,40,0.16)"/><circle cx="${f(W * 0.05 + 1)}" cy="${f(H * t + 1)}" r="${f(W * 0.014)}" fill="rgba(255,255,255,0.5)"/>`;
      }
      return out;
    }
    case 'eid': {
      const gold = '#B8862B';
      const cx = W * 0.82;
      const cy = W * 0.14;
      const R = W * 0.07;
      const moon = `<path d="M${f(cx + R * 0.2)},${f(cy - R)} A${f(R)},${f(R)} 0 1 0 ${f(cx + R * 0.2)},${f(cy + R)} A${f(R * 0.8)},${f(R * 0.8)} 0 1 1 ${f(cx + R * 0.2)},${f(cy - R)} Z" fill="#F3E2B5" stroke="${gold}" stroke-width="1.4"/>`;
      const star = (x: number, y: number, s: number) => {
        let d = '';
        for (let i = 0; i < 10; i++) {
          const a = (i * Math.PI) / 5 - Math.PI / 2;
          const rr = i % 2 ? s * 0.42 : s;
          d += `${i ? 'L' : 'M'}${f(x + Math.cos(a) * rr)},${f(y + Math.sin(a) * rr)}`;
        }
        return `<path d="${d}Z" fill="#F3E2B5" stroke="${gold}" stroke-width="1"/>`;
      };
      const lantern = (x: number, len: number, s: number) =>
        `<line x1="${f(x)}" y1="0" x2="${f(x)}" y2="${f(len)}" stroke="${gold}" stroke-width="1"/>` +
        `<path d="M${f(x - s * 0.5)},${f(len + s * 0.3)} L${f(x)},${f(len)} L${f(x + s * 0.5)},${f(len + s * 0.3)} L${f(x + s * 0.45)},${f(len + s * 1.3)} Q${f(x)},${f(len + s * 1.6)} ${f(x - s * 0.45)},${f(len + s * 1.3)} Z" fill="#F7EAC4" stroke="${gold}" stroke-width="1.1"/>` +
        `<line x1="${f(x)}" y1="${f(len + s * 0.4)}" x2="${f(x)}" y2="${f(len + s * 1.35)}" stroke="${gold}" stroke-width="0.6"/>` +
        `<circle cx="${f(x)}" cy="${f(len + s * 0.85)}" r="${f(s * 0.12)}" fill="#E9A23B"/>`;
      const b = W * 0.03;
      return `<rect x="${f(b)}" y="${f(b)}" width="${f(W - b * 2)}" height="${f(H - b * 2)}" fill="none" stroke="${gold}" stroke-width="1"/>` +
        `<rect x="${f(b + 5)}" y="${f(b + 5)}" width="${f(W - b * 2 - 10)}" height="${f(H - b * 2 - 10)}" fill="none" stroke="${gold}" stroke-width="0.6" opacity="0.7"/>` +
        moon + star(cx - R * 1.4, cy + R * 0.2, R * 0.32) + star(cx - R * 0.8, cy - R * 0.9, R * 0.2) +
        lantern(W * 0.16, W * 0.07, W * 0.05) + lantern(W * 0.27, W * 0.12, W * 0.04);
    }
    case 'confetti': {
      const r = rng(7);
      const cols = ['#F06292', '#FFD54F', '#4DB6AC', '#9575CD', '#FF8A65', '#64B5F6'];
      let out = '';
      for (let i = 0; i < 70; i++) {
        const band = i < 46 ? r() * H * 0.11 : H - r() * H * 0.07;
        const x = r() * W;
        const c = cols[Math.floor(r() * cols.length)];
        const k = r();
        if (k < 0.45) out += `<rect x="${f(x)}" y="${f(band)}" width="${f(5 + r() * 5)}" height="${f(3 + r() * 3)}" fill="${c}" transform="rotate(${f(r() * 180)} ${f(x)} ${f(band)})" opacity="0.85"/>`;
        else if (k < 0.8) out += `<circle cx="${f(x)}" cy="${f(band)}" r="${f(1.8 + r() * 2.2)}" fill="${c}" opacity="0.85"/>`;
        else out += `<path d="M${f(x)},${f(band)} q4,-5 8,0 t8,0" fill="none" stroke="${c}" stroke-width="1.6" stroke-linecap="round"/>`;
      }
      const bx = W * 0.86;
      const by = W * 0.17;
      const bs = W * 0.055;
      out += `<path d="M${f(bx)},${f(by + bs * 1.3)} q${f(-bs * 0.4)},${f(bs * 1.2)} ${f(bs * 0.1)},${f(bs * 2.6)}" fill="none" stroke="#9E7B6B" stroke-width="1"/>` +
        `<ellipse cx="${f(bx)}" cy="${f(by)}" rx="${f(bs)}" ry="${f(bs * 1.25)}" fill="#F48FB1" stroke="#C2185B" stroke-width="1"/>` +
        `<path d="M${f(bx - bs * 0.15)},${f(by + bs * 1.25)} L${f(bx + bs * 0.15)},${f(by + bs * 1.25)} L${f(bx)},${f(by + bs * 1.45)} Z" fill="#C2185B"/>` +
        `<ellipse cx="${f(bx - bs * 0.35)}" cy="${f(by - bs * 0.45)}" rx="${f(bs * 0.18)}" ry="${f(bs * 0.32)}" fill="#fff" opacity="0.5"/>`;
      return out;
    }
    case 'rain': {
      const r = rng(11);
      let out = '';
      for (let i = 0; i < 90; i++) {
        const x = r() * W;
        const y = r() * H * 0.26;
        const len = 10 + r() * 14;
        out += `<line x1="${f(x)}" y1="${f(y)}" x2="${f(x - len * 0.35)}" y2="${f(y + len)}" stroke="#4A6F99" stroke-width="1.3" stroke-linecap="round" opacity="${f(0.35 + r() * 0.4 - (y / (H * 0.26)) * 0.3)}"/>`;
      }
      const cx = W * 0.78;
      const cy = W * 0.1;
      const s = W * 0.09;
      out += `<path d="M${f(cx - s * 1.6)},${f(cy + s * 0.5)} a${f(s * 0.55)},${f(s * 0.55)} 0 0 1 ${f(s * 0.4)},${f(-s * 0.95)} a${f(s * 0.8)},${f(s * 0.8)} 0 0 1 ${f(s * 1.5)},${f(-s * 0.3)} a${f(s * 0.6)},${f(s * 0.6)} 0 0 1 ${f(s * 0.9)},${f(s * 0.7)} a${f(s * 0.45)},${f(s * 0.45)} 0 0 1 ${f(-s * 0.1)},${f(s * 0.55)} Z" fill="#E6EEF6" stroke="#5B7FA6" stroke-width="1.3"/>`;
      for (let i = 0; i < 4; i++) {
        const x = cx - s * 1.1 + i * s * 0.55;
        out += `<path d="M${f(x)},${f(cy + s * 0.9)} q-3,6 0,8 q3,-2 0,-8Z" fill="#7FA3C8"/>`;
      }
      return out;
    }
    case 'lace': {
      const r = W * 0.022;
      let out = '';
      const n = Math.ceil(W / (r * 2));
      for (const edge of [0, 1]) {
        const y = edge ? H : 0;
        const dir = edge ? -1 : 1;
        for (let i = 0; i < n; i++) {
          const cx = r + i * r * 2;
          out += `<path d="M${f(cx - r)},${f(y)} A${f(r)},${f(r)} 0 0 ${edge ? 1 : 0} ${f(cx + r)},${f(y)}" fill="#FFFFFF" stroke="#E8C9D1" stroke-width="1" transform="scale(1,${dir === 1 ? 1 : 1})"/>`;
          out += `<circle cx="${f(cx)}" cy="${f(y + dir * r * 0.45)}" r="${f(r * 0.22)}" fill="none" stroke="#E8C9D1" stroke-width="0.8"/>`;
        }
        out += `<line x1="0" y1="${f(y + dir * r * 1.35)}" x2="${f(W)}" y2="${f(y + dir * r * 1.35)}" stroke="#E8C9D1" stroke-width="1" stroke-dasharray="2 4"/>`;
      }
      return out;
    }
    case 'washi': {
      const tape = (x: number, y: number, w: number, rot: number, id: string, c1: string, c2: string) => {
        const h = W * 0.06;
        let zig = `M0,0`;
        for (let i = 1; i <= 6; i++) zig += ` L${i % 2 ? -3 : 0},${f((h * i) / 6)}`;
        let zig2 = `L${f(w)},${f(h)}`;
        for (let i = 5; i >= 0; i--) zig2 += ` L${f(w + (i % 2 ? 3 : 0))},${f((h * i) / 6)}`;
        return `<defs><pattern id="${id}" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="12" height="12" fill="${c1}"/><rect width="5" height="12" fill="${c2}"/></pattern></defs>` +
          `<g transform="translate(${f(x)},${f(y)}) rotate(${rot})" opacity="0.82"><path d="${zig} ${zig2} Z" fill="url(#${id})"/></g>`;
      };
      const heart = (x: number, y: number, s: number, rot: number) =>
        `<path transform="translate(${f(x)},${f(y)}) rotate(${rot}) scale(${f(s / 20)})" d="M0,6 C-2,-2 -12,-2 -10,6 C-8,12 -2,15 0,19 C2,15 8,12 10,6 C12,-2 2,-2 0,6Z" fill="none" stroke="#D2455A" stroke-width="1.6" stroke-linejoin="round"/>`;
      return tape(-W * 0.05, W * 0.12, W * 0.4, -35, 'wa', '#F8BBD0', '#FFFFFF') + tape(W * 0.72, H - W * 0.02, W * 0.4, -30, 'wb', '#B3E5FC', '#FFFFFF') +
        heart(W * 0.12, H - W * 0.16, W * 0.08, -12) + heart(W * 0.24, H - W * 0.1, W * 0.055, 10) + heart(W * 0.32, H - W * 0.18, W * 0.04, -4);
    }
    case 'twig': {
      const g = '#6B7F3A';
      let out = `<path d="M${f(W * 1.01)},${f(-W * 0.01)} Q${f(W * 0.78)},${f(W * 0.14)} ${f(W * 0.48)},${f(W * 0.08)}" fill="none" stroke="#7A5C3A" stroke-width="2" stroke-linecap="round"/>`;
      for (let i = 0; i < 10; i++) {
        const t = i / 9;
        const x = W * (1 - t * 0.5);
        const y = W * (0.01 + Math.sin(t * Math.PI * 0.85) * 0.1);
        out += leaf(x, y, W * 0.07, i % 2 ? 75 : 235, g, '#CFDCA8', 1.1);
      }
      for (const [x, y] of [[0.74, 0.16], [0.765, 0.175], [0.72, 0.185], [0.62, 0.15], [0.6, 0.165]]) out += `<circle cx="${f(W * x)}" cy="${f(W * y)}" r="${f(W * 0.014)}" fill="#C0392B"/><circle cx="${f(W * x - 1.5)}" cy="${f(W * y - 1.5)}" r="${f(W * 0.004)}" fill="#fff" opacity="0.7"/>`;
      return out;
    }
    case 'poem': {
      const c = '#7A6A55';
      const orn = (cy: number) => {
        const cx = W / 2;
        const s = W * 0.16;
        return `<path d="M${f(cx - s * 1.6)},${f(cy)} L${f(cx - s * 0.3)},${f(cy)} M${f(cx + s * 0.3)},${f(cy)} L${f(cx + s * 1.6)},${f(cy)}" stroke="${c}" stroke-width="0.9"/>` +
          `<path d="M${f(cx)},${f(cy - s * 0.18)} L${f(cx + s * 0.18)},${f(cy)} L${f(cx)},${f(cy + s * 0.18)} L${f(cx - s * 0.18)},${f(cy)} Z" fill="none" stroke="${c}" stroke-width="1"/>` +
          curl(cx - s * 0.32, cy + 2, s * 0.35, -1, c, 0.9) + curl(cx + s * 0.32, cy + 2, s * 0.35, 1, c, 0.9);
      };
      return orn(W * 0.07) + orn(H - W * 0.06);
    }
    case 'postmark':
      return stampAndPostmark(W - W * 0.23, W * 0.05, W * 0.15, 'pm');
    case 'stars': {
      const r = rng(5);
      let out = '';
      for (let i = 0; i < 80; i++) {
        const x = r() * W;
        const y = i < 56 ? r() * H * 0.22 : H - r() * H * 0.1;
        const s = 2 + r() * 5;
        out += r() < 0.6
          ? `<circle cx="${f(x)}" cy="${f(y)}" r="${f(s * 0.35)}" fill="#F6E7C8" opacity="${f(0.4 + r() * 0.5)}"/>`
          : `<path d="M${f(x)},${f(y - s)} L${f(x + s * 0.25)},${f(y - s * 0.25)} L${f(x + s)},${f(y)} L${f(x + s * 0.25)},${f(y + s * 0.25)} L${f(x)},${f(y + s)} L${f(x - s * 0.25)},${f(y + s * 0.25)} L${f(x - s)},${f(y)} L${f(x - s * 0.25)},${f(y - s * 0.25)} Z" fill="#F6E7C8" opacity="0.85"/>`;
      }
      const cx = W * 0.8;
      const cy = W * 0.13;
      const R = W * 0.085;
      out += `<path d="M${f(cx + R * 0.3)},${f(cy - R)} A${f(R)},${f(R)} 0 1 0 ${f(cx + R * 0.3)},${f(cy + R)} A${f(R * 0.78)},${f(R * 0.78)} 0 1 1 ${f(cx + R * 0.3)},${f(cy - R)} Z" fill="#F6E7C8" opacity="0.95"/>`;
      return out;
    }
    default:
      return '';
  }
}

/** The decoration for a paper template, as an SVG string of W×H (null if the key has none). */
export function decorSvg(key: string | null | undefined, W: number, H: number): string | null {
  const t = templateMeta(key);
  if (!t || W <= 0 || H <= 0) return null;
  const body = decorBody(t.decor, W, H);
  if (!body) return null;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${f(W)}" height="${f(H)}" viewBox="0 0 ${f(W)} ${f(H)}">${body}</svg>`;
}

// ── envelopes (rendered to images by the backend's generator) ───────────────

/** A full envelope front for a cover template: base colour + its pattern, W×H (about 1200×780). */
export function coverSvg(key: string, W: number, H: number): string | null {
  const t = COVER_TEMPLATES.find((c) => c.key === key);
  if (!t) return null;
  const brown = '#8A5A35';
  let body = '';
  switch (t.decor) {
    case 'env-vine': {
      const r = rng(3);
      for (let y = -40; y < H + 60; y += 150) {
        for (let x = -40 + ((y / 150) % 2) * 90; x < W + 60; x += 180) {
          const jx = x + (r() - 0.5) * 30;
          const jy = y + (r() - 0.5) * 30;
          body += `<path d="M${f(jx - 60)},${f(jy + 50)} C${f(jx - 30)},${f(jy + 10)} ${f(jx + 30)},${f(jy + 70)} ${f(jx + 70)},${f(jy + 30)}" fill="none" stroke="${brown}" stroke-width="2"/>`;
          body += curl(jx + 70, jy + 30, 20, 1, brown, 2) + leaf(jx - 20, jy + 32, 26, 200, brown, '#E7D3B3', 1.6);
          body += starFlower(jx, jy, 34 + r() * 8, r() * 70, brown, '#EBD7BA', 1.8);
        }
      }
      break;
    }
    case 'env-airmail':
      body = airmailBorder(W, H, 34, 'ea') + stampAndPostmark(W - 230, 70, 150, 'es') +
        `<g transform="translate(80,90)"><rect width="300" height="80" fill="none" stroke="#1F4E99" stroke-width="3" rx="4"/><text x="150" y="53" text-anchor="middle" font-size="34" font-family="Georgia, serif" font-weight="bold" fill="#1F4E99" letter-spacing="3">BY AIR MAIL</text></g>`;
      break;
    case 'env-pressed':
      // One big pressed flower in the middle of the front, like a stamp of watercolour.
      body = `<g transform="translate(${f(W * 0.5 - W * 0.8 * 0.5)},${f(H * 0.5 - W * 0.8 * 0.15)})">${decorBody('pressed-flower', W * 0.8, W * 0.8)}</g>`;
      break;
    case 'env-paisley': {
      for (let y = 40; y < H + 40; y += 120) {
        for (let x = 40 + ((y / 120) % 2) * 70; x < W + 40; x += 140) body += paisley(x, y, 46, ((x + y) % 4) * 45, '#E9B872');
      }
      break;
    }
    case 'env-twine':
      body = `<path d="M${f(W * 0.62)},0 L${f(W * 0.6)},${f(H)}" stroke="#8B6B3E" stroke-width="7"/><path d="M${f(W * 0.62)},0 L${f(W * 0.6)},${f(H)}" stroke="#D8BE8C" stroke-width="2" stroke-dasharray="6 5"/>` +
        `<path d="M0,${f(H * 0.55)} L${f(W)},${f(H * 0.52)}" stroke="#8B6B3E" stroke-width="7"/><path d="M0,${f(H * 0.55)} L${f(W)},${f(H * 0.52)}" stroke="#D8BE8C" stroke-width="2" stroke-dasharray="6 5"/>` +
        `<path d="M${f(W * 0.61)},${f(H * 0.535)} c-60,-50 -90,10 0,0 c60,-55 95,8 0,0" fill="none" stroke="#8B6B3E" stroke-width="6"/>` +
        `<g transform="translate(${f(W * 0.66)},${f(H * 0.6)}) rotate(14)"><path d="M0,0 L150,0 L180,38 L150,76 L0,76 Z" fill="#F7EEDC" stroke="#8B6B3E" stroke-width="2"/><circle cx="155" cy="38" r="7" fill="none" stroke="#8B6B3E" stroke-width="2"/><path d="M162,38 L210,10" stroke="#8B6B3E" stroke-width="2"/></g>`;
      break;
    case 'env-eid': {
      body = decorBody('eid', W, H).replace(/#F3E2B5/g, '#E8C978').replace(/#F7EAC4/g, '#E8C978');
      const er = rng(20);
      for (let i = 0; i < 30; i++) {
        const r = er;
        body += `<circle cx="${f(r() * W)}" cy="${f(r() * H)}" r="${f(1.5 + r() * 2)}" fill="#E8C978" opacity="0.6"/>`;
      }
      break;
    }
    case 'env-confetti':
      body = decorBody('confetti', W, H * 4.2);
      break;
    case 'env-stars': {
      const r = rng(9);
      for (let i = 0; i < 160; i++) {
        const x = r() * W;
        const y = r() * H;
        body += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(0.8 + r() * 2.2)}" fill="#F6E7C8" opacity="${f(0.3 + r() * 0.6)}"/>`;
      }
      body += `<path d="M${f(W * 0.82)},${f(H * 0.12)} A${f(H * 0.16)},${f(H * 0.16)} 0 1 0 ${f(W * 0.82)},${f(H * 0.44)} A${f(H * 0.125)},${f(H * 0.125)} 0 1 1 ${f(W * 0.82)},${f(H * 0.12)} Z" fill="#F6E7C8"/>`;
      break;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${f(W)}" height="${f(H)}" viewBox="0 0 ${f(W)} ${f(H)}"><rect width="${f(W)}" height="${f(H)}" fill="${t.base}"/>${body}</svg>`;
}

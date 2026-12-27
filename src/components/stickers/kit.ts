import { emojiSvg } from '../emoji/art';
import { at, ball, fill, line, limbs } from '../emoji/shapes';

/**
 * The sticker maker: a character, a mood and a word, drawn as one SVG in a 128 by 128 box with a white cut-out edge.
 * The default packs are recipes for it, and the admin panel's sticker builder is this same file (keep the two alike).
 */
export const WHO = ['hope', 'biral', 'bhalu', 'chhana', 'bagha', 'khargosh', 'panda'] as const;
export const EYES = ['dots', 'happy', 'closed', 'wink', 'hearts', 'stars', 'wet', 'tears', 'tight', 'wide', 'angry', 'side'] as const;
export const MOUTHS = ['smile', 'cat', 'laugh', 'tongue', 'kiss', 'oh', 'flat', 'frown', 'wavy'] as const;
export const ARMS = ['down', 'wave', 'cheer', 'hug', 'cheeks', 'hips', 'hold', 'think', 'point'] as const;
export const PLACES = ['front', 'side', 'top', 'back'] as const;
export const MOTIONS = ['none', 'laugh', 'sob', 'beat', 'wave', 'breathe', 'float', 'shake', 'pop', 'nod', 'swing'] as const;
type Of<T extends readonly string[]> = T[number];
export type StickerRecipe = {
  who: Of<typeof WHO>;
  /** Fur colour; empty for the character's own. */
  color?: string;
  eyes: Of<typeof EYES>;
  mouth: Of<typeof MOUTHS>;
  arms: Of<typeof ARMS>;
  blush?: boolean;
  /** Any emoji HopeChat draws, and where it goes. */
  prop?: string;
  place?: Of<typeof PLACES>;
  /** A small one floating around, twice. */
  around?: string;
  lean?: number;
  word?: string;
  wordColor?: string;
  motion?: Of<typeof MOTIONS>;
};

const INK = '#3B2320';
const shade = (hex: string, by: number) => {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(by < 0 ? v * (1 + by) : v + (255 - v) * by)));
  return `#${[n >> 16, (n >> 8) & 255, n & 255].map(v => f(v).toString(16).padStart(2, '0')).join('')}`;
};
/** One of our emoji inside the sticker, with its own gradient names. */
const emoji = (e: string, x: number, y: number, size: number, key: string, turn = 0) => {
  const svg = emojiSvg(e);
  if (!svg) return '';
  const inner = svg.replace(/^<svg[^>]*>|<\/svg>$/g, '').replace(/id="(\w+)"/g, `id="${key}$1"`).replace(/url\(#(\w+)\)/g, `url(#${key}$1)`);
  return at(x, y, size / 64, `<g transform="translate(-32 -32)">${inner}</g>`, turn);
};
const two = (s: string) => s + `<g transform="translate(128 0) scale(-1 1)">${s}</g>`;

const HEART = 'M0 9C-11 2-13-3-13-7a7 7 0 0 1 13-3.600A7 7 0 0 1 13-7c0 4-2 9-13 16z';
const STAR = 'M0-12 3.400-4.200 12-3.600 5.400 2 7.600 10.400 0 5.800-7.600 10.400-5.400 2-12-3.600-3.400-4.200z';
const eyeDot = (x: number, dx = 0) => `<ellipse cx="${x + dx}" cy="52" rx="4.300" ry="5.600" fill="${INK}"/><circle cx="${x + dx - 1.4}" cy="49.600" r="1.700" fill="#fff"/><circle cx="${x + dx + 1.500}" cy="54.500" r=".9" fill="#fff"/>`;
const arc = (x: number) => line(`M${x - 6} 54Q${x} 44.500 ${x + 6} 54`, 3.4, INK);
const lid = (x: number) => line(`M${x - 6} 51Q${x} 57.500 ${x + 6} 51`, 3.2, INK);
const L = 47, R = 81;
const wetEye = (x: number) => `<ellipse cx="${x}" cy="52" rx="7.500" ry="8.300" fill="${INK}"/><circle cx="${x - 2.4}" cy="48.600" r="3" fill="#fff"/><circle cx="${x + 2.800}" cy="55.500" r="1.600" fill="#fff"/><path d="M${x - 6} 56q6 6 12 0-2 4.300-6 4.300t-6-4.300z" fill="#8CCBFF"/>`;
const EYE: Record<Of<typeof EYES>, () => string> = {
  dots: () => eyeDot(L) + eyeDot(R),
  side: () => [L, R].map(x => `<ellipse cx="${x}" cy="52" rx="7" ry="7" fill="#fff" stroke="${INK}" stroke-width="1.600"/><circle cx="${x + 3}" cy="52.500" r="3.600" fill="${INK}"/>${line(`M${x - 7.500} 47h15`, 3, INK)}`).join(''),
  happy: () => arc(L) + arc(R),
  closed: () => lid(L) + lid(R),
  wink: () => eyeDot(L) + arc(R),
  hearts: () => [L, R].map(x => at(x, 52.500, 0.68, `<path d="${HEART}" fill="#F0284A"/><circle cx="-6" cy="-7" r="2.200" fill="#fff" opacity=".6"/>`)).join(''),
  stars: () => [L, R].map(x => at(x, 52, 0.72, `<path d="${STAR}" fill="#FFC21A" stroke="#E08A00" stroke-width="1.800" stroke-linejoin="round"/>`)).join(''),
  wet: () => wetEye(L) + wetEye(R) + line('M38 41q5-4 10-4M90 41q-5-4-10-4', 2.8, INK),
  tears: () => lid(L) + lid(R) + [L, R].map(x => `<path d="M${x - 4} 57h8v20q-4 5-8 0z" fill="#6CC0FF"/><path d="M${x - 1.5} 59v16" stroke="#fff" stroke-width="1.600" opacity=".7"/>`).join('') + line('M38 42q5-4 10-4M90 42q-5-4-10-4', 2.8, INK),
  tight: () => line(`M${L - 6} 47l9 5.500-9 5.500M${R + 6} 47l-9 5.500 9 5.500`, 3.3, INK),
  wide: () => [L, R].map(x => `<circle cx="${x}" cy="51.500" r="8.500" fill="#fff" stroke="${INK}" stroke-width="1.800"/><circle cx="${x}" cy="52" r="3.200" fill="${INK}"/>`).join('') + line('M40 38q6-4 11-1M88 38q-6-4-11-1', 2.800, INK),
  angry: () => line(`M${L - 7} 43l13 6M${R + 7} 43l-13 6`, 4, INK) + [L, R].map(x => `<circle cx="${x + (x < 64 ? 1 : -1)}" cy="54" r="4" fill="${INK}"/>`).join(''),
};
const MOUTH: Record<Of<typeof MOUTHS>, () => string> = {
  smile: () => line('M57 63Q64 70 71 63', 3, INK),
  cat: () => line('M54.500 62.500q4.500 6 9.500 0 5 6 9.500 0', 2.8, INK),
  laugh: () => `<path d="M53 61h22q-1 14-11 14T53 61z" fill="#7A1F2B" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/><path d="M57 70.500q7-5 14 0-3 4-7 4t-7-4z" fill="#FF7A8C"/>`,
  tongue: () => `<path d="M61 65h9v5.500a4.500 4.500 0 0 1-9 0z" fill="#FF7A8C" stroke="#D9485A" stroke-width="1.500"/>` + line('M56 63.500q8 5 16 0', 3, INK),
  kiss: () => line('M62 60q6 1 1.500 4 5 2-1 5', 2.700, INK),
  oh: () => `<ellipse cx="64" cy="67" rx="4.600" ry="6" fill="#7A1F2B" stroke="${INK}" stroke-width="1.600"/>`,
  flat: () => line('M58 65.500h12', 3, INK),
  frown: () => line('M56.500 68Q64 60.500 71.500 68', 3, INK),
  wavy: () => line('M54 66q3.300-4 6.600 0t6.600 0 6.600 0', 2.800, INK),
};

type Coat = { fur: string; ears: (c: string, e: string) => string; belly?: string; face?: (c: string, e: string) => string; tail?: (c: string, e: string) => string; feet?: string };
const inner = '#FFB7C8';
const nose = (y = 59) => fill(`M61.500 ${y}h5L64 ${y + 2.800}z`, '#E8607F');
const COATS: Record<Of<typeof WHO>, Coat> = {
  hope: { fur: '#FF6FA3', ears: (c, e) => line('M64 20V11', 3.4, e) + fill('M63.500 12C56 13 50 9 49 2c8-1 14 2 14.500 10zM64.500 12C72 13 78 9 79 2c-8-1-14 2-14.500 10z', '#59C36A', '#2F9A48'), belly: '#FFC7DA' },
  biral: { fur: '#FFB35C', ears: (c, e) => two(fill('M31 40L29 12q0-3 3-2l20 13z', c, e, 2.4) + fill('M35 27l-1-9 9 7z', inner)), belly: '#FFF0DC', face: (_c, e) => line('M64 21v7M57 22l1 5M71 22l-1 5', 3, e) + two(line('M25 57l9 1.500M26 66l8-2', 1.900, e)) + nose(), tail: (c, e) => limbs([['M84 104q22 4 19-17', 7]], c, e) },
  bhalu: { fur: '#C58A5C', ears: (c, e) => two(ball(37, 24, 10, c, e) + ball(37, 25, 5, '#F0C7A0')), belly: '#F0D2B0', face: () => ball(64, 63, 13, '#F6DFC4', '#F6DFC4', 9.500) + ball(64, 58.500, 3.600, INK, INK, 2.600) },
  chhana: { fur: '#FFD84A', ears: (_c, e) => line('M64 20q-1-8-7-10M64 20q1-8 6-11', 3.600, e), belly: '#FFF0AE', face: () => fill('M56 60q8-5 16 0-3 7-8 7t-8-7z', '#FF9A2E', '#DB7410'), feet: '#FF9A2E' },
  bagha: { fur: '#FF9F3D', ears: (c, e) => two(ball(37, 25, 9.500, c, e) + ball(37, 26, 4.600, '#FFE3C2')), belly: '#FFF3E0', face: () => ball(64, 64, 12, '#FFF3E0', '#FFF3E0', 8) + line('M64 21v9M55 23l2 7M73 23l-2 7', 3.600, '#5A2E12') + two(line('M28 47l8 2M28 58l8-1', 3.400, '#5A2E12')) + nose(), tail: (c, e) => limbs([['M84 104q22 4 19-17', 7]], c, e) + line('M99 101l5 4M103 93l6 1', 3, '#5A2E12') },
  khargosh: { fur: '#FFFDFB', ears: (c, e) => two(fill('M43 28Q33 12 39 0q10-3 14 25z', c, e, 2.4) + fill('M45 22q-6-10-3-17 5 2 7 16z', inner)), belly: '#FFE7EE', face: () => nose() },
  panda: { fur: '#FFFFFF', ears: () => two(ball(37, 24, 10, '#3A3A46', '#26262F')), belly: '#FFFFFF', face: () => `<ellipse cx="46" cy="53" rx="10.500" ry="11.500" fill="#3A3A46" transform="rotate(20 46 53)"/><ellipse cx="82" cy="53" rx="10.500" ry="11.500" fill="#3A3A46" transform="rotate(-20 82 53)"/>` + ball(64, 60, 3.400, INK, INK, 2.400) },
};

type Limbs = { under?: [string, number][]; over?: [string, number][] };
const ARM: Record<Of<typeof ARMS>, Limbs> = {
  down: { under: [['M46 90L36 101', 9.5], ['M82 90L92 101', 9.5]] },
  wave: { under: [['M46 91L36 101', 9.5], ['M83 88L106 66', 9.5]] },
  cheer: { under: [['M45 88L22 66', 9.5], ['M83 88L106 66', 9.5]] },
  hug: { over: [['M44 91L56 98', 9.5], ['M84 91L72 98', 9.5]] },
  cheeks: { over: [['M43 92L41 74', 9], ['M85 92L87 74', 9]] },
  hips: { under: [['M46 88L32 93L42 102', 8.5], ['M82 88L96 93L86 102', 8.5]] },
  hold: { over: [['M43 92L50 101', 9.5], ['M85 92L78 101', 9.5]] },
  think: { under: [['M82 90L92 101', 9.5]], over: [['M45 95L57 78', 9]] },
  point: { under: [['M46 91L36 101', 9.5]], over: [['M83 91L108 84', 9]] },
};

const FONT = "'Baloo Da 2','Baloo Da','Hind Siliguri','Kohinoor Bangla','Bangla Sangam MN','Noto Sans Bengali','Nirmala UI','Arial Rounded MT Bold',system-ui,sans-serif";
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

/** `style`: extra CSS, for a page that brings its own font file. */
export function stickerSvg(r: StickerRecipe, px = 512, style = ''): string {
  const coat = COATS[r.who];
  const fur = r.color && /^#[0-9a-f]{6}$/i.test(r.color) ? r.color : coat.fur;
  const edge = shade(fur, r.who === 'khargosh' || r.who === 'panda' ? -0.22 : -0.28);
  const limb = r.who === 'panda' ? '#3A3A46' : fur;
  const limbEdge = r.who === 'panda' ? '#26262F' : edge;
  const arms = ARM[r.arms];
  const word = r.word?.trim() ?? '';
  const place = r.place ?? 'side';
  const prop = !r.prop ? '' : place === 'front' ? emoji(r.prop, 64, 99, 38, 'p') : place === 'top' ? emoji(r.prop, 64, 12, 36, 'p', -6) : place === 'back' ? emoji(r.prop, 111, 32, 42, 'p', 12) : emoji(r.prop, 109, 94, 38, 'p', 6);
  const around = r.around ? emoji(r.around, 15, 32, 21, 'q', -14) + emoji(r.around, 113, 20, 26, 'r', 14) : '';
  // The beak and the eye patches are part of the face, so they go under the eyes and over a mouth that would hide them.
  const beak = r.who === 'chhana';
  const body =
    (coat.tail?.(fur, edge) ?? '') +
    two(ball(52, 116, 9, coat.feet ?? limb, coat.feet ? '#DB7410' : limbEdge, 6.500)) +
    (arms.under ? limbs(arms.under, limb, limbEdge) : '') +
    ball(64, 98, 24, fur, edge, 21) + ball(64, 102, 15, coat.belly ?? '#fff', coat.belly ?? '#fff', 13.500);
  const head =
    coat.ears(fur, edge) +
    `<ellipse cx="64" cy="52" rx="38" ry="32" fill="url(#k_fur)" stroke="${edge}" stroke-width="2.200"/>` +
    `<ellipse cx="45" cy="31" rx="10" ry="4.500" fill="#fff" opacity=".38" transform="rotate(-24 45 31)"/>` +
    (beak && r.mouth !== 'laugh' ? '' : coat.face?.(fur, edge) ?? '') +
    (r.blush === false ? '' : `<ellipse cx="36" cy="62" rx="6" ry="3.800" fill="#FF6F8E" opacity=".5"/><ellipse cx="92" cy="62" rx="6" ry="3.800" fill="#FF6F8E" opacity=".5"/>`) +
    EYE[r.eyes]() +
    (beak ? (r.mouth === 'laugh' ? at(0, 3, 1, '') : coat.face!(fur, edge)) : at(0, r.who === 'hope' ? -2 : 1, 1, MOUTH[r.mouth]()));
  const size = word ? Math.min(23, 128 / ([...word].length * 0.5 + 1.4)) : 0;
  const c = r.wordColor ?? '#FF4E8C';
  const label = word
    ? `<text x="64" y="146" text-anchor="middle" font-family="${FONT}" font-weight="800" font-size="${size.toFixed(1)}" fill="${c}" stroke="${c}" stroke-width=".8" stroke-linejoin="round">${esc(word)}</text>`
    : '';
  const top = -12, h = word ? 166 : 140;
  const w = h;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="${64 - w / 2} ${top} ${w} ${h}"><defs>${style && `<style>${style}</style>`}` +
    `<radialGradient id="k_fur" cx=".4" cy=".25" r=".9"><stop offset="0" stop-color="${shade(fur, 0.28)}"/><stop offset=".5" stop-color="${fur}"/><stop offset="1" stop-color="${shade(fur, -0.07)}"/></radialGradient>` +
    `<filter id="k_cut" x="-20%" y="-20%" width="140%" height="140%" color-interpolation-filters="sRGB"><feGaussianBlur in="SourceAlpha" stdDeviation="2.600" result="b"/><feComponentTransfer in="b" result="o"><feFuncR type="linear" slope="0" intercept="1"/><feFuncG type="linear" slope="0" intercept="1"/><feFuncB type="linear" slope="0" intercept="1"/><feFuncA type="linear" slope="22" intercept="-1.600"/></feComponentTransfer><feGaussianBlur in="o" stdDeviation="1.200" result="s"/><feColorMatrix in="s" type="matrix" values="0 0 0 0 .16 0 0 0 0 .1 0 0 0 0 .2 0 0 0 .32 0" result="d"/><feMerge><feMergeNode in="d"/><feMergeNode in="o"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>` +
    `<g filter="url(#k_cut)"><g transform="rotate(${r.lean ?? 0} 64 100)">${place === 'back' ? prop : ''}${body}${head}${place === 'front' || place === 'top' ? prop : ''}${arms.over ? limbs(arms.over, limb, limbEdge) : ''}${place === 'side' ? prop : ''}</g>${around}${label}</g></svg>`;
}

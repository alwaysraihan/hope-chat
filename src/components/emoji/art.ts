/**
 * HopeChat's own emoji, drawn here as SVG text. A message still carries the ordinary emoji character, so every
 * other app and older version shows its own picture of it. An emoji that is not drawn here falls back to the phone's.
 */

import { HAND, HAND_EDGE, INK, at, box, kind, limbs, line, shine } from './shapes';
import { THINGS } from './things';

const HEART = 'M0 9C-11 2-13-3-13-7a7 7 0 0 1 13-3.6A7 7 0 0 1 13-7c0 4-2 9-13 16z';
const STAR = 'M0-12 3.4-4.2 12-3.6 5.4 2 7.6 10.4 0 5.8-7.6 10.4-5.4 2-12-3.6-3.4-4.2z';

const grad = (id: string, stops: string[], kind: 'r' | 'l' = 'r') => {
  const body = stops.map((c, i) => `<stop offset="${i / (stops.length - 1)}" stop-color="${c}"/>`).join('');
  return kind === 'r'
    ? `<radialGradient id="${id}" cx="0.42" cy="0.3" r="0.75">${body}</radialGradient>`
    : `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${body}</linearGradient>`;
};
const heart = (x: number, y: number, s: number, c = '#F0284A', turn = 0) => at(x, y, s, `<path d="${HEART}" fill="${c}"/><ellipse cx="-6.5" cy="-7.5" rx="3" ry="2" fill="#fff" opacity="0.45"/>`, turn);
const star = (x: number, y: number, s: number, c = '#FFC21A') => at(x, y, s, `<path d="${STAR}" fill="${c}" stroke="${c}" stroke-width="2.4" stroke-linejoin="round"/>`);
const both = (l: string) => l + `<g transform="translate(64 0) scale(-1 1)">${l}</g>`;

/* Eyes */
const dots = both(`<ellipse cx="22" cy="27" rx="3.7" ry="5.2" fill="${INK}"/><circle cx="21" cy="24.8" r="1.4" fill="#fff"/>`);
const arches = both(line('M16.5 29.5Q22 20.5 27.5 29.5', 3.3));
const lids = both(line('M16.5 26.5Q22 32 27.5 26.5', 3));
const squeezed = both(line('M17 22.5 26 27 17 31.5', 3.2));
const wide = both(`<circle cx="21.5" cy="27" r="7" fill="#fff"/><circle cx="22" cy="27.5" r="3.4" fill="${INK}"/><circle cx="21" cy="26" r="1.1" fill="#fff"/>`);
const wet = both(`<ellipse cx="21" cy="29" rx="7" ry="7.6" fill="${INK}"/><circle cx="19" cy="26" r="2.7" fill="#fff"/><circle cx="24" cy="31" r="1.4" fill="#fff"/><path d="M15 32.6c3 4 9 4 12 0-.8 3-3.400 4.600-6 4.600s-5.200-1.600-6-4.600z" fill="#7CC8FF"/>`);

/* Mouths */
const grin = (y = 0) => at(0, y, 1, `<path d="M15.500 36.500h33c0 10.500-7.300 17-16.500 17s-16.500-6.500-16.500-17z" fill="#7A1F1F"/><path d="M17 36.500h30c0 3-1 4.700-2.600 4.700H19.600c-1.600 0-2.600-1.700-2.600-4.700z" fill="#fff"/><path d="M22 49.600c2.500-4.400 6-5 10-5s7.500.6 10 5c-2.700 2.500-6.200 3.900-10 3.900s-7.300-1.400-10-3.900z" fill="#FF6B7A"/>`);
const teeth = `<path d="M16 37h32c0 9-6.500 14.500-16 14.500S16 46 16 37z" fill="#fff" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>${line('M17.500 43.500h29M24.500 37.500v12M32 37.500v13.500M39.500 37.500v12', 1.2, '#D9C7B8')}`;
const smile = line('M20 39.500Q32 51.500 44 39.500', 3.3);
const smallSmile = line('M26 43.500Q32 48.500 38 43.500', 3);
const frown = line('M23 47.500Q32 39 41 47.500', 3.3);
const oh = (rx: number, ry: number, y = 45) => `<ellipse cx="32" cy="${y}" rx="${rx}" ry="${ry}" fill="#7A1F1F"/><ellipse cx="32" cy="${y + ry * 0.55}" rx="${rx * 0.6}" ry="${ry * 0.32}" fill="#FF6B7A"/>`;

/* Extras */
const blush = both('<ellipse cx="14.500" cy="37" rx="5" ry="3.400" fill="#FF6F61" opacity="0.5"/>');
const drop = (x: number, y: number, s = 1, turn = 0) => at(x, y, s, '<path d="M0-8C4-2 5.600 1 5.600 3.600a5.600 5.600 0 0 1-11.200 0C-5.600 1-4-2 0-8z" fill="#4DB3FF"/><ellipse cx="-2" cy="3.500" rx="1.300" ry="2" fill="#fff" opacity="0.7"/>', turn);
const brows = (raise = 0) => both(line(`M16 ${17 - raise}Q21 ${13 - raise} 26 ${15.5 - raise}`, 2.6));
/** A mitten: rounded palm with four finger tips. */
const hand = (x: number, y: number, s: number, turn: number) => at(x, y, s,
  `<path d="M-9 10c-2-5-3-8-2.500-11 .4-2.400 3.500-2.300 4 0l.5 2V-9c0-3 4.200-3 4.300 0V-11c0-3.200 4.400-3.200 4.500 0v2c.1-2.900 4.200-2.800 4.200.2V-6c.2-2.400 3.700-2.300 3.700.3V4c0 6-3 10-9 10-4.500 0-8-1-9.700-4z" fill="${HAND}" stroke="${HAND_EDGE}" stroke-width="1.600" stroke-linejoin="round"/>`, turn);

type Skin = 'sun' | 'rage' | 'hot' | 'cold' | 'sick' | 'imp';
const SKINS: Record<Skin, string[]> = { sun: ['#FFF08A', '#FFD23B', '#FFAE22'], rage: ['#FF9A5C', '#F4512C', '#C9201F'], hot: ['#FFC36B', '#FF7A3D', '#E8412A'], cold: ['#D6F1FF', '#8CCBFF', '#4B9BEA'], sick: ['#E6F2A0', '#B4D455', '#7FB02E'], imp: ['#D3A8FF', '#9B5CF0', '#6B32C9'] };
const face = (inner: string, o: { skin?: Skin; turn?: number; under?: string; over?: string } = {}) =>
  `<defs>${grad('f', SKINS[o.skin ?? 'sun'])}</defs>${o.under ?? ''}<g transform="rotate(${o.turn ?? 0} 32 32)"><circle cx="32" cy="32" r="29" fill="url(#f)"/><ellipse cx="25" cy="11.500" rx="12" ry="4.600" fill="#fff" opacity="0.38" transform="rotate(-14 25 11.500)"/>${inner}</g>${o.over ?? ''}`;

const bigHeart = (c: [string, string], inner = '') =>
  `<defs>${grad('h', c)}</defs><path d="M32 58C10 43 4 33 4 22.500A15 15 0 0 1 32 14.500 15 15 0 0 1 60 22.500C60 33 54 43 32 58z" fill="url(#h)"/><ellipse cx="17.500" cy="18.500" rx="7" ry="4.500" fill="#fff" opacity="0.45" transform="rotate(-32 17.500 18.500)"/>${inner}`;

const flame = `<defs>${grad('a', ['#FF9A1F', '#F4371F'], 'l')}${grad('b', ['#FFE45C', '#FFB01F'], 'l')}</defs><path d="M33 3c3 9 17 17 17 35 0 13-8 23-18.500 23S13 52 13 40c0-8 4-13 7-18 .6 4 2 6.500 4.500 8C24 20 27 10 33 3z" fill="url(#a)"/><path d="M33 29c1.500 6 8 9 8 18 0 7-4 12-9.500 12S22 54 22 48c0-5 2.500-8 4-10 .6 2.500 1.600 3.600 3 4.400C29 37 30.500 32.500 33 29z" fill="url(#b)"/>`;

const SKIN_TONES = [[HAND, HAND_EDGE], ['#FBDCC0', '#D9A27C'], ['#EBC19A', '#BF8A5E'], ['#CB9467', '#97633A'], ['#9A6440', '#6A3F22'], ['#5F4030', '#38231A']];
const thumb = (tone: number) => {
  const [c, e] = SKIN_TONES[tone];
  const finger = (y: number, w: number) => `<rect x="${52 - w}" y="${y}" width="${w}" height="9.800" rx="4.900" fill="${c}" stroke="${e}" stroke-width="1.800"/>`;
  return `<path d="M15 30c7-2 11-9 12.500-18 .8-5 1.800-8 5-8 4.500 0 6.500 4 6 10-.4 4.500-1.500 7.500-2.500 11h14v30c-4 4-9 5-16 5-8 0-13-2-19-4z" fill="${c}" stroke="${e}" stroke-width="1.800" stroke-linejoin="round"/>${finger(24.5, 21)}${finger(33.3, 23)}${finger(42.1, 21)}${finger(50.4, 18)}<rect x="4" y="28" width="13" height="31" rx="4" fill="#FF4E8C"/><rect x="6.500" y="31" width="2.600" height="12" rx="1.300" fill="#fff" opacity="0.5"/>`;
};

const smiley = (bits: string) => face(bits);
const ART: Record<string, () => string> = {
  '😀': () => smiley(dots + grin()),
  '😂': () => face(arches + grin(-1), { over: drop(7, 38, 1.25, 38) + drop(57, 38, 1.25, -38) }),
  '🤣': () => face(squeezed + grin(-1), { turn: -24, over: drop(8, 29, 1.15, 30) + drop(55, 47, 1.15, -60) }),
  '😊': () => smiley(blush + arches + smile),
  '🥹': () => smiley(brows(1) + wet + smallSmile),
  '😍': () => smiley(heart(20.5, 26, 0.78) + heart(43.5, 26, 0.78) + grin(1)),
  '🥰': () => face(blush + arches + smile, { over: heart(9, 17, 0.55, '#FF4E8C', -14) + heart(56, 24, 0.62, '#FF4E8C', 12) + heart(51, 54, 0.7, '#FF4E8C', 10) }),
  '😘': () => face(blush + `<ellipse cx="22" cy="27" rx="3.700" ry="5.200" fill="${INK}"/><circle cx="21" cy="24.800" r="1.400" fill="#fff"/>` + line('M36.500 29Q42 22 47.500 29', 3.3) + line('M30 39c4-1 6 1 4 3-1 1-2 1-3 1 2 0 4 1 3.500 3-.5 1.600-2.500 2-4.500 1.500', 2.8), { over: heart(50, 46, 0.72) }),
  '😋': () => smiley(arches + smile + '<path d="M33 45.500c4 0 7-1.600 9-3.500 2 4 2 9-1.600 10.400C36.500 54 33.500 50.500 33 45.500z" fill="#FF6B7A" stroke="#D9485A" stroke-width="1"/>'),
  '😎': () => smiley(`<path d="M7 21.500h50l-1.500 4c-.5 6.500-4 10-9.500 10s-10-3-11-9.500h-6C28 32.500 23.500 35.500 18 35.500S9 32 8.500 25.500z" fill="#1E1F27"/><path d="M13 25l7 0-5 7c-1.500-1.500-2-4-2-7zM40 25h7l-5 7c-1.500-1.500-2-4-2-7z" fill="#fff" opacity="0.3"/>` + smile),
  '🤔': () => face(dots + line('M16 18.500Q21 16 26.500 18', 2.8) + line('M37 15Q43 10.500 49 14.500', 2.8) + line('M27 41.500Q34 38 41 41', 3), { over: at(24, 53, 1, `<path d="M-13 9c0-7 3-11 8-11.500 4-.4 9-2.500 13-5 2.600-1.600 4.600 1.400 2.500 3.500L4 2c4 .5 5.500 2.500 4.500 5C7 10.500 1 12-5 11.500z" fill="${HAND}" stroke="${HAND_EDGE}" stroke-width="1.700" stroke-linejoin="round"/>`) }),
  '🤭': () => face(blush + arches, { over: hand(32, 47, 1.15, -62) }),
  '😴': () => face(lids + oh(4, 5, 45), { over: line('M44 8h9l-9 9h9', 3, '#3F7BE0') + line('M56 21h5.500l-5.500 6h5.500', 2.4, '#3F7BE0') }),
  '😭': () => smiley(both('<path d="M17.500 29h9v27c-4.500-1.200-7-2.800-9.700-5.200z" fill="#4DB3FF"/><path d="M20 31h2v21l-2-1.600z" fill="#fff" opacity="0.5"/>') + lids + brows(-1) + oh(7, 7, 45)),
  '😢': () => face(dots + brows(1) + frown, { over: drop(16.5, 43, 1.1) }),
  '😡': () => face(both(line('M14.500 19 27 24.500', 3.6)) + both(`<ellipse cx="22.500" cy="29" rx="3.500" ry="4.200" fill="${INK}"/>`) + frown, { skin: 'rage' }),
  '🤯': () => `<defs>${grad('f', SKINS.sun)}${grad('b', ['#FFE36B', '#FF7A2F'])}</defs><path d="M26 25c1-6-1-9-6-9-6 0-8-7-2-9 1-5 8-6 11-3 4-4 11-2 11 2 6-1 9 6 5 9-3 2-8 0-8 5l1 5z" fill="url(#b)"/><path d="M5 26l7 3 5-5 6 5 6-5 6 5 6-5 6 5 5-5 7 2a29 29 0 1 1-54 0z" fill="url(#f)"/>` + at(0, 9, 1, wide) + oh(4.6, 5.4, 52),
  '😮': () => smiley(dots + brows(1) + oh(6, 7.5, 46)),
  '😅': () => face(arches + grin(), { over: drop(51, 12, 1.15, -18) }),
  '🙃': () => `<defs>${grad('f', SKINS.sun)}</defs><circle cx="32" cy="32" r="29" fill="url(#f)"/><g transform="rotate(180 32 32)">${dots}${smile}</g>`,
  '😇': () => face(arches + smile + blush, { over: '<ellipse cx="32" cy="7" rx="17" ry="4.600" fill="none" stroke="#2F9BFF" stroke-width="4"/><ellipse cx="32" cy="6.400" rx="17" ry="4.600" fill="none" stroke="#A8DBFF" stroke-width="1.400"/>' }),
  '🥳': () => face(arches + `<path d="M29 41l22-3 1 6-22 1z" fill="#FF4E8C"/><circle cx="54" cy="41" r="5" fill="none" stroke="#7C5CFF" stroke-width="3"/>`, { over: '<path d="M10 20 19 0l17 13z" fill="#7C5CFF" stroke="#7C5CFF" stroke-width="2" stroke-linejoin="round"/><path d="M14.500 11.500 29 18M17.500 5 34 13" stroke="#FFD23B" stroke-width="2.600"/><circle cx="18.500" cy="2.500" r="3" fill="#FF4E8C"/><circle cx="50" cy="8" r="2.400" fill="#1FB37A"/><path d="M57 18l4-3M43 4l2-3" stroke="#FF4E8C" stroke-width="2.600" stroke-linecap="round"/><circle cx="7" cy="54" r="2.200" fill="#4DB3FF"/>' }),
  '🤩': () => smiley(star(20.5, 26, 0.86, '#F0284A') + star(43.5, 26, 0.86, '#F0284A') + grin(2)),
  '😁': () => smiley(arches + teeth),
  '😆': () => smiley(squeezed + grin()),
  '🫠': () => `<defs>${grad('f', SKINS.sun)}</defs><path d="M32 4C16 4 6 15 6 30c0 9 3 13 2 18-1 4-6 4-6 8 0 5 9 6 30 6s30-1 30-6c0-4-5-4-6-8-1-5 2-9 2-18C58 15 48 4 32 4z" fill="url(#f)"/><ellipse cx="25" cy="12" rx="11" ry="4" fill="#fff" opacity="0.38"/>${dots}${line('M20 41Q30 52 45 44', 3.3)}`,
  '😳': () => smiley(blush + brows(2) + wide + line('M27 46h10', 3)),
  '🤗': () => face(blush + arches + smile, { over: hand(11, 50, 0.95, 24) + `<g transform="translate(64 0) scale(-1 1)">${hand(11, 50, 0.95, 24)}</g>` }),
  '🫡': () => face(dots + line('M25 45h14', 3.2), { over: at(46, 14, 1, `<path d="M-19 3C-12-3-2-7 8-8c4-.4 8 2 9 6l1 5C10 6 0 5-5 4.500-10 5-15 6-18 6.500c-2.400.4-3-2-1-3.500z" fill="${HAND}" stroke="${HAND_EDGE}" stroke-width="1.700" stroke-linejoin="round"/>`) }),
  '😷': () => smiley(dots + '<path d="M13.500 37c6-1 12-3 18.500-3s12.500 2 18.500 3v9c-4 8-11 12-18.500 12S17.500 54 13.500 46z" fill="#EAF4FB" stroke="#B9D2E3" stroke-width="1.600"/>' + line('M4.500 34l9 4M59.500 34l-9 4', 2, '#B9D2E3') + line('M21 42.500q11-2.500 22 0M21 49q11 2.500 22 0', 1.6, '#B9D2E3')),
  '🤒': () => face(both(line('M16 21.500Q21 18.500 26 21', 2.4)) + lids + line('M22 46Q28 41 35 44', 3.2), { over: at(43, 44, 1, '<rect x="-8" y="-3.300" width="26" height="6.600" rx="3.300" fill="#F4F7FA" stroke="#B4C2CE" stroke-width="1.500"/><path d="M-5 0H9" stroke="#F0284A" stroke-width="2.600" stroke-linecap="round"/>', -24) }),
  '🥱': () => face(lids + oh(8, 9, 45), { over: hand(48, 51, 0.95, -28) }),
  '❤': () => bigHeart(['#FF6B7E', '#E3123A']),
  '🧡': () => bigHeart(['#FFB65C', '#F57A0F']),
  '💛': () => bigHeart(['#FFEB7A', '#F8BC12']),
  '💚': () => bigHeart(['#7BE08D', '#1FA547']),
  '💙': () => bigHeart(['#7CC4FF', '#1E74E8']),
  '💜': () => bigHeart(['#CFA0FF', '#8440DE']),
  '🩷': () => bigHeart(['#FFA9C8', '#FF4E8C']),
  '🖤': () => bigHeart(['#6B6E7B', '#1B1C22']),
  '💔': () => bigHeart(['#FF6B7E', '#E3123A'], '<path d="M33 14 27 25l9 7-8 9 4 17" fill="none" stroke="#fff" stroke-width="4" stroke-linejoin="round"/>'),
  '❤‍🔥': () => flame + heart(32, 45, 1.15),
  '💕': () => heart(23, 27, 1.5, '#FF7FAE', -10) + heart(45, 45, 1.15, '#FF4E8C', 12),
  '💖': () => bigHeart(['#FFA9C8', '#FF4E8C'], star(46, 21, 0.6, '#FFF3B0') + star(19, 36, 0.42, '#FFF3B0') + star(35, 44, 0.42, '#FFF3B0')),
  '💝': () => bigHeart(['#FFA9C8', '#FF4E8C'], '<path d="M5 30c9 5 45 5 54 0M32 14.500V58" fill="none" stroke="#FFD23B" stroke-width="4.500"/><path d="M32 33c-9-9-15-2-9 1 3 1.500 6 .5 9-1zm0 0c9-9 15-2 9 1-3 1.500-6 .5-9-1z" fill="#FFD23B" stroke="#E8930C" stroke-width="1.300"/>'),
  '✨': () => ['M26 12c2 14 6 18 20 20-14 2-18 6-20 20-2-14-6-18-20-20 14-2 18-6 20-20z', 'M50 4c1 6 3 8 9 9-6 1-8 3-9 9-1-6-3-8-9-9 6-1 8-3 9-9z', 'M50 43c.8 5 2.500 6.700 7.500 7.500-5 .8-6.700 2.500-7.500 7.500-.8-5-2.500-6.700-7.500-7.500 5-.8 6.700-2.500 7.500-7.500z'].map(d => `<path d="${d}" fill="#FFC21A"/>`).join(''),
  '⭐': () => `<defs>${grad('s', ['#FFE978', '#FFB916'])}</defs>` + at(32, 34, 2.25, `<path d="${STAR}" fill="url(#s)" stroke="#FFB916" stroke-width="2" stroke-linejoin="round"/>`),
  '🌟': () => `<defs>${grad('s', ['#FFF3A8', '#FFC21A'])}</defs>` + line('M32 3v5M8 12l4 4M56 12l-4 4M3 42l5-2M61 42l-5-2M32 57v4', 3, '#FFB916') + at(32, 34, 1.8, `<path d="${STAR}" fill="url(#s)" stroke="#FFB916" stroke-width="2.200" stroke-linejoin="round"/>`),
  '🔥': () => flame,
  '💯': () => `<g transform="rotate(-10 32 32)">${line('M8 17l6-4v24', 5.5, '#E3123A')}<ellipse cx="28" cy="25" rx="7" ry="11" fill="none" stroke="#E3123A" stroke-width="5.500"/><ellipse cx="49" cy="25" rx="7" ry="11" fill="none" stroke="#E3123A" stroke-width="5.500"/>${line('M9 49Q32 42 56 43M20 56Q34 51 48 51', 4.5, '#E3123A')}</g>`,
};

const eyesAt = (dx: number, dy: number) => both(`<ellipse cx="21.5" cy="27" rx="6.5" ry="7" fill="#fff"/>`) + [21.5, 42.5].map(x => `<circle cx="${x + dx}" cy="${27 + dy}" r="3.400" fill="${INK}"/>`).join('');
const flat = line('M24 45h16', 3.3);
const half = both(`<path d="M15.500 26h12a6 6 0 0 1-12 0z" fill="${INK}"/>`) + both(line('M14.500 25h14', 3));
const tongue = '<path d="M27 43h10v8q-1 6-5 6t-5-6z" fill="#FF6B7A" stroke="#D9485A" stroke-width="1.600"/>';
const lowBrows = both(line('M15 21.500Q20 16 26 15.500', 2.6));
const winkEye = `<ellipse cx="22" cy="27" rx="3.700" ry="5.200" fill="${INK}"/><circle cx="21" cy="24.800" r="1.400" fill="#fff"/>` + line('M36.500 29Q42 22 47.500 29', 3.3);
const point = (turn: number) => at(32, 33, 1, limbs([['M-1 12L-1 6', 23], ['M-7-2L-8-24', 9]]) + limbs([['M1-1L1 5', 7], ['M8 1L8 6', 7], ['M-12 9L0 7', 7.500]]), turn);
const badge = (c: string, edge: string, inner: string) => box(5, 5, 54, 54, 16, c, edge) + shine(17, 13, 7, 2.600, -12) + inner;

/** More faces and signs people reach for. */
const MORE: Record<string, () => string> = {
  '😃': () => smiley(dots + grin(-1)),
  '😄': () => smiley(arches + grin()),
  '🙂': () => smiley(dots + smallSmile),
  '☺': () => smiley(blush + arches + smallSmile),
  '😉': () => smiley(winkEye + smile),
  '😌': () => smiley(blush + lids + smallSmile),
  '😏': () => smiley(eyesAt(2.500, 0) + brows(1) + line('M25 45Q36 48 42 39.500', 3.3)),
  '😒': () => smiley(eyesAt(3, 0) + both(line('M14 21.500h15', 3.2)) + line('M24 47Q32 41 40 45', 3.2)),
  '🙄': () => smiley(eyesAt(1, -3.500) + brows(3) + flat),
  '😐': () => smiley(dots + flat),
  '😑': () => smiley(both(line('M16.500 27.500h11', 3.2)) + flat),
  '😬': () => smiley(dots + teeth),
  '😔': () => smiley(lids + lowBrows + frown),
  '😞': () => smiley(lids + lowBrows + line('M25 47Q32 41 39 47', 3.2)),
  '🥺': () => smiley(blush + lowBrows + wet + line('M27 47Q32 43 37 47', 3)),
  '🥲': () => face(blush + arches + smile, { over: drop(17, 40, 1.05) }),
  '😓': () => face(lids + line('M25 46Q32 41 39 46', 3.2), { over: drop(51, 16, 1.15, -12) }),
  '😩': () => smiley(squeezed + lowBrows + `<path d="M20 53q2-13 12-13t12 13q-12-5-24 0z" fill="#7A1F1F"/>`),
  '😤': () => face(both(line('M15 20 26 24', 3.4)) + lids + line('M25 43Q32 39 39 43', 3.2), { over: at(13, 53, 0.36, '<path d="M17 38a11 11 0 0 1-1-22 15 15 0 0 1 28-3 12.500 12.500 0 0 1 4 25z" fill="#fff" stroke="#B5C6DA" stroke-width="4"/>'.replace('<path', '<path transform="translate(-32 -26)"')) + at(51, 53, 0.36, '<path transform="translate(-32 -26)" d="M17 38a11 11 0 0 1-1-22 15 15 0 0 1 28-3 12.500 12.500 0 0 1 4 25z" fill="#fff" stroke="#B5C6DA" stroke-width="4"/>') }),
  '😠': () => smiley(both(line('M14.500 19 27 24', 3.4)) + dots + frown),
  '😱': () => face(brows(3) + wide + oh(6.500, 10, 48), { skin: 'cold', over: hand(8, 45, 0.9, 14) + `<g transform="translate(64 0) scale(-1 1)">${hand(8, 45, 0.9, 14)}</g>` }),
  '😨': () => face(brows(2) + wide + oh(5, 5, 47), { skin: 'cold' }),
  '😜': () => smiley(winkEye + smile + at(4, 0, 1, tongue)),
  '🤪': () => face(`<circle cx="21" cy="27" r="8.500" fill="#fff"/><circle cx="22.500" cy="25" r="3.400" fill="${INK}"/><circle cx="43" cy="26" r="6" fill="#fff"/><circle cx="42" cy="28" r="2.800" fill="${INK}"/>` + smile + tongue, { turn: -10 }),
  '😝': () => smiley(squeezed + smile + tongue),
  '🤫': () => face(dots + brows(1) + line('M27 44h10', 3), { over: at(32, 54, 0.62, limbs([['M0 12L0 8', 23], ['M-2-2L-2-22', 10]])) }),
  '🤐': () => smiley(dots + line('M17 45h30', 5, '#8E93A3') + line('M20 42v6M25 42v6M30 42v6M35 42v6M40 42v6', 1.800, '#fff') + `<rect x="42" y="44" width="6" height="11" rx="2.500" fill="#C5CCDA" stroke="#8E93A3" stroke-width="1.500"/>`),
  '🥵': () => face(lowBrows + dots + line('M23 43h18', 3) + at(0, 1, 1, tongue), { skin: 'hot', over: drop(8, 24, 1.1) + drop(56, 30, 1.1) }),
  '🥶': () => face(brows(1) + dots + teeth, { skin: 'cold', over: '<path d="M12 45l3 13 3-10 4 14 4-12" fill="#EAF7FF" stroke="#8CCBFF" stroke-width="1.500" stroke-linejoin="round"/><path d="M52 45l-3 13-3-10-4 14-4-12" fill="#EAF7FF" stroke="#8CCBFF" stroke-width="1.500" stroke-linejoin="round"/>' }),
  '🤢': () => face(both(line('M15.500 21Q21 23.500 26 21', 2.800)) + half + line('M22 46q3-4 6.500 0t6.500 0 6.500 0', 3.2), { skin: 'sick' }),
  '🤓': () => smiley(dots + both(`<circle cx="21.500" cy="27" r="9.500" fill="#fff" fill-opacity=".35" stroke="#2B2E3A" stroke-width="3"/>`) + line('M31 27h2', 3, '#2B2E3A') + smile + '<rect x="28.500" y="46" width="7" height="6" rx="1.500" fill="#fff" stroke="#D9C7B8"/>'),
  '😈': () => face(both(line('M14.500 18.500 27 23.500', 3.4)) + dots + smile, { skin: 'imp', under: both('<path d="M12 20Q3 14 7 2q4 9 16 10z" fill="#9B5CF0" stroke="#6B32C9" stroke-width="1.800" stroke-linejoin="round"/>') }),
  '👻': () => '<path d="M32 4c14 0 21 10 21 24v28q-2 6-7 0-4-4-7 1-4 5-7 0-3-5-7 0-4 5-7-1-3-5-7 0-5 5-7 0V28C12 14 18 4 32 4z" fill="#fff" stroke="#B9C2D0" stroke-width="2"/>'.replace('0V28', 'V28') + kind(32, 27, 1.35) + shine(20, 16, 2.4, 5, 30),
  '💀': () => '<path d="M32 5c17 0 26 11 26 24 0 9-4 14-10 17v9q0 4-4 4H20q-4 0-4-4v-9C10 43 6 38 6 29 6 16 15 5 32 5z" fill="#F4F1EA" stroke="#B9B2A3" stroke-width="2"/>' + both('<ellipse cx="21" cy="31" rx="7" ry="8" fill="#2B2E3A"/>') + '<path d="M32 38l4 7h-8z" fill="#2B2E3A"/>' + line('M26 52v7M32 52v7M38 52v7', 2.2, '#B9B2A3'),
  '🤖': () => line('M32 14V6', 3, '#8E93A3') + `<circle cx="32" cy="6" r="3.500" fill="#FF4E8C"/>` + box(3, 28, 8, 14, 4, '#7DB4FF', '#3F7BD8') + box(53, 28, 8, 14, 4, '#7DB4FF', '#3F7BD8') + box(9, 14, 46, 42, 14, '#DCE7F5', '#8FA8C8') + box(15, 21, 34, 27, 9, '#22304A') + kind(32, 33, 1.25, '#7DF0D0'),
  '💋': () => '<path d="M4 30Q18 14 26 18q6 3 6 3t6-3q8-4 22 12Q48 50 32 50T4 30z" fill="#F0284A" stroke="#B3142D" stroke-width="2" stroke-linejoin="round"/><path d="M12 31q12-5 20-1 8-4 20 1-10 7-20 7t-20-7z" fill="#8E0F2C"/>' + shine(24, 44, 6, 1.800),
  '✊': () => limbs([['M32 48L32 38', 28], ['M21 34L21 22', 8], ['M29 34L29 18', 8], ['M37 34L37 19', 8], ['M45 36L45 24', 8]]) + limbs([['M20 42L36 38', 8.500]]),
  '👊': () => limbs([['M32 40L32 34', 34], ['M18 30L18 22', 9], ['M27 28L27 18', 9], ['M37 28L37 18', 9], ['M46 30L46 22', 9]]) + limbs([['M20 46L40 44', 9]]) + line('M7 10l4 4M57 10l-4 4M32 3v4', 3, '#FF4E8C'),
  '✋': () => limbs([['M32 47L33 41', 25], ['M24 36L22 16', 8], ['M31 33L30 9', 8], ['M39 33L40 11', 8], ['M46 37L49 19', 8], ['M24 49L12 37', 8.500]]),
  '☝': () => point(0), '👆': () => point(0), '👉': () => point(90), '👇': () => point(180), '👈': () => at(64, 0, 1, `<g transform="scale(-1 1)">${point(90)}</g>`),
  '🌹': () => line('M32 34Q30 50 33 62', 4, '#25853F') + '<path d="M31 50Q18 52 14 40q13-1 17 10zM33 55q12 0 15-11-12 0-15 11z" fill="#3DB65B" stroke="#25853F" stroke-width="1.800"/><path d="M32 40C16 40 10 26 15 11q7 0 9 4 3-9 8-11 5 2 8 11 2-4 9-4c5 15-1 29-17 29z" fill="#F0284A" stroke="#B3142D" stroke-width="1.800" stroke-linejoin="round"/>' + line('M24 15q-1 14 8 24M40 15q1 14-8 24M27 19q5 5 10 0', 2, '#B3142D'),
  '✅': () => badge('#34C26B', '#1F9A4E', line('M19 33l9 9 17-19', 7, '#fff')),
  '❌': () => line('M13 13 51 51M51 13 13 51', 13, '#B81B28') + line('M13 13 51 51M51 13 13 51', 9.500, '#F33A45'),
  '❗': () => line('M32 9v28', 12, '#B81B28') + line('M32 9v28', 8.500, '#F33A45') + '<circle cx="32" cy="54" r="6" fill="#F33A45" stroke="#B81B28" stroke-width="1.800"/>',
  '❓': () => line('M19 20Q20 8 32 8t13 11q0 7-7 11-6 3-6 9', 12, '#B81B28') + line('M19 20Q20 8 32 8t13 11q0 7-7 11-6 3-6 9', 8.500, '#F33A45') + '<circle cx="32" cy="55" r="6" fill="#F33A45" stroke="#B81B28" stroke-width="1.800"/>',
  '💤': () => line('M9 34h15L9 53h15', 5.500, '#5B8DEF') + line('M29 20h12L29 35h12', 4.600, '#7DA6F5') + line('M46 7h10L46 19h10', 3.800, '#A3C1FA'),
  '💥': () => '<path d="M32 2l6 13 13-8-4 15 15 3-12 9 9 13-16-2-3 16-10-11-12 9 0-16-16-2 11-10-8-13 15 1z" fill="#FF9F2E" stroke="#E5432E" stroke-width="2.400" stroke-linejoin="round"/><path d="M32 17l4 8 8-3-3 8 7 4-9 2-1 8-7-6-8 3 2-8-7-5 8-1z" fill="#FFE45C"/>',
  '💦': () => drop(20, 40, 2.300, 25) + drop(43, 24, 2, 35) + drop(48, 50, 1.300, 60),
  '🎵': () => line('M27 48V11q3 11 17 14', 6, '#6B4EE6') + '<ellipse cx="19" cy="50" rx="9.500" ry="7.500" fill="#6B4EE6" stroke="#4B34B0" stroke-width="1.800"/>',
  '📸': () => box(4, 18, 56, 38, 9, '#3A3E4E', '#1D1E26') + box(20, 10, 24, 11, 4, '#3A3E4E', '#1D1E26') + '<circle cx="32" cy="37" r="14" fill="#C5CCDA"/><circle cx="32" cy="37" r="10.500" fill="#7DB4FF" stroke="#22304A" stroke-width="3"/>' + shine(28, 33, 3, 3) + at(51, 11, 0.95, '<path d="M0-10C1-3 3-1 10 0 3 1 1 3 0 10-1 3-3 1-10 0-3-1-1-3 0-10z" fill="#FFD84F"/>'),
  '📞': () => '<path d="M10 12q4-7 10-5l5 10q1 4-5 8 5 13 18 19 4-6 8-5l11 5q2 6-4 11-8 6-22-2Q12 42 7 24q-1-7 3-12z" fill="#34C26B" stroke="#1F9A4E" stroke-width="2" stroke-linejoin="round"/>' + line('M40 9q14 2 16 16M39 19q6 1 7 7', 3.600, '#34C26B'),
  '💰': () => '<path d="M24 18Q8 28 6 45q0 14 14 14h24q14 0 14-14Q56 28 40 18z" fill="#D9A04E" stroke="#A46E1F" stroke-width="2"/><path d="M22 6q5 4 10 1 5 3 10-1 1 6-3 12H25q-4-6-3-12z" fill="#D9A04E" stroke="#A46E1F" stroke-width="2" stroke-linejoin="round"/>' + line('M23 19h18', 4, '#F0384A') + line('M27 32q8-2 6 6l-3 12q8 3 10-6M25 40h13', 3.400, '#FFF3D6'),
  '⏰': () => both('<circle cx="15" cy="13" r="8" fill="#F0384A" stroke="#B3142D" stroke-width="1.800"/>') + line('M16 53l-5 7M48 53l5 7', 4.500, '#B3142D') + '<circle cx="32" cy="35" r="23" fill="#fff" stroke="#F0384A" stroke-width="5"/>' + line('M32 35V23M32 35l7 4', 3, '#22304A') + kind(32, 44, 0.01),
};
Object.assign(ART, THINGS, MORE);

const TONE_RE = /[\u{1F3FB}-\u{1F3FF}]/u;
const cache = new Map<string, string | null>();
/** Hands sent in a skin tone from another app keep it. */
const toned = (body: string, i: number) => body.split(HAND).join(SKIN_TONES[i][0]).split(HAND_EDGE).join(SKIN_TONES[i][1]);
const HANDS = '👋 👏 🙏 🤲 ✌ 🤞 👌 🤌 🤙 💪 🫶 ✍ ✊ 👊 ✋ ☝ 👆 👇 👉 👈'.split(' ');

/** The picture for one emoji, or null when the phone's own is used. */
export function emojiSvg(emoji: string): string | null {
  const hit = cache.get(emoji);
  if (hit !== undefined) return hit;
  const tone = TONE_RE.exec(emoji)?.[0];
  const base = emoji.replace(/\uFE0F/g, '').replace(TONE_RE, '');
  const i = tone ? tone.codePointAt(0)! - 0x1f3fa : 0;
  let body: string | null = null;
  if (base === '👍' || base === '👎') {
    const up = thumb(i);
    body = base === '👍' ? up : `<g transform="translate(0 64) scale(1 -1)">${up}</g>`;
  } else if (Object.prototype.hasOwnProperty.call(ART, base) && (!tone || HANDS.includes(base))) body = toned(ART[base](), i);
  const out = body && `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${body}</svg>`;
  cache.set(emoji, out);
  return out;
}

export const DRAWN = [...Object.keys(ART), '👍', '👎'];

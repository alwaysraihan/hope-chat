import { emojiSvg } from '../emoji/art';
import type { HopePose } from '../../services/v2/stickerWire';

/** Hope, the app's own character, in one pose per sticker. The same body as HopeCharacter, in its 100 by 90 box. */
const INK = '#3A0D22';
const PINK = '#FF4E8C';
const EDGE = '#D9286A';
const HEART = 'M0 9C-11 2-13-3-13-7a7 7 0 0 1 13-3.6A7 7 0 0 1 13-7c0 4-2 9-13 16z';

const at = (x: number, y: number, s: number, inner: string, turn = 0) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${s})">${inner}</g>`;
const line = (d: string, w = 3.6, c = INK) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const heart = (x: number, y: number, s: number, turn = 0, c = '#F0284A') => at(x, y, s, `<path d="${HEART}" fill="${c}"/><ellipse cx="-6.5" cy="-7" rx="3" ry="2" fill="#fff" opacity="0.5"/>`, turn);
const spark = (x: number, y: number, s: number, c = '#FFC21A') => at(x, y, s, `<path d="M0-10C1-3 3-1 10 0 3 1 1 3 0 10-1 3-3 1-10 0-3-1-1-3 0-10z" fill="${c}"/>`);
const drop = (x: number, y: number, s: number, turn = 0) => at(x, y, s, '<path d="M0-8C4-2 5.600 1 5.600 3.600a5.600 5.600 0 0 1-11.200 0C-5.600 1-4-2 0-8z" fill="#4DB3FF"/>', turn);
/** Draws one of our emoji inside a sticker, centred. */
const emoji = (e: string, x: number, y: number, size: number, turn = 0) =>
  at(x, y, size / 64, `<g transform="translate(-32 -32)">${emojiSvg(e)!.replace(/^<svg[^>]*>|<\/svg>$/g, '')}</g>`, turn);

const eye = (x: number, look = 0) => `<ellipse cx="${x}" cy="41" rx="8.500" ry="11" fill="#fff"/><ellipse cx="${x + look}" cy="42" rx="5" ry="6.200" fill="${INK}"/><circle cx="${x + look + 1.8}" cy="39" r="1.900" fill="#fff"/>`;
const open = (look = 0) => eye(35.5, look) + eye(64.5, look);
const happy = line('M28 45Q35.500 32 43 45M57 45Q64.500 32 72 45');
const shut = line('M28 41Q35.500 48 43 41M57 41Q64.500 48 72 41');
const tight = line('M29 35 41 41 29 47M71 35 59 41 71 47');
const wet = [35.5, 64.5].map(x => `<ellipse cx="${x}" cy="42" rx="10" ry="11" fill="${INK}"/><circle cx="${x - 3}" cy="37.500" r="3.800" fill="#fff"/><circle cx="${x + 4}" cy="45" r="2" fill="#fff"/>`).join('');
const sadBrows = line('M26 28 38 23M74 28 62 23', 3);
const smile = line('M43 57Q50 64 57 57', 3);
const laugh = `<path d="M38 54h24q-1.500 15-12 15t-12-15z" fill="${INK}"/><path d="M43 65q7-6 14 0-3 4-7 4t-7-4z" fill="#FF8FA3"/>`;
const frown = line('M42 63Q50 55 58 63', 3);
const oh = `<ellipse cx="50" cy="62" rx="5.500" ry="7" fill="${INK}"/>`;

/** A short arm from the body to the hand. */
const arm = (x1: number, y1: number, x2: number, y2: number) =>
  line(`M${x1} ${y1}L${x2} ${y2}`, 15, EDGE) + line(`M${x1} ${y1}L${x2} ${y2}`, 12, PINK) + `<circle cx="${x2}" cy="${y2}" r="7.500" fill="#FF7FAA"/>`;

type Pose = { face: string; under?: string; over?: string; bare?: boolean };
const POSES: Record<HopePose, Pose> = {
  hi: { face: happy + laugh, under: arm(92, 48, 112, 22), over: line('M119 6q5 5 5 11M108 3q3 0 6 2', 3, '#FFC21A') },
  love: { face: heart(35.5, 43, 0.85) + heart(64.5, 43, 0.85) + laugh, over: heart(4, 6, 0.9, -16) + heart(101, 10, 1.1, 14) + heart(112, 44, 0.6, 10) },
  haha: { face: tight + laugh, over: drop(14, 46, 1.4, 35) + drop(86, 46, 1.4, -35) },
  thanks: { face: shut + smile, over: arm(30, 84, 47, 72) + arm(70, 84, 53, 72) + heart(100, 8, 0.8, 12) + spark(2, 12, 0.9) },
  ok: { face: open() + smile, over: emoji('👍', 98, 58, 50, 6) },
  tea: { face: happy + smile, over: '<path d="M80 62h30l-3 20q-1 5-6 5H89q-5 0-6-5z" fill="#fff" stroke="#D8DEE6" stroke-width="2"/><path d="M109 67q10-1 9 6t-11 7" fill="none" stroke="#D8DEE6" stroke-width="4"/><path d="M83 65h24l-.6 4H83.600z" fill="#B8743A"/>' + line('M90 54q-4-5 0-10t0-10M101 54q-4-5 0-10t0-10', 3, '#C9B8AE') + `<circle cx="80" cy="76" r="7.500" fill="#FF7FAA" stroke="${EDGE}" stroke-width="1.500"/>` },
  wow: { face: eye(35.5) + eye(64.5) + line('M27 25Q35 19 42 24M58 24Q65 19 73 25', 3) + oh, over: spark(4, 10, 1.2) + spark(100, 6, 1.5) + spark(110, 34, 0.8) },
  sorry: { face: wet + sadBrows + line('M44 62q3-4 6 0t6 0', 3), over: arm(32, 84, 45, 77) + arm(68, 84, 55, 77) },
  sad: { face: open() + sadBrows + frown + drop(27, 60, 1.2), over: '<path d="M66-2a10 10 0 0 1 19-5 9 9 0 0 1 15 6 8 8 0 0 1-1 16H69a8.500 8.500 0 0 1-3-17z" fill="#A9B8CC"/>' + drop(72, 24, 0.6) + drop(94, 24, 0.6) },
  angry: { face: line('M25 27 43 34M75 27 57 34', 4.4) + `<ellipse cx="36" cy="43" rx="5" ry="6" fill="${INK}"/><ellipse cx="64" cy="43" rx="5" ry="6" fill="${INK}"/>` + frown, over: ['-3 14', '103 14'].map(p => `<path transform="translate(${p})" d="M-8 6a6 6 0 0 1 2-11 7 7 0 0 1 13 1 5.500 5.500 0 0 1 0 10z" fill="#C5CCD6"/>`).join('') },
  miss: { face: open(3) + sadBrows + smile, over: '<circle cx="82" cy="8" r="3.500" fill="#fff" stroke="#FFC2D8" stroke-width="1.500"/><circle cx="90" cy="-1" r="5" fill="#fff" stroke="#FFC2D8" stroke-width="1.500"/><ellipse cx="106" cy="-1" rx="19" ry="15" transform="translate(0 0)" fill="#fff" stroke="#FFC2D8" stroke-width="2"/>' + heart(106, 1, 0.75) },
  night: { bare: true, face: shut + `<ellipse cx="50" cy="59" rx="4" ry="4.500" fill="${INK}"/>`, over: '<path d="M15 16Q30-14 62-13q28 1 36 25-15-9-24-8Q50 2 15 16z" fill="#6C5CE0"/><path d="M12 18Q46-2 80 9" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round"/><circle cx="99" cy="14" r="6.500" fill="#fff"/><path d="M4-16a15 15 0 1 0 15 19A12 12 0 0 1 4-16z" fill="#FFD23B" transform="translate(-10 2)"/>' + spark(112, -6, 0.7) },
  birthday: { bare: true, face: happy + laugh, over: `<path d="M34 5 52-24 66 4z" fill="#7C5CFF" stroke="#7C5CFF" stroke-width="2" stroke-linejoin="round"/><path d="M41-6 63-2M47-16l12 3" stroke="#FFD23B" stroke-width="4"/><circle cx="52" cy="-24" r="5" fill="#FFD23B"/><path d="M80 66h34v18H80z" fill="#FFE3B8"/><path d="M79 66q0-8 8-8h20q8 0 8 8 0 5-4.500 5t-4.500-3q0 5-4.500 5t-4.500-5q0 4-4.500 4T88 68q0 3-4.500 3T79 66z" fill="#fff" stroke="#F1D2DE" stroke-width="1"/><path d="M97 57V45" stroke="#4DB3FF" stroke-width="4"/><path d="M97 33q5 6 0 11-5-5 0-11z" fill="#FF9A1F"/>` },
  congrats: { face: happy + laugh, under: arm(8, 46, -10, 24) + arm(92, 46, 110, 24), over: ['2 2 #7C5CFF 20', '20 -10 #1FB37A -30', '82 -10 #FFC21A 40', '98 2 #4DB3FF -15', '116 4 #F0284A 30', '-14 6 #FFC21A 60'].map(p => { const [x, y, c, r] = p.split(' '); return `<rect transform="translate(${x} ${y}) rotate(${r})" x="-3" y="-5" width="6" height="10" rx="2" fill="${c}"/>`; }).join('') },
  eid: { bare: true, face: happy + smile, over: '<path d="M22 12Q24-10 50-10T78 12Q50 1 22 12z" fill="#fff" stroke="#DDE3EA" stroke-width="1.500"/><path d="M27 5q23-9 46 0" fill="none" stroke="#1FA547" stroke-width="2.500" stroke-dasharray="4 3"/><path d="M106-14a17 17 0 1 0 12 26 14 14 0 0 1-12-26z" fill="#FFC21A"/>' + spark(114, -3, 0.65) + spark(0, 4, 0.9) + spark(-8, 26, 0.55) },
  bye: { face: eye(35.5) + line('M57 45Q64.500 32 72 45') + smile, under: arm(8, 48, -12, 22), over: line('M-23 6q-5 5-4 11M-10 2q-4 0-7 2', 3, '#FFC21A') },
};

const DEFS = `<defs><radialGradient id="b" cx="0.34" cy="0.26" r="0.8"><stop offset="0" stop-color="#FFC2D8"/><stop offset="0.24" stop-color="#FF7FAA"/><stop offset="0.58" stop-color="${PINK}"/><stop offset="1" stop-color="${EDGE}"/></radialGradient></defs>`;
const SPROUT = '<path d="M50 3V-9" stroke="#E0336F" stroke-width="3" stroke-linecap="round"/><path d="M49.500-7C43-6.500 38-9 37-14.500 44-15 49-13 49.500-7zM50.500-7C57-6.500 62-9 63-14.500 56-15 51-13 50.500-7z" fill="#FF7FAA"/>';
const BODY = `<path d="M19 78 33 78 13 96z" fill="${EDGE}" stroke="${EDGE}" stroke-width="3" stroke-linejoin="round"/><path d="M50 0C80 0 100 22 100 50 100 76 80 90 50 90 20 90 0 76 0 50 0 22 20 0 50 0z" fill="url(#b)"/><ellipse cx="32" cy="16" rx="12" ry="5.500" fill="#fff" fill-opacity="0.42" transform="rotate(-24 32 16)"/><ellipse cx="19.500" cy="54.500" rx="6.500" ry="3.500" fill="#C21857" fill-opacity="0.3"/><ellipse cx="80.500" cy="54.500" rx="6.500" ry="3.500" fill="#C21857" fill-opacity="0.3"/>`;

export function hopeSvg(pose: HopePose): string {
  const p = POSES[pose];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 100">${DEFS}<g transform="translate(24 21) scale(0.72)">${p.under ?? ''}${p.bare ? '' : SPROUT}${BODY}${p.face}${p.over ?? ''}</g></svg>`;
}
export const HOPE_POSES = Object.keys(POSES) as HopePose[];

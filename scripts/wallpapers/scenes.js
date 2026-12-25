/* The theme scenes, drawn with light, depth and mist. Same rules as generate.js: detail at the edges, calm middle. */
module.exports = ({ W, H, rng, svg, lin, fill, g, mesh, ridge, petal, ringOf, D }) => {
  const rad = (id, stops, more = '') => `<radialGradient id="${id}" ${more}>${stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join('')}</radialGradient>`;
  const blur = (id, sd) => `<filter id="${id}" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="${sd}"/></filter>`;
  const glow = (x, y, r, id) => `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#${id})"/>`;
  const stars = (seed, n, maxY, c = '#fff') => { const r = rng(seed); return Array.from({ length: n }, () => `<circle cx="${(r() * W).toFixed(0)}" cy="${(r() * maxY).toFixed(0)}" r="${(1 + r() * r() * 3.2).toFixed(1)}" fill="${c}" opacity="${(0.25 + r() * 0.55).toFixed(2)}"/>`).join(''); };
  const HEART = 'M0 30C-30 8-36-2-36-13-36-30-12-36 0-17 12-36 36-30 36-13 36-2 30 8 0 30Z';
  /* A leaf standing on its stem, with a lighter half. */
  const leaf = (len, w, a, b) => `<path d="${petal(len, w)}" fill="${a}"/><path d="M0 0C${w} ${-len * 0.35} ${w * 0.8} ${-len * 0.8} 0 ${-len}Z" fill="${b}"/>`;
  /* ── Love ── */
  const hearts = () => {
    const h = (x, y, t, k, f = 'url(#h1)', o = 1) => `<g opacity="${o}">${g(x, y, t, k, `<path d="${HEART}" fill="${f}"/><path d="M-25-14C-24-22-17-25-11-22" stroke="#fff" stroke-opacity=".6" stroke-width="4" fill="none" stroke-linecap="round"/>`)}</g>`;
    const r = rng(12); let trail = '';
    for (let i = 0; i < 26; i++) { const t = i / 25, x = 120 + Math.sin(t * 5.2 + 0.5) * 60 + (r() - 0.5) * 120 + t * 60, y = 1980 - t * 1500; trail += g(i % 2 ? x : W - x, y, (r() - 0.5) * 50, (0.28 + r() * 0.42).toFixed(2), `<path d="${HEART}" fill="${['#FF8DB4', '#FFFFFF', '#FF6FA0'][i % 3]}" opacity="${(0.4 + r() * 0.35).toFixed(2)}"/>`); }
    return svg(`<defs>${lin('s', [[0, '#FFEDF3'], [0.5, '#FFDCE8'], [1, '#FFC2D6']], 0.4)}${lin('h1', [[0, '#FF8FB6'], [1, '#FF4E8C']], 0.5)}${lin('h2', [[0, '#FFFFFF'], [1, '#FFE0EA']], 0.5)}${blur('b', 16)}${rad('w', [[0, '#fff', 0.7], [1, '#fff', 0]])}</defs>${fill('url(#s)')}${glow(540, 1050, 700, 'w')}
<g filter="url(#b)" opacity=".5">${h(1010, 420, 18, 6)}${h(30, 1330, -20, 5)}${h(930, 2130, 14, 8)}</g>${trail}
${h(118, 300, -16, 3)}${h(255, 420, 14, 1.5, 'url(#h2)')}${h(70, 480, -6, 1.2)}${h(985, 1500, 16, 1.9)}${h(1010, 1650, -10, 1.1, 'url(#h2)')}
${h(170, 2140, -14, 4.6)}${h(370, 2215, 12, 2.7, 'url(#h2)')}${h(60, 1930, 10, 1.9, 'url(#h2)')}${h(520, 2280, -8, 1.7)}${h(950, 2230, 12, 3)}`);
  };

  /* ── Eid ── */
  const eid = () => {
    const lamp = (x, l, s) => `<path d="M${x} 0V${l}" stroke="#E9C46A" stroke-width="3" opacity=".7"/>${glow(x, l + 78 * s, 230 * s, 'lg')}<g transform="translate(${x} ${l}) scale(${s})"><circle cy="-6" r="9" fill="none" stroke="#E9C46A" stroke-width="5"/><path d="M-30 34C-28 10-10 6 0 2 10 6 28 10 30 34Z" fill="#E9C46A"/><path d="M-36 34H36L46 62 34 122H-34L-46 62Z" fill="#C9973A"/><path d="M-26 44H-6V112H-24L-34 64ZM26 44H6V112H24L34 64Z" fill="#FFE9A6"/><path d="M-3 44H3V112H-3Z" fill="#FFF6D6"/><path d="M-30 122H30L20 138H-20Z" fill="#E9C46A"/><path d="M0 138V176" stroke="#E9C46A" stroke-width="4"/><circle cy="180" r="7" fill="#E9C46A"/></g>`;
    const dome = (x, y, w, c) => `<g transform="translate(${x} ${y}) scale(${w / 100})" fill="${c}"><path d="M-46 0C-62-34-44-62-18-82-8-90-3-98 0-112 3-98 8-90 18-82 44-62 62-34 46 0Z"/><path d="M-2-108H2V-136H-2Z"/><path d="M6-152A11 11 0 1 0 8-138 9 9 0 0 1 6-152Z"/><rect x="-50" y="-4" width="100" height="14"/></g>`;
    const tower = (x, y, k, c) => `<g transform="translate(${x} ${y}) scale(${k})" fill="${c}"><path d="M-20 900V0H20V900ZM-30 0H30V-12H-30ZM-15-12V-92H15V-12ZM-26-92H26V-103H-26ZM-15-103C-22-130-6-142 0-168 6-142 22-130 15-103ZM-1.5-160H1.5V-190H-1.5Z"/></g>`;
    const arch = (x, y, k, o) => `<path transform="translate(${x} ${y}) scale(${k})" d="M-20 60V8C-20-14-6-22 0-34 6-22 20-14 20 8V60Z" fill="#FFD479" opacity="${o}"/>`;
    const far = '#175E55', near = '#062B28';
    return svg(`<defs>${lin('s', [[0, '#052B2C'], [0.45, '#0B4A45'], [0.78, '#1D7463'], [1, '#5FA279']])}${rad('mg', [[0, '#FFE9AE', 0.42], [0.35, '#FFE9AE', 0.14], [1, '#FFE9AE', 0]])}${rad('lg', [[0, '#FFD778', 0.42], [1, '#FFD778', 0]])}${lin('mo', [[0, '#FFF3CF'], [1, '#EBC468']], 0.6)}</defs>${fill('url(#s)')}${stars(9, 110, 1500, '#FFF2C9')}
${glow(800, 560, 460, 'mg')}<path d="M838 402A165 165 0 1 0 950 640 136 136 0 1 1 838 402Z" fill="url(#mo)"/>
${lamp(120, 330, 1.15)}${lamp(285, 170, 0.8)}${lamp(975, 110, 0.72)}
<g opacity=".75">${tower(90, 1790, 0.8, far)}${tower(990, 1770, 0.8, far)}${dome(250, 1950, 170, far)}${dome(840, 1950, 170, far)}<path d="M0 1950H${W}V${H}H0Z" fill="${far}"/></g>
${tower(250, 1690, 1.05, near)}${tower(830, 1690, 1.05, near)}${dome(540, 1990, 330, near)}${dome(345, 2070, 130, near)}${dome(735, 2070, 130, near)}<path d="M200 2012H880V${H}H200ZM0 2190H${W}V${H}H0Z" fill="${near}"/>${dome(70, 2190, 110, near)}${dome(1010, 2190, 110, near)}
${arch(540, 2160, 1.7, 0.9)}${[320, 410, 670, 760].map(x => arch(x, 2175, 1.05, 0.7)).join('')}${[60, 140, 940, 1020].map(x => arch(x, 2265, 0.75, 0.55)).join('')}`);
  };

  /* ── Krishnachura ── */
  const krishnachura = () => {
    const frond = (len, n, a, b) => { let o = `<path d="M0 0Q${len * 0.08} ${-len * 0.5} 0 ${-len}" stroke="${a}" stroke-width="6" fill="none"/>`; for (let i = 1; i <= n; i++) { const t = i / n, x = 2 * t * (1 - t) * len * 0.08, y = -t * len, l = 74 * Math.sin(Math.PI * (0.16 + t * 0.78)) + 12; for (const s of [-1, 1]) o += `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${s * (72 - t * 34)})"><path d="${petal(l, 13)}" fill="${(i + (s > 0 ? 1 : 0)) % 2 ? a : b}"/></g>`; } return o; };
    const pe = 'M0 0C-10-20-40-34-36-62-33-84-14-84 0-76 14-84 33-84 36-62 40-34 10-20 0 0Z';
    const bloom = `${ringOf(4, 5, `<path d="${pe}" fill="url(#f)"/><path d="M0-14V-56M-6-18-16-50M6-18 16-50" stroke="#FFB07F" stroke-opacity=".7" stroke-width="3" fill="none" stroke-linecap="round"/>`, 72)}<g transform="rotate(0) translate(0 -5)"><path d="${pe}" fill="#FFE1AE"/><path d="M0-14V-56M-7-20-16-48M7-20 16-48" stroke="#E8391F" stroke-width="4" fill="none" stroke-linecap="round"/></g>${[-50, -28, -8, 14, 36, 58].map(a => `<g transform="rotate(${a + 180})"><path d="M0 0Q10-26 2-52" stroke="#B3200F" stroke-width="3.5" fill="none"/><circle cx="2" cy="-54" r="5.5" fill="#FFC94D"/></g>`).join('')}`;
    const cluster = (x, y, k) => g(x, y, 0, k, [[0, -120, 1.05], [-120, -60, 1.1], [120, -70, 1.1], [-70, 50, 1.2], [80, 50, 1.25], [0, -30, 1.3], [0, 140, 0.95]].map(([a, b, s], i) => g(a, b, i * 52, s, bloom)).join(''));
    const fr = (x, y, t, l) => g(x, y, t, 1, frond(l, 17, '#4F9150', '#76B565')); const r = rng(15); let p = '';
    for (let i = 0; i < 20; i++) { const s = r() > 0.5; p += g(s ? r() * 260 : W - r() * 260, 760 + r() * 1150, r() * 360, (0.4 + r() * 0.3).toFixed(2), `<path d="${pe}" fill="#F0563A" opacity="${(0.35 + r() * 0.35).toFixed(2)}"/>`); }
    let floor = ''; for (let i = 0; i < 80; i++) { const y = 2130 + r() * 210; floor += `<g transform="translate(${(r() * W).toFixed(0)} ${y.toFixed(0)}) scale(${(0.5 + (y - 2130) / 420).toFixed(2)} ${(0.3 + (y - 2130) / 700).toFixed(2)}) rotate(${(r() * 360).toFixed(0)})"><path d="${pe}" fill="${['#E8391F', '#F4603F', '#FF8661'][i % 3]}" opacity=".85"/></g>`; }
    return svg(`<defs>${lin('s', [[0, '#CFE9F7'], [0.5, '#EDF6F4'], [0.85, '#FFF3E0']])}${lin('gr', [[0, '#D5E3AE'], [1, '#A9C67F']])}${lin('f', [[0, '#FF6A3D'], [1, '#DB2A17']])}<filter id="d"><feDropShadow dx="0" dy="6" stdDeviation="7" flood-color="#6B1D10" flood-opacity=".2"/></filter></defs>${fill('url(#s)')}${ridge(1980, 22, 230, 1, '#DCE9C4', 0.5)}<path d="M0 2090Q540 2030 ${W} 2100V${H}H0Z" fill="url(#gr)"/>${floor}${p}
<path d="M-20 60C240 120 420 90 620 130M1100 40C960 130 860 170 760 260" stroke="#7A5236" stroke-width="20" fill="none" stroke-linecap="round"/>${fr(120, 80, 172, 520)}${fr(300, 100, 196, 420)}${fr(470, 100, 150, 370)}${fr(620, 120, 120, 300)}${fr(960, 110, 188, 560)}${fr(1050, 80, 172, 640)}${fr(780, 230, 214, 330)}<g filter="url(#d)">${cluster(130, 190, 0.98)}${cluster(420, 150, 0.68)}${cluster(945, 230, 0.92)}</g>`);
  };

  /* ── Mint: soft sprigs at the corners ── */
  const mint = () => {
    const sprig = (len, n, a, b, stem) => { let o = `<path d="M0 0Q${len * 0.1} ${-len * 0.5} 0 ${-len}" stroke="${stem}" stroke-width="7" fill="none" stroke-linecap="round"/>`; for (let i = 0; i < n; i++) { const t = (i + 0.6) / n, x = 2 * t * (1 - t) * len * 0.1, l = 150 * (1 - t * 0.5); for (const s of [-1, 1]) o += `<g transform="translate(${x.toFixed(0)} ${(-t * len).toFixed(0)}) rotate(${s * (62 - t * 22)})">${leaf(l, l * 0.36, a, b)}</g>`; } return `${o}<g transform="translate(0 ${-len})">${leaf(96, 32, a, b)}</g>`; };
    const s1 = sprig(620, 6, '#8FD6BF', '#A9E3CF', '#7CC9B0'), s2 = sprig(560, 6, '#5FC0A3', '#7FD2B8', '#4FAF93');
    return svg(`${mesh('#E6F8F2', [[0, 0.1, 0.7, 0.7, '#CDF0E4'], [1, 0.3, 0.65, 0.7, '#E0F3FF'], [0.1, 0.72, 0.7, 0.7, '#EEF9E0'], [1, 0.95, 0.75, 0.6, '#BDE9DC']])}<defs>${blur('b', 14)}</defs><g filter="url(#b)" opacity=".5">${g(1130, 160, 214, 1.15, s1)}${g(-60, 2300, 38, 1.25, s1)}</g><g opacity=".72">${g(1110, 20, 236, 1, s2)}${g(1000, -60, 196, 0.85, s1)}${g(1120, 2370, -34, 1.1, s2)}${g(880, 2420, -12, 0.85, s1)}${g(-40, 2400, 24, 0.8, s2)}</g>`);
  };

  return { hearts, eid, krishnachura, mint };
};

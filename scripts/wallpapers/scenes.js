/* The theme scenes, drawn with light, depth and mist. Same rules as generate.js: detail at the edges, calm middle. */
module.exports = ({ W, H, rng, svg, lin, fill, g, mesh, ridge, petal, ringOf, D }) => {
  const rad = (id, stops, more = '') => `<radialGradient id="${id}" ${more}>${stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join('')}</radialGradient>`;
  const blur = (id, sd) => `<filter id="${id}" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="${sd}"/></filter>`;
  const glow = (x, y, r, id) => `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#${id})"/>`;
  const stars = (seed, n, maxY, c = '#fff') => { const r = rng(seed); return Array.from({ length: n }, () => `<circle cx="${(r() * W).toFixed(0)}" cy="${(r() * maxY).toFixed(0)}" r="${(1 + r() * r() * 3.2).toFixed(1)}" fill="${c}" opacity="${(0.25 + r() * 0.55).toFixed(2)}"/>`).join(''); };
  const HEART = 'M0 30C-30 8-36-2-36-13-36-30-12-36 0-17 12-36 36-30 36-13 36-2 30 8 0 30Z';
  /* A leaf standing on its stem, with a lighter half. */
  const leaf = (len, w, a, b) => `<path d="${petal(len, w)}" fill="${a}"/><path d="M0 0C${w} ${-len * 0.35} ${w * 0.8} ${-len * 0.8} 0 ${-len}Z" fill="${b}"/>`;
  /* Natural mountain edge: the line is broken in the middle again and again. */
  const range = (seed, pts, rough) => { const r = rng(seed); let p = pts; let k = rough; for (let n = 0; n < 6; n++) { const q = [p[0]]; for (let i = 1; i < p.length; i++) { const [a, b] = [p[i - 1], p[i]]; q.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + (r() - 0.5) * k], b); } p = q; k *= 0.52; } return p; };
  const land = (p, f) => `<path d="M${p.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}V${H}H0Z" fill="${f}"/>`;

  /* ── Bhalobasha ── */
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

  /* ── Falgun ── */
  const marigold = (a, b, c) => `${ringOf(15, 22, `<path d="${petal(34, 15)}" fill="${a}"/>`)}${ringOf(13, 13, `<path d="${petal(32, 13)}" fill="${b}"/>`, 9)}${ringOf(10, 5, `<path d="${petal(26, 11)}" fill="${c}"/>`, 4)}<circle r="8" fill="${b}"/>`;
  const falgun = () => {
    const M = [marigold('#E8720C', '#F78F1E', '#FFB03B'), marigold('#EFA20B', '#FBBF24', '#FFDD6B')]; const r = rng(31);
    let far = '', o = '', strings = '';
    const swag = (x0, x1, y, sag, k, n) => { for (let i = 0; i <= n; i++) { const t = i / n; o += g(x0 + (x1 - x0) * t, y + 4 * sag * t * (1 - t), r() * 90, k, M[i % 2]); } };
    swag(-20, 540, 60, 190, 0.98, 14); swag(540, 1100, 60, 190, 0.98, 14);
    for (const [x, n] of [[24, 13], [540, 4], [1056, 13]]) for (let i = 0; i < n; i++) o += g(x, 80 + i * 68, r() * 90, (0.96 - (i / n) * 0.18).toFixed(2), M[i % 2]);
    for (const [x, y] of [[24, 990], [540, 366], [1056, 990]]) strings += g(x, y, 180, 1, `${leaf(92, 26, '#4F8A3A', '#6BA84F')}<g transform="rotate(34)">${leaf(74, 22, '#4F8A3A', '#6BA84F')}</g><g transform="rotate(-34)">${leaf(74, 22, '#4F8A3A', '#6BA84F')}</g>`);
    const bunch = (x, y, k, m) => g(x, y, 0, k, `${[-80, -48, -16, 18, 50, 84].map((a, i) => `<g transform="rotate(${a})">${leaf(300 + (i % 2) * 50, 62, '#4F8A3A', '#6BA84F')}</g>`).join('')}${[[-150, -30, 1.9, 0], [140, -40, 2, 1], [0, -130, 2.3, 0], [-60, 40, 2.4, 1], [90, 70, 2.2, 0]].map(([a, b, s, c]) => g(a, b, a, s, M[(c + m) % 2])).join('')}`);
    for (let i = 0; i < 24; i++) far += g(r() * W, 800 + r() * 1150, r() * 360, 0.8, `<path d="${petal(46, 17)}" fill="${i % 2 ? '#F59E0B' : '#F78F1E'}" opacity="${(0.22 + r() * 0.3).toFixed(2)}"/>`);
    return svg(`<defs>${lin('s', [[0, '#FFF6D8'], [0.6, '#FFEFC0'], [1, '#FFDD94']])}${rad('w', [[0, '#fff', 0.75], [1, '#fff', 0]])}<filter id="d"><feDropShadow dx="0" dy="7" stdDeviation="8" flood-color="#8A4B08" flood-opacity=".22"/></filter></defs>${fill('url(#s)')}${glow(540, 1080, 720, 'w')}${far}${strings}<g filter="url(#d)">${o}</g><g filter="url(#d)">${bunch(80, 2230, 1, 0)}${bunch(1010, 2250, 0.9, 1)}</g>`);
  };

  /* ── Bijoy: the National Martyrs' Memorial against the rising sun ── */
  const bijoy = () => {
    const cols = ['#07402B', '#0B5239', '#106647', '#167B56', '#1E9267', '#2AAA7A', '#3CC48F']; let m = '';
    for (let i = 0; i < 7; i++) { const h = 660 - i * 88, w = 74 + i * 44; m += `<path d="M0 ${-h}C${w * 0.12} ${-h * 0.52} ${w * 0.5} ${-h * 0.16} ${w} 0H${-w}C${-w * 0.5} ${-h * 0.16} ${-w * 0.12} ${-h * 0.52} 0 ${-h}Z" fill="${cols[i]}"/><path d="M0 ${-h}C${w * 0.12} ${-h * 0.52} ${w * 0.5} ${-h * 0.16} ${w} 0H0Z" fill="#032A1C" opacity=".2"/>`; }
    const bird = (x, y, k, f = 1) => `<path transform="translate(${x} ${y}) scale(${k * f} ${k})" d="M-60-22C-34-34-14-22 0 0 14-26 38-40 66-30 40-22 22-4 8 16 2 22-6 22-12 14-24-4-38-16-60-22Z" fill="#fff" opacity=".85"/>`;
    const r = rng(4); let rip = ''; for (let i = 0; i < 34; i++) { const y = 2050 + r() * 260, l = 50 + r() * 170; rip += `<path d="M${(540 + (r() - 0.5) * 900 - l / 2).toFixed(0)} ${y.toFixed(0)}h${l.toFixed(0)}"/>`; }
    return svg(`<defs>${lin('s', [[0, '#053D2A'], [0.5, '#0A6143'], [0.86, '#2B8A5E']])}${rad('hg', [[0, '#FF5A5F', 0.6], [0.45, '#F0444F', 0.26], [1, '#F0444F', 0]])}${lin('su', [[0, '#F2495A'], [1, '#CF2438']])}${lin('p', [[0, '#1A7550'], [1, '#06402B']])}<clipPath id="c"><rect y="2010" width="${W}" height="400"/></clipPath></defs>${fill('url(#s)')}${glow(540, 1560, 760, 'hg')}<circle cx="540" cy="1560" r="300" fill="url(#su)"/>
${bird(240, 640, 1)}${bird(390, 520, 0.72)}${bird(800, 760, 0.85, -1)}${bird(680, 600, 0.5, -1)}
${ridge(1930, 16, 120, 1, '#0B5138', 0.8)}<g transform="translate(540 2010)">${m}</g>
<rect y="2010" width="${W}" height="400" fill="url(#p)"/><g clip-path="url(#c)" opacity=".3"><g transform="translate(540 2010) scale(1 -.5)">${m}</g></g><g stroke="#BFF0D6" stroke-opacity=".22" stroke-width="4" stroke-linecap="round">${rip}</g><rect y="2004" width="${W}" height="10" fill="#0A4630"/>
<g fill="#04301F">${[[0, 1], [130, 0.8], [950, 0.8], [1080, 1]].map(([x, k]) => `<ellipse cx="${x}" cy="1975" rx="${110 * k}" ry="${74 * k}"/>`).join('')}</g>`);
  };

  /* ── Nakshi Kantha: a stitched border and corner lotuses on plain cloth ── */
  const nakshi = () => {
    const [R, B, Y, G] = ['#C2344D', '#2F6F8F', '#D08A1D', '#3F7D4E'];
    const st = (d, c, w = 5, dash = '15 10') => `<path d="${d}" stroke="${c}" stroke-width="${w}" stroke-dasharray="${dash}"/>`;
    const pet = (len, w, c, a = 0.16) => `<path d="${petal(len, w)}" fill="${c}" fill-opacity="${a}" stroke="${c}" stroke-width="5" stroke-dasharray="14 9"/>`;
    const lotus = k => `<g transform="scale(${k})">${ringOf(16, 250, pet(92, 34, G))}${ringOf(16, 150, pet(104, 40, Y, 0.2), 11.25)}${ringOf(12, 58, pet(104, 42, R, 0.24))}<circle r="52" fill="${Y}" fill-opacity=".3" stroke="${Y}" stroke-width="5" stroke-dasharray="12 8"/>${st('M0-360A360 360 0 0 1 0 360A360 360 0 0 1 0-360Z', B)}${ringOf(24, 385, `<circle r="7" fill="${R}" stroke="none"/>`)}</g>`;
    const fish = `<g><path d="M-80 0C-46-46 26-42 60 0 26 42-46 46-80 0Z" fill="${B}" fill-opacity=".14" stroke="${B}" stroke-width="5" stroke-dasharray="12 8"/>${st('M60 0 104-32V32Z', B, 5, '12 8')}${st('M-30-26C-14-10-14 10-30 26M0-30C16-12 16 12 0 30', R, 4, '9 7')}<circle cx="-54" cy="-6" r="5" fill="${B}" stroke="none"/></g>`;
    const kolka = c => `<g><path d="M0 86C-58 74-66 0-20-34 6-54 40-48 44-80 74-34 78 66 0 86Z" fill="${c}" fill-opacity=".15" stroke="${c}" stroke-width="5" stroke-dasharray="13 8"/>${st('M0 56C-30 46-32 6-6-12 10-22 24-22 32-32 44 0 36 48 0 56Z', Y, 4, '9 7')}<circle cx="4" cy="24" r="8" fill="${R}" stroke="none"/></g>`;
    let cloth = ''; for (let y = 14; y < H; y += 26) cloth += `M${y % 52 ? 0 : 13} ${y}H${W}`;
    const box = i => `M${i} ${i}H${W - i}V${H - i}H${i}Z`;
    let tri = ''; for (let y = 62; y < H - 40; y += 58) tri += g(47, y, 90, 1, `<path d="M-18 9 0-13 18 9Z"/>`) + g(W - 47, y, -90, 1, `<path d="M-18 9 0-13 18 9Z"/>`);
    return svg(`${fill('#FBF4E8')}<path d="${cloth}" stroke="#B99B6B" stroke-opacity=".2" stroke-width="3" stroke-dasharray="14 12"/><g fill="none" stroke-linecap="round" stroke-linejoin="round" opacity=".62">
${st(box(22), R)}${st(box(74), B)}<g fill="${Y}" opacity=".7">${tri}</g></g><rect width="640" height="640" x="-250" y="-250" fill="none"/><g fill="none" stroke-linecap="round" stroke-linejoin="round" opacity=".74">
${g(W, 210, 0, 1, `<circle r="410" fill="#FBF4E8"/>${lotus(1)}`)}${g(0, 2170, 0, 1, `<circle r="450" fill="#FBF4E8"/>${lotus(1.1)}`)}</g><g fill="none" stroke-linecap="round" stroke-linejoin="round" opacity=".5">${g(250, 420, -12, 1.05, fish)}${g(860, 2090, 14, 1.15, kolka(G))}${g(900, 1010, 12, 0.85, kolka(R))}${g(190, 1330, -14, 0.8, kolka(B))}${g(830, 1640, 8, 0.8, fish)}</g>`);
  };

  /* ── Jamdani: small buti on fine cloth, with a golden woven border below ── */
  const jamdani = () => {
    const [T, Z, C] = ['#8FA3E0', '#EFC467', '#F6E7BE'];
    const px = (rows, s, c) => rows.flatMap((l, y) => [...l].map((h, x) => (h === '.' ? '' : `<rect x="${((x - l.length / 2) * s).toFixed(1)}" y="${((y - rows.length / 2) * s).toFixed(1)}" width="${s - 1.4}" height="${s - 1.4}" fill="${c[h]}"/>`))).join('');
    const buti = px(['.....a.....', '....aba....', '..a.aba.a..', '.aba.a.aba.', '..aba.aba..', 'aa.a.b.a.aa', '..aba.aba..', '.aba.a.aba.', '..a.aba.a..', '....aba....', '.....a.....'], 8, { a: T, b: Z });
    // A stepped lotus, mirrored from its half so both sides always match.
    const half = ['.......a', '......ab', '......ab', '...a..ab', '..aba.ab', '..abbaab', 'a..abbab', 'ba.aabbb', 'bba.abbc', 'abbaabbc', '.abbbbcc', '..aabbcc', '....aabb', '.a....ab', 'aba...ab', '.abaaaab', '..abbbab', '....aaab'];
    const big = px(half.map(l => l + [...l.slice(0, -1)].reverse().join('')), 11, { a: Z, b: '#C98F35', c: C });
    let o = ''; for (let y = 60, r = 0; y < 1760; y += 124, r++) for (let x = r % 2 ? 0 : 108; x < W + 90; x += 216) o += `<g transform="translate(${x} ${y})" opacity="${(0.24 + 0.2 * Math.abs(y / 880 - 1)).toFixed(2)}">${buti}</g>`;
    let weave = ''; for (let y = 0; y < H; y += 6) weave += `M0 ${y}H${W}`;
    const dia = (y, s, c1, c2) => { let d = ''; for (let x = 0; x <= W + s; x += s) d += `<path d="M${x} ${y - s / 2}L${x + s / 2} ${y} ${x} ${y + s / 2} ${x - s / 2} ${y}Z" fill="${c1}"/><path d="M${x} ${y - s / 4}L${x + s / 4} ${y} ${x} ${y + s / 4} ${x - s / 4} ${y}Z" fill="${c2}"/>`; return d; };
    const line = (y, h, c = Z) => `<rect y="${y}" width="${W}" height="${h}" fill="${c}"/>`;
    return svg(`<defs>${lin('s', [[0, '#141D42'], [0.5, '#1D2A5A'], [1, '#17214B']])}${lin('b', [[0, '#2A1B4A'], [1, '#3A1D4E']])}</defs>${fill('url(#s)')}<path d="${weave}" stroke="${T}" stroke-width="1" opacity=".1"/>${o}
<g opacity=".9">${line(1868, 5)}${dia(1908, 54, Z, '#17214B')}${line(1942, 5)}<rect y="1947" width="${W}" height="286" fill="url(#b)"/>${[0, 270, 540, 810, 1080].map(x => `<g transform="translate(${x} 2092)">${big}</g>`).join('')}${[135, 405, 675, 945].map(x => `<g transform="translate(${x} 2090) scale(1.15)">${buti}</g>`).join('')}${line(2233, 5)}${dia(2273, 54, Z, '#3A1D4E')}${line(2307, 5)}${line(2320, 20, '#C98F35')}</g>${line(0, 10)}${line(18, 4)}`);
  };

  /* ── Shapla ── */
  const shapla = () => {
    const pad = (x, y, k, t) => `<g transform="translate(${x} ${y}) scale(${k} ${k * 0.6}) rotate(${t})"><path d="M8 14 98-26A100 100 0 1 0 98 40Z" transform="translate(6 22)" fill="#2C7A69" opacity=".2"/><path d="M0 0 97-28A101 101 0 1 0 97 28Z" fill="url(#pd)" stroke="#D8F2DF" stroke-opacity=".55" stroke-width="3"/><g stroke="#DDF5E2" stroke-opacity=".4" stroke-width="3" stroke-linecap="round">${[50, 85, 120, 150, 180, 210, 240, 275, 310].map(a => `<path d="M0 0L${(Math.cos((a * Math.PI) / 180) * 82).toFixed(0)} ${(Math.sin((a * Math.PI) / 180) * 82).toFixed(0)}"/>`).join('')}</g></g>`;
    const row = (as, len, w, f, y = 0) => as.map(a => `<g transform="translate(0 ${y}) rotate(${a})"><path d="${petal(len - Math.abs(a) * 0.35, w)}" fill="url(#${f})" stroke="#F3A9C4" stroke-opacity=".5" stroke-width="1.5"/></g>`).join('');
    const lily = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})"><ellipse cy="12" rx="118" ry="24" fill="#1F6B5C" opacity=".18"/>${row([-84, 84, -58, 58, -30, 30, 0], 150, 32, 'p1')}${row([-70, 70, -44, 44, -16, 16], 122, 30, 'p2', 4)}<g stroke="#F2A81D" stroke-width="5" stroke-linecap="round">${[-46, -30, -15, 0, 15, 30, 46].map(a => `<path d="M0 0V-50" transform="rotate(${a})"/>`).join('')}</g>${row([-88, 88, -56, 56], 92, 27, 'p2', 9)}${row([-24, 24], 62, 26, 'p2', 12)}</g>`;
    const bud = (x, y, k, t) => g(x, y, t, k, `<path d="M0 0C8 60-6 100 4 150" stroke="#4E9A78" stroke-width="9" fill="none"/><path d="${petal(104, 34)}" fill="url(#p1)"/><path d="M0 0C-34-20-30-56-14-78-8-50-4-30 0 0ZM0 0C34-20 30-56 14-78 8-50 4-30 0 0Z" fill="#6DB28E"/>`);
    const ripple = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k} ${k * 0.32})" fill="none" stroke="#fff" stroke-width="5">${[90, 150, 220].map((r, i) => `<circle r="${r}" opacity="${0.42 - i * 0.12}"/>`).join('')}</g>`;
    return svg(`<defs>${lin('s', [[0, '#E6F6EE'], [0.5, '#CFEBE0'], [1, '#A5D6C8']])}${lin('pd', [[0, '#9AD3AE'], [1, '#5FAF8E']], 0.6)}${lin('p1', [[0, '#FF9CC0'], [1, '#FFE3ED']])}${lin('p2', [[0, '#FFC4D9'], [1, '#FFFFFF']])}${rad('w', [[0, '#fff', 0.7], [1, '#fff', 0]])}</defs>${fill('url(#s)')}${glow(420, 900, 640, 'w')}${ripple(560, 1210, 1.1)}${ripple(330, 1580, 0.8)}
<g opacity=".8">${pad(960, 330, 1.25, 150)}${pad(1060, 480, 0.95, 60)}${pad(800, 430, 0.62, 210)}${pad(50, 960, 0.8, 330)}</g>${lily(955, 350, 0.95)}
${pad(110, 1900, 1.35, 300)}${pad(1010, 1880, 0.9, 190)}${pad(350, 2060, 1.3, 40)}${pad(890, 2130, 1.7, 160)}${pad(90, 2210, 1.5, 330)}${pad(520, 2270, 1.2, 250)}${bud(690, 1960, 0.95, 10)}${lily(190, 1980, 1.25)}${lily(850, 2170, 1.6)}`);
  };

  /* ── Monsoon: kadam flowers in the rain ── */
  const monsoon = () => {
    const r = rng(3); let rain = '';
    for (let i = 0; i < 190; i++) { const x = r() * (W + 300) - 60, y = r() * 2150, l = 40 + r() * 80; rain += `<path d="M${x.toFixed(0)} ${y.toFixed(0)}l${(-l * 0.16).toFixed(0)} ${l.toFixed(0)}" stroke-opacity="${(0.08 + r() * 0.22).toFixed(2)}"/>`; }
    const kadam = (x, y, k) => g(x, y, 0, k, `${ringOf(60, 48, '<path d="M0 0V-26" stroke="#FFF6E2" stroke-width="3" stroke-linecap="round"/><circle cy="-28" r="3.6" fill="#fff"/>')}<circle r="58" fill="url(#k)"/>${ringOf(26, 46, '<circle r="4.5" fill="#FFC56B"/>')}${ringOf(19, 32, '<circle r="4.5" fill="#FFCB7A"/>', 6)}${ringOf(11, 17, '<circle r="4.5" fill="#FFD48F"/>')}`);
    const lf = (x, y, t, k) => g(x, y, t, k, `${leaf(300, 84, '#1F6B57', '#2C8469')}<path d="M0 0V-285M0-70l44-40M0-70l-44-40M0-135l42-40M0-135l-42-40M0-195l30-30M0-195l-30-30" stroke="#7CC3A5" stroke-opacity=".5" stroke-width="4" fill="none" stroke-linecap="round"/>`);
    const cloud = (x, y, k, o) => `<g transform="translate(${x} ${y}) scale(${k})" opacity="${o}" filter="url(#b)" fill="#A9C6D6"><ellipse rx="330" ry="90"/><circle cx="-140" cy="-50" r="120"/><circle cx="60" cy="-80" r="150"/><circle cx="220" cy="-30" r="100"/></g>`;
    const ring = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k} ${k * 0.3})" fill="none" stroke="#D8F0F5" stroke-width="5"><circle r="44" opacity=".5"/><circle r="84" opacity=".26"/></g>`;
    return svg(`<defs>${lin('s', [[0, '#1E3A50'], [0.5, '#35627A'], [0.8, '#5E93A0'], [1, '#5E93A0']])}${lin('w', [[0, '#4A8492'], [1, '#1D4657']])}${rad('k', [[0, '#FFB648'], [0.7, '#F2922A'], [1, '#D9741A']], 'cx=".4" cy=".35"')}${blur('b', 26)}</defs>${fill('url(#s)')}${cloud(250, 330, 1.1, 0.26)}${cloud(820, 760, 1, 0.2)}${cloud(260, 1120, 0.8, 0.16)}
${ridge(1690, 34, 190, 0.4, '#4C8290', 0.6)}${ridge(1770, 30, 150, 2.2, '#3A6F7D', 0.8)}<rect y="1850" width="${W}" height="500" fill="url(#w)"/>${ring(640, 1960, 1)}${ring(330, 2010, 0.7)}${ring(520, 2150, 1.3)}${ring(800, 2060, 0.6)}<g stroke="#DDF0F8" stroke-width="3" stroke-linecap="round">${rain}</g>
${lf(1090, 40, 215, 1.35)}${lf(1100, 90, 262, 1.25)}${lf(900, -40, 190, 1.05)}<path d="M1090-10C1000 90 960 170 940 270M1090 40C1070 200 1060 330 1040 440" stroke="#2C6A54" stroke-width="9" fill="none"/>${kadam(935, 320, 1.25)}${kadam(1040, 520, 1)}
${lf(-10, 2350, 8, 1.3)}${lf(-10, 2340, 48, 1.3)}${lf(60, 2370, 80, 1.1)}${kadam(130, 2140, 1.35)}${kadam(300, 2255, 0.95)}`);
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

  /* ── Kash ── */
  const kash = () => {
    const plume = (x, h, lean, k, seed, o) => { const r = rng(seed); const at = t => [lean * t * t, -h * t + Math.abs(lean) * 0.12 * t * t]; const end = at(0.62); let s = ''; for (let i = 0; i < 120; i++) { const t = 0.56 + (i / 120) * 0.44, [px, py] = at(t), u = (t - 0.56) / 0.44, l = (34 + 92 * Math.sin(Math.PI * (0.16 + u * 0.7))) * (0.75 + r() * 0.4), d = i % 2 ? 1 : -1, a = d * (0.3 + r() * 0.42) + Math.atan2(lean, h) * 1.8; s += `<path d="M${px.toFixed(0)} ${py.toFixed(0)}q${(Math.sin(a) * l * 0.35).toFixed(0)} ${(-Math.cos(a) * l * 0.8).toFixed(0)} ${(Math.sin(a) * l + lean * 0.12).toFixed(0)} ${(-Math.cos(a) * l * 0.72).toFixed(0)}" stroke-opacity="${(0.4 + r() * 0.5).toFixed(2)}"/>`; } return `<g transform="translate(${x} ${H + 20}) scale(${k})" opacity="${o}"><path d="M0 0Q0 ${(-h * 0.4).toFixed(0)} ${end[0].toFixed(0)} ${end[1].toFixed(0)}T${at(0.98).map(v => v.toFixed(0)).join(' ')}" stroke="#8FA866" stroke-width="6" fill="none"/><g stroke="#FFFFFF" stroke-width="5.5" fill="none" stroke-linecap="round">${s}</g></g>`; };
    const blade = (x, h, b, c) => `<path d="M${x - 9} ${H}Q${x} ${H - h * 0.7} ${x + b} ${H - h}Q${x + 14} ${H - h * 0.6} ${x + 11} ${H}Z" fill="${c}"/>`;
    const cloud = (x, y, k, o) => `<g transform="translate(${x} ${y}) scale(${k})" opacity="${o}" filter="url(#b)" fill="#fff"><ellipse rx="300" ry="62"/><circle cx="-130" cy="-46" r="92"/><circle cx="20" cy="-86" r="128"/><circle cx="160" cy="-36" r="84"/></g>`;
    const r = rng(28); let back = '', mid = '', front = '', grass = '';
    for (let i = 0; i < 9; i++) back += plume(i * 130 - 40, 660 + r() * 230, 70 + r() * 50, 0.82, i + 3, 0.6);
    for (let i = 0; i < 6; i++) mid += plume(i * 205 - 60, 560 + r() * 240, 90 + r() * 60, 1, i + 40, 0.95);
    for (const [x, h] of [[-50, 760], [70, 600], [860, 560], [970, 700]]) front += plume(x, h, 110, 1.2, x + 90, 1);
    for (let i = 0; i < 90; i++) grass += blade(r() * W, 130 + r() * 260, (r() - 0.35) * 130, ['#7FA653', '#94B866', '#6B9446'][i % 3]);
    return svg(`<defs>${lin('s', [[0, '#5FAFEC'], [0.45, '#A3D3F6'], [0.8, '#E3F2FB']])}${blur('b', 12)}${rad('w', [[0, '#FFF7DC', 0.9], [1, '#FFF7DC', 0]])}</defs>${fill('url(#s)')}${glow(860, 1500, 560, 'w')}${cloud(280, 470, 1, 0.92)}${cloud(860, 760, 0.8, 0.8)}${cloud(210, 1080, 0.6, 0.6)}${ridge(2010, 22, 260, 1, '#BBD5A0', 0.5)}${ridge(2090, 18, 200, 3, '#A6C684', 0.5)}${back}${ridge(2230, 14, 210, 3, '#8DB266', 0.5)}${mid}${front}${grass}`);
  };

  /* ── Cha Bagan ── */
  const cha = () => {
    const hill = (y, amp, wave, ph, c1, c2, id, rows, k) => { const f = x => y + Math.sin(x / wave + ph) * amp + Math.sin(x / (wave * 0.45) + ph * 2) * amp * 0.18; const line = o => { let d = `M-10 ${(f(-10) + o).toFixed(0)}`; for (let x = 15; x <= W + 20; x += 25) d += `L${x} ${(f(x) + o * (1 + 0.14 * Math.sin(x / 300 + ph))).toFixed(1)}`; return d; };
      let b = ''; for (let i = 0; i < rows; i++) { const o = 20 * k + i * 44 * k + i * i * 3.2 * k; const w = (24 + i * 2.6) * k; b += `<path d="${line(o + w * 0.42)}" stroke="#1F5A2B" stroke-opacity=".3" stroke-width="${w.toFixed(1)}"/><path d="${line(o)}" stroke="url(#${id}r)" stroke-width="${w.toFixed(1)}" stroke-dasharray="0.1 ${(w * 0.74).toFixed(1)}" stroke-linecap="round"/><path d="${line(o - w * 0.24)}" stroke="#E9F7B5" stroke-opacity=".3" stroke-width="${(w * 0.34).toFixed(1)}" stroke-dasharray="0.1 ${(w * 0.74).toFixed(1)}" stroke-linecap="round"/>`; }
      return `<defs>${lin(id, [[0, c1], [1, c2]])}<linearGradient id="${id}r" gradientUnits="userSpaceOnUse" x1="0" y1="${y - amp}" x2="0" y2="${y + 600}"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs><path d="${line(0)}V${H}H-10Z" fill="url(#${id})"/><g fill="none">${b}</g>`; };
    const tree = (x, y, k, c = '#4C7F45') => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M-6 0C-2-120-8-200 0-300M-2-190C-40-230-60-240-86-262M0-220C40-250 56-262 84-286" stroke="#6E5A3E" stroke-width="10" fill="none" stroke-linecap="round"/><g fill="${c}" opacity=".92"><ellipse cx="-88" cy="-276" rx="84" ry="32"/><ellipse cx="86" cy="-300" rx="88" ry="34"/><ellipse cx="0" cy="-342" rx="116" ry="42"/></g><g fill="#8DBB63" opacity=".7"><ellipse cx="-96" cy="-288" rx="58" ry="16"/><ellipse cx="78" cy="-314" rx="62" ry="17"/><ellipse cx="-8" cy="-360" rx="82" ry="20"/></g></g>`;
    const mist = (y, h, o) => `<rect y="${y}" width="${W}" height="${h}" fill="url(#mi)" opacity="${o}"/>`;
    return svg(`<defs>${lin('s', [[0, '#DDF0EC'], [0.35, '#F3F9E6'], [0.62, '#FFF3CF']])}${lin('mi', [[0, '#FFFBE8', 0], [0.5, '#FFFBE8', 0.9], [1, '#FFFBE8', 0]])}${rad('sg', [[0, '#FFE9A8', 0.95], [1, '#FFE9A8', 0]])}</defs>${fill('url(#s)')}${glow(760, 1080, 520, 'sg')}<circle cx="760" cy="1080" r="82" fill="#FFF8DE"/>${ridge(1260, 70, 210, 1.2, '#CFE3CF', 0.5)}${ridge(1360, 60, 260, 3, '#B4D3B0', 0.5)}${mist(1300, 260, 0.8)}
${hill(1520, 50, 260, 0.6, '#B5D68A', '#7FB061', 'h1', 6, 0.62)}${tree(860, 1500, 0.62, '#6E9F5E')}${tree(985, 1520, 0.5, '#6E9F5E')}${mist(1560, 260, 0.5)}${hill(1760, 64, 300, 2.9, '#9CC86F', '#5E9A48', 'h2', 7, 0.86)}${tree(170, 1760, 0.95)}${hill(2010, 56, 330, 5.2, '#86B95B', '#3F7D37', 'h3', 7, 1.1)}`);
  };

  /* ── Mountains ── */
  const mountains = () => {
    const snow = range(6, [[0, 1330], [190, 1190], [330, 1250], [560, 960], [700, 1130], [850, 1050], [1080, 1290]], 90);
    const r = rng(40); let pines = '';
    const pine = (x, y, k, c) => { let d = ''; for (let i = 0; i < 6; i++) { const w = 16 + i * 15, t = -250 + i * 42; d += `M0 ${t - 34}L${w} ${t + 34}Q0 ${t + 20} ${-w} ${t + 34}Z`; } return `<g transform="translate(${x.toFixed(0)} ${y.toFixed(0)}) scale(${k.toFixed(2)})" fill="${c}"><path d="${d}"/><rect x="-6" y="-10" width="12" height="50"/></g>`; };
    for (let i = 0; i < 26; i++) pines += pine(i * 44 - 10 + (r() - 0.5) * 24, 2140 + Math.abs(i - 13) * -6 + r() * 30, 0.5 + r() * 0.3, '#3A6381');
    for (let i = 0; i < 16; i++) { const x = i < 8 ? i * 52 - 30 : W + 30 - (i - 8) * 52, e = Math.abs(x - 540) / 540; pines += pine(x, 2330 - e * 60, 0.7 + e * 0.75 + r() * 0.15, '#1D3F5B'); }
    const mist = (y, h, o) => `<rect y="${y}" width="${W}" height="${h}" fill="url(#mi)" opacity="${o}"/>`;
    // Sunlit and shaded sides of the snow, cut to the mountain's own outline.
    const facets = [[190, 1190], [560, 960], [850, 1050]].map(([x, y]) => `<path d="M${x} ${y - 60}L${x + 40} ${y + 90} ${x - 10} ${y + 170} ${x + 70} ${y + 290} ${x + 10} 1800H${x + 330}L${x + 230} ${y + 260} ${x + 150} ${y + 110}Z" fill="url(#sh)"/>`).join('');
    return svg(`<defs>${lin('s', [[0, '#7FB2E2'], [0.28, '#B9D5F0'], [0.46, '#FBE3DA'], [0.58, '#FFD9C4']])}${lin('sn', [[0, '#FFFFFF'], [0.35, '#FFEDE6'], [1, '#B9CBE4']])}${lin('sh', [[0, '#7F9CC8', 0.75], [1, '#8FA9CF', 0.1]])}${lin('m1', [[0, '#8FAFD0'], [1, '#C6D8E8']])}${lin('m2', [[0, '#6890B5'], [1, '#A9C4DA']])}${lin('m3', [[0, '#46718F'], [1, '#2F5A78']])}${lin('mi', [[0, '#FFF1EA', 0], [0.55, '#F6F1F4', 0.85], [1, '#F1F3F8', 0]])}${rad('g', [[0, '#FFF2DC', 0.95], [1, '#FFF2DC', 0]])}<clipPath id="c"><path d="M${snow.map(p => p.map(v => v.toFixed(1)).join(' ')).join('L')}V1800H0Z"/></clipPath></defs>${fill('url(#s)')}${glow(560, 1080, 640, 'g')}
${land(snow, 'url(#sn)')}<g clip-path="url(#c)">${facets}</g>${mist(1300, 330, 0.95)}${land(range(21, [[0, 1500], [260, 1420], [520, 1530], [800, 1400], [1080, 1510]], 90), 'url(#m1)')}${mist(1520, 300, 0.75)}${land(range(33, [[0, 1690], [240, 1760], [560, 1660], [840, 1770], [1080, 1670]], 80), 'url(#m2)')}${mist(1760, 320, 0.7)}${land(range(8, [[0, 1980], [300, 2040], [640, 2080], [1080, 1960]], 40), 'url(#m3)')}${pines}`);
  };

  /* ── Mint: soft sprigs at the corners ── */
  const mint = () => {
    const sprig = (len, n, a, b, stem) => { let o = `<path d="M0 0Q${len * 0.1} ${-len * 0.5} 0 ${-len}" stroke="${stem}" stroke-width="7" fill="none" stroke-linecap="round"/>`; for (let i = 0; i < n; i++) { const t = (i + 0.6) / n, x = 2 * t * (1 - t) * len * 0.1, l = 150 * (1 - t * 0.5); for (const s of [-1, 1]) o += `<g transform="translate(${x.toFixed(0)} ${(-t * len).toFixed(0)}) rotate(${s * (62 - t * 22)})">${leaf(l, l * 0.36, a, b)}</g>`; } return `${o}<g transform="translate(0 ${-len})">${leaf(96, 32, a, b)}</g>`; };
    const s1 = sprig(620, 6, '#8FD6BF', '#A9E3CF', '#7CC9B0'), s2 = sprig(560, 6, '#5FC0A3', '#7FD2B8', '#4FAF93');
    return svg(`${mesh('#E6F8F2', [[0, 0.1, 0.7, 0.7, '#CDF0E4'], [1, 0.3, 0.65, 0.7, '#E0F3FF'], [0.1, 0.72, 0.7, 0.7, '#EEF9E0'], [1, 0.95, 0.75, 0.6, '#BDE9DC']])}<defs>${blur('b', 14)}</defs><g filter="url(#b)" opacity=".5">${g(1130, 160, 214, 1.15, s1)}${g(-60, 2300, 38, 1.25, s1)}</g><g opacity=".72">${g(1110, 20, 236, 1, s2)}${g(1000, -60, 196, 0.85, s1)}${g(1120, 2370, -34, 1.1, s2)}${g(880, 2420, -12, 0.85, s1)}${g(-40, 2400, 24, 0.8, s2)}</g>`);
  };

  return { hearts, eid, falgun, bijoy, nakshi, jamdani, shapla, monsoon, krishnachura, kash, cha, mountains, mint };
};

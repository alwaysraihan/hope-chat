/* Pop: outlined stickers on candy pink. Neon: violet light and glowing outlines on near-black. */
module.exports = ({ W, H, rng, svg, mesh, g }) => {
  const INK = '#1D1533';
  const SHAPES = {
    star: '<path d="M0-34C4-10 10-4 34 0 10 4 4 10 0 34-4 10-10 4-34 0-10-4-4-10 0-34Z"/>',
    heart: '<path d="M0 30C-30 8-36-2-36-13-36-30-12-36 0-17 12-36 36-30 36-13 36-2 30 8 0 30Z"/>',
    tri: '<path d="M0-28 28 22H-28Z"/>',
    ring: '<circle r="22"/>',
    bubble: '<path d="M-26-28H26A12 12 0 0 1 38-16V8A12 12 0 0 1 26 20H-4L-22 34V20H-26A12 12 0 0 1-38 8V-16A12 12 0 0 1-26-28Z"/>',
    wave: '<path d="M-44 6C-32-18-20-18-10 4S14 24 24 2 40-14 46-8" fill="none"/>',
    bolt: '<path d="M8-36-22 6H-2L-8 36 22-8H2Z"/>',
  };
  const keys = Object.keys(SHAPES);
  // Mostly at the sides, so the middle stays calm behind the messages.
  const spots = (seed, n, gap) => {
    const r = rng(seed); const pts = [];
    for (let i = 0; i < 4000 && pts.length < n; i++) {
      const x = r() * W, y = 330 + r() * (H - 420);
      if (Math.abs(x - W / 2) < 230 && r() < 0.8) continue;
      if (pts.every(p => Math.hypot(p.x - x, p.y - y) > gap)) pts.push({ x, y, a: r() * 50 - 25, k: keys[pts.length % keys.length], c: Math.floor(r() * 5), s: 1.05 + r() * 0.75 });
    }
    return pts;
  };
  return {
    pop: () => {
      const C = ['#FF7FA8', '#FFD23F', '#7DB4FF', '#8FE3C2', '#B9A5FF'];
      let dots = '';
      for (let y = 40; y < H; y += 72) for (let x = 40; x < W; x += 72) dots += `<circle cx="${x}" cy="${y}" r="3"/>`;
      return svg(`<rect width="${W}" height="${H}" fill="#FFF0F6"/><g fill="#F3BFD5" opacity=".6">${dots}</g><g opacity=".62" stroke="${INK}" stroke-width="6" stroke-linejoin="round" stroke-linecap="round">${spots(31, 30, 235).map(p => g(p.x, p.y, p.a, p.s.toFixed(2), `<g fill="${C[p.c]}"${p.k === 'wave' ? ` style="stroke:${C[p.c]};stroke-width:10"` : ''}>${SHAPES[p.k]}</g>`)).join('')}</g>`);
    },
    neon: () => {
      const C = ['#B66BFF', '#FF4E8C', '#5C7CFF', '#38E08A', '#FFB13D'];
      const pts = spots(12, 22, 290);
      const draw = (w, o) => `<g fill="none" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round" opacity="${o}">${pts.map(p => g(p.x, p.y, p.a, (p.s * 1.05).toFixed(2), `<g stroke="${C[p.c]}">${SHAPES[p.k]}</g>`)).join('')}</g>`;
      return svg(`${mesh('#0B0714', [[0.05, 0.1, 0.8, 0.7, '#4A1C93', 0.75], [1, 0.45, 0.7, 0.7, '#2A2BA8', 0.6], [0.1, 0.95, 0.8, 0.7, '#7A1C6B', 0.65]])}<defs><filter id="gl" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="12"/></filter></defs><g filter="url(#gl)">${draw(12, 0.4)}</g>${draw(4, 0.42)}`);
    },
  };
};

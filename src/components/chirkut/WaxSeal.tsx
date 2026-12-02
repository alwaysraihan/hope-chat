/**
 * A pressed wax seal: an uneven pool of wax with a raised rim, light falling from the top left,
 * and a small heart sunk into the middle by the stamp.
 */
import React, { useMemo } from 'react';
import Svg, { Circle, Defs, Ellipse, Path, RadialGradient, Stop } from 'react-native-svg';

/** The wax's edge never comes out round: a fixed, irregular outline. */
function blob(c: number, r: number) {
  const wobble = [1, 0.95, 1.02, 0.93, 0.99, 1.04, 0.94, 1, 0.96, 1.03, 0.92, 0.98, 1.01, 0.95];
  const pts = wobble.map((w, i) => {
    const a = (i / wobble.length) * Math.PI * 2;
    return [c + Math.cos(a) * r * w, c + Math.sin(a) * r * w];
  });
  const mid = (a: number[], b: number[]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  let d = `M${mid(pts[pts.length - 1], pts[0]).join(',')}`;
  pts.forEach((p, i) => {
    const m = mid(p, pts[(i + 1) % pts.length]);
    d += ` Q${p.join(',')} ${m.join(',')}`;
  });
  return `${d}Z`;
}

export default function WaxSeal({ size }: { size: number }) {
  const c = size / 2;
  const edge = useMemo(() => blob(c, c * 0.94), [c]);
  const heart = (dx: number, dy: number) => {
    const s = size * 0.017;
    const x = c + dx;
    const y = c + dy - 2 * s;
    return `M${x},${y + 4 * s} C${x - 1 * s},${y - 4 * s} ${x - 13 * s},${y - 3 * s} ${x - 11 * s},${y + 5 * s} C${x - 9 * s},${y + 11 * s} ${x - 2 * s},${y + 13 * s} ${x},${y + 16 * s} C${x + 2 * s},${y + 13 * s} ${x + 9 * s},${y + 11 * s} ${x + 11 * s},${y + 5 * s} C${x + 13 * s},${y - 3 * s} ${x + 1 * s},${y - 4 * s} ${x},${y + 4 * s}Z`;
  };
  return (
    <Svg width={size} height={size}>
      <Defs>
        <RadialGradient id="wax" cx="36%" cy="32%" r="72%">
          <Stop offset="0" stopColor="#C7485A" />
          <Stop offset="0.55" stopColor="#9E2336" />
          <Stop offset="1" stopColor="#6E1222" />
        </RadialGradient>
        <RadialGradient id="well" cx="62%" cy="66%" r="70%">
          <Stop offset="0" stopColor="#B03448" />
          <Stop offset="1" stopColor="#801B2C" />
        </RadialGradient>
      </Defs>
      <Path d={edge} fill="url(#wax)" />
      {/* the stamp's well: shadowed at the top left, catching light at the bottom right */}
      <Circle cx={c} cy={c} r={c * 0.62} fill="url(#well)" stroke="#6A1020" strokeWidth={size * 0.022} />
      <Circle cx={c} cy={c} r={c * 0.55} fill="none" stroke="rgba(255,196,196,0.28)" strokeWidth={size * 0.014} />
      <Path d={heart(size * 0.012, size * 0.014)} fill="rgba(255,205,205,0.45)" />
      <Path d={heart(0, 0)} fill="#6E1222" />
      <Ellipse cx={c * 0.66} cy={c * 0.42} rx={c * 0.2} ry={c * 0.09} fill="rgba(255,255,255,0.28)" />
    </Svg>
  );
}

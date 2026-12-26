import React, { useMemo } from 'react';
import { Image, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
// Comes with react-native-qrcode-svg, which draws only square modules.
const { create } = require('qrcode') as {
  create: (text: string, o: { errorCorrectionLevel: 'M' }) => { modules: { size: number; data: ArrayLike<number | boolean> } };
};

const LOGO = require('../../assets/hopechat-official.png');
const INK = '#0E0F14';
const EYE = 7;
/** Modules left empty for the logo: about 5% of the code. Level M can lose 15%, and has fewer, bigger pieces than H. */
const HOLE = 7;

/** Dark modules as one path. A corner is round where nothing touches it, so neighbours join into smooth shapes. */
export function qrPath(count: number, dark: (x: number, y: number) => boolean): string {
  const on = (x: number, y: number) => x >= 0 && y >= 0 && x < count && y < count && dark(x, y);
  let d = '';
  for (let y = 0; y < count; y++) {
    for (let x = 0; x < count; x++) {
      if (!on(x, y)) continue;
      const [up, right, down, left] = [on(x, y - 1), on(x + 1, y), on(x, y + 1), on(x - 1, y)];
      const [a, b, c, e] = [up || left, up || right, down || right, down || left].map(joined => (joined ? 0 : 0.5));
      d += `M${x + a} ${y}H${x + 1 - b}a${b} ${b} 0 0 1 ${b} ${b}V${y + 1 - c}a${c} ${c} 0 0 1 ${-c} ${c}H${x + e}a${e} ${e} 0 0 1 ${-e} ${-e}V${y + a}a${a} ${a} 0 0 1 ${a} ${-a}z`;
    }
  }
  return d;
}

/** A QR code of smooth shapes with the logo in the middle. Put it on white with at least 20pt of space around. */
export function RoundQr({ value, size, accent }: { value: string; size: number; accent: string }) {
  const { n, body } = useMemo(() => {
    const { size: count, data } = create(value, { errorCorrectionLevel: 'M' }).modules;
    const from = (count - HOLE) / 2;
    const inHole = (i: number) => i >= from && i < from + HOLE;
    const isEye = (x: number, y: number) => ((x < EYE || x >= count - EYE) && y < EYE) || (x < EYE && y >= count - EYE);
    return { n: count, body: qrPath(count, (x, y) => !!data[y * count + x] && !isEye(x, y) && !(inHole(x) && inHole(y))) };
  }, [value]);
  const logo = (size / n) * (HOLE - 1);
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} viewBox={`0 0 ${n} ${n}`} style={{ position: 'absolute' }}>
        <Path d={body} fill={INK} />
        {[[0, 0], [n - EYE, 0], [0, n - EYE]].map(([x, y]) => (
          <React.Fragment key={`${x}-${y}`}>
            <Rect x={x + 0.5} y={y + 0.5} width={6} height={6} rx={2.3} fill="none" stroke={INK} strokeWidth={1} />
            <Rect x={x + 2} y={y + 2} width={3} height={3} rx={1.2} fill={accent} />
          </React.Fragment>
        ))}
      </Svg>
      <Image source={LOGO} style={{ width: logo, height: logo, borderRadius: logo * 0.28 }} />
    </View>
  );
}

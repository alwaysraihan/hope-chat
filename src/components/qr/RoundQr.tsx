import React, { useMemo } from 'react';
import { Image, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
// Comes with react-native-qrcode-svg, which draws only square modules.
const { create } = require('qrcode') as {
  create: (text: string, o: { errorCorrectionLevel: 'H' }) => { modules: { size: number; data: ArrayLike<number | boolean> } };
};

const LOGO = require('../../assets/hopechat-official.png');
const INK = '#0E0F14';
const EYE = 7;
/** Modules left empty for the logo. Level H can lose up to 30% of the code; this is about 5%. */
const HOLE = 9;

/** A QR code of round dots with the logo in the middle. Put it on white with at least 20pt of space around. */
export function RoundQr({ value, size, accent }: { value: string; size: number; accent: string }) {
  const { n, dots } = useMemo(() => {
    const { size: count, data } = create(value, { errorCorrectionLevel: 'H' }).modules;
    const from = (count - HOLE) / 2;
    const inHole = (i: number) => i >= from && i < from + HOLE;
    let d = '';
    for (let y = 0; y < count; y++) {
      for (let x = 0; x < count; x++) {
        const eye = (x < EYE || x >= count - EYE) && y < EYE || x < EYE && y >= count - EYE;
        if (!data[y * count + x] || eye || (inHole(x) && inHole(y))) continue;
        d += `M${x + 0.04} ${y + 0.5}a.46 .46 0 1 0 .92 0a.46 .46 0 1 0 -.92 0`;
      }
    }
    return { n: count, dots: d };
  }, [value]);
  const logo = (size / n) * (HOLE - 1.4);
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} viewBox={`0 0 ${n} ${n}`} style={{ position: 'absolute' }}>
        <Path d={dots} fill={INK} />
        {[[0, 0], [n - EYE, 0], [0, n - EYE]].map(([x, y]) => (
          <React.Fragment key={`${x}-${y}`}>
            <Rect x={x + 0.5} y={y + 0.5} width={6} height={6} rx={1.9} fill="none" stroke={INK} strokeWidth={1} />
            <Rect x={x + 2} y={y + 2} width={3} height={3} rx={0.95} fill={accent} />
          </React.Fragment>
        ))}
      </Svg>
      <Image source={LOGO} style={{ width: logo, height: logo, borderRadius: logo * 0.28 }} />
    </View>
  );
}

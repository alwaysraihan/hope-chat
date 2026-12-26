/** The colours a chat theme gives the bars around the messages, not only the picture behind them. Pure. */
export type ChatSkin = {
  /** Header, and what is written on it. */
  bar: string; onBar: string; onBarSoft: string;
  /** Message bar at the bottom, the field in it, and its icons. */
  foot: string; field: string; accent: string; line: string;
  /** Send button and your own bubbles. */
  send: string;
  /** Sticker style: this colour outlines the bars and bubbles, with a hard shadow. */
  ink?: string;
  /** Scalloped edge under the header, like a shop awning: two colours in turn. */
  awning?: [string, string];
};

const rgb = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
/** `part` of b laid into a: 0 is a, 1 is b. */
export function mix(a: string, b: string, part: number): string {
  const [x, y] = [rgb(a), rgb(b)];
  return `#${x.map((v, i) => Math.round(v + (y[i]! - v) * part).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}

const POP_INK = '#1D1533';
/** Soft pictures get a soft bar taken from the picture, with dark writing. By day only. */
const PASTEL: Record<number, string> = { 4: '#BFE8D3', 11: '#FFC7D8', 20: '#EED9B4', 25: '#FFCFAE' };

/** `dark`: what is behind the chat is dark, or the phone is in dark mode. */
export function skinFor(themeId: number, outgoing: string, dark: boolean): ChatSkin {
  const base: ChatSkin = {
    bar: outgoing, onBar: '#FFFFFF', onBarSoft: 'rgba(255,255,255,0.88)',
    foot: dark ? mix('#0F0F14', outgoing, 0.16) : mix('#FFFFFF', outgoing, 0.13),
    field: dark ? mix('#1F1F27', outgoing, 0.2) : '#FFFFFF',
    accent: dark ? mix(outgoing, '#FFFFFF', 0.5) : outgoing,
    line: dark ? 'rgba(255,255,255,0.08)' : mix('#FFFFFF', outgoing, 0.24),
    send: outgoing,
  };
  if (themeId === 27) {
    return dark
      ? { ...base, bar: '#2F4C9E', foot: '#1C4A3D', field: '#12121A', accent: '#FFFFFF', line: '#000000', ink: '#000000', awning: ['#C9CBD6', '#FF4E8C'] }
      : { ...base, bar: '#7DB4FF', onBar: POP_INK, onBarSoft: '#3A3357', foot: '#8FE3C2', field: '#FFFFFF', accent: POP_INK, line: POP_INK, ink: POP_INK, awning: ['#FFFFFF', '#FF7FA8'] };
  }
  const pastel = dark ? undefined : PASTEL[themeId];
  if (pastel) {
    const onBar = mix(outgoing, '#000000', 0.62);
    return { ...base, bar: pastel, onBar, onBarSoft: onBar, foot: mix('#FFFFFF', pastel, 0.26), line: mix(pastel, outgoing, 0.18) };
  }
  return base;
}

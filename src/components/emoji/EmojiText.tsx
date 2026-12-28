import React from 'react';
import { Image, PixelRatio, Platform } from 'react-native';
import { emojiUnits, splitEmoji } from '../../utils/emoji';
import { EMOJI_LARGE, EMOJI_PICTURES } from './pictures';

export const emojiPicture = (e: string, large = false): number | undefined => (large ? EMOJI_LARGE : EMOJI_PICTURES)[e.replace(/\uFE0F/g, '')];

/**
 * Text with HopeChat's emoji in it, for use inside a <Text>. The big messengers do the same: the message still holds
 * the ordinary character, and only when it is drawn does each one become a small picture, a little taller than the
 * letters and lowered so its middle meets theirs. An emoji without a picture stays the phone's own.
 */
export function emojiText(text: string, fontSize: number, key = 'e'): React.ReactNode {
  const runs = splitEmoji(text);
  if (!runs.some(r => r.emoji)) return text;
  const size = Math.round(fontSize * Math.min(PixelRatio.getFontScale(), 2) * 1.28);
  const drop = Math.round(size * (Platform.OS === 'ios' ? 0.19 : 0.2));
  return runs.map((run, i) => run.emoji
    ? emojiUnits(run.text).map((e, j) => {
      const src = emojiPicture(e);
      return src
        ? <Image key={`${key}-${i}-${j}`} source={src} accessibilityLabel={e} fadeDuration={0} style={{ width: size, height: size, transform: [{ translateY: drop }] }} />
        : e;
    })
    : run.text);
}

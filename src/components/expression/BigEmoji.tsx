import React from 'react';
import { View } from 'react-native';
import { isBigEmoji, bigEmojiCount } from '../../services/v2/expression';
import EmojiGlyph from '../emoji/EmojiGlyph';
import { emojiUnits, jumboEmojiSize } from '../../utils/emoji';

type Props = { text: string; mine?: boolean };

/** One to three emoji on their own, shown large with no bubble. They stay still: only stickers move. Use `isBigEmoji(text)` to decide. */
export default function BigEmoji({ text, mine }: Props) {
  const size = jumboEmojiSize(bigEmojiCount(text));
  return (
    <View style={{ flexDirection: 'row', gap: 4, alignSelf: mine ? 'flex-end' : 'flex-start', paddingHorizontal: 6, paddingVertical: 2 }} accessible accessibilityLabel={`Emoji: ${text.trim()}`}>
      {emojiUnits(text).map((e, i) => <EmojiGlyph key={i} emoji={e} size={size} />)}
    </View>
  );
}

export { isBigEmoji };

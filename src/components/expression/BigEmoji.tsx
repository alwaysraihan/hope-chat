import React from 'react';
import { View } from 'react-native';
import { isBigEmoji, bigEmojiCount, getExpressionPrefs } from '../../services/v2/expression';
import EmojiAlive from '../emoji/EmojiAlive';
import { emojiUnits, jumboEmojiSize } from '../../utils/emoji';

type Props = { text: string; mine?: boolean };

/** One to three emoji on their own, shown large with no bubble. Use `isBigEmoji(text)` to decide. */
export default function BigEmoji({ text, mine }: Props) {
  const size = jumboEmojiSize(bigEmojiCount(text));
  return (
    <View style={{ flexDirection: 'row', gap: 4, alignSelf: mine ? 'flex-end' : 'flex-start', paddingHorizontal: 6, paddingVertical: 2 }} accessible accessibilityLabel={`Emoji: ${text.trim()}`}>
      {emojiUnits(text).map((e, i) => <EmojiAlive key={i} emoji={e} size={size} play={getExpressionPrefs().animateStickers} delay={i * 140} />)}
    </View>
  );
}

export { isBigEmoji };

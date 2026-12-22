import React from 'react';
import { Text, View } from 'react-native';
import { isBigEmoji, bigEmojiCount } from '../../services/v2/expression';
import { jumboEmojiSize } from '../../utils/emoji';

type Props = { text: string; mine?: boolean };

/** One to three emoji on their own, shown large with no bubble. Use `isBigEmoji(text)` to decide. */
export default function BigEmoji({ text, mine }: Props) {
  const size = jumboEmojiSize(bigEmojiCount(text));
  return (
    <View style={{ alignSelf: mine ? 'flex-end' : 'flex-start', paddingHorizontal: 6, paddingVertical: 2 }} accessible accessibilityLabel={`Emoji: ${text.trim()}`}>
      <Text style={{ fontSize: size, lineHeight: size * 1.2 }} allowFontScaling={false}>{text.trim()}</Text>
    </View>
  );
}

export { isBigEmoji };

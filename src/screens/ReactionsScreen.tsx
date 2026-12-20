import React, { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { NavHeader, Button } from '../ui';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '../hooks/useColors';
import { RootStackNavigatorParamList } from '../types/navigators';
import {
  getEffectiveAppearance,
  getEffectiveQuickReaction,
  setChatAppearance,
  setConvAppearance,
  DEFAULT_QUICK_REACTION,
  DEFAULT_REACTION_PALETTE,
} from '../services/chatPrefs';
import QuickReactionsEditor from '../components/expression/QuickReactionsEditor';
import ReactorsList from '../components/expression/ReactorsList';

type Props = NativeStackScreenProps<RootStackNavigatorParamList, 'Reactions'>;

const SLOT_COUNT = 6;

/**
 * One route, two views. With `messageId` and `chatId` it lists who reacted to that message.
 * Without them it edits the six quick reactions (and the one-tap composer button).
 */
export default function ReactionsScreen({ navigation, route }: Props) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const p = (route?.params ?? {}) as { conversationId?: string; chatId?: string; messageId?: string; myUserId?: string; v2?: boolean };
  const conversationId = p.conversationId;

  const [palette, setPalette] = useState<string[]>(() => {
    const cur = getEffectiveAppearance(conversationId).reactionEmojiPalette;
    return cur.length >= SLOT_COUNT ? cur.slice(0, SLOT_COUNT) : [...cur, ...DEFAULT_REACTION_PALETTE.slice(cur.length, SLOT_COUNT)];
  });
  const [quick, setQuick] = useState(() => getEffectiveQuickReaction(conversationId));

  const save = (patch: { reactionEmojiPalette?: string[]; quickReaction?: string }) =>
    conversationId ? setConvAppearance(conversationId, patch) : setChatAppearance(patch);
  // Edits stay a draft until Save, so going back leaves the old set alone.
  const reset = () => {
    setPalette([...DEFAULT_REACTION_PALETTE.slice(0, SLOT_COUNT)]);
    setQuick(DEFAULT_QUICK_REACTION);
  };
  const onSave = () => {
    save({ reactionEmojiPalette: palette, quickReaction: quick });
    navigation.goBack();
  };

  const showReactors = !!p.messageId && !!(p.chatId ?? conversationId);
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <NavHeader title={showReactors ? 'Reactions' : 'Quick reactions'} onBack={() => navigation.goBack()} />
      {showReactors ? (
        <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
          <ReactorsList chatId={String(p.chatId ?? conversationId)} messageId={String(p.messageId)} myUserId={p.myUserId} v2={p.v2 ?? true} />
        </ScrollView>
      ) : (
        <>
          <View accessibilityLabel={`Preview: one-tap reaction ${quick}`} style={{ margin: 16, marginBottom: 4, padding: 14, borderRadius: 16, backgroundColor: c.cardBg }}>
            <View style={{ alignSelf: 'flex-start', maxWidth: '80%' }}>
              <View style={{ paddingHorizontal: 14, paddingVertical: 10, borderRadius: 16, backgroundColor: c.surface2 }}>
                <Text style={{ color: c.textPrimary, fontSize: 15 }}>See you at 5?</Text>
              </View>
              <View style={{ position: 'absolute', right: -6, bottom: -10, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 12, backgroundColor: c.cardBg, borderWidth: 1, borderColor: c.hairline }}>
                <Text style={{ fontSize: 14 }}>{quick}</Text>
              </View>
            </View>
            <Text style={{ color: c.textSecondary, fontSize: 12, marginTop: 18 }}>Preview: the one-tap reaction on a message.</Text>
          </View>
          <View style={{ flex: 1 }}>
            <QuickReactionsEditor palette={palette} quickReaction={quick} onPaletteChange={setPalette} onQuickChange={setQuick} onReset={reset} />
          </View>
          <View style={{ padding: 16, paddingBottom: Math.max(insets.bottom, 12) + 8, backgroundColor: c.cardBg, borderTopWidth: 0.5, borderTopColor: c.hairline }}>
            <Button title="Save" onPress={onSave} />
          </View>
        </>
      )}
    </View>
  );
}

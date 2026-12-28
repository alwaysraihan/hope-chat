import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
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
import { useChats } from '../context/ChatsContext';
import { useAppSelector } from '../hooks/redux';
import { selectAuthToken, selectHopenityProfile } from '../redux/features/auth/authSlice';
import { shareQuickReactions } from '../services/chatLook';
import { quickLineText, sendChatInfoLine } from '../services/chatInfoLines';
import { openedPeer } from '../services/openedPeers';
import { Toast } from '../components/Toast';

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

  const token = useAppSelector(selectAuthToken);
  const myUserId = useAppSelector(selectHopenityProfile)?.userId;
  const asPage = !!useAppSelector(s => s.auth.activePage);
  const { conversations } = useChats();
  const conv = conversationId ? conversations.find(x => x.id === conversationId) ?? openedPeer(conversationId) : undefined;
  const shared = !conv || asPage || ('isGroup' in conv && conv.isGroup)
    ? null
    : { isV1Chat: conv.isV1Chat, peerUserId: 'userId' in conv ? conv.userId : conv.peerUserId };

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
    navigation.goBack();
    if (!conversationId || !shared) return save({ reactionEmojiPalette: palette, quickReaction: quick });
    // One-to-one: both people get them.
    const before = getEffectiveQuickReaction(conversationId);
    void shareQuickReactions(conversationId, { quick, palette }, token, !shared.isV1Chat).then(ok => {
      if (!ok) return Toast.error('Could not save. Check your connection and try again.');
      Toast.success('Set for both of you');
      if (quick !== before) void sendChatInfoLine({ ...shared, id: conversationId }, quickLineText(quick), token, myUserId);
    });
  };

  const showReactors = !!p.messageId && !!(p.chatId ?? conversationId);
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <NavHeader title={showReactors ? 'Reactions' : 'Quick Reactions'} onBack={() => navigation.goBack()} />
      {showReactors ? (
        <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
          <ReactorsList chatId={String(p.chatId ?? conversationId)} messageId={String(p.messageId)} myUserId={p.myUserId} v2={p.v2 ?? true} />
        </ScrollView>
      ) : (
        <>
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

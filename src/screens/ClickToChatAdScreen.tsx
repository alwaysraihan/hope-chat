import React, { useState } from 'react';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { Pressable, Text, TextInput, View } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { Megaphone, MoreHorizontal } from 'lucide-react-native';
import { useColors } from '../context/ThemeContext';
import { Button, NavHeader } from '../ui';
import { startAdChat, type Ad } from '../services/v2/ads';
import { AdLogo, SponsoredTag } from '../components/ads/AdBits';
import WhyThisAdSheet from '../components/ads/WhyThisAdSheet';

export type ClickToChatAdParams = { ad: Ad };

/**
 * Click-to-chat: the ad card, a plain line that tapping Message only opens a chat, then the chat
 * with the ad card as first message under a clear "You started this chat from an ad" notice.
 * The shop's greeting is labelled as from the business; the suggested first message is editable.
 */
export default function ClickToChatAdScreen() {
  const c = useColors();
  const nav = useNavigation<any>();
  const { ad } = useRoute<any>().params as ClickToChatAdParams;
  const [phase, setPhase] = useState<'card' | 'starting' | 'chat' | 'unavailable'>('card');
  const [greeting, setGreeting] = useState('');
  const [draft, setDraft] = useState('');
  const [why, setWhy] = useState(false);

  const start = async () => {
    setPhase('starting');
    const r = await startAdChat(ad);
    if (!r.ok) return setPhase('unavailable');
    if (r.chatId) return nav.replace('Inbox', { conversationId: r.chatId, displayName: ad.advertiser.name });
    setGreeting(r.greeting);
    setDraft(r.suggested);
    setPhase('chat');
  };

  const card = (
    <View style={{ borderRadius: 20, backgroundColor: c.cardBg, padding: 14, gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <AdLogo ad={ad} size={40} />
        <Text style={{ flex: 1, fontSize: 15.5, fontWeight: '700', color: c.textPrimary }} numberOfLines={1}>{ad.advertiser.name}</Text>
        <SponsoredTag />
        <Pressable onPress={() => setWhy(true)} accessibilityRole="button" accessibilityLabel="Ad options, why this ad" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -8 }}>
          <MoreHorizontal size={22} color={c.textSecondary} />
        </Pressable>
      </View>
      <Text style={{ fontSize: 16, fontWeight: '700', color: c.textPrimary }}>{ad.headline}</Text>
      <Text style={{ fontSize: 14, color: c.textSecondary }}>{ad.body}</Text>
      {phase !== 'chat' ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 }}>
          <Text style={{ flex: 1, fontSize: 13, color: c.textSecondary }}>Opens a chat with {ad.advertiser.name}</Text>
          <Button title="Message" size="md" loading={phase === 'starting'} onPress={start} />
        </View>
      ) : null}
    </View>
  );
  const notice = (t: string) => (
    <View accessibilityRole="text" style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'center', gap: 6, backgroundColor: c.surface2, borderRadius: 14, paddingHorizontal: 12, minHeight: 32, marginVertical: 10 }}>
      <Megaphone size={14} color={c.textSecondary} />
      <Text style={{ fontSize: 12.5, color: c.textSecondary }}>{t}</Text>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <NavHeader title={ad.advertiser.name} subtitle="Sponsored" onBack={() => nav.goBack()} />
      <KeyboardAwareScrollView bottomOffset={24} contentContainerStyle={{ padding: 14, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        {phase === 'chat' ? notice('You started this chat from an ad') : null}
        {card}
        {phase === 'card' || phase === 'starting' || phase === 'unavailable' ? (
          <>
            <Text style={{ fontSize: 13.5, color: c.textSecondary, marginVertical: 12 }}>
              Same button on Hopenity, Hoppi and in HopeChat. Tapping it only opens a chat. Nothing is bought, and only your name and photo are shown to the shop.
            </Text>
            {phase === 'unavailable' ? (
              <Text accessibilityLiveRegion="polite" style={{ fontSize: 14, color: c.error, marginBottom: 12 }}>Chat from ads is not available yet. Nothing was sent.</Text>
            ) : null}
          </>
        ) : (
          <>
            <View style={{ alignSelf: 'flex-start', maxWidth: '82%', marginTop: 12, backgroundColor: c.bubbleIn, borderRadius: 18, borderTopLeftRadius: 6, padding: 12 }}>
              <Text style={{ fontSize: 12, fontWeight: '700', color: c.textSecondary, marginBottom: 2 }}>From the business</Text>
              <Text style={{ fontSize: 15, color: c.bubbleTextIn }}>{greeting}</Text>
            </View>
            <Text style={{ fontSize: 13, color: c.textSecondary, marginTop: 16, marginBottom: 6 }}>Suggested first message. Edit it or ignore it.</Text>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              multiline
              accessibilityLabel="First message"
              style={{ minHeight: 48, borderRadius: 14, backgroundColor: c.inputBg, color: c.textPrimary, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15.5 }}
            />
            <Text style={{ fontSize: 12.5, color: c.textSecondary, marginTop: 8 }}>Preview only: sending from this screen is not available yet.</Text>
          </>
        )}
      </KeyboardAwareScrollView>
      <WhyThisAdSheet ad={ad} visible={why} onClose={() => setWhy(false)} onHide={() => { setWhy(false); nav.goBack(); }} onPrefs={() => { setWhy(false); nav.navigate('AdPreferences'); }} />
    </View>
  );
}

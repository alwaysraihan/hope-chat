import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { EyeOff, Settings } from 'lucide-react-native';
import { useColors } from '../context/ThemeContext';
import { Avatar, Button, Group, NavHeader, Row, type } from '../ui';
import { splitPreviewIcon } from '../components/home/previewIcon';
import { Dialog } from '../components/AppDialog';
import { useChats } from '../context/ChatsContext';
import { Note } from '../components/privacy/parts';
import { useOpenChat } from '../components/privacy/useOpenChat';
import { useShake } from '../components/privacy/useShakeToReveal';
import { getHiddenSettings, hiddenChatIds, isChatHidden, lockKeyOf, shakeAvailable, unhideChat, usePrivacyVersion } from '../services/v2/chatLock';

type Props = { navigation: any };

/**
 * Route 'HiddenChats': the revealed list (reached from the secret code in search or Settings).
 * Countdown bar to auto-hide, Hide now, unhide per chat, empty state. Empty looks the same whether
 * or not anything is hidden-able, so opening it never gives anything away.
 */
/** The preview without its leading kind emoji (the chat list draws an icon there instead). */
const plainPreview = (p?: string) => { const x = splitPreviewIcon(p ?? ''); return `${x.prefix}${x.text}`; };

export default function HiddenChatsScreen({ navigation }: Props) {
  const c = useColors();
  usePrivacyVersion();
  const { conversations } = useChats();
  const open = useOpenChat(navigation);
  const settings = getHiddenSettings();
  const total = settings.autoHideSec;
  const canShake = shakeAvailable() && settings.shake;
  useShake(() => navigation.goBack(), canShake, settings.sensitivity);
  const [left, setLeft] = useState(total);
  const ids = hiddenChatIds();
  const chats = useMemo(() => conversations.filter(x => isChatHidden(lockKeyOf(x))), [conversations, ids.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (total <= 0) return;
    let paused = false;
    const f = navigation.addListener('focus', () => { paused = false; setLeft(total); });
    const b = navigation.addListener('blur', () => { paused = true; });
    const t = setInterval(() => {
      if (paused) return;
      setLeft(l => {
        if (l <= 1) {
          navigation.goBack();
          return 0;
        }
        return l - 1;
      });
    }, 1000);
    return () => { clearInterval(t); f(); b(); };
  }, [navigation, total]);

  const confirmUnhide = (id: string, name: string) =>
    Dialog.alert(`Unhide ${name}?`, `${name} goes back to your chat list and search.`, [
      { text: 'Keep hidden', style: 'cancel' },
      { text: 'Unhide', onPress: () => unhideChat(id) },
    ]);

  return (
    <View style={{ flex: 1, backgroundColor: c.cardBg }}>
      <NavHeader background={c.cardBg}
        left={<View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><EyeOff size={20} color={c.primaryStrong} /><Text accessibilityRole="header" style={[type.title, { color: c.textPrimary }]}>Hidden chats</Text></View>}
        right={<Button style={{ marginRight: 10 }} size="md" variant="secondary" title={chats.length || ids.length ? 'Hide now' : 'Close'} onPress={() => navigation.goBack()} />}
      />
      {total > 0 ? (
        <View style={{ paddingHorizontal: 20, paddingBottom: 10 }} accessible accessibilityLabel={`Hides again in ${left} seconds`}>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: c.surface2 }}>
            <View style={{ height: 6, borderRadius: 3, width: `${Math.max(0, (left / total) * 100)}%`, backgroundColor: c.primaryStrong }} />
          </View>
          <Text style={{ fontSize: 12.5, color: c.textSecondary, marginTop: 6 }}>{`Hides again in ${left} seconds${canShake ? ', or shake once more' : ''}`}</Text>
        </View>
      ) : (
        <Text style={[type.caption, { color: c.textSecondary, paddingHorizontal: 20, paddingBottom: 8 }]}>Hides again when you leave this screen.</Text>
      )}
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
        {ids.length === 0 ? (
          <View style={{ alignItems: 'center', padding: 28 }}>
            <Text style={{ fontSize: 16, fontWeight: '700', color: c.textPrimary }}>Nothing hidden right now</Text>
            <Text style={[type.sub, { color: c.textSecondary, marginTop: 6, textAlign: 'center', fontSize: 14 }]}>Open a chat's info and choose Hide chat.</Text>
          </View>
        ) : (
          <Group>
            {chats.map((ch, i) => (
              <Row
                key={lockKeyOf(ch)}
                first={i === 0}
                icon={<Avatar uri={ch.avatarUrl} name={ch.name} size={32} />}
                title={ch.name}
                subtitle={plainPreview(ch.preview)}
                onPress={() => open(ch)}
                right={<Text accessibilityRole="button" accessibilityLabel={`Unhide ${ch.name}`} onPress={() => confirmUnhide(lockKeyOf(ch), ch.name)} style={{ minHeight: 44, minWidth: 44, textAlignVertical: 'center', paddingHorizontal: 6, color: c.primaryStrong, fontWeight: '700' }}>Unhide</Text>}
                chevron={false}
              />
            ))}
          </Group>
        )}
        {ids.length > chats.length ? <Note grouped>Some hidden chats aren't loaded in your chat list yet.</Note> : null}
        <View style={{ alignItems: 'center', paddingTop: 12 }}>
          <Button size="md" variant="plain" icon={<Settings size={16} color={c.primaryStrong} />} title="Settings" onPress={() => navigation.navigate('HiddenChatsSettings')} />
        </View>
      </ScrollView>
    </View>
  );
}

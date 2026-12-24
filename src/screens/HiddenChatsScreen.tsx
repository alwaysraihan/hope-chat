import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { EyeOff, Settings } from 'lucide-react-native';
import { useColors } from '../context/ThemeContext';
import { Avatar, Button, NavHeader, type } from '../ui';
import { splitPreviewIcon } from '../components/home/previewIcon';
import { Dialog } from '../components/AppDialog';
import { useLanguage } from '../context/LanguageContext';
import { fill, hiddenCopy } from '../i18n/hiddenCopy';
import { localNumber } from '../i18n/backupCopy';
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
  const { lang } = useLanguage();
  const t = hiddenCopy(lang);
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
    const timer = setInterval(() => {
      if (paused) return;
      setLeft(l => {
        if (l <= 1) {
          navigation.goBack();
          return 0;
        }
        return l - 1;
      });
    }, 1000);
    return () => { clearInterval(timer); f(); b(); };
  }, [navigation, total]);

  const confirmUnhide = (id: string, name: string) =>
    Dialog.alert(fill(t.unhideTitle, name), t.unhideBody, [
      { text: t.keep, style: 'cancel' },
      { text: t.unhide, onPress: () => unhideChat(id) },
    ]);

  return (
    <View style={{ flex: 1, backgroundColor: c.cardBg }}>
      <NavHeader background={c.cardBg}
        left={<View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><EyeOff size={20} color={c.primaryStrong} /><Text accessibilityRole="header" style={[type.title, { color: c.textPrimary }]}>{t.title}</Text></View>}
        right={<Button style={{ marginRight: 10 }} size="md" variant="secondary" title={chats.length || ids.length ? t.hideList : t.close} onPress={() => navigation.goBack()} />}
      />
      {total > 0 ? (
        <View style={st.timer} accessible accessibilityLabel={fill(t.left, localNumber(left, lang))}>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: c.surface2 }}>
            <View style={{ height: 6, borderRadius: 3, width: `${Math.max(0, (left / total) * 100)}%`, backgroundColor: c.primaryStrong }} />
          </View>
          <Text style={{ fontSize: 12.5, color: c.textSecondary, marginTop: 6 }}>{fill(t.left, localNumber(left, lang)) + (canShake ? t.orShake : '')}</Text>
        </View>
      ) : (
        <Text style={[type.caption, { color: c.textSecondary, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 8 }]}>{t.leaves}</Text>
      )}
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
        {ids.length === 0 ? (
          <View style={{ alignItems: 'center', paddingHorizontal: 28, paddingTop: 70 }}>
            <View style={[st.empty, { backgroundColor: c.primaryTint }]}><EyeOff size={32} color={c.primaryStrong} /></View>
            <Text style={{ fontSize: 16, fontWeight: '700', color: c.textPrimary }}>{t.emptyTitle}</Text>
            <Text style={[type.sub, { color: c.textSecondary, marginTop: 6, textAlign: 'center', fontSize: 14 }]}>{t.emptyBody}</Text>
          </View>
        ) : (
          chats.map(ch => (
            <View key={lockKeyOf(ch)} style={st.row}>
              <Pressable onPress={() => open(ch)} accessibilityRole="button" accessibilityLabel={`${ch.name}, ${plainPreview(ch.preview)}`} style={({ pressed }) => [st.chat, pressed && st.pressed]}>
                <Avatar uri={ch.avatarUrl} name={ch.name} size={54} online={ch.isOnline === true} />
                <View style={st.text}>
                  <Text numberOfLines={1} style={[st.name, { color: c.textPrimary }]}>{ch.name}</Text>
                  <Text numberOfLines={1} style={[st.preview, { color: c.textSecondary }]}>{plainPreview(ch.preview)}</Text>
                </View>
              </Pressable>
              <Button size="sm" variant="secondary" title={t.unhide} onPress={() => confirmUnhide(lockKeyOf(ch), ch.name)} />
            </View>
          ))
        )}
        {ids.length > chats.length ? <Note grouped>{t.notLoaded}</Note> : null}
        <View style={{ alignItems: 'center', paddingTop: 12 }}>
          <Button size="md" variant="plain" icon={<Settings size={16} color={c.primaryStrong} />} title={t.settings} onPress={() => navigation.navigate('HiddenChatsSettings')} />
        </View>
      </ScrollView>
    </View>
  );
}

const st = StyleSheet.create({
  timer: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 8 },
  chat: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  pressed: { opacity: 0.6 },
  text: { flex: 1, minWidth: 0 },
  name: { fontSize: 16, fontWeight: '600' },
  preview: { fontSize: 14, marginTop: 2 },
  empty: { width: 72, height: 72, borderRadius: 24, alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
});

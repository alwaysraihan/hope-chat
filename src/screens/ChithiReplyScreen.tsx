/**
 * Write a reply to a Chithi you received. Plain paper. You choose whether they see your name; the screen
 * says plainly what each choice means. It never shows who the original sender is (that is not known to
 * the recipient of an anonymous Chithi, and the reply goes by note id only).
 * Server: POST /api/v1/chirkut/:id/reply. "Reply sent" is shown only after the server says it was sent.
 */
import React, { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StatusBar, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check } from 'lucide-react-native';
import { NavHeader } from '../ui';
import { Toast } from '../components/Toast';
import { useAppTheme } from '../context/ThemeContext';
import { useAppSelector } from '../hooks/redux';
import { useKeyboardUp } from '../hooks/useKeyboardUp';
import { useChithiLang } from '../services/chithiLang';
import { replyToChirkut, type ChirkutReplyFailure } from '../services/chirkutService';

const PINK = '#FF4E8C';
/** Same limit as a Chithi written in Hopenity. */
export const REPLY_MAX = 1000;

const failureCopy = (reason: ChirkutReplyFailure, message: string, L: (en: string, bn: string) => string) => {
  switch (reason) {
    case 'unavailable':
      return L("Replies aren't available yet. Update coming soon.", 'উত্তর দেওয়া এখনো চালু হয়নি। শিগগিরই আপডেট আসছে।');
    case 'limit':
      return L('You have sent a lot of replies. Please try again later.', 'অনেকগুলো উত্তর পাঠিয়েছ। একটু পরে আবার চেষ্টা করো।');
    case 'no_reply':
      return L("This Chithi can't be replied to.", 'এই চিঠির উত্তর দেওয়া যাবে না।');
    case 'words':
      return L('Please change some words and try again.', 'কিছু শব্দ বদলে আবার চেষ্টা করো।');
    default:
      return message || L('Could not send the reply. Please try again.', 'উত্তর পাঠানো যায়নি, আবার চেষ্টা করো।');
  }
};

const ChithiReplyScreen: React.FC<{ navigation: any; route: any }> = ({ navigation, route }) => {
  const insets = useSafeAreaInsets();
  const { isDark } = useAppTheme();
  const { lang } = useChithiLang();
  const L = (en: string, bn: string) => (lang === 'en' ? en : bn);
  const token = useAppSelector((s: any) => s.auth.token) as string | null;
  const id = Number(route?.params?.id);

  const kbUp = useKeyboardUp();
  // Starts like the Chithi it answers: anonymous for an anonymous one, with your name for a named one.
  const [text, setText] = useState('');
  const [anonymous, setAnonymous] = useState(route?.params?.anonymous !== false);
  const [busy, setBusy] = useState(false);

  const bg = isDark ? '#16130F' : '#FBF7F2';
  const ink = isDark ? '#F5F0E8' : '#1F2937';
  const sub = isDark ? '#A8A29E' : '#6B7280';
  const card = isDark ? '#1F1B17' : '#FFFFFF';
  const line = isDark ? '#3A332C' : '#E7DCCF';
  const canSend = !!token && Number.isFinite(id) && text.trim().length > 0 && !busy;

  const send = async () => {
    if (!canSend || !token) return;
    setBusy(true);
    const r = await replyToChirkut(token, id, { body: text.trim(), anonymous });
    setBusy(false);
    if (r.ok) {
      Toast.success(L('Reply sent', 'উত্তর পাঠানো হয়েছে'));
      navigation.goBack();
    } else {
      Toast.error(failureCopy(r.reason, r.message, L));
    }
  };

  const Option = ({ on, title, note, onPress, testID }: { on: boolean; title: string; note: string; onPress: () => void; testID: string }) => (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: on }}
      accessibilityLabel={`${title}. ${note}`}
      testID={testID}
      style={[s.option, { backgroundColor: card, borderColor: on ? PINK : line }]}
    >
      <View style={[s.radio, { borderColor: on ? PINK : line, backgroundColor: on ? PINK : 'transparent' }]}>{on ? <Check size={14} color="#FFFFFF" /> : null}</View>
      <View style={{ flex: 1 }}>
        <Text style={[s.optTitle, { color: ink }]}>{title}</Text>
        <Text style={[s.optNote, { color: sub }]}>{note}</Text>
      </View>
    </Pressable>
  );

  return (
    <View style={[s.root, { backgroundColor: bg }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      <NavHeader title={L('Reply', 'উত্তর')} onBack={() => navigation.goBack()} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingBottom: 24 }}>
          <TextInput
            value={text}
            onChangeText={setText}
            multiline
            maxLength={REPLY_MAX}
            autoFocus
            placeholder={L('Write your reply…', 'তোমার উত্তর লেখো…')}
            placeholderTextColor={sub}
            accessibilityLabel={L('Your reply', 'তোমার উত্তর')}
            style={[s.input, { backgroundColor: isDark ? '#2A241D' : '#FFF9EC', color: isDark ? '#F5F0E8' : '#2B2118', borderColor: line }]}
            testID="chithi-reply-input"
          />
          <Text style={[s.count, { color: sub }]}>{`${text.length}/${REPLY_MAX}`}</Text>

          <View accessibilityRole="radiogroup" style={{ gap: 10, marginTop: 8 }}>
            <Option
              on={anonymous}
              onPress={() => setAnonymous(true)}
              title={L('Send anonymously', 'নাম গোপন রেখে পাঠাও')}
              note={L("They won't see your name or profile.", 'তারা তোমার নাম বা প্রোফাইল দেখবে না।')}
              testID="chithi-reply-anon"
            />
            <Option
              on={!anonymous}
              onPress={() => setAnonymous(false)}
              title={L('Send with my name', 'আমার নামসহ পাঠাও')}
              note={L('They will see your name.', 'তারা তোমার নাম দেখতে পাবে।')}
              testID="chithi-reply-named"
            />
          </View>
        </ScrollView>
        <View style={[s.bar, { paddingBottom: kbUp ? 10 : insets.bottom + 10, backgroundColor: bg, borderTopColor: isDark ? '#2B2622' : '#EFE7DC' }]}>
          <Pressable
            onPress={() => void send()}
            disabled={!canSend}
            accessibilityRole="button"
            accessibilityState={{ disabled: !canSend, busy }}
            style={[s.send, { opacity: canSend ? 1 : 0.45 }]}
            testID="chithi-reply-send"
          >
            {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={s.sendText}>{L('Send reply', 'উত্তর পাঠাও')}</Text>}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
};

export default ChithiReplyScreen;

const s = StyleSheet.create({
  root: { flex: 1 },
  input: { minHeight: 130, borderRadius: 14, borderWidth: 1, padding: 14, fontSize: 17, lineHeight: 24, textAlignVertical: 'top' },
  count: { alignSelf: 'flex-end', fontSize: 12, marginTop: 6 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 14, borderWidth: 1.5, padding: 14 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  optTitle: { fontSize: 15.5, fontWeight: '700' },
  optNote: { fontSize: 13, marginTop: 2 },
  bar: { paddingHorizontal: 16, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth },
  send: { height: 50, borderRadius: 25, backgroundColor: PINK, alignItems: 'center', justifyContent: 'center' },
  sendText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
});

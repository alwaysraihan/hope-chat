/**
 * Hope AI chat. Hope is not live yet, so every question gets an honest answer: what it will do and
 * that it is coming soon. It never pretends to act. Messages live only in this screen's state.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, StatusBar, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowUp, ChevronLeft } from 'lucide-react-native';
import { useColors } from '../context/ThemeContext';
import { useChithiLang } from '../services/chithiLang';
import HopeCharacter from '../components/hope/HopeCharacter';

type Msg = { id: string; from: 'me' | 'hope'; text: string };

const CHIPS: { key: string; en: string; bn: string }[] = [
  { key: 'comment', en: 'Auto-reply to comments', bn: 'কমেন্টের অটো-রিপ্লাই' },
  { key: 'message', en: 'Auto-reply to messages', bn: 'মেসেজের অটো-রিপ্লাই' },
  { key: 'order', en: 'Order something for me', bn: 'আমার জন্য অর্ডার করো' },
  { key: 'image', en: 'Generate an image', bn: 'একটি ছবি বানাও' },
  { key: 'caption', en: 'Write a caption', bn: 'ক্যাপশন লেখো' },
  { key: 'summary', en: 'Summarise my chats', bn: 'আমার চ্যাটের সারাংশ' },
];

const kindOf = (t: string): string => {
  const s = t.toLowerCase();
  if (/(image|photo|picture|draw|ছবি|ইমেজ)/.test(s)) return 'image';
  if (/(comment|কমেন্ট)/.test(s)) return 'comment';
  if (/(message|reply|dm|মেসেজ|রিপ্লাই)/.test(s)) return 'message';
  if (/(order|buy|food|অর্ডার|কিন)/.test(s)) return 'order';
  if (/(caption|ক্যাপশন)/.test(s)) return 'caption';
  if (/(summar|catch up|সারাংশ)/.test(s)) return 'summary';
  return 'general';
};

const HEAD: Record<string, [string, string]> = {
  image: ['Image generation is coming soon.', 'ছবি বানানো শিগগিরই আসছে।'],
  comment: ['Auto-replying to comments is coming soon.', 'কমেন্টের অটো-রিপ্লাই শিগগিরই আসছে।'],
  message: ['Auto-replying to messages is coming soon.', 'মেসেজের অটো-রিপ্লাই শিগগিরই আসছে।'],
  order: ['Ordering for you is coming soon.', 'তোমার হয়ে অর্ডার করা শিগগিরই আসছে।'],
  caption: ['Writing captions is coming soon.', 'ক্যাপশন লেখা শিগগিরই আসছে।'],
  summary: ['Summarising your chats is coming soon.', 'চ্যাটের সারাংশ শিগগিরই আসছে।'],
  general: ["I'm not live yet, but I will be available soon.", 'আমি এখনো চালু হইনি, তবে শিগগিরই পাবে।'],
};
const TAIL: [string, string] = [
  "I haven't done anything with your request. Once I'm live I'll be able to automate comment and message replies, order directly, generate images, write captions and summarise your chats.",
  'তোমার অনুরোধে আমি এখনো কিছু করিনি। চালু হলে আমি কমেন্ট ও মেসেজের রিপ্লাই অটোমেট, সরাসরি অর্ডার, ছবি বানানো, ক্যাপশন লেখা আর চ্যাটের সারাংশ করতে পারব।',
];

export default function HopeAIScreen({ navigation }: { navigation: { goBack: () => void } }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { lang } = useChithiLang();
  const bn = lang === 'bn';
  const L = (en: string, b: string) => (bn ? b : en);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState('');
  const [typing, setTyping] = useState(false);
  const list = useRef<FlatList<Msg>>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seq = useRef(0);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const send = useCallback((raw: string) => {
    const t = raw.trim();
    if (!t || typing) return;
    const k = kindOf(t);
    const i = bn ? 1 : 0;
    setMsgs(m => [...m, { id: `u${seq.current++}`, from: 'me', text: t }]);
    setText('');
    setTyping(true);
    timer.current = setTimeout(() => {
      setMsgs(m => [...m, { id: `h${seq.current++}`, from: 'hope', text: `${HEAD[k][i]}\n\n${TAIL[i]}` }]);
      setTyping(false);
    }, 1100);
  }, [bn, typing]);

  const canSend = text.trim().length > 0 && !typing;
  const empty = msgs.length === 0 && !typing;

  const hero = (
    <View style={{ alignItems: 'center', paddingHorizontal: 24, paddingTop: 36 }}>
      <HopeCharacter size={88} />
      <Text accessibilityRole="header" style={{ marginTop: 20, fontSize: 24, fontWeight: '800', letterSpacing: -0.6, color: c.textPrimary, textAlign: 'center' }}>
        {L('Ask Hope AI anything', 'হোপ এআই-কে যা খুশি জিজ্ঞেস করো')}
      </Text>
      <Text style={{ marginTop: 6, fontSize: 14, color: c.textSecondary, textAlign: 'center' }}>
        {L('Hope AI is coming soon. Try a question to see what it will do.', 'হোপ এআই শিগগিরই আসছে। কী কী করবে দেখতে একটি প্রশ্ন করো।')}
      </Text>
      <View style={{ marginTop: 24, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 }}>
        {CHIPS.map(ch => (
          <Pressable
            key={ch.key}
            onPress={() => send(bn ? ch.bn : ch.en)}
            accessibilityRole="button"
            accessibilityLabel={bn ? ch.bn : ch.en}
            style={({ pressed }) => ({ minHeight: 44, paddingHorizontal: 16, justifyContent: 'center', borderRadius: 22, borderWidth: 1, borderColor: c.hairline, backgroundColor: pressed ? c.primaryTint : c.surface })}
          >
            <Text style={{ fontSize: 14, fontWeight: '600', color: c.textPrimary }}>{bn ? ch.bn : ch.en}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.background, paddingTop: insets.top }}>
      <StatusBar barStyle={c.background === '#FFFFFF' ? 'dark-content' : 'light-content'} />
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 4, minHeight: 56, borderBottomWidth: 1, borderBottomColor: c.hairline }}>
        <Pressable onPress={navigation.goBack} accessibilityRole="button" accessibilityLabel={L('Back', 'পেছনে')} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <ChevronLeft size={26} color={c.textPrimary} />
        </Pressable>
        <HopeCharacter size={30} tiny still />
        <View style={{ marginLeft: 10, flex: 1 }}>
          <Text accessibilityRole="header" style={{ fontSize: 17, fontWeight: '700', color: c.textPrimary }}>Hope AI</Text>
          <Text style={{ fontSize: 12, color: c.textSecondary }}>{L('Coming soon', 'শিগগিরই আসছে')}</Text>
        </View>
      </View>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <FlatList
          ref={list}
          data={msgs}
          keyExtractor={m => m.id}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={empty ? hero : undefined}
          contentContainerStyle={{ padding: 16, gap: 10, flexGrow: 1 }}
          onContentSizeChange={() => list.current?.scrollToEnd({ animated: true })}
          renderItem={({ item }) => (
            <View style={{ alignSelf: item.from === 'me' ? 'flex-end' : 'flex-start', maxWidth: '84%' }}>
              <View style={{ paddingHorizontal: 14, paddingVertical: 10, borderRadius: 18, backgroundColor: item.from === 'me' ? c.primary : c.surface }}>
                <Text accessibilityLabel={`${item.from === 'me' ? L('You', 'তুমি') : 'Hope AI'}: ${item.text}`} style={{ fontSize: 15, lineHeight: 21, color: item.from === 'me' ? '#FFFFFF' : c.textPrimary }}>{item.text}</Text>
              </View>
            </View>
          )}
          ListFooterComponent={typing ? (
            <View accessibilityLabel={L('Hope AI is typing', 'হোপ এআই লিখছে')} style={{ alignSelf: 'flex-start', flexDirection: 'row', gap: 5, paddingHorizontal: 16, paddingVertical: 14, borderRadius: 18, backgroundColor: c.surface }}>
              {[0.4, 0.7, 1].map((o, i) => <View key={i} style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: c.primary, opacity: o }} />)}
            </View>
          ) : undefined}
        />
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: 12, paddingTop: 8, paddingBottom: insets.bottom + 8, borderTopWidth: 1, borderTopColor: c.hairline }}>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder={L('Ask Hope AI', 'হোপ এআই-কে জিজ্ঞেস করো')}
            placeholderTextColor={c.textSecondary}
            accessibilityLabel={L('Message Hope AI', 'হোপ এআই-কে মেসেজ')}
            multiline
            maxLength={1000}
            style={{ flex: 1, minHeight: 44, maxHeight: 120, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12, borderRadius: 22, backgroundColor: c.surface, color: c.textPrimary, fontSize: 15 }}
          />
          <Pressable
            onPress={() => send(text)}
            disabled={!canSend}
            accessibilityRole="button"
            accessibilityLabel={L('Send', 'পাঠাও')}
            accessibilityState={{ disabled: !canSend }}
            style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: canSend ? c.primary : c.surface }}
          >
            <ArrowUp size={22} color={canSend ? '#FFFFFF' : c.textSecondary} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

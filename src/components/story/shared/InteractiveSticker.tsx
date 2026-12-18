import FastImage from '@d11/react-native-fast-image';
import React, { useEffect, useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import LinearGradient from 'react-native-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import {
  fetchStoryResponses,
  sendStoryResponse,
  type StoryInteractive,
  type StoryResponseSummary,
} from '../../../services/story/storyHopenityApi';
import { StoryIcon } from './StoryIcon';

/**
 * Ported from Hopenity CreateStory/overlay/InteractiveSticker: the poll / question / Chithi card. The composer edits
 * it (EditableInteractive); the viewer shows it and sends votes and answers (ViewerInteractive).
 */

const PINK = ['#FF4E8C', '#FF7A59'];
const ASK = ['#7C5CFF', '#FF4E8C'];
const MIN_Y = 0.12;
const MAX_Y = 0.8;

export const newInteractive = (type: StoryInteractive['type']): StoryInteractive =>
  type === 'POLL'
    ? { type, question: '', options: ['Yes', 'No'], y: 0.4 }
    : type === 'QUESTION'
      ? { type, question: 'Ask me anything', y: 0.4 }
      : { type, y: 0.4 };

/** Null while the poll or question is still missing words: an unfinished sticker is not posted. */
export const finishedInteractive = (value: StoryInteractive | null): StoryInteractive | null => {
  if (!value || value.type === 'CHITHI') return value;
  if (!value.question.trim()) return null;
  return value.type === 'POLL' && !value.options.every((o) => o.trim()) ? null : value;
};

const ChithiCard = ({ onPress }: { onPress?: () => void }) => (
  <Pressable onPress={onPress} disabled={!onPress} accessibilityRole="button" accessibilityLabel="Send a Chithi">
    <LinearGradient colors={PINK} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.chithi}>
      <StoryIcon name="mail" size={26} color="#FFFFFF" />
      <View>
        <Text style={styles.chithiTitle}>আমাকে চিঠি পাঠান</Text>
        <Text style={styles.chithiSub}>Send me a Chithi</Text>
      </View>
    </LinearGradient>
  </Pressable>
);

// ─── Editor ──────────────────────────────────────────────────────────────────

/** The card while making the story: type into it, drag it up or down, or remove it. */
export const EditableInteractive = ({
  value,
  height,
  onChange,
  onRemove,
}: {
  value: StoryInteractive;
  /** Height of the story canvas the card moves in. */
  height: number;
  onChange: (next: StoryInteractive) => void;
  onRemove: () => void;
}) => {
  const top = useSharedValue(value.y * height);
  const start = useSharedValue(0);
  useEffect(() => {
    top.value = value.y * height;
  }, [value.y, height, top]);

  const drag = useMemo(() => {
    const keep = (y: number) => onChange({ ...value, y });
    return Gesture.Pan()
      .activeOffsetY([-6, 6])
      .onStart(() => {
        start.value = top.value;
      })
      .onUpdate((e) => {
        top.value = Math.min(MAX_Y * height, Math.max(MIN_Y * height, start.value + e.translationY));
      })
      .onEnd(() => {
        runOnJS(keep)(height ? top.value / height : value.y);
      });
  }, [value, height, onChange, top, start]);
  const style = useAnimatedStyle(() => ({ top: top.value }));

  return (
    <GestureDetector gesture={drag}>
      <Animated.View style={[styles.slot, style]}>
        {value.type === 'CHITHI' ? (
          <ChithiCard />
        ) : value.type === 'POLL' ? (
          <View style={styles.card}>
            <TextInput
              value={value.question}
              onChangeText={(question) => onChange({ ...value, question })}
              placeholder="Ask a question…"
              placeholderTextColor="#9A9EAB"
              maxLength={80}
              multiline
              autoFocus
              style={styles.question}
            />
            {value.options.map((option, i) => (
              <View key={i} style={styles.option}>
                <TextInput
                  value={option}
                  onChangeText={(text) => {
                    const options: [string, string] = [...value.options];
                    options[i] = text;
                    onChange({ ...value, options });
                  }}
                  placeholder={`Option ${i + 1}`}
                  placeholderTextColor="#9A9EAB"
                  maxLength={30}
                  style={styles.optionInput}
                />
              </View>
            ))}
          </View>
        ) : (
          <View style={styles.askCard}>
            <LinearGradient colors={ASK} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.askHead}>
              <TextInput
                value={value.question}
                onChangeText={(question) => onChange({ ...value, question })}
                maxLength={80}
                multiline
                style={styles.askTitle}
              />
            </LinearGradient>
            <Text style={styles.askPlaceholder}>Type something…</Text>
          </View>
        )}
        <Pressable onPress={onRemove} accessibilityRole="button" accessibilityLabel="Remove sticker" style={styles.remove} hitSlop={8}>
          <StoryIcon name="close" size={15} color="#FFFFFF" />
        </Pressable>
      </Animated.View>
    </GestureDetector>
  );
};

// ─── Viewer ──────────────────────────────────────────────────────────────────

/** The card on a story being watched. Mount it with the story's id as key. */
export const ViewerInteractive = ({
  storyId,
  value,
  height,
  isAuthor,
  token,
  onBusy,
  onChithi,
}: {
  storyId: number | string;
  value: StoryInteractive;
  height: number;
  isAuthor: boolean;
  token?: string | null;
  /** True while typing or reading answers, so the story waits. */
  onBusy: (busy: boolean) => void;
  onChithi: () => void;
}) => {
  const insets = useSafeAreaInsets();
  const [summary, setSummary] = useState<StoryResponseSummary | null>(null);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [voted, setVoted] = useState<number | null>(null);
  const [typing, setTyping] = useState(false);

  useEffect(() => {
    if (value.type === 'CHITHI' || !token) return;
    let alive = true;
    fetchStoryResponses(storyId, token)
      .then((next) => {
        if (alive && next) setSummary(next);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [storyId, token, value.type]);

  const send = async (body: { option?: number; text?: string }) => {
    if (!token || sending) return false;
    setSending(true);
    const next = await sendStoryResponse(storyId, body, token).catch(() => null);
    setSending(false);
    if (next) setSummary(next);
    return !!next;
  };

  const mine = voted ?? summary?.mine?.option ?? null;
  const showCounts = value.type === 'POLL' && !!summary && (isAuthor || mine != null);
  const votes = summary?.counts.reduce((a, b) => a + b, 0) ?? 0;
  const answered = !!summary?.mine?.text;

  const openList = (open: boolean) => {
    setListOpen(open);
    onBusy(open);
  };

  return (
    // While typing the card moves up, clear of the keyboard.
    <View style={[styles.slot, { top: (typing ? Math.min(value.y, 0.22) : value.y) * height }]} pointerEvents="box-none">
      {value.type === 'CHITHI' ? (
        <ChithiCard onPress={isAuthor ? undefined : onChithi} />
      ) : value.type === 'POLL' ? (
        <View style={styles.card}>
          <Text style={styles.question}>{value.question}</Text>
          {value.options.map((option, i) => {
            const percent = votes ? Math.round(((summary?.counts[i] ?? 0) / votes) * 100) : 0;
            const on = mine === i;
            return (
              <Pressable
                key={i}
                disabled={isAuthor || sending}
                onPress={() => {
                  const before = mine;
                  setVoted(i);
                  void send({ option: i }).then((ok) => {
                    if (!ok) setVoted(before);
                  });
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                style={styles.option}
              >
                {showCounts ? (
                  <LinearGradient
                    colors={on ? PINK : ['#E3E3EA', '#E3E3EA']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={[styles.fillBar, { width: `${percent}%` }]}
                  />
                ) : null}
                <Text style={[styles.optionText, !showCounts && styles.optionCentre]} numberOfLines={1}>
                  {option}
                </Text>
                {showCounts ? <Text style={styles.optionText}>{percent}%</Text> : null}
              </Pressable>
            );
          })}
          {showCounts ? <Text style={styles.votes}>{`${votes.toLocaleString('en-US')} ${votes === 1 ? 'vote' : 'votes'}`}</Text> : null}
        </View>
      ) : (
        <View style={styles.askCard}>
          <LinearGradient colors={ASK} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.askHead}>
            <Text style={styles.askTitle}>{value.question}</Text>
          </LinearGradient>
          {isAuthor ? (
            <Pressable onPress={() => openList(true)} accessibilityRole="button" disabled={!summary?.answers.length}>
              <Text style={styles.askPlaceholder}>
                {summary?.total ? `${summary.total} ${summary.total === 1 ? 'answer' : 'answers'} · View` : 'No answers yet'}
              </Text>
            </Pressable>
          ) : answered ? (
            <Text style={styles.askPlaceholder}>Sent ✓</Text>
          ) : (
            <View style={styles.askRow}>
              <TextInput
                value={text}
                onChangeText={setText}
                onFocus={() => {
                  setTyping(true);
                  onBusy(true);
                }}
                onBlur={() => {
                  setTyping(false);
                  onBusy(false);
                }}
                placeholder="Type something…"
                placeholderTextColor="#9A9EAB"
                maxLength={200}
                editable={!!token}
                style={styles.askInput}
                returnKeyType="send"
                onSubmitEditing={() => {
                  if (text.trim()) void send({ text: text.trim() });
                }}
              />
              {text.trim() ? (
                <Pressable onPress={() => void send({ text: text.trim() })} accessibilityRole="button" accessibilityLabel="Send answer" disabled={sending} hitSlop={8}>
                  <StoryIcon name="send" size={18} color="#FF4E8C" />
                </Pressable>
              ) : null}
            </View>
          )}
        </View>
      )}

      <Modal visible={listOpen} transparent animationType="slide" onRequestClose={() => openList(false)} statusBarTranslucent navigationBarTranslucent>
        <Pressable style={styles.backdrop} onPress={() => openList(false)} accessibilityLabel="Close answers" />
        <View style={[styles.list, { paddingBottom: 24 + insets.bottom }]}>
          <Text style={styles.listTitle}>Answers</Text>
          <FlatList
            data={summary?.answers ?? []}
            keyExtractor={(item) => String(item.id)}
            renderItem={({ item }) => (
              <View style={styles.answer}>
                <FastImage source={item.user.image ? { uri: item.user.image } : undefined} style={styles.avatar} />
                <View style={styles.answerBody}>
                  <Text style={styles.answerName}>{item.user.name}</Text>
                  <Text style={styles.answerText}>{item.text}</Text>
                </View>
              </View>
            )}
          />
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  slot: { position: 'absolute', left: 44, right: 44 },
  card: {
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    padding: 14,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 10,
  },
  question: { fontSize: 19, fontWeight: '800', textAlign: 'center', color: '#0E0F14', padding: 0 },
  option: {
    height: 46,
    borderRadius: 14,
    backgroundColor: '#F3F3F6',
    marginTop: 10,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    gap: 8,
  },
  fillBar: { position: 'absolute', left: 0, top: 0, bottom: 0 },
  optionText: { color: '#0E0F14', fontWeight: '700', fontSize: 15, flexShrink: 1 },
  optionCentre: { flex: 1, textAlign: 'center' },
  optionInput: { flex: 1, textAlign: 'center', color: '#0E0F14', fontWeight: '700', fontSize: 15, padding: 0 },
  votes: { textAlign: 'center', fontSize: 12.5, color: '#5D6170', marginTop: 8 },
  askCard: { borderRadius: 20, overflow: 'hidden', backgroundColor: '#FFFFFF', elevation: 10 },
  askHead: { padding: 12 },
  askTitle: { color: '#FFFFFF', fontWeight: '700', fontSize: 16, textAlign: 'center', padding: 0 },
  askPlaceholder: { color: '#9A9EAB', textAlign: 'center', padding: 14, fontSize: 14 },
  askRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, height: 48, gap: 8 },
  askInput: { flex: 1, textAlign: 'center', color: '#0E0F14', fontSize: 14, padding: 0 },
  chithi: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingVertical: 14, borderRadius: 20 },
  chithiTitle: { color: '#FFFFFF', fontSize: 17, fontWeight: '800' },
  chithiSub: { color: 'rgba(255,255,255,0.85)', fontSize: 12.5 },
  remove: { position: 'absolute', top: -10, right: -10, width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(0,0,0,0.7)', alignItems: 'center', justifyContent: 'center' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  list: { maxHeight: '60%', minHeight: 240, backgroundColor: '#FFFFFF', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 16, paddingBottom: 24 },
  listTitle: { fontSize: 17, fontWeight: '700', color: '#0E0F14', paddingHorizontal: 16, paddingBottom: 8 },
  answer: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingVertical: 8 },
  avatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#E5E7EB' },
  answerBody: { flex: 1 },
  answerName: { fontSize: 13.5, fontWeight: '700', color: '#0E0F14' },
  answerText: { fontSize: 15, color: '#0E0F14' },
});

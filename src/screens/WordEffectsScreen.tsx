import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Keyboard, Modal, Pressable, Switch, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { Trash2 } from 'lucide-react-native';
import { NavHeader, Group, Row, SectionLabel, Button } from '../ui';
import { useColors } from '../hooks/useColors';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackNavigatorParamList } from '../types/navigators';
import { addWordEffect, getWordEffects, removeWordEffect, type WordEffect } from '../services/chatPrefs';
import { WORD_PRESETS, getExpressionPrefs, setExpressionPrefs, syncExpressionPrefs, type WordPreset } from '../services/v2/expression';
import { EmojiRainPreview, WordEffectPreview } from '../components/expression/WordEffectParts';
import EmojiPanel from '../components/expression/EmojiPanel';
import { Dialog } from '../components/AppDialog';

type Props = NativeStackScreenProps<RootStackNavigatorParamList, 'WordEffects'>;

const QUICK = ['🎂', '🎈', '❤️', '🔥', '🌸'];

const WordEffectsScreen: React.FC<Props> = ({ navigation }) => {
  const c = useColors();
  const [effects, setEffects] = useState<WordEffect[]>(() => getWordEffects());
  const [prefs, setPrefs] = useState(() => getExpressionPrefs());
  useEffect(() => {
    let live = true;
    syncExpressionPrefs().then(ok => { if (live && ok) setPrefs(getExpressionPrefs()); });
    return () => { live = false; };
  }, []);
  const [wordInput, setWordInput] = useState('');
  const [selectedEmoji, setSelectedEmoji] = useState('🎉');
  const [showPicker, setShowPicker] = useState(false);
  const [replay, setReplay] = useState(0);
  const [playing, setPlaying] = useState<WordPreset | null>(null);
  const wordRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const patch = (p: Partial<typeof prefs>) => setPrefs(setExpressionPrefs(p));
  const togglePreset = (id: string, on: boolean) => patch({ wordEffectsOff: on ? prefs.wordEffectsOff.filter(x => x !== id) : [...prefs.wordEffectsOff, id] });

  const handleAdd = useCallback(() => {
    const word = wordInput.trim();
    if (!word) { Dialog.alert('Enter a word', 'Type a word or phrase to pair with the emoji.'); return; }
    if (effects.some(e => e.word.toLowerCase() === word.toLowerCase())) {
      Dialog.alert('Already exists', `"${word}" already has an effect. Delete it first to change the emoji.`);
      return;
    }
    addWordEffect({ word, emoji: selectedEmoji });
    setEffects(getWordEffects());
    setWordInput('');
    Keyboard.dismiss();
  }, [wordInput, selectedEmoji, effects]);

  const confirmDelete = useCallback((word: string) => { removeWordEffect(word); setEffects(getWordEffects()); }, []);
  const pickEmoji = (e: string) => { setSelectedEmoji(e); setReplay(r => r + 1); };
  const quick = QUICK.includes(selectedEmoji) ? QUICK : [selectedEmoji, ...QUICK.slice(0, 4)];
  const chip = useMemo(() => ({ width: 52, height: 52, borderRadius: 16, backgroundColor: c.cardBg, alignItems: 'center' as const, justifyContent: 'center' as const, borderWidth: 2.5 }), [c]);

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <NavHeader title="Word effects" onBack={() => navigation.goBack()} />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <FlatList
          data={effects}
          keyExtractor={item => item.word}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={
            <>
              <Group style={{ marginTop: 6 }}>
                <Row first title="Play word effects" subtitle="Applies to all your chats. New messages only. Plays once, never repeats." toggle={{ value: prefs.wordEffectsEnabled, onChange: v => patch({ wordEffectsEnabled: v }) }} />
              </Group>
              <SectionLabel>Words</SectionLabel>
              <Group>
                {WORD_PRESETS.map((p, i) => {
                  const on = !prefs.wordEffectsOff.includes(p.id);
                  return (
                    <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 64, paddingLeft: 14, borderTopWidth: i ? 0.5 : 0, borderTopColor: c.hairline, opacity: prefs.wordEffectsEnabled ? 1 : 0.5 }}>
                      <Pressable onPress={() => setPlaying(p)} accessibilityRole="button" accessibilityLabel={`Preview ${p.title}. ${p.blurb}`} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingVertical: 10 }}>
                        <Text style={{ fontSize: 26, width: 36, textAlign: 'center' }}>{p.emoji}</Text>
                        <View style={{ flex: 1 }}>
                          <Text style={{ color: c.textPrimary, fontSize: 15.5, fontWeight: '500' }}>{p.title}</Text>
                          <Text style={{ color: c.textSecondary, fontSize: 13 }}>{p.blurb}</Text>
                        </View>
                      </Pressable>
                      <View style={{ paddingHorizontal: 14 }}>
                        <Switch value={on} onValueChange={v => togglePreset(p.id, v)} disabled={!prefs.wordEffectsEnabled} accessibilityLabel={p.title} trackColor={{ true: c.success, false: c.switchOff }} />
                      </View>
                    </View>
                  );
                })}
              </Group>
              <Text style={{ color: c.textSecondary, fontSize: 13, lineHeight: 18, paddingHorizontal: 20, paddingTop: 10 }}>
                <Text style={{ fontWeight: '700' }}>Reduce Motion:</Text>{' if your phone has it on, every effect here becomes a still frame with a soft glow instead. Nothing moves, and you still see which effect was sent.'}
              </Text>
              <SectionLabel>Add your own word</SectionLabel>
              <EmojiRainPreview emoji={selectedEmoji} word={wordInput.trim()} replay={replay} />
              <Text style={{ color: c.textSecondary, fontSize: 13, lineHeight: 19, marginHorizontal: 24, marginTop: 10 }}>
                Pick a word and an emoji. When either of you sends that word, the emoji rains down once.
              </Text>
              <View style={{ marginHorizontal: 14, marginTop: 8, backgroundColor: c.cardBg, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10 }}>
                <Text style={{ fontSize: 12, color: c.textSecondary, fontWeight: '600' }}>Word or phrase</Text>
                <TextInput ref={wordRef} style={{ fontSize: 17, color: c.textPrimary, paddingVertical: 4, minHeight: 44 }} placeholder="birthday" placeholderTextColor={c.placeholder} value={wordInput} onChangeText={setWordInput} returnKeyType="done" onSubmitEditing={handleAdd} maxLength={40} accessibilityLabel="Word or phrase" />
              </View>
              <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 20, marginTop: 12 }}>
                {quick.map(e => (
                  <Pressable key={e} onPress={() => pickEmoji(e)} accessibilityRole="button" accessibilityLabel={`Use ${e}${e === selectedEmoji ? ', selected' : ''}`} accessibilityState={{ selected: e === selectedEmoji }} style={[chip, { borderColor: e === selectedEmoji ? c.primaryStrong : 'transparent' }]}>
                    <Text style={{ fontSize: 26 }}>{e}</Text>
                  </Pressable>
                ))}
                <Pressable onPress={() => { Keyboard.dismiss(); setShowPicker(true); }} accessibilityRole="button" accessibilityLabel="More emojis" style={[chip, { borderColor: 'transparent' }]}>
                  <Text style={{ fontSize: 22, color: c.textSecondary }}>+</Text>
                </Pressable>
              </View>
              <Button title="Add effect" onPress={handleAdd} style={{ marginHorizontal: 14, marginTop: 16 }} />
              <SectionLabel>Your effects</SectionLabel>
              {effects.length === 0 ? <Text style={{ color: c.textSecondary, fontSize: 13, textAlign: 'center', marginHorizontal: 24 }}>No word effects yet.</Text> : null}
            </>
          }
          renderItem={({ item, index }) => (
            <Group style={{ borderRadius: 0, overflow: 'hidden' }}>
              <Row first={index === 0} title={item.word} subtitle={item.emoji} right={
                <TouchableOpacity style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }} onPress={() => confirmDelete(item.word)} accessibilityRole="button" accessibilityLabel={`Delete ${item.word}`}>
                  <Trash2 size={18} color={c.error} />
                </TouchableOpacity>
              } />
            </Group>
          )}
          contentContainerStyle={{ paddingBottom: 40 }}
        />
      </KeyboardAvoidingView>

      <Modal visible={showPicker} transparent animationType="slide" onRequestClose={() => setShowPicker(false)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' }} onPress={() => setShowPicker(false)} accessible={false}>
          <Pressable onAccessibilityEscape={() => setShowPicker(false)} onPress={e => e.stopPropagation?.()} accessible={false} style={{ backgroundColor: c.cardBg, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 14, paddingBottom: 24 }}>
            <Text style={{ fontSize: 17, fontWeight: '700', color: c.textPrimary, textAlign: 'center', marginBottom: 10 }} accessibilityRole="header">Pick an emoji</Text>
            <EmojiPanel hideTone height={380} onPick={e => { pickEmoji(e); setShowPicker(false); setTimeout(() => wordRef.current?.focus(), 150); }} />
          </Pressable>
        </Pressable>
      </Modal>
      <WordEffectPreview preset={playing} visible={!!playing} onClose={() => setPlaying(null)} onTurnOff={id => togglePreset(id, false)} />
    </View>
  );
};

export default WordEffectsScreen;

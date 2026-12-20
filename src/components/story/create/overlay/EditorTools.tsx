/** Ported from Hopenity CreateStory/overlay/EditorTools: the text editor and the draw tool bar. */
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StoryIcon } from '../../shared/StoryIcon';
import type { OverlayContent } from './useStoryOverlays';

export const EDITOR_COLORS = ['#FFFFFF', '#0E0F14', '#FF4E8C', '#FF3B4E', '#FF9F0A', '#FFD60A', '#1FB37A', '#0A84FF', '#7C5CFF'];

export const ColorRow = ({ value, onChange }: { value: string; onChange: (color: string) => void }) => (
  <View style={styles.colors}>
    {EDITOR_COLORS.map((c) => (
      <Pressable
        key={c}
        onPress={() => onChange(c)}
        accessibilityRole="button"
        accessibilityLabel={`Colour ${c}`}
        accessibilityState={{ selected: c === value }}
        hitSlop={4}
        style={[styles.dot, { backgroundColor: c }, c === value && styles.dotOn]}
      />
    ))}
  </View>
);

/** Typing a line of text onto the story: colour, filled or plain, then Done. */
export const TextEditor = ({
  initial,
  onDone,
}: {
  initial?: { text: string; color: string; boxed: boolean };
  /** null = nothing was written (an edited line is then removed). */
  onDone: (content: OverlayContent | null) => void;
}) => {
  const insets = useSafeAreaInsets();
  const [text, setText] = useState(initial?.text ?? '');
  const [color, setColor] = useState(initial?.color ?? '#FFFFFF');
  const [boxed, setBoxed] = useState(initial?.boxed ?? false);
  const done = () => onDone(text.trim() ? { kind: 'text', text: text.trim(), color, boxed } : null);
  const onBox = color === '#FFFFFF' ? '#0E0F14' : '#FFFFFF';

  return (
    <View style={styles.scrim}>
      <KeyboardAvoidingView behavior="padding" style={styles.fill}>
        <View style={[styles.top, { paddingTop: insets.top + 8 }]}>
          <Pressable
            onPress={() => setBoxed((b) => !b)}
            accessibilityRole="button"
            accessibilityLabel="Fill behind the text"
            accessibilityState={{ selected: boxed }}
            style={[styles.round, boxed && styles.roundOn]}
          >
            <Text style={[styles.roundText, boxed && styles.roundTextOn]}>A</Text>
          </Pressable>
          <Pressable onPress={done} accessibilityRole="button" style={styles.done} testID="story-text-done">
            <Text style={styles.doneText}>Done</Text>
          </Pressable>
        </View>
        <Pressable style={styles.middle} onPress={done}>
          <TextInput
            value={text}
            onChangeText={setText}
            autoFocus
            multiline
            maxLength={200}
            placeholder="Type something"
            placeholderTextColor="rgba(255,255,255,0.5)"
            style={[styles.input, { color: boxed ? onBox : color }, boxed && [styles.inputBox, { backgroundColor: color }]]}
          />
        </Pressable>
        <View style={{ paddingBottom: 14 }}>
          <ColorRow value={color} onChange={setColor} />
        </View>
      </KeyboardAvoidingView>
    </View>
  );
};

/** Bar of the draw tool: colour, thickness, undo, done. */
export const DrawTools = ({
  color,
  width,
  canUndo,
  onColor,
  onWidth,
  onUndo,
  onDone,
}: {
  color: string;
  width: number;
  canUndo: boolean;
  onColor: (color: string) => void;
  onWidth: (width: number) => void;
  onUndo: () => void;
  onDone: () => void;
}) => (
  <>
    <View style={styles.drawTop} pointerEvents="box-none">
      <Pressable onPress={onUndo} disabled={!canUndo} accessibilityRole="button" accessibilityLabel="Undo" style={[styles.round, !canUndo && styles.off]}>
        <StoryIcon name="arrow-undo" size={20} color="#FFFFFF" />
      </Pressable>
      <View style={styles.widths}>
        {[4, 9, 18].map((w) => (
          <Pressable key={w} onPress={() => onWidth(w)} accessibilityRole="button" accessibilityLabel={`Line ${w}`} style={[styles.round, w === width && styles.roundOn]}>
            <View style={{ width: w + 3, height: w + 3, borderRadius: w, backgroundColor: w === width ? '#0E0F14' : '#FFFFFF' }} />
          </Pressable>
        ))}
      </View>
      <Pressable onPress={onDone} accessibilityRole="button" style={styles.done}>
        <Text style={styles.doneText}>Done</Text>
      </Pressable>
    </View>
    <View style={styles.drawBottom} pointerEvents="box-none">
      <ColorRow value={color} onChange={onColor} />
    </View>
  </>
);

const styles = StyleSheet.create({
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.78)', zIndex: 20 },
  fill: { flex: 1 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 14 },
  middle: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 24 },
  input: { fontSize: 28, lineHeight: 38, fontWeight: '800', textAlign: 'center', alignSelf: 'stretch' },
  inputBox: { borderRadius: 12, paddingHorizontal: 14, paddingVertical: 6 },
  colors: { flexDirection: 'row', justifyContent: 'center', gap: 10 },
  dot: { width: 28, height: 28, borderRadius: 14, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.6)' },
  dotOn: { borderWidth: 3, borderColor: '#FFFFFF', transform: [{ scale: 1.18 }] },
  round: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  roundOn: { backgroundColor: '#FFFFFF' },
  roundText: { color: '#FFFFFF', fontSize: 18, fontWeight: '800' },
  roundTextOn: { color: '#0E0F14' },
  off: { opacity: 0.4 },
  done: { height: 40, paddingHorizontal: 18, borderRadius: 20, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  doneText: { color: '#0E0F14', fontSize: 15, fontWeight: '700' },
  drawTop: { position: 'absolute', top: 12, left: 14, right: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  widths: { flexDirection: 'row', gap: 8 },
  drawBottom: { position: 'absolute', left: 0, right: 0, bottom: 16 },
});

import React, { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';
import { useLanguage } from '../context/LanguageContext';
import { useColors } from '../context/ThemeContext';

/** Fixed widths, so the thumb always lands exactly, whatever the phone's font. */
const OPTIONS = [
  { key: 'en', label: 'EN', name: 'English', width: 44 },
  { key: 'bn', label: 'বাংলা', name: 'বাংলা', width: 60 },
] as const;
const PAD = 3;
const HEIGHT = 34;
const SPRING = { damping: 20, stiffness: 260, mass: 0.7 };

/** English / বাংলা. The pink thumb slides to the chosen side. */
export default function LangSwitch() {
  const c = useColors();
  const { lang, setLang } = useLanguage();
  const reduceMotion = useReducedMotion();
  const at = lang === 'bn' ? 1 : 0;
  const pos = useSharedValue(at);
  useEffect(() => {
    pos.value = reduceMotion ? at : withSpring(at, SPRING);
  }, [at, pos, reduceMotion]);
  const thumb = useAnimatedStyle(() => ({
    width: OPTIONS[0].width + (OPTIONS[1].width - OPTIONS[0].width) * pos.value,
    transform: [{ translateX: OPTIONS[0].width * pos.value }],
  }));

  return (
    <View accessibilityRole="radiogroup" style={[styles.track, { backgroundColor: c.surface }]}>
      <Animated.View pointerEvents="none" style={[styles.thumb, { backgroundColor: c.primary }, thumb]} />
      {OPTIONS.map(o => {
        const on = lang === o.key;
        return (
          <Pressable
            key={o.key}
            onPress={() => setLang(o.key)}
            accessibilityRole="radio"
            accessibilityLabel={o.name}
            accessibilityState={{ checked: on }}
            hitSlop={{ top: 8, bottom: 8 }}
            style={[styles.option, { width: o.width }]}
          >
            <Text maxFontSizeMultiplier={1.15} numberOfLines={1} style={[styles.label, { color: on ? '#FFFFFF' : c.textSecondary }]}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', height: HEIGHT, padding: PAD, borderRadius: HEIGHT / 2 },
  thumb: {
    position: 'absolute',
    left: PAD,
    top: PAD,
    height: HEIGHT - PAD * 2,
    borderRadius: (HEIGHT - PAD * 2) / 2,
  },
  option: { alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 13, fontWeight: '700' },
});

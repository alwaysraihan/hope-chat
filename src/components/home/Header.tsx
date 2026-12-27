import React, { useState } from 'react';
import Animated, { Extrapolation, interpolate, runOnJS, useAnimatedReaction, useAnimatedStyle, useDerivedValue, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '../../hooks/useColors';
import { Glass } from '../../ui/Glass';
import { Press } from '../../ui/motion';
import { ScrollView, StyleSheet, View } from 'react-native';
import { ChevronDown, Mail, Search, SquarePen } from 'lucide-react-native';

import Wordmark from './Wordmark';
import SwipeRail from '../tabs/SwipeRail';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import HopeCharacter from '../hope/HopeCharacter';
import { Avatar, Chip, IconButton, SearchField } from '../../ui';

export type HeaderChip = { key: string; label: string; active: boolean; onPress: () => void };

type HeaderProps = {
  /** How far the list has moved up. */
  scrollY: SharedValue<number>;
  onSearch: () => void;
  onNewChat: () => void;
  /** Own avatar / active page: opens the inbox switcher. */
  onSwitchInbox?: () => void;
  switchAvatar?: { uri?: string | null; name?: string };
  chips: HeaderChip[];
  /** Opens Hope, the AI agent that sits at the end of the search bar. */
  onHope?: () => void;
  /** The chat list is refreshing: the wordmark may play its sweep (the first time, then rarely). */
  refreshing?: boolean;
  onWordmarkPress?: () => void;
};

/** Height of the open header under the status bar. The list starts below it. */
export const HEADER_HEIGHT = 154;
/** The search field with its space above and below. */
const SEARCH = 60;
/** What stays of it when folded: air between the wordmark and the filters. */
const FOLDED = 8;

/**
 * Chats header. As the list moves up, the search field slides away and becomes an icon in the top row, and a frosted
 * background fades in. The wordmark and the filters keep their size.
 */
const Header = ({ scrollY, onSearch, onNewChat, onSwitchInbox, switchAvatar, chips, onHope, refreshing, onWordmarkPress }: HeaderProps) => {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const nav = useNavigation<any>();
  const [folded, setFolded] = useState(false);
  const p = useDerivedValue(() => interpolate(scrollY.value, [6, 6 + SEARCH - FOLDED], [0, 1], Extrapolation.CLAMP));
  useAnimatedReaction(() => p.value > 0.6, (now, was) => { if (now !== was) runOnJS(setFolded)(now); });
  const search = useAnimatedStyle(() => ({ height: SEARCH - (SEARCH - FOLDED) * p.value, opacity: interpolate(p.value, [0, 0.7], [1, 0], Extrapolation.CLAMP) }));
  const lens = useAnimatedStyle(() => ({
    width: 44 * interpolate(p.value, [0.4, 1], [0, 1], Extrapolation.CLAMP),
    opacity: interpolate(p.value, [0.5, 1], [0, 1], Extrapolation.CLAMP),
  }));
  const glass = useAnimatedStyle(() => ({ opacity: interpolate(scrollY.value, [0, 20], [0, 1], Extrapolation.CLAMP) }));
  return (
    <View style={[styles.bar, { paddingTop: insets.top + 6 }]} pointerEvents="box-none">
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, glass]}>
        <Glass />
        <View style={[styles.rule, { backgroundColor: c.hairline }]} />
      </Animated.View>
      <View style={styles.top}>
        <View style={styles.mark}>
          <Wordmark refreshing={refreshing} onPress={onWordmarkPress} />
        </View>
        <Animated.View style={[styles.lens, lens]} pointerEvents={folded ? 'auto' : 'none'} accessibilityElementsHidden={!folded} importantForAccessibility={folded ? 'auto' : 'no-hide-descendants'}>
          <IconButton onPress={onSearch} label="Search" icon={<Search size={22} color={c.textPrimary} strokeWidth={2} />} />
        </Animated.View>
        <IconButton onPress={() => nav.navigate('Chirkut')} label="Chithi inbox" icon={<Mail size={22} color={c.textPrimary} strokeWidth={2} />} />
        <IconButton onPress={onNewChat} label="New message" icon={<SquarePen size={21} color={c.textPrimary} strokeWidth={2} />} />
        {onSwitchInbox ? (
          <Press scale={0.92} onPress={onSwitchInbox} hitSlop={{ top: 7, bottom: 7 }} accessibilityRole="button" accessibilityLabel="Switch inbox" style={styles.me}>
            <Avatar uri={switchAvatar?.uri} name={switchAvatar?.name} size={32} />
            <ChevronDown size={16} color={c.textSecondary} />
          </Press>
        ) : null}
      </View>
      <Animated.View style={[styles.search, search]} pointerEvents={folded ? 'none' : 'auto'} accessibilityElementsHidden={folded} importantForAccessibility={folded ? 'no-hide-descendants' : 'auto'}>
        <SearchField placeholder="Search messages and people" onPress={onSearch} />
        {onHope ? (
          <Press scale={0.84} feel="light" onPress={onHope} accessibilityRole="button" accessibilityLabel="Hope AI, your personal AI agent" style={styles.hope}>
            <HopeCharacter size={28} tiny still={!focused || folded} />
          </Press>
        ) : null}
      </Animated.View>
      <SwipeRail>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {chips.map(ch => (
            <Chip key={ch.key} label={ch.label} active={ch.active} onPress={ch.onPress} />
          ))}
        </ScrollView>
      </SwipeRail>
    </View>
  );
};

const styles = StyleSheet.create({
  bar: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 5 },
  rule: { position: 'absolute', left: 0, right: 0, bottom: 0, height: StyleSheet.hairlineWidth },
  top: { flexDirection: 'row', alignItems: 'center', paddingLeft: 18, paddingRight: 12, height: 44 },
  mark: { flex: 1, alignItems: 'flex-start', zIndex: 2 },
  me: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44, paddingLeft: 4, paddingRight: 6, marginLeft: 2 },
  lens: { height: 44, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  search: { overflow: 'hidden', justifyContent: 'flex-end' },
  hope: { position: 'absolute', right: 16, bottom: 8, width: 48, height: 44, alignItems: 'center', justifyContent: 'center' },
  chips: { gap: 8, paddingHorizontal: 16, paddingBottom: 10 },
});

export default Header;

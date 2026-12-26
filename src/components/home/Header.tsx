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
  /** The chat list is refreshing: the wordmark plays its sweep. */
  refreshing?: boolean;
  onWordmarkPress?: () => void;
};

/** Height of the header under the status bar, open and folded. The list starts below the open one. */
export const HEADER_OPEN = 158;
const SEARCH = 52;
/** The header has folded after this much scrolling. */
const FOLD = 72;

/**
 * Chats header. It floats over the list: clear at the top, and as the list moves up it turns to glass, the search
 * field folds into an icon and the wordmark steps back. The filters always stay in reach.
 */
const Header = ({ scrollY, onSearch, onNewChat, onSwitchInbox, switchAvatar, chips, onHope, refreshing, onWordmarkPress }: HeaderProps) => {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const nav = useNavigation<any>();
  const [folded, setFolded] = useState(false);
  const p = useDerivedValue(() => interpolate(scrollY.value, [8, FOLD], [0, 1], Extrapolation.CLAMP));
  useAnimatedReaction(() => p.value > 0.6, (now, was) => { if (now !== was) runOnJS(setFolded)(now); });

  const glass = useAnimatedStyle(() => ({ opacity: interpolate(p.value, [0, 0.5], [0, 1], Extrapolation.CLAMP) }));
  const search = useAnimatedStyle(() => ({
    height: SEARCH * (1 - p.value),
    opacity: interpolate(p.value, [0, 0.6], [1, 0], Extrapolation.CLAMP),
    transform: [{ scale: 1 - 0.06 * p.value }],
  }));
  const mark = useAnimatedStyle(() => ({ transform: [{ scale: 1 - 0.14 * p.value }] }));
  const lens = useAnimatedStyle(() => ({
    width: 44 * interpolate(p.value, [0.4, 1], [0, 1], Extrapolation.CLAMP),
    opacity: interpolate(p.value, [0.5, 1], [0, 1], Extrapolation.CLAMP),
  }));
  return (
    <View style={[styles.bar, { paddingTop: insets.top + 4 }]} pointerEvents="box-none">
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, glass]}>
        <Glass />
        <View style={[styles.rule, { backgroundColor: c.hairline }]} />
      </Animated.View>
      <View style={styles.top}>
        <Animated.View style={[styles.mark, mark]}>
          <Wordmark refreshing={refreshing} onPress={onWordmarkPress} />
        </Animated.View>
        <Animated.View style={[styles.lens, lens]} pointerEvents={folded ? 'auto' : 'none'} accessibilityElementsHidden={!folded} importantForAccessibility={folded ? 'auto' : 'no-hide-descendants'}>
          <IconButton onPress={onSearch} label="Search" icon={<Search size={22} color={c.textPrimary} strokeWidth={2.1} />} />
        </Animated.View>
        <IconButton onPress={() => nav.navigate('Chirkut')} label="Chithi inbox" icon={<Mail size={22} color={c.textPrimary} strokeWidth={2} />} />
        <IconButton onPress={onNewChat} label="New message" icon={<SquarePen size={21} color={c.textPrimary} strokeWidth={2} />} />
        {onSwitchInbox ? (
          <Press scale={0.92} onPress={onSwitchInbox} hitSlop={{ top: 7, bottom: 7 }} accessibilityRole="button" accessibilityLabel="Switch inbox" style={styles.me}>
            <Avatar uri={switchAvatar?.uri} name={switchAvatar?.name} size={32} square />
            <ChevronDown size={16} color={c.textSecondary} />
          </Press>
        ) : null}
      </View>
      <Animated.View style={[styles.search, search]} pointerEvents={folded ? 'none' : 'auto'} accessibilityElementsHidden={folded} importantForAccessibility={folded ? 'no-hide-descendants' : 'auto'}>
        <SearchField placeholder="Search messages and people" onPress={onSearch} style={[styles.field, { backgroundColor: c.cardBg, borderColor: c.hairline }]} />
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
  top: { flexDirection: 'row', alignItems: 'center', paddingLeft: 18, paddingRight: 12, height: 48 },
  mark: { flex: 1, alignItems: 'flex-start', zIndex: 2, transformOrigin: 'left center' },
  lens: { height: 44, overflow: 'hidden', alignItems: 'center' },
  me: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44, paddingLeft: 4, paddingRight: 6, marginLeft: 2 },
  search: { overflow: 'hidden', paddingTop: 4 },
  field: { height: 42, borderRadius: 21, marginBottom: 0, borderWidth: StyleSheet.hairlineWidth },
  hope: { position: 'absolute', right: 18, top: 3, width: 48, height: 44, alignItems: 'center', justifyContent: 'center' },
  chips: { gap: 8, paddingHorizontal: 16, paddingTop: 6, paddingBottom: 10 },
});

export default Header;

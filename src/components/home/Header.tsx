import React from 'react';
import { Press } from '../../ui/motion';
import { ScrollView, View } from 'react-native';
import { ChevronDown, Mail, SquarePen } from 'lucide-react-native';

import Wordmark from './Wordmark';
import SwipeRail from '../tabs/SwipeRail';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '../../context/ThemeContext';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import HopeCharacter from '../hope/HopeCharacter';
import { Avatar, Chip, IconButton, SearchField, type } from '../../ui';
import { Text } from 'react-native';

export type HeaderChip = { key: string; label: string; active: boolean; onPress: () => void };

type HeaderProps = {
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

/** HopeChat 2.0 Chats header: large title, inbox switcher, new chat, search, filter chips. */
const Header = ({ onSearch, onNewChat, onSwitchInbox, switchAvatar, chips, onHope, refreshing, onWordmarkPress }: HeaderProps) => {
  const c = useColors();
  // Hope rests while another tab or screen is in front.
  const focused = useIsFocused();
  const nav = useNavigation<any>();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: insets.top + 6, backgroundColor: c.white }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: 8, paddingRight: 12, minHeight: 44 }}>
        {/* HopeChat wordmark (brand artwork, 1453×409). */}
        <View style={{ flex: 1, paddingLeft: 10, alignItems: 'flex-start', zIndex: 2 }}>
          <Wordmark refreshing={refreshing} onPress={onWordmarkPress} />
        </View>
        <IconButton onPress={() => nav.navigate('Chirkut')} label="Chithi inbox" icon={<Mail size={22} color={c.textPrimary} strokeWidth={1.9} />} />
        <IconButton onPress={onNewChat} label="New message" icon={<SquarePen size={21} color={c.textPrimary} strokeWidth={1.9} />} />
        {onSwitchInbox ? (
          <Press
            scale={0.92}
            onPress={onSwitchInbox}
            hitSlop={{ top: 7, bottom: 7 }}
            accessibilityRole="button"
            accessibilityLabel="Switch inbox"
            style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44, paddingLeft: 4, paddingRight: 6, marginLeft: 2 }}
          >
            <Avatar uri={switchAvatar?.uri} name={switchAvatar?.name} size={30} />
            <ChevronDown size={16} color={c.textSecondary} />
          </Press>
        ) : null}
      </View>
      <View style={{ paddingTop: 8 }}>
      <View>
        <SearchField placeholder="Search messages and people" onPress={onSearch} />
        {onHope ? (
          <Press
            scale={0.84}
            feel="light"
            onPress={onHope}
            accessibilityRole="button"
            accessibilityLabel="Hope AI, your personal AI agent"
            style={{ position: 'absolute', right: 16, top: -2, width: 48, height: 44, alignItems: 'center', justifyContent: 'center' }}
          >
            <HopeCharacter size={28} tiny still={!focused} />
          </Press>
        ) : null}
      </View>
      <SwipeRail>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingBottom: 8 }}>
        {chips.map(ch => (
          <Chip key={ch.key} label={ch.label} active={ch.active} onPress={ch.onPress} />
        ))}
      </ScrollView>
      </SwipeRail>
      </View>
    </View>
  );
};

export default Header;

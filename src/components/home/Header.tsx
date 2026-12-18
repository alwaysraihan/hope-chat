import React from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { ChevronDown, SquarePen } from 'lucide-react-native';
import { useColors } from '../../context/ThemeContext';
import { Avatar, Chip, IconButton, LargeTitleHeader, SearchField } from '../../ui';

export type HeaderChip = { key: string; label: string; active: boolean; onPress: () => void };

type HeaderProps = {
  onSearch: () => void;
  onNewChat: () => void;
  /** Own avatar / active page: opens the inbox switcher. */
  onSwitchInbox?: () => void;
  switchAvatar?: { uri?: string | null; name?: string };
  chips: HeaderChip[];
};

/** HopeChat 2.0 Chats header: large title, inbox switcher, new chat, search, filter chips. */
const Header = ({ onSearch, onNewChat, onSwitchInbox, switchAvatar, chips }: HeaderProps) => {
  const c = useColors();
  return (
    <LargeTitleHeader
      title="Chats"
      right={
        <>
          {onSwitchInbox ? (
            <Pressable
              onPress={onSwitchInbox}
              accessibilityRole="button"
              accessibilityLabel="Switch inbox"
              style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4, paddingLeft: 4, paddingRight: 6, borderRadius: 20, backgroundColor: c.surface }}
            >
              <Avatar uri={switchAvatar?.uri} name={switchAvatar?.name} size={30} />
              <ChevronDown size={16} color={c.textSecondary} />
            </Pressable>
          ) : null}
          <IconButton onPress={onNewChat} label="New message" icon={<SquarePen size={21} color={c.textPrimary} />} />
        </>
      }
    >
      <SearchField placeholder="Search messages and people" onPress={onSearch} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingBottom: 8 }}>
        {chips.map(ch => (
          <Chip key={ch.key} label={ch.label} active={ch.active} onPress={ch.onPress} />
        ))}
      </ScrollView>
    </LargeTitleHeader>
  );
};

export default Header;

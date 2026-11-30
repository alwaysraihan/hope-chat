import React, { memo, useCallback } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Bell,
  FileText,
  Images,
  Link,
  LucideImages,
  LucideMenu,
  LucideMessageCircle,
  StickyNote,
} from 'lucide-react-native';
import { useLanguage } from '../context/LanguageContext';
import { useAppTheme, useColors } from '../context/ThemeContext';
import { useChirkutBadge } from '../services/chirkutBadge';

const TAB_LABELS: Record<string, { en: string; bn: string }> = {
  Home: { en: 'Chats', bn: 'চ্যাট' },
  ChirkutTab: { en: 'চিরকুট', bn: 'চিরকুট' },
  Story: { en: 'Stories', bn: 'স্টোরি' },
  Notifications: { en: 'Alerts', bn: 'বিজ্ঞপ্তি' },
  Menu: { en: 'Menu', bn: 'মেনু' },
  Media: { en: 'Media', bn: 'মিডিয়া' },
  Files: { en: 'Files', bn: 'ফাইল' },
  Links: { en: 'Links', bn: 'লিংক' },
};

const ICONS: Record<string, React.ComponentType<{ color: string; size: number; strokeWidth?: number }>> = {
  Home: LucideMessageCircle,
  ChirkutTab: StickyNote,
  Story: LucideImages,
  Notifications: Bell,
  Menu: LucideMenu,
  Media: Images,
  Files: FileText,
  Links: Link,
};

type TabItemProps = {
  routeKey: string;
  name: string;
  label: string;
  focused: boolean;
  activeColor: string;
  idleColor: string;
  pillColor: string;
  ringColor: string;
  badge: number;
  isNew: boolean;
  onPress: (key: string, name: string, focused: boolean) => void;
  onLongPress: (key: string) => void;
};

/** One tab. Memoised: a tab only re-renders when its own focus/badge changes. */
const TabItem = memo(function TabItem({
  routeKey,
  name,
  label,
  focused,
  activeColor,
  idleColor,
  pillColor,
  ringColor,
  badge,
  isNew,
  onPress,
  onLongPress,
}: TabItemProps) {
  const Icon = ICONS[name];
  const color = focused ? activeColor : idleColor;
  return (
    <Pressable
      style={styles.tab}
      onPress={() => onPress(routeKey, name, focused)}
      onLongPress={() => onLongPress(routeKey)}
      hitSlop={{ top: 6, bottom: 6 }}
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={badge > 0 ? `${label}, ${badge} new` : isNew ? `${label}, new` : label}
      android_ripple={{ color: pillColor, borderless: true, radius: 36 }}
    >
      <View style={[styles.iconPill, focused && { backgroundColor: pillColor }]}>
        {Icon ? <Icon color={color} size={22} strokeWidth={focused ? 2.4 : 2} /> : null}
        {isNew ? (
          <View style={[styles.newTag, { borderColor: ringColor, backgroundColor: activeColor }]}>
            <Text style={styles.newTagText}>NEW</Text>
          </View>
        ) : badge > 0 ? (
          <View style={[styles.badge, { borderColor: ringColor, backgroundColor: activeColor }]}>
            <Text style={styles.badgeText}>{badge > 99 ? '99+' : badge}</Text>
          </View>
        ) : null}
      </View>
      <Text
        numberOfLines={1}
        style={[styles.label, { color, fontWeight: focused ? '700' : '500' }]}
      >
        {label}
      </Text>
    </Pressable>
  );
});

const CustomTabBar: React.FC<BottomTabBarProps> = ({ state, navigation }) => {
  const { lang } = useLanguage();
  const colors = useColors();
  const { isDark } = useAppTheme();
  const { bottom } = useSafeAreaInsets();
  const chirkut = useChirkutBadge();

  const onPress = useCallback(
    (key: string, name: string, focused: boolean) => {
      const event = navigation.emit({ type: 'tabPress', target: key, canPreventDefault: true });
      if (!focused && !event.defaultPrevented) navigation.navigate(name as never);
    },
    [navigation],
  );
  const onLongPress = useCallback(
    (key: string) => navigation.emit({ type: 'tabLongPress', target: key }),
    [navigation],
  );

  const background = isDark ? '#000000' : colors.background;
  const idleColor = isDark ? '#8E8E93' : '#5B5F6B';
  const pillColor = isDark ? 'rgba(255,78,140,0.18)' : 'rgba(255,78,140,0.12)';

  return (
    <View
      style={[
        styles.container,
        {
          // Home-indicator phones get the inset; older ones keep a small floor.
          paddingBottom: Math.max(bottom - 8, 8),
          backgroundColor: background,
          borderTopColor: isDark ? '#1C1C1E' : '#ECECF0',
        },
      ]}
    >
      {state.routes.map((route, index) => {
        const entry = TAB_LABELS[route.name];
        const label = entry ? (lang === 'bn' ? entry.bn : entry.en) : route.name;
        const isChirkut = route.name === 'ChirkutTab';
        return (
          <TabItem
            key={route.key}
            routeKey={route.key}
            name={route.name}
            label={label}
            focused={state.index === index}
            activeColor={colors.primary}
            idleColor={idleColor}
            pillColor={pillColor}
            ringColor={background}
            badge={isChirkut ? chirkut.unread : 0}
            isNew={isChirkut && chirkut.isNew}
            onPress={onPress}
            onLongPress={onLongPress}
          />
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 6,
    paddingHorizontal: 4,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 2,
  },
  iconPill: {
    width: 56,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 11.5,
    marginTop: 3,
    letterSpacing: 0.1,
  },
  newTag: {
    position: 'absolute',
    top: -7,
    right: -6,
    paddingHorizontal: 5,
    height: 16,
    borderRadius: 8,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  newTagText: {
    color: '#FFFFFF',
    fontSize: 8.5,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  badge: {
    position: 'absolute',
    top: -5,
    right: 6,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
});

export default CustomTabBar;

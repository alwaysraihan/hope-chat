import React, { memo, useCallback } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Bell,
  FileText,
  Images,
  Link,
  LucideMenu,
  LucideMessageCircle,
  Users,
  CalendarCheck,
} from 'lucide-react-native';
import { useLanguage } from '../context/LanguageContext';
import { useAppTheme, useColors } from '../context/ThemeContext';

const TAB_LABELS: Record<string, { en: string; bn: string }> = {
  Home: { en: 'Chats', bn: 'চ্যাট' },
  Booking: { en: 'Booking', bn: 'বুকিং' },
  Story: { en: 'Stories', bn: 'স্টোরি' },
  Notifications: { en: 'Alerts', bn: 'বিজ্ঞপ্তি' },
  Menu: { en: 'Menu', bn: 'মেনু' },
  Media: { en: 'Media', bn: 'মিডিয়া' },
  Files: { en: 'Files', bn: 'ফাইল' },
  Links: { en: 'Links', bn: 'লিংক' },
};

/** Icons whose filled shape reads well (outline-only icons stay outlined). */
const FILLABLE = new Set(['Home', 'Notifications', 'Story', 'Media']);

const ICONS: Record<string, React.ComponentType<{ color: string; size: number; strokeWidth?: number }>> = {
  Home: LucideMessageCircle,
  Booking: CalendarCheck,
  Story: Users,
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
  showLabel: boolean;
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
  showLabel,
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
      <View style={styles.iconWrap}>
        {Icon ? (
          <Icon
            color={color}
            size={26}
            strokeWidth={focused ? 2.2 : 1.9}
            // Messenger-style: the active tab's icon is filled, not just tinted.
            {...(focused && FILLABLE.has(name) ? { fill: color } : {})}
          />
        ) : null}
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
      {showLabel ? (
        <Text numberOfLines={1} style={[styles.label, { color, fontWeight: focused ? '700' : '500' }]}>
          {label}
        </Text>
      ) : null}
    </Pressable>
  );
});

const CustomTabBar: React.FC<BottomTabBarProps> = ({ state, navigation }) => {
  const { lang } = useLanguage();
  const colors = useColors();
  const { isDark } = useAppTheme();
  const { bottom } = useSafeAreaInsets();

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
  // Main tabs are icon-only (Messenger); the Media/Files/Links bar keeps words.
  const withLabels = state.routes.some(r => r.name === 'Media');
  const pillColor = isDark ? 'rgba(255,78,140,0.18)' : 'rgba(255,78,140,0.12)';

  return (
    <View
      style={[
        styles.container,
        {
          // Home-indicator phones get the inset; older ones keep a small floor.
          paddingBottom: Math.max(bottom - 12, 6),
          backgroundColor: background,
          borderTopColor: isDark ? '#1C1C1E' : '#ECECF0',
        },
      ]}
    >
      {state.routes.map((route, index) => {
        const entry = TAB_LABELS[route.name];
        const label = entry ? (lang === 'bn' ? entry.bn : entry.en) : route.name;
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
            badge={0}
            isNew={false}
            showLabel={withLabels}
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
    paddingTop: 2,
    paddingHorizontal: 8,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
  },
  label: { fontSize: 11, marginTop: 1 },
  iconWrap: {
    width: 44,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  newTag: {
    position: 'absolute',
    top: -2,
    right: -8,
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
    top: 0,
    right: 2,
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

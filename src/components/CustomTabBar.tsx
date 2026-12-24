import React, { memo, useCallback, useEffect } from 'react';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { View, Text, Pressable, StyleSheet, Platform } from 'react-native';
import { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Bell,
  FileText,
  Images,
  Link,
  LucideMenu,
  LucideMessageCircle,
  CircleFadingPlus,
  Video,
} from 'lucide-react-native';
import { useLanguage } from '../context/LanguageContext';
import { useColors } from '../context/ThemeContext';
import { useUnreadChatCount } from '../context/ChatsContext';

/** Pill height plus the gap above it; the safe-area gap below is added on top. */
const BAR_HEIGHT = 62;
const BAR_GAP_TOP = 6;
const barBottomGap = (bottom: number) => Math.max(bottom, 12);

/**
 * Space a tab screen's scrolling content leaves at its bottom so the last rows can scroll clear of
 * the tab bar, which floats over the screen (Hopenity-style, full-screen content). Android only: on
 * iOS the native tab bar insets lists through contentInsetAdjustmentBehavior="automatic".
 */
export function useTabBarSpace(): number {
  const { bottom } = useSafeAreaInsets();
  return Platform.OS === 'android' ? BAR_GAP_TOP + BAR_HEIGHT + barBottomGap(bottom) : 0;
}

// Prototype press feedback: cubic-bezier(.3,1.6,.5,1) ≈ a light, bouncy spring.
const PRESS_SPRING = { damping: 14, stiffness: 420, mass: 0.6 };

export const TAB_LABELS: Record<string, { en: string; bn: string }> = {
  Home: { en: 'Chats', bn: 'চ্যাট' },
  Booking: { en: 'Book', bn: 'বুকিং' },
  Story: { en: 'Story', bn: 'স্টোরি' },
  Notifications: { en: 'Alerts', bn: 'বিজ্ঞপ্তি' },
  Menu: { en: 'Menu', bn: 'মেনু' },
  Media: { en: 'Media', bn: 'মিডিয়া' },
  Files: { en: 'Files', bn: 'ফাইল' },
  Links: { en: 'Links', bn: 'লিংক' },
};

const ICONS: Record<string, React.ComponentType<{ color: string; size: number; strokeWidth?: number }>> = {
  Home: LucideMessageCircle,
  Booking: Video,
  Story: CircleFadingPlus,
  Notifications: Bell,
  Menu: LucideMenu,
  Media: Images,
  Files: FileText,
  Links: Link,
};

type TabItemProps = {
  index: number;
  /** Highlight position in tabs, when a swipe drives it. */
  indicator?: SharedValue<number>;
  routeKey: string;
  name: string;
  label: string;
  focused: boolean;
  activeColor: string;
  /** Fill behind the white badge text (darker pink for contrast). */
  badgeColor: string;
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
  index,
  indicator,
  routeKey,
  name,
  label,
  focused,
  activeColor,
  badgeColor,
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
  // All animation runs on the UI thread (Reanimated): no JS work per frame.
  const press = useSharedValue(1);
  const on = useSharedValue(focused ? 1 : 0);
  useEffect(() => {
    on.value = withTiming(focused ? 1 : 0, { duration: 220 });
  }, [focused, on]);
  const pillStyle = useAnimatedStyle(() => {
    const v = indicator ? Math.max(0, 1 - Math.abs(indicator.value - index)) : on.value;
    return { opacity: v, transform: [{ scaleX: 0.7 + 0.3 * v }, { scaleY: 0.85 + 0.15 * v }] };
  });
  const contentStyle = useAnimatedStyle(() => ({ transform: [{ scale: press.value }] }));

  return (
    <Pressable
      style={styles.tab}
      onPressIn={() => { press.value = withSpring(0.86, PRESS_SPRING); }}
      onPressOut={() => { press.value = withSpring(1, PRESS_SPRING); }}
      onPress={() => onPress(routeKey, name, focused)}
      onLongPress={() => onLongPress(routeKey)}
      hitSlop={{ top: 6, bottom: 6 }}
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={badge > 0 ? `${label}, ${badge} new` : isNew ? `${label}, new` : label}
      android_ripple={{ color: pillColor, borderless: true, radius: 36 }}
    >
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.pill, { backgroundColor: pillColor }, pillStyle]} />
      <Animated.View style={[styles.tabContent, contentStyle]}>
      <View style={styles.iconWrap}>
        {Icon ? (
          <Icon
            color={color}
            size={24}
            strokeWidth={focused ? 2.3 : 1.9}
          />
        ) : null}
        {isNew ? (
          <View style={[styles.newTag, { borderColor: ringColor, backgroundColor: badgeColor }]}>
            <Text style={styles.newTagText}>NEW</Text>
          </View>
        ) : badge > 0 ? (
          <View style={[styles.badge, { borderColor: ringColor, backgroundColor: badgeColor }]}>
            <Text style={styles.badgeText}>{badge > 99 ? '99+' : badge}</Text>
          </View>
        ) : null}
      </View>
      {showLabel ? (
        <Text numberOfLines={1} style={[styles.label, { color, fontWeight: focused ? '700' : '500' }]}>
          {label}
        </Text>
      ) : null}
      </Animated.View>
    </Pressable>
  );
});

const CustomTabBar: React.FC<BottomTabBarProps & { indicator?: SharedValue<number> }> = ({ state, navigation, indicator }) => {
  const { lang } = useLanguage();
  const colors = useColors();

  const { bottom } = useSafeAreaInsets();
  const unreadChats = useUnreadChatCount();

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

  // HopeChat 2.0 floating pill (prototype .tb.glass: 14px from the sides,
  // 62px tall, fully rounded, soft shadow, pink-tint pill behind the active
  // tab). iOS main tabs use the native Liquid Glass bar instead (see
  // BottomTabNavigator); this bar serves Android and the Media/Files/Links tabs.
  const background = colors.glass;
  const idleColor = colors.textPrimary;
  const withLabels = true;
  const pillColor = colors.primaryTint;

  return (
    // Floats over the screen with no band behind it, so content runs full screen under the pill.
    <View pointerEvents="box-none" style={[styles.floating, { paddingBottom: barBottomGap(bottom), paddingTop: BAR_GAP_TOP }]}>
    <View
      style={[
        styles.container,
        {
          backgroundColor: background,
          borderColor: colors.glassBorder,
        },
      ]}
    >
      {state.routes.map((route, index) => {
        const entry = TAB_LABELS[route.name];
        const label = entry ? (lang === 'bn' ? entry.bn : entry.en) : route.name;
        return (
          <TabItem
            key={route.key}
            index={index}
            indicator={indicator}
            routeKey={route.key}
            name={route.name}
            label={label}
            focused={state.index === index}
            activeColor={colors.primary}
            badgeColor={colors.primaryStrong}
            idleColor={idleColor}
            pillColor={pillColor}
            ringColor={background}
            badge={route.name === 'Home' ? unreadChats : 0}
            isNew={false}
            showLabel={withLabels}
            onPress={onPress}
            onLongPress={onLongPress}
          />
        );
      })}
    </View>
    </View>
  );
};

const styles = StyleSheet.create({
  floating: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 14,
    height: BAR_HEIGHT,
    borderRadius: BAR_HEIGHT / 2,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 6,
    shadowColor: '#0E0F14',
    shadowOpacity: 0.18,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    height: 50,
    borderRadius: 25,
    marginHorizontal: 2,
  },
  pill: { borderRadius: 25, margin: 1 },
  tabContent: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { fontSize: 10.5, marginTop: 1, fontWeight: '600' },
  iconWrap: {
    width: 44,
    height: 26,
    borderRadius: 13,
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

import React, { useEffect } from 'react';
import { Platform } from 'react-native';
import { createNativeBottomTabNavigator } from '@react-navigation/bottom-tabs/unstable';
import HomeScreen from '../screens/HomeScreen';
import MenuScreen from '../screens/MenuScreen';
import StoryScreen from '../screens/StoryScreen';
import NotificationsScreen from '../screens/NotificationsScreen';
import BookingScreen from '../screens/BookingScreen';
import CustomTabBar, { TAB_LABELS } from '../components/CustomTabBar';
import { createSwipeTabNavigator } from './SwipeTabs';
import SwipeTabScreen from './SwipeTabScreen';
import { BottomTabNavigatorParamList } from '../types/navigators';
import { useLanguage } from '../context/LanguageContext';
import { useColors } from '../context/ThemeContext';
import { useUnreadChatCount } from '../context/ChatsContext';
import { warmBookTab } from '../components/booking/browse/directoryCache';
import { lockLeaveChatsSessions } from '../services/v2/chatLock';

/**
 * HopeChat 2.0 tab bar.
 *
 * iOS: the system tab bar (UITabBarController via react-native-screens). On
 * iOS 26+ that is the floating Liquid Glass bar: real blur, content scrolls
 * behind it, and it adapts to light/dark on its own. This is the prototype's
 * `.tb.glass` bar done natively. Tab screens set
 * contentInsetAdjustmentBehavior="automatic" on their main list so the last
 * rows clear the bar.
 *
 * Android: the JS CustomTabBar, drawn as the prototype's floating pill, over a swipeable pager (SwipeTabs).
 * iOS swipes through SwipeTabScreen, since the system tab bar cannot be paged.
 */

const NativeTab = createNativeBottomTabNavigator<BottomTabNavigatorParamList>();
const JsTab = createSwipeTabNavigator();

// SF Symbols matching the lucide icons used on Android / in the prototype.
const SF: Record<keyof BottomTabNavigatorParamList, [string, string]> = {
  Home: ['bubble.left', 'bubble.left.fill'],
  Booking: ['video', 'video.fill'],
  Story: ['plus.circle.dashed', 'plus.circle.dashed'],
  Notifications: ['bell', 'bell.fill'],
  Menu: ['line.3.horizontal', 'line.3.horizontal'],
};

/** Going to any other tab counts as leaving Chats for locks set to "When I leave Chats". */
const relockOnOtherTab = ({ route }: { route: { name: string } }) => ({
  focus: () => {
    if (route.name !== 'Home') lockLeaveChatsSessions();
  },
});

const SCREENS: { name: keyof BottomTabNavigatorParamList; component: React.ComponentType<any> }[] = [
  { name: 'Home', component: HomeScreen },
  { name: 'Booking', component: BookingScreen },
  { name: 'Story', component: StoryScreen },
  { name: 'Notifications', component: NotificationsScreen },
  { name: 'Menu', component: MenuScreen },
];

const ORDER = SCREENS.map(s => s.name);

function IOSTabs() {
  const { lang } = useLanguage();
  const c = useColors();
  const unread = useUnreadChatCount();
  return (
    <NativeTab.Navigator
      screenListeners={relockOnOtherTab}
      screenLayout={({ children, navigation, route }) => (
        <SwipeTabScreen navigation={navigation} routeName={route.name} order={ORDER}>
          {children}
        </SwipeTabScreen>
      )}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: c.primary,
        tabBarInactiveTintColor: c.textSecondary,
        // iOS 26+: the glass bar shrinks while scrolling down and springs
        // back on scroll up, all on the native side (no JS frames).
        tabBarMinimizeBehavior: 'onScrollDown',
        tabBarBadgeStyle: { backgroundColor: c.primaryStrong },
      }}
    >
      {SCREENS.map(({ name, component }) => (
        <NativeTab.Screen
          key={name}
          name={name}
          component={component}
          options={{
            title: TAB_LABELS[name][lang === 'bn' ? 'bn' : 'en'],
            tabBarBadge: name === 'Home' && unread > 0 ? (unread > 99 ? '99+' : unread) : undefined,
            tabBarIcon: ({ focused }) => ({
              type: 'sfSymbol',
              name: SF[name][focused ? 1 : 0] as never,
            }),
          }}
        />
      ))}
    </NativeTab.Navigator>
  );
}

function AndroidTabs() {
  return (
    <JsTab.Navigator tabBar={(props: React.ComponentProps<typeof CustomTabBar>) => <CustomTabBar {...props} />} screenListeners={relockOnOtherTab} screenOptions={{ headerShown: false }}>
      {SCREENS.map(({ name, component }) => (
        <JsTab.Screen key={name} name={name} component={component} />
      ))}
    </JsTab.Navigator>
  );
}

const BottomTabNavigator = () => {
  // Only the first time the app is used: fill the Book tab once the chat list has settled.
  useEffect(() => {
    const t = setTimeout(() => { warmBookTab().catch(() => undefined); }, 2500);
    return () => clearTimeout(t);
  }, []);
  return Platform.OS === 'ios' ? <IOSTabs /> : <AndroidTabs />;
};

export default BottomTabNavigator;

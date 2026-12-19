import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  BottomTabNavigatorParamList,
  RootStackNavigatorParamList,
} from '../types/navigators';
import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { CompositeScreenProps } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import {
  Archive,
  Ban,
  Bookmark,
  Clock,
  AtSign,
  Lock,
  EyeOff,
  Zap,
  Gauge,
  Smile,
  Megaphone,
  CalendarCheck,
  CalendarDays,
  ChevronDown,
  Globe,
  Mail,
  LogOut,
  MessageCircleMore,
  Moon,
  Phone,
  Settings,
  Video,
} from 'lucide-react-native';
import { IC_PROFILE } from '../assets';
import { useAppDispatch, useAppSelector } from '../hooks/redux';
import {
  selectHopenityProfile,
  selectActivePage,
  setActivePage,
} from '../redux/features/auth/authSlice';
import { useLanguage } from '../context/LanguageContext';
import { V2_MOCKS_ENABLED } from '../services/v2/mockFlag';
import { openHopenityBestEffort } from '../services/hopenityLinking';
import { useT } from '../hooks/useT';
import { performLogout } from '../services/logout';
import { fetchMyPages, type OwnedPage } from '../services/pageService';
import { selectAuthToken } from '../redux/features/auth/authSlice';
import { useAppTheme } from '../context/ThemeContext';
import ConfirmSheet from '../components/ConfirmSheet';
import { Avatar, Chip, Group, LargeTitleHeader, Row, SectionLabel } from '../ui';

// Open the Hoppi app root. hopenityLinking only has product/seller helpers, so
// this mirrors its openHoppiPath: custom scheme first, web as the fallback.
async function openHoppiBestEffort(): Promise<void> {
  try {
    if (await Linking.canOpenURL('hopenity://hoppi.live/')) {
      await Linking.openURL('hopenity://hoppi.live/');
      return;
    }
  } catch {
    /* fall through */
  }
  await Linking.openURL('https://hoppi.live/').catch(() => undefined);
}

type Props = CompositeScreenProps<
  BottomTabScreenProps<BottomTabNavigatorParamList, 'Menu'>,
  NativeStackScreenProps<RootStackNavigatorParamList>
>;

const MenuScreen: React.FC<Props> = ({ navigation }) => {
  const t = useT();
  const dispatch = useAppDispatch();
  const profile = useAppSelector(selectHopenityProfile);
  const token = useAppSelector(selectAuthToken);
  const activePage = useAppSelector(selectActivePage);
  const isVerified = !!profile?.isVerified;
  const { lang, setLang } = useLanguage();
  const { colors, isDark, toggleDarkMode } = useAppTheme();
  const [pages, setPages] = useState<OwnedPage[]>([]);
  const [pagesLoading, setPagesLoading] = useState(false);
  const [showSwitcher, setShowSwitcher] = useState(false);

  useEffect(() => {
    if (!token) return;
    setPagesLoading(true);
    fetchMyPages(token).then(p => {
      setPages(p);
      setPagesLoading(false);
    });
  }, [token]);

  const switchTo = (page: OwnedPage | null) => {
    dispatch(setActivePage(page));
    setShowSwitcher(false);
  };

  const currentName =
    activePage?.name ?? profile?.displayName ?? 'HopeChat User';
  const currentImage = activePage?.image ?? profile?.avatarUrl ?? null;

  const [logoutSheetVisible, setLogoutSheetVisible] = useState(false);

  const handleLogout = () => {
    setLogoutSheetVisible(true);
  };

  const confirmLogout = () => {
    setLogoutSheetVisible(false);
    performLogout(dispatch);
  };

  const ic = { size: 18, color: '#FFFFFF' };

  const styles = useMemo(
    () =>
      StyleSheet.create({
        container: { flex: 1, backgroundColor: colors.surface },
        profileCard: {
          marginHorizontal: 14,
          marginTop: 14,
          borderRadius: 22,
          backgroundColor: colors.cardBg,
          padding: 14,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
        },
        profileName: { fontSize: 17, fontWeight: '700', color: colors.textPrimary },
        profileSub: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
        switcherPanel: {
          marginHorizontal: 14,
          marginTop: 8,
          borderRadius: 22,
          backgroundColor: colors.cardBg,
          overflow: 'hidden',
        },
        switcherEmpty: {
          fontSize: 13,
          color: colors.textSecondary,
          textAlign: 'center',
          paddingVertical: 12,
        },
        family: { flexDirection: 'row', gap: 10, marginHorizontal: 14 },
        familyCard: {
          flex: 1,
          borderRadius: 20,
          backgroundColor: colors.cardBg,
          padding: 14,
          gap: 4,
        },
        familyName: { fontSize: 20, fontWeight: '800', letterSpacing: -0.6, color: colors.primary },
        familyNameHoppi: { fontSize: 18, fontWeight: '800', letterSpacing: -0.5, color: colors.textPrimary },
        familySub: { fontSize: 13, color: colors.textSecondary },
        langRow: { flexDirection: 'row', gap: 6 },
      }),
    [colors],
  );

  const pageRow = (page: OwnedPage | null) => {
    const active = page ? activePage?.id === page.id : !activePage;
    return (
      <Row
        key={page ? page.id : 'personal'}
        first={!page}
        title={page ? page.name : profile?.displayName ?? 'Personal'}
        subtitle={page ? 'Page' : 'Personal account'}
        onPress={() => switchTo(page)}
        chevron={false}
        icon={
          <Avatar
            source={
              (page ? page.image : profile?.avatarUrl)
                ? { uri: (page ? page.image : profile?.avatarUrl) as string }
                : IC_PROFILE
            }
            name={page ? page.name : profile?.displayName}
            size={32}
          />
        }
        right={
          active ? (
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary }} />
          ) : undefined
        }
      />
    );
  };

  return (
    <View style={styles.container}>
      <LargeTitleHeader title={t.menu} style={{ backgroundColor: colors.surface }} />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: 24 }}
      >
        <Pressable style={styles.profileCard} onPress={() => setShowSwitcher(v => !v)}>
          <Avatar
            source={currentImage ? { uri: currentImage } : IC_PROFILE}
            name={currentName}
            size={58}
          />
          <View style={{ flex: 1 }}>
            <Text style={styles.profileName} numberOfLines={1}>
              {currentName}
              {isVerified ? '  ✓' : ''}
            </Text>
            <Text style={styles.profileSub} numberOfLines={1}>
              {activePage ? 'Page · tap to switch' : 'Personal · tap to switch'}
            </Text>
          </View>
          <ChevronDown
            size={18}
            color={colors.textTertiary}
            style={{ transform: [{ rotate: showSwitcher ? '180deg' : '0deg' }] }}
          />
        </Pressable>

        {/* Account switcher panel */}
        {showSwitcher && (
          <View style={styles.switcherPanel}>
            {pageRow(null)}
            {pagesLoading && (
              <ActivityIndicator size="small" color={colors.primary} style={{ marginVertical: 8 }} />
            )}
            {pages.map(page => pageRow(page))}
            {!pagesLoading && pages.length === 0 && (
              <Text style={styles.switcherEmpty}>You don't have any pages yet.</Text>
            )}
          </View>
        )}

        <View style={{ height: 14 }} />
        <Group>
          <Row
            first
            iconBg="#FF9F0A"
            icon={<CalendarDays {...ic} />}
            title="My Bookings"
            onPress={() => navigation.navigate('MyBookings')}
          />
          <Row
            iconBg="#FF4E8C"
            icon={<Phone {...ic} />}
            title="Premium Calls"
            onPress={() => navigation.navigate('PremiumCallSetup')}
          />
          <Row
            iconBg="#C68A3E"
            icon={<Mail {...ic} />}
            title="চিঠি"
            onPress={() => navigation.navigate('Chirkut')}
          />
          <Row
            iconBg="#0A84FF"
            icon={<MessageCircleMore {...ic} />}
            title={t.message_requests_label}
            onPress={() => navigation.navigate('MessageRequests')}
          />
        </Group>

        <SectionLabel>For creators</SectionLabel>
        <Group>
          <Row
            first
            iconBg="#7C5CFF"
            icon={<Video {...ic} />}
            title="Your bookings today"
            subtitle="Dashboard for your calls"
            onPress={() => navigation.navigate('CreatorDashboard')}
          />
          <Row
            iconBg="#1FB37A"
            icon={<CalendarCheck {...ic} />}
            title="Booking rules"
            subtitle="Prices, hours and buffers"
            onPress={() => navigation.navigate('BookingRules')}
          />
          <Row
            iconBg="#FF4E8C"
            icon={<Phone {...ic} />}
            title="Premium call setup"
            onPress={() => navigation.navigate('PremiumCallSetup')}
          />
        </Group>

        <View style={{ height: 14 }} />
        <Group>
          {/* Call history has no backend source yet (GET /api/v2/calls is New):
              only shown with mock data, so release users never see an empty list that looks real. */}
          {V2_MOCKS_ENABLED ? (
            <Row
              first
              iconBg="#1FB37A"
              icon={<Phone {...ic} />}
              title="Calls"
              onPress={() => navigation.navigate('CallHistory')}
            />
          ) : null}
          <Row
            first={!V2_MOCKS_ENABLED}
            iconBg="#8E8E99"
            icon={<Archive {...ic} />}
            title={t.archive_label}
            onPress={() => navigation.navigate('Archive')}
          />
          {!activePage ? (
            <Row
              iconBg="#3A3A44"
              icon={<Ban {...ic} />}
              title={t.blocked_people}
              onPress={() => navigation.navigate('BlockedPeople')}
            />
          ) : null}
          <Row
            iconBg="#636366"
            icon={<Settings {...ic} />}
            title={t.settings}
            onPress={() => navigation.navigate('Settings')}
          />
        </Group>

        <SectionLabel>More</SectionLabel>
        <Group>
          <Row
            first
            iconBg="#FF9F0A"
            icon={<Bookmark {...ic} />}
            title="Saved messages"
            onPress={() => navigation.navigate('SavedMessages')}
          />
          <Row
            iconBg="#0A84FF"
            icon={<Clock {...ic} />}
            title="Scheduled"
            onPress={() => navigation.navigate('ScheduledMessages')}
          />
          <Row
            iconBg="#7C5CFF"
            icon={<AtSign {...ic} />}
            title="Mentions"
            onPress={() => navigation.navigate('Mentions')}
          />
          <Row
            iconBg="#1FB37A"
            icon={<Lock {...ic} />}
            title="Locked chats"
            onPress={() => navigation.navigate('ChatLockedChats')}
          />
          <Row
            iconBg="#636366"
            icon={<EyeOff {...ic} />}
            title="Hidden chats"
            onPress={() => navigation.navigate('HiddenChatsSettings')}
          />
          <Row
            iconBg="#FF4E8C"
            icon={<Zap {...ic} />}
            title="Quick replies"
            onPress={() => navigation.navigate('QuickReplies')}
          />
          <Row
            iconBg="#5E5CE6"
            icon={<Gauge {...ic} />}
            title="Data saver"
            onPress={() => navigation.navigate('DataSaver')}
          />
          <Row
            iconBg="#C68A3E"
            icon={<Smile {...ic} />}
            title="Sticker store"
            onPress={() => navigation.navigate('StickerStore')}
          />
          <Row
            iconBg="#FF453A"
            icon={<Megaphone {...ic} />}
            title="Ad preferences"
            onPress={() => navigation.navigate('AdPreferences')}
          />
        </Group>

        {/* Shop tools have no server yet, so release builds do not list them. */}
        {V2_MOCKS_ENABLED ? (
          <>
            <SectionLabel>Your shop (sample)</SectionLabel>
            <Group>
              <Row first iconBg="#1FB37A" icon={<MessageCircleMore {...ic} />} title="Shop inbox" onPress={() => navigation.navigate('SellerInbox')} />
              <Row iconBg="#FF9F0A" icon={<Megaphone {...ic} />} title="Advertise your shop" subtitle="Click-to-chat ads" onPress={() => navigation.navigate('ShopCampaigns')} />
              <Row iconBg="#636366" icon={<Clock {...ic} />} title="Away message and hours" onPress={() => navigation.navigate('ShopAwayHours')} />
              <Row iconBg="#FF4E8C" icon={<Zap {...ic} />} title="Chat with a shop" subtitle="See it as a customer" onPress={() => navigation.navigate('ShopChatSample', { as: 'customer' })} />
            </Group>
          </>
        ) : null}

        <SectionLabel>More from Hopenity</SectionLabel>
        <View style={styles.family}>
          <Pressable
            style={styles.familyCard}
            onPress={() => void openHopenityBestEffort().catch(() => undefined)}
          >
            <Text style={styles.familyName}>Hopenity</Text>
            <Text style={styles.familySub}>
              {activePage ? 'Followers, Feed, Circle' : 'Feed, Feels, Circle'}
            </Text>
          </Pressable>
          <Pressable style={styles.familyCard} onPress={() => void openHoppiBestEffort()}>
            <Text style={styles.familyNameHoppi}>hoppi</Text>
            <Text style={styles.familySub}>Shop and sell</Text>
          </Pressable>
        </View>

        <SectionLabel>Preferences</SectionLabel>
        <Group>
          <Row
            first
            iconBg="#5E5CE6"
            icon={<Moon {...ic} />}
            title="Dark mode"
            toggle={{ value: isDark, onChange: () => toggleDarkMode() }}
          />
          <Row
            iconBg="#0A84FF"
            icon={<Globe {...ic} />}
            title={t.language}
            chevron={false}
            right={
              <View style={styles.langRow}>
                {(['en', 'bn'] as const).map(option => (
                  <Chip
                    key={option}
                    label={option === 'en' ? t.english : t.bangla}
                    active={lang === option}
                    onPress={() => setLang(option)}
                  />
                ))}
              </View>
            }
          />
        </Group>

        <View style={{ height: 14 }} />
        <Group>
          <Row
            first
            iconBg={colors.error}
            icon={<LogOut {...ic} />}
            title={t.logout}
            destructive
            chevron={false}
            onPress={handleLogout}
          />
        </Group>
      </ScrollView>

      <ConfirmSheet
        visible={logoutSheetVisible}
        title={t.logout_confirm_title}
        message={t.logout_confirm_message}
        confirmLabel={t.logout}
        cancelLabel={t.cancel}
        destructive
        onConfirm={confirmLogout}
        onCancel={() => setLogoutSheetVisible(false)}
      />
    </View>
  );
};

export default MenuScreen;

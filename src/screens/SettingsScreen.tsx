import { useSyncExternalStore } from 'react';
import React from 'react';
import { Linking, ScrollView, View } from 'react-native';
import {
  Archive,
  Ban,
  Bell,
  CheckCheck,
  CircleDot,
  KeyRound,
  Lock,
  FileText,
  Image as ImageIcon,
  LogOut,
  Phone,
  Flag,
  QrCode,
  UsersRound,
} from 'lucide-react-native';
import { historyState, onHistoryState, type HistoryState } from '../services/e2ee/archive';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { IC_PROFILE } from '../assets';
import { RootStackNavigatorParamList } from '../types/navigators';
import { useAppDispatch, useAppSelector } from '../hooks/redux';
import {
  selectActivePage,
  selectAuthToken,
  selectHopenityProfile,
} from '../redux/features/auth/authSlice';
import { fetchPageAllowCalls, setPageAllowCalls } from '../services/pageService';
import {
  fetchAllowCalls,
  fetchPrivacyToggles,
  patchAllowCalls,
  patchPrivacyToggles,
  type GroupAdds,
} from '../services/userSettingsService';
import { useT } from '../hooks/useT';
import { useLanguage } from '../context/LanguageContext';
import { qrCopy } from '../i18n/qrCopy';
import { performLogout } from '../services/logout';
import LogoutSheet from '../components/LogoutSheet';
import { useColors } from '../context/ThemeContext';
import { Avatar, Group, NavHeader, Row, SectionLabel } from '../ui';

const HISTORY_TEXT: Record<HistoryState, string> = {
  on: 'On, protected by your password',
  device: 'On, through iCloud Keychain',
  unset: 'Keep your messages when you change phones',
  locked: 'Enter your backup password to see earlier messages',
  waiting: 'Earlier messages are on your other phone',
};

type Props = NativeStackScreenProps<RootStackNavigatorParamList, 'Settings'>;

const SettingsScreen: React.FC<Props> = ({ navigation }) => {
  const history = useSyncExternalStore(onHistoryState, historyState);
  const t = useT();
  const qr = qrCopy(useLanguage().lang);
  const dispatch = useAppDispatch();
  const profile = useAppSelector(selectHopenityProfile);
  const activePage = useAppSelector(selectActivePage);
  const authToken = useAppSelector(selectAuthToken);

  // Personal: whether anyone may call this user at all.
  const [allowCalls, setAllowCalls] = React.useState<boolean | null>(null);
  React.useEffect(() => {
    if (!authToken || activePage) {
      setAllowCalls(null);
      return;
    }
    let cancelled = false;
    void fetchAllowCalls(authToken).then(v => {
      if (!cancelled) setAllowCalls(v);
    });
    return () => {
      cancelled = true;
    };
  }, [authToken, activePage]);

  // Page-only: whether people may call this page. Loaded when the setting is
  // actually visible, so personal mode makes no extra request.
  const [pageCallsOn, setPageCallsOn] = React.useState<boolean | null>(null);
  React.useEffect(() => {
    if (!activePage?.id || !authToken) {
      setPageCallsOn(null);
      return;
    }
    let cancelled = false;
    void fetchPageAllowCalls(authToken, String(activePage.id)).then(v => {
      if (!cancelled) setPageCallsOn(v);
    });
    return () => {
      cancelled = true;
    };
  }, [activePage?.id, authToken]);
  // Personal only. Hidden until the server answers, so the switch never shows a guess.
  const [activeStatus, setActiveStatus] = React.useState<boolean | null>(null);
  const [groupAdds, setGroupAdds] = React.useState<GroupAdds | null>(null);
  // Read again on return: "Who can add me to groups" is changed on its own screen.
  useFocusEffect(React.useCallback(() => {
    if (!authToken || activePage) {
      setActiveStatus(null);
      setGroupAdds(null);
      return undefined;
    }
    let cancelled = false;
    void fetchPrivacyToggles(authToken).then(v => {
      if (cancelled || !v) return;
      setActiveStatus(v.showActiveStatus);
      setGroupAdds(v.groupAdds);
    });
    return () => {
      cancelled = true;
    };
  }, [authToken, activePage]));
  const colors = useColors();

  const [logoutSheetVisible, setLogoutSheetVisible] = React.useState(false);

  const handleLogout = () => {
    setLogoutSheetVisible(true);
  };

  const confirmLogout = (removeFromDevice: boolean) => {
    setLogoutSheetVisible(false);
    if (navigation.canGoBack()) navigation.goBack();
    setTimeout(() => performLogout(dispatch, { removeFromDevice }), 50);
  };

  const onAllowCalls = (v: boolean) => {
    if (!authToken) return;
    const previous = allowCalls;
    setAllowCalls(v); // optimistic
    void patchAllowCalls(authToken, v).then(ok => {
      if (!ok) setAllowCalls(previous ?? true);
    });
  };

  const onActiveStatus = (v: boolean) => {
    if (!authToken) return;
    setActiveStatus(v); // optimistic
    void patchPrivacyToggles(authToken, { showActiveStatus: v }).then(ok => {
      if (!ok) setActiveStatus(!v);
    });
  };

  const onPageCalls = (v: boolean) => {
    if (!activePage?.id || !authToken) return;
    const previous = pageCallsOn;
    setPageCallsOn(v); // optimistic
    void setPageAllowCalls(authToken, String(activePage.id), v).then(ok => {
      if (!ok) setPageCallsOn(previous ?? true);
    });
  };

  const tile = (bg: string, icon: React.ReactNode) => ({ iconBg: bg, icon });
  const ic = { size: 18, color: '#FFFFFF' };

  const showPersonalCalls = !activePage && allowCalls !== null;
  const showPageCalls = !!activePage && pageCallsOn !== null;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <NavHeader title={t.settings} onBack={() => navigation.goBack()} />

      <ScrollView showsVerticalScrollIndicator={false}>
        {/*
          Identity header. In page mode this MUST show the page, not the
          operator: Settings is where you confirm who you are acting as, and
          showing the personal profile while every setting below applies to the
          page is how someone changes the wrong account's settings.
        */}
        <Group style={{ marginTop: 14, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <Avatar
            source={
              activePage
                ? activePage.image
                  ? { uri: activePage.image }
                  : IC_PROFILE
                : profile?.avatarUrl
                  ? { uri: profile.avatarUrl }
                  : IC_PROFILE
            }
            name={activePage ? activePage.name : profile?.displayName}
            size={58}
          />
          <View style={{ flex: 1, marginLeft: -8 }}>
            <Row
              first
              title={
                activePage
                  ? activePage.name || 'Page'
                  : profile?.displayName ?? 'HopeChat User'
              }
              subtitle={activePage ? 'Page · you are acting as this page' : t.hopenity_account}
            />
          </View>
        </Group>

        {!activePage ? (
          <Group style={{ marginTop: 12 }}>
            <Row first {...tile('#3A3A44', <QrCode {...ic} />)} title={qr.myCode} subtitle={qr.myCodeSub} onPress={() => navigation.navigate('QrCode')} />
          </Group>
        ) : null}

        {/* Privacy first: it is what people come to Settings for. */}
        <SectionLabel>Privacy</SectionLabel>
        <Group>
          {/* Personal mode only — off means nobody can call you; the server
              refuses the invite, so it does not rely on the caller's build. */}
          {showPersonalCalls ? (
            <Row
              first
              {...tile('#0A84FF', <Phone {...ic} />)}
              title="Allow Incoming Calls"
              subtitle={
                allowCalls
                  ? 'People you can message can call you'
                  : 'Calling is off — no one can call you'
              }
              toggle={{ value: allowCalls !== false, onChange: onAllowCalls }}
            />
          ) : null}
          {/* Page mode only — text-only support pages can switch calling off. */}
          {showPageCalls ? (
            <Row
              first
              {...tile('#0A84FF', <Phone {...ic} />)}
              title="Allow Calls to This Page"
              subtitle={
                pageCallsOn
                  ? 'People can call this page from chat'
                  : 'Calling is off — the call buttons are hidden for visitors'
              }
              toggle={{ value: pageCallsOn !== false, onChange: onPageCalls }}
            />
          ) : null}
          {/* Devices and sessions: personal account only. */}
          {!activePage ? (
            <Row
              first={!showPersonalCalls}
              {...tile('#1FB37A', <KeyRound {...ic} />)}
              title="Devices and Sessions"
              onPress={() => navigation.navigate('Devices')}
            />
          ) : null}
          {!activePage ? (
            <Row
              {...tile('#FF4E8C', <Lock {...ic} />)}
              title="Message Backup"
              subtitle={HISTORY_TEXT[history ?? 'unset']}
              onPress={() => navigation.navigate('EncryptionSetup')}
            />
          ) : null}
          {!activePage ? (
            <Row
              {...tile('#0A84FF', <CheckCheck {...ic} />)}
              title="Read Receipts"
              onPress={() => navigation.navigate('ReadReceipts')}
            />
          ) : null}
          {!activePage && activeStatus !== null ? (
            <Row
              {...tile('#1FB37A', <CircleDot {...ic} />)}
              title="Active Status"
              subtitle={
                activeStatus
                  ? 'People you chat with can see when you are online'
                  : 'Your online and last seen are hidden'
              }
              toggle={{ value: activeStatus, onChange: onActiveStatus }}
            />
          ) : null}
          {!activePage && groupAdds ? (
            <Row
              {...tile('#7C5CFF', <UsersRound {...ic} />)}
              title="Who Can Add Me to Groups"
              subtitle={groupAdds === 'ASK' ? 'Ask me first' : 'Friends'}
              onPress={() => navigation.navigate('GroupAdds')}
            />
          ) : null}
          {/* Typing indicator, Who can message me, Chat lock,
              Hidden chats: hidden until the backend ships them / later phases. */}
          {/* Personal-only: the blocked list belongs to the operator's own
              account, so it is hidden while acting as a page. */}
          {!activePage ? (
            <Row
              {...tile('#3A3A44', <Ban {...ic} />)}
              title={t.blocked_people}
              subtitle={t.blocked_people_sub}
              onPress={() => navigation.navigate('BlockedPeople')}
            />
          ) : null}
        </Group>

        <SectionLabel>Notifications</SectionLabel>
        <Group>
          <Row
            first
            {...tile('#FF3B4E', <Bell {...ic} />)}
            title="Notifications & Sounds"
            onPress={() => navigation.navigate('NotificationsSounds')}
          />
          {/* Quiet hours: hidden until the backend adds the settings field (backend guide §9). */}
        </Group>

        <SectionLabel>Chats</SectionLabel>
        <Group>
          <Row
            first
            {...tile('#FF9F0A', <ImageIcon {...ic} />)}
            title={t.auto_save}
            onPress={() => navigation.navigate('AutoSavePhotos')}
          />
          <Row
            {...tile('#8E8E99', <Archive {...ic} />)}
            title="Data and Storage"
            onPress={() => navigation.navigate('Storage')}
          />
          {/* Appearance lives in its own screen; Data saver and Quick replies are
              later phases: no dead rows until they ship. */}
        </Group>

        <SectionLabel>Help</SectionLabel>
        <Group>
          <Row
            first
            {...tile('#8E8E99', <Flag {...ic} />)}
            title={t.report_problem}
            onPress={() => navigation.navigate('ReportProblem')}
          />
          <Row
            {...tile('#636366', <FileText {...ic} />)}
            title={t.privacy_policy}
            subtitle="hopechat.chat/privacy-policy"
            onPress={() => Linking.openURL('https://hopechat.chat/privacy-policy/')}
          />
        </Group>

        <View style={{ height: 18 }} />
        <Group>
          <Row
            first
            {...tile(colors.error, <LogOut {...ic} />)}
            title={t.logout}
            destructive
            chevron={false}
            onPress={handleLogout}
          />
        </Group>

        <View style={{ height: 40 }} />
      </ScrollView>

      <LogoutSheet
        visible={logoutSheetVisible}
        onConfirm={confirmLogout}
        onClose={() => setLogoutSheetVisible(false)}
      />
    </View>
  );
};

export default SettingsScreen;

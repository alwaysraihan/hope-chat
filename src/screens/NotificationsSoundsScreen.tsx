import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Bell, Eye, Heart, Phone, Volume2 } from 'lucide-react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';

import { useColors } from '../context/ThemeContext';
import { RootStackNavigatorParamList } from '../types/navigators';
import { getNotifPrefs, setNotifPrefs } from '../services/chatPrefs';
import {
  getInAppSounds,
  getLockScreenPreviews,
  setInAppSounds,
  setLockScreenPreviews,
} from '../services/v2/notifPrefs';
import { useT } from '../hooks/useT';
import { Footnote } from '../components/settings/parts';
import { Group, NavHeader, Row } from '../ui';

type Props = NativeStackScreenProps<RootStackNavigatorParamList, 'NotificationsSounds'>;

import { syncNotificationPreviews } from '../services/notifications/notificationShared';
const NotificationsSoundsScreen: React.FC<Props> = ({ navigation }) => {
  const colors = useColors();
  const t = useT();
  const [sounds, setSounds] = useState(() => getInAppSounds());
  const [prefs, setPrefsState] = useState(() => getNotifPrefs());
  const [previews, setPreviews] = useState(() => getLockScreenPreviews());

  const toggle = (key: keyof typeof prefs) => {
    const next = { ...prefs, [key]: !prefs[key] };
    setPrefsState(next);
    setNotifPrefs(next);
  };
  const onPreviews = (v: boolean) => {
    setPreviews(v);
    setLockScreenPreviews(v);
    // iOS banners are rewritten by the extension, which reads this from the App Group.
    void syncNotificationPreviews(v);
  };

  const onSounds = (v: boolean) => {
    setSounds(v);
    setInAppSounds(v);
  };

  const ic = { size: 18, color: '#FFFFFF' };
  const off = !prefs.enabled;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <NavHeader title="Notifications & sounds" onBack={() => navigation.goBack()} />
      <ScrollView showsVerticalScrollIndicator={false}>
        <View style={{ height: 14 }} />
        <Group>
          <Row
            first
            iconBg="#FF3B4E"
            icon={<Bell {...ic} />}
            title="Message notifications"
            toggle={{ value: prefs.enabled, onChange: () => toggle('enabled') }}
          />
          <Row
            iconBg="#8E8E99"
            icon={<Eye {...ic} />}
            title="Show previews on lock screen"
            subtitle="Off keeps messages private at a glance"
            toggle={{ value: previews, onChange: onPreviews }}
          />
          <Row
            iconBg="#FF9F0A"
            icon={<Heart {...ic} />}
            title="Reactions"
            subtitle="When someone reacts to your message"
            toggle={{ value: prefs.enabled && prefs.reactions, onChange: () => toggle('reactions'), disabled: off }}
          />
          <Row
            iconBg="#1FB37A"
            icon={<Phone {...ic} />}
            title="Calls"
            subtitle="Incoming audio and video calls"
            toggle={{ value: prefs.enabled && prefs.calls, onChange: () => toggle('calls'), disabled: off }}
          />
          <Row
            iconBg="#FF4E8C"
            icon={<Volume2 {...ic} />}
            title={t.in_app_sounds}
            subtitle={t.in_app_sounds_sub}
            toggle={{ value: sounds, onChange: onSounds }}
          />
        </Group>
        <Footnote>
          With previews off, a glance at your phone shows “New message” rather than the words. Per-chat muting is
          in the long-press menu on any conversation.
        </Footnote>
        <View style={{ height: 40 }} />
      </ScrollView>
    </View>
  );
};

export default NotificationsSoundsScreen;

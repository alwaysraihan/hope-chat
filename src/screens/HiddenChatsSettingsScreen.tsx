import React from 'react';
import { ScrollView, View } from 'react-native';
import { Bell, Check, EyeOff, HelpCircle, KeyRound, ScanFace, Vibrate } from 'lucide-react-native';
import { useColors } from '../context/ThemeContext';
import { Group, NavHeader, Row, SectionLabel } from '../ui';
import { Footnote } from '../components/settings/parts';
import { Segments, TextLink } from '../components/privacy/parts';
import { Toast } from '../components/Toast';
import { useBiometrics } from '../components/privacy/useBiometrics';
import {
  AUTO_HIDE_OPTIONS, BIOMETRIC_UNAVAILABLE_TEXT, HIDDEN_BIO_KEY, NOTIFICATION_PENDING_TEXT, disableBiometric, enableBiometric, getHiddenSettings, hasSecretCode, updateHiddenSettings, usePrivacyVersion,
} from '../services/v2/chatLock';

type Props = { navigation: any };

/** Route 'HiddenChatsSettings'. Shake and Face ID rows are live; Face ID is disabled with the reason when the device has none. */
export default function HiddenChatsSettingsScreen({ navigation }: Props) {
  const c = useColors();
  usePrivacyVersion();
  const s = getHiddenSettings();
  const hasCode = hasSecretCode();
  const bio = useBiometrics();
  const toggleBio = async (on: boolean) => {
    if (on) {
      if (await enableBiometric(HIDDEN_BIO_KEY)) updateHiddenSettings({ faceId: true });
      else Toast.info("Couldn't turn on " + bio.label + '.');
    } else {
      await disableBiometric(HIDDEN_BIO_KEY);
      updateHiddenSettings({ faceId: false });
    }
  };
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <NavHeader title="Hidden chats" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        <Group>
          <Row first icon={<EyeOff size={18} color="#fff" />} iconBg="#7C5CFF" title="Open hidden chats now" subtitle={hasCode ? 'Button alternative to the shake' : 'Set a secret code first by hiding a chat'} onPress={hasCode ? () => navigation.navigate('HiddenChats') : undefined} />
        </Group>
        <SectionLabel>Shake to reveal</SectionLabel>
        <Group>
          <Row first icon={<Vibrate size={18} color="#fff" />} iconBg="#7C5CFF" title="Shake to reveal" subtitle="Shake the phone on Chats to open hidden chats" toggle={{ value: s.shake, onChange: v => updateHiddenSettings({ shake: v }) }} />
        </Group>
        <SectionLabel>Sensitivity</SectionLabel>
        <Segments value={s.sensitivity} onChange={v => updateHiddenSettings({ sensitivity: v as typeof s.sensitivity })} options={[{ value: 'gentle', label: 'Gentle' }, { value: 'medium', label: 'Medium' }, { value: 'firm', label: 'Firm' }]} />
        <Footnote>Gentle reacts to a light shake. Firm avoids accidental reveals in a bag or on a bike.</Footnote>
        <View style={{ alignItems: 'center' }}>
          <TextLink underline label="Test it" onPress={() => navigation.navigate('HiddenChatsIntro', { mode: 'practice' })} />
        </View>
        <SectionLabel>Hide again</SectionLabel>
        <Group>
          {AUTO_HIDE_OPTIONS.map((o, i) => (
            <Row key={o.value} first={i === 0} title={o.label} subtitle={o.hint} chevron={false} onPress={() => updateHiddenSettings({ autoHideSec: o.value })} right={s.autoHideSec === o.value ? <Check size={20} color={c.primaryStrong} /> : undefined} />
          ))}
        </Group>
        <SectionLabel>Protection</SectionLabel>
        <Group>
          <Row first icon={<ScanFace size={18} color="#fff" />} iconBg="#0A84FF" title={`${bio.label[0].toUpperCase() + bio.label.slice(1)} to reveal`} subtitle={bio.available ? 'Asked before a shake opens hidden chats' : bio.ready ? BIOMETRIC_UNAVAILABLE_TEXT : undefined} toggle={{ value: s.faceId && bio.available, onChange: v => void toggleBio(v), disabled: !bio.available }} />
          <Row icon={<Bell size={18} color="#fff" />} iconBg="#FF3B4E" title="Remind me of new messages" subtitle={`A plain “New message”, no name. ${NOTIFICATION_PENDING_TEXT}`} toggle={{ value: s.remind, onChange: v => updateHiddenSettings({ remind: v }) }} />
        </Group>
        <SectionLabel>Secret code</SectionLabel>
        <Group>
          <Row first icon={<KeyRound size={18} color="#fff" />} iconBg="#1FB37A" title={hasCode ? 'Change secret code' : 'Set secret code'} onPress={() => navigation.navigate('HiddenChatsIntro', { mode: 'code' })} />
          <Row icon={<HelpCircle size={18} color="#fff" />} iconBg="#8E8E99" title="Forgot secret code" onPress={() => navigation.navigate('ChatLockReset', { kind: 'hidden' })} />
        </Group>
        <Footnote>This is a screen lock, not extra encryption. If Reduce Motion is on, nothing slides or wobbles.</Footnote>
      </ScrollView>
    </View>
  );
}

import React, { useState } from 'react';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { Text, TextInput, View } from 'react-native';
import { Check, Eye, EyeOff, Info, KeyRound, LockOpen } from 'lucide-react-native';
import { useColors } from '../context/ThemeContext';
import { Button, Group, NavHeader, Row, SectionLabel, type } from '../ui';
import { Dialog } from '../components/AppDialog';
import { BottomBar, Hero, Note, TextLink } from '../components/privacy/parts';
import { PressableIcon } from '../components/privacy/PressableIcon';
import {
  clearSecretCodeAndUnhideAll, lockedChatIds, removeAllChatLocks, removeChatLock, verifyAccountPassword,
} from '../services/v2/chatLock';

type Props = {
  navigation: any;
  route: { params: { kind: 'chat'; chatId: string; chatName: string } | { kind: 'hidden' } };
};

/**
 * Route 'ChatLockReset': Forgot passcode (kind 'chat') and Forgot secret code (kind 'hidden').
 * Proves the account password with the real login endpoint, then clears only the on-device lock.
 * No message is ever deleted.
 */
export default function ChatLockResetScreen({ navigation, route }: Props) {
  const c = useColors();
  const p = route.params;
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [scopeAll, setScopeAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const hidden = p.kind === 'hidden';
  const total = lockedChatIds().length;

  const submit = async () => {
    setBusy(true);
    setError('');
    const r = await verifyAccountPassword(identifier, password);
    setBusy(false);
    if (!r.ok) return setError(r.message ?? "That password didn't match.");
    if (hidden) clearSecretCodeAndUnhideAll();
    else if (scopeAll) removeAllChatLocks();
    else removeChatLock(p.chatId);
    setDone(true);
  };

  if (done) {
    return (
      <View style={{ flex: 1, backgroundColor: c.cardBg }}>
        <NavHeader background={c.cardBg} />
        <Hero
          size="lg"
          icon={hidden ? <Eye size={46} color={c.primaryStrong} /> : <LockOpen size={46} color={c.primaryStrong} />}
          title={hidden ? 'Secret code cleared' : 'Lock removed'}
          body={hidden ? 'Your hidden chats are back in your chat list. Nothing was deleted.' : `${scopeAll ? 'Your locked chats are' : `${(p as any).chatName}'s chat is`} open again. All your messages are here.`}
        />
        <View style={{ flex: 1 }} />
        <BottomBar>
          {!hidden && !scopeAll ? <Button title="Set a new passcode" onPress={() => navigation.replace('ChatLockSetup', { chatId: (p as any).chatId, chatName: (p as any).chatName, mode: 'new' })} /> : null}
          <Button title={hidden || scopeAll ? 'Done' : 'Not now'} variant={hidden || scopeAll ? 'primary' : 'secondary'} onPress={() => navigation.popToTop()} />
        </BottomBar>
      </View>
    );
  }

  const field = { height: 48, borderRadius: 12, backgroundColor: c.surface, paddingHorizontal: 14, color: c.textPrimary, fontSize: 16 } as const;
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <NavHeader title={hidden ? 'Forgot secret code' : 'Forgot passcode'} onBack={() => navigation.goBack()} />
      <KeyboardAwareScrollView bottomOffset={24} keyboardShouldPersistTaps="handled">
        <Hero tint={c.cardBg} icon={<KeyRound size={30} color={c.primaryStrong} />} title="Reset with your password" body="Use the password you sign in to HopeChat with." />
        <Note grouped title="What happens" icon={<Info size={20} color={c.textPrimary} />}>
          {hidden
            ? 'Your secret code is cleared. Hidden chats move back to your chat list. Nothing is deleted. You can hide them again with a new code.'
            : 'The lock on this chat is removed. No messages are deleted. You can set a new passcode straight after. A password can reset it because this is a screen lock, not extra encryption.'}
        </Note>
        {!hidden && total > 1 ? (
          <>
            <SectionLabel>Reset</SectionLabel>
            <Group>
              <Row first title={`Only ${(p as any).chatName}`} subtitle="Recommended" onPress={() => setScopeAll(false)} right={!scopeAll ? <Check size={20} color={c.primaryStrong} /> : undefined} chevron={false} />
              <Row title="All locked chats" subtitle={`${total} chats`} onPress={() => setScopeAll(true)} right={scopeAll ? <Check size={20} color={c.primaryStrong} /> : undefined} chevron={false} />
            </Group>
          </>
        ) : null}
        <View style={{ paddingHorizontal: 20, paddingTop: 18, gap: 10 }}>
          <TextInput value={identifier} onChangeText={setIdentifier} placeholder="Email or phone" placeholderTextColor={c.placeholder} autoCapitalize="none" keyboardType="email-address" accessibilityLabel="Email or phone" style={field} />
          <View style={{ justifyContent: 'center' }}>
            <TextInput value={password} onChangeText={setPassword} placeholder="HopeChat password" placeholderTextColor={c.placeholder} secureTextEntry={!show} autoCapitalize="none" accessibilityLabel="HopeChat password" style={[field, { paddingRight: 52 }]} />
            <PressableIcon label={show ? 'Hide password' : 'Show password'} onPress={() => setShow(s => !s)} icon={show ? <EyeOff size={20} color={c.textSecondary} /> : <Eye size={20} color={c.textSecondary} />} />
          </View>
          {error ? (
            <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <Info size={18} color={c.error} />
              <Text style={[type.sub, { color: c.error, flex: 1 }]}>{error}</Text>
            </View>
          ) : null}
        </View>
      </KeyboardAwareScrollView>
      <BottomBar>
        <Button title={hidden ? 'Reset and show my chats' : 'Reset lock'} loading={busy} disabled={!identifier.trim() || !password} onPress={submit} />
        <TextLink label="I forgot my password too" onPress={() => Dialog.alert('Forgot your password?', 'Use "Forgot password" on the HopeChat sign-in screen to reset it, then come back here.')} />
      </BottomBar>
    </View>
  );
}

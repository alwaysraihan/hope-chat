/**
 * Encryption passphrase: first-time setup, and unlock on a new device.
 *
 * This screen carries the single most consequential warning in the app, so it
 * says it plainly rather than burying it: LOSE THE PASSPHRASE AND THE HISTORY
 * IS GONE. There is deliberately no reset — anything the server could reset,
 * the server could decrypt, which would defeat the point of encrypting at all.
 *
 * The recovery code exists precisely so that warning is survivable. It is shown
 * ONCE, because the only copy that can be shown is the one held in memory right
 * now: the server stores it wrapped, and cannot reproduce it.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar, Group, NavHeader, Row, SectionLabel } from '../ui';
import { useNavigation } from '@react-navigation/native';

import { useAppSelector } from '../hooks/redux';
import { selectAuthToken } from '../redux/features/auth/authSlice';
import { useAppTheme } from '../context/ThemeContext';
import { Button } from '../ui';
import { Toast } from '../components/Toast';
import { createVault, fetchVault, openVault, putVault, vaultKeyId, type VaultBlob } from '../services/e2ee/masterKey';
import { historyKey, historyState, keyIdOf, keyToProtect, useHistoryKey as saveHistoryKey } from '../services/e2ee/archive';

import { Dialog } from '../components/AppDialog';
type Mode = 'loading' | 'offline' | 'on' | 'waiting' | 'setup' | 'unlock' | 'recovery' | 'show-code';

const MIN_PASSPHRASE = 8;

export const EncryptionSetupScreen: React.FC = () => {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { colors } = useAppTheme();
  const token = useAppSelector(selectAuthToken);

  const [mode, setMode] = useState<Mode>('loading');
  const [vault, setVault] = useState<VaultBlob | null>(null);
  const [passphrase, setPassphrase] = useState('');
  const [confirm, setConfirm] = useState('');
  const [recoveryInput, setRecoveryInput] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!token) return;
    setMode('loading');
    const existing = await fetchVault(token);
    if (existing === undefined) return setMode('offline');
    setVault(existing);
    const key = historyKey();
    if (existing) setMode(key && keyIdOf(key) === vaultKeyId(existing) ? 'on' : 'unlock');
    else setMode(historyState() === 'waiting' ? 'waiting' : 'setup');
  }, [token]);
  useEffect(() => void load(), [load]);

  const handleSetup = useCallback(async () => {
    if (passphrase.length < MIN_PASSPHRASE) {
      Toast.error(`Use at least ${MIN_PASSPHRASE} characters.`);
      return;
    }
    if (passphrase !== confirm) {
      Toast.error('The two passphrases do not match.');
      return;
    }
    if (!token) return;
    setBusy(true);
    try {
      const key = keyToProtect();
      const created = await createVault(key, keyIdOf(key), passphrase);
      if (!(await putVault(token, created.vault))) {
        Toast.error('Could not save. Check your connection and try again.');
        return;
      }
      void saveHistoryKey(key);
      setRecoveryCode(created.recoveryCode);
      setMode('show-code');
    } catch {
      Toast.error('Could not save. Try again.');
    } finally {
      setBusy(false);
    }
  }, [passphrase, confirm, token]);

  const handleUnlock = useCallback(
    async (viaRecovery: boolean) => {
      if (!vault) return;
      setBusy(true);
      try {
        const key = await openVault(vault, viaRecovery ? recoveryInput : passphrase, viaRecovery ? 'recovery' : 'passphrase');
        if (!key) {
          Toast.error(viaRecovery ? 'That recovery code is not correct.' : 'That passphrase is not correct.');
          return;
        }
        const restored = await saveHistoryKey(key);
        if (restored < 0) Toast.info('Unlocked. Your earlier messages will load when you are back online.');
        else Toast.success(restored > 0 ? `${restored} messages are back.` : 'Messages unlocked.');
        navigation.goBack();
      } catch {
        Toast.error('Something went wrong. Try again.');
      } finally {
        setBusy(false);
      }
    },
    [vault, passphrase, recoveryInput, navigation],
  );

  const s = styles(colors);

  if (mode === 'loading') {
    return (
      <View style={[s.center, { backgroundColor: colors.cardBg }]}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  if (mode === 'on' || mode === 'waiting' || mode === 'offline') {
    const [title, body, action] =
      mode === 'on'
        ? ['Your messages are saved', 'On a new phone, sign in and enter your passphrase to see your encrypted messages again.', 'Change passphrase']
        : mode === 'waiting'
          ? ['Earlier messages are on your other phone', 'Open HopeChat there, go to Settings, then Message backup, and set a passphrase. Then come back here.', 'Check again']
          : ['No connection', 'Connect to the internet and try again.', 'Try again'];
    return (
      <ScrollView style={[s.wrap, { paddingTop: insets.top + 24, backgroundColor: colors.cardBg }]} contentContainerStyle={s.content}>
        <Text style={s.title}>{title}</Text>
        <Text style={s.body}>{body}</Text>
        <Button title={action!} style={s.primary} onPress={() => (mode === 'on' ? setMode('setup') : void load())} />
        {mode === 'waiting' ? (
          <TouchableOpacity
            onPress={() =>
              Dialog.alert(
                "Don't have the other phone?",
                'Encrypted messages from before today stay unreadable here. New messages will be saved.',
                [{ text: 'Cancel', style: 'cancel' }, { text: 'Continue', onPress: () => setMode('setup') }],
              )
            }
          >
            <Text style={s.link}>I don't have the other phone</Text>
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={s.link}>Close</Text>
        </TouchableOpacity>
      </ScrollView>
    );
  }

  if (mode === 'show-code') {
    return (
      <ScrollView
        style={[s.wrap, { paddingTop: insets.top + 24, backgroundColor: colors.cardBg }]}
        contentContainerStyle={s.content}>
        <Text style={s.title}>Save your recovery code</Text>
        <Text style={s.body}>
          If you ever forget your passphrase, this code is the only way back into
          your messages. Write it down and keep it somewhere safe.
        </Text>
        <View style={s.codeBox}>
          <Text style={s.code} selectable>
            {recoveryCode}
          </Text>
        </View>
        <Text style={s.warn}>
          We can't show this code again. Without it or your passphrase, your earlier
          encrypted messages can't be opened on a new phone.
        </Text>
        <Button
          title="I've saved it"
          style={s.primary}
          onPress={() =>
            Dialog.alert(
              'Saved your code?',
              'You will not be able to see it again.',
              [
                { text: 'Not yet', style: 'cancel' },
                { text: "I've saved it", onPress: () => navigation.goBack() },
              ],
            )
          }
        />
      </ScrollView>
    );
  }

  const isSetup = mode === 'setup';
  const isRecovery = mode === 'recovery';

  return (
    <View style={{ flex: 1, backgroundColor: colors.cardBg }}>
    <NavHeader title="Message backup" background={colors.cardBg} onBack={() => navigation.goBack()} />
    <KeyboardAwareScrollView bottomOffset={24}
      style={[s.wrap, { paddingTop: 12, backgroundColor: colors.cardBg }]}
      contentContainerStyle={s.content}
      keyboardShouldPersistTaps="handled">
      <Text style={s.title}>
        {isSetup ? 'Keep your messages' : isRecovery ? 'Use your recovery code' : 'Unlock your messages'}
      </Text>
      <Text style={s.body}>
        {isSetup
          ? historyState() === 'device'
            ? 'Your messages are already saved, locked, for your iPhones that use the same iCloud account. Choose a passphrase to also open them on an Android phone, or without iCloud.'
            : 'Only you and the people you chat with can read your encrypted messages. Choose a passphrase to see them again when you sign in on a new phone.'
          : isRecovery
            ? 'Enter the 48-digit code you saved when you set up encryption.'
            : 'Enter your passphrase to decrypt your message history on this device.'}
      </Text>

      {isRecovery ? (
        <TextInput
          value={recoveryInput}
          onChangeText={setRecoveryInput}
          placeholder="0000-0000-0000-…"
          placeholderTextColor={colors.textSecondary}
          style={s.input}
          autoCapitalize="none"
          autoCorrect={false}
        />
      ) : (
        <>
          <TextInput
            value={passphrase}
            onChangeText={setPassphrase}
            placeholder="Passphrase"
            placeholderTextColor={colors.textSecondary}
            style={s.input}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
          />
          {isSetup ? (
            <TextInput
              value={confirm}
              onChangeText={setConfirm}
              placeholder="Confirm passphrase"
              placeholderTextColor={colors.textSecondary}
              style={s.input}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
            />
          ) : null}
        </>
      )}

      {isSetup ? (
        <Text style={s.warn}>
          We can't reset this passphrase or see it. You'll also get a recovery code
          in case you forget it.
        </Text>
      ) : null}

      <Button
        title={isSetup ? 'Set passphrase' : 'Unlock'}
        style={s.primary}
        loading={busy}
        onPress={() => (isSetup ? handleSetup() : handleUnlock(isRecovery))}
      />

      {!isSetup ? (
        <TouchableOpacity onPress={() => setMode(isRecovery ? 'unlock' : 'recovery')}>
          <Text style={s.link}>
            {isRecovery ? 'Use passphrase instead' : 'Forgot passphrase? Use recovery code'}
          </Text>
        </TouchableOpacity>
      ) : null}
      <TouchableOpacity onPress={() => navigation.goBack()}>
        <Text style={s.link}>Not now</Text>
      </TouchableOpacity>
    </KeyboardAwareScrollView>
    </View>
  );
};

const styles = (c: any) =>
  StyleSheet.create({
    wrap: { flex: 1 },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    content: { padding: 24, gap: 14 },
    title: { fontSize: 26, fontWeight: '800', letterSpacing: -0.5, color: c.textPrimary },
    body: { fontSize: 15, lineHeight: 21, color: c.textSecondary },
    warn: { fontSize: 13, lineHeight: 19, color: c.error, marginTop: 4 },
    input: {
      borderRadius: 12,
      paddingHorizontal: 16,
      paddingVertical: 14,
      fontSize: 16,
      color: c.textPrimary,
      backgroundColor: c.surface,
    },
    codeBox: {
      backgroundColor: c.surface,
      borderRadius: 22,
      padding: 18,
    },
    code: {
      fontSize: 18,
      letterSpacing: 1.5,
      fontWeight: '700',
      color: c.textPrimary,
      textAlign: 'center',
    },
    primary: { marginTop: 8 },
    link: { color: c.primary, textAlign: 'center', marginTop: 12, fontSize: 14, fontWeight: '600' },
  });

export default EncryptionSetupScreen;

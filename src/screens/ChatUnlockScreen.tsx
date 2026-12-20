import React, { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Clock } from 'lucide-react-native';
import { useColors } from '../context/ThemeContext';
import { Avatar, NavHeader, type } from '../ui';
import { Toast } from '../components/Toast';
import { PasscodeDots, PasscodeKeypad } from '../components/privacy/PasscodeKeypad';
import { BottomBar, ErrorLine, Heading, StepBar, TextLink } from '../components/privacy/parts';
import { useBiometrics } from '../components/privacy/useBiometrics';
import {
  attemptUnlock, authenticateBiometric, unlockWithBiometric, cooldownRemainingMs, formatCountdown, getAttempts, getChatLock, removeChatLock, triesLeft,
} from '../services/v2/chatLock';

type Purpose = 'open' | 'remove' | 'change';
type Props = {
  navigation: any;
  route: { params: { chatId: string; chatName: string; avatarUrl?: string | null; purpose?: Purpose; next?: { route: string; params?: object } } };
};

/**
 * Route 'ChatUnlock': idle, wrong, cool-down. Also the confirm step for removing or
 * changing a lock (purpose). Success with `next` replaces this screen so Back leaves the chat.
 */
export default function ChatUnlockScreen({ navigation, route }: Props) {
  const c = useColors();
  const { chatId, chatName, avatarUrl, purpose = 'open', next } = route.params;
  const lock = getChatLock(chatId);
  const slots = lock?.len ?? 4;
  const [value, setValue] = useState('');
  const [wrong, setWrong] = useState(0);
  const [left, setLeft] = useState(() => triesLeft(getAttempts(chatId)));
  const [remaining, setRemaining] = useState(() => cooldownRemainingMs(getAttempts(chatId), Date.now()));

  useEffect(() => {
    if (remaining <= 0) return;
    const t = setInterval(() => {
      const r = cooldownRemainingMs(getAttempts(chatId), Date.now());
      setRemaining(r);
      if (r <= 0) {
        setLeft(triesLeft(getAttempts(chatId)));
        setWrong(0);
      }
    }, 500);
    return () => clearInterval(t);
  }, [remaining > 0, chatId]); // eslint-disable-line react-hooks/exhaustive-deps

  const success = useCallback(() => {
    if (purpose === 'remove') {
      removeChatLock(chatId);
      Toast.success('Lock removed. Your messages are untouched.');
      navigation.pop(2);
    } else if (purpose === 'change') navigation.replace('ChatLockSetup', { chatId, chatName, mode: 'change' });
    else if (next) navigation.replace(next.route, next.params);
    else navigation.goBack();
  }, [purpose, chatId, chatName, next, navigation]);

  const bio = useBiometrics();
  const useBio = !!lock?.biometric && bio.available;
  const [scanning, setScanning] = useState(false);
  const tryBiometric = useCallback(async () => {
    setScanning(true);
    const r = await authenticateBiometric(chatId, `Unlock ${chatName}`);
    setScanning(false);
    if (r.ok) {
      unlockWithBiometric(chatId);
      success();
    } // cancelled or failed: the keypad stays, no message
  }, [chatId, chatName, success]);
  useEffect(() => {
    if (useBio && remaining <= 0) void tryBiometric();
  }, [useBio]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!lock) success(); // lock was removed elsewhere: nothing to unlock
  }, [lock, success]);

  const submit = (code: string) => {
    const r = attemptUnlock(chatId, code);
    if (r.ok) return success();
    setWrong(w => w + 1);
    setLeft(r.triesLeft);
    setRemaining(r.remainingMs);
    setTimeout(() => setValue(''), 350);
  };
  const add = (d: string) => {
    if (remaining > 0 || value.length >= slots) return;
    const v = value + d;
    setValue(v);
    if (v.length === slots) submit(v);
  };

  const paused = remaining > 0;
  const changing = purpose === 'change';
  const title = paused ? `Try again in ${formatCountdown(remaining)}` : purpose === 'remove' ? `Confirm to remove the lock` : changing ? 'Enter your current passcode' : `${chatName} is locked`;
  const sub = paused ? 'Too many wrong tries. This protects your chat.' : changing ? 'Then you’ll choose a new one.' : scanning ? `Looking for ${bio.label}…` : useBio ? `Enter passcode or use ${bio.label}` : 'Enter your passcode';
  return (
    <View style={{ flex: 1, backgroundColor: c.cardBg }}>
      <NavHeader background={c.cardBg} title={changing ? 'Change passcode' : undefined} onBack={() => navigation.goBack()} />
      {changing ? <StepBar step={1} total={3} label="Enter current passcode" /> : null}
      {changing && !paused ? (
        <View accessibilityLiveRegion="polite">
          <Heading title={title} body={sub} />
        </View>
      ) : (
        <View style={{ alignItems: 'center', paddingTop: 8, paddingHorizontal: 24 }}>
          <Avatar uri={avatarUrl} name={chatName} size={72} />
          <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={[type.title, { fontSize: 22, color: c.textPrimary, marginTop: 12, textAlign: 'center' }]}>{title}</Text>
          <Text style={{ fontSize: 14.5, color: c.textSecondary, marginTop: 4, textAlign: 'center' }}>{sub}</Text>
        </View>
      )}
      <View style={{ height: 22 }} />
      <PasscodeDots slots={slots} filled={value.length} error={wrong > 0 && !paused && value.length === slots} shakeKey={wrong} />
      <View style={{ minHeight: 44, justifyContent: 'center' }}>
        {paused ? (
          <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'center', alignItems: 'center' }} accessibilityLiveRegion="polite">
            <Clock size={18} color={c.textSecondary} />
            <Text style={{ fontSize: 14.5, color: c.textPrimary }}>{`The keypad opens again in ${formatCountdown(remaining)}.`}</Text>
          </View>
        ) : wrong > 0 ? (
          <ErrorLine>{`Wrong passcode. ${left} ${left === 1 ? 'try' : 'tries'} left before a pause.`}</ErrorLine>
        ) : null}
      </View>
      <View style={{ flex: 1, justifyContent: 'center' }}>
        <PasscodeKeypad onDigit={add} onDelete={() => setValue(v => v.slice(0, -1))} disabled={paused} onBio={useBio && !paused ? () => void tryBiometric() : undefined} bioLabel={`${bio.label} isn't turned on for this chat`} />
      </View>
      <BottomBar>
        <TextLink label="Forgot passcode?" onPress={() => navigation.navigate('ChatLockReset', { kind: 'chat', chatId, chatName })} />
        {paused && useBio ? <TextLink label={`Use ${bio.label} instead`} onPress={() => void tryBiometric()} /> : null}
      </BottomBar>
    </View>
  );
}

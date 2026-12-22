import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { Clock, Settings } from 'lucide-react-native';
import { useColors } from '../context/ThemeContext';
import { useChats } from '../context/ChatsContext';
import { useT } from '../hooks/useT';
import { Avatar, NavHeader, type } from '../ui';
import { Toast } from '../components/Toast';
import { PasscodeDots, PasscodeKeypad, buzzWrong, nextFrame } from '../components/privacy/PasscodeKeypad';
import { BottomBar, ErrorLine, StepBar, TextLink } from '../components/privacy/parts';
import { useBiometrics } from '../components/privacy/useBiometrics';
import {
  attemptUnlockAsync, authenticateBiometric, unlockWithBiometric, cooldownRemainingMs, formatCountdown, getAttempts, getChatLock, findChat, removeChatLock, syncChatLocks, triesLeft, usePrivacyVersion,
} from '../services/v2/chatLock';

type Purpose = 'open' | 'remove' | 'change';
type Props = {
  navigation: any;
  route: { params: { chatId: string; chatName: string; avatarUrl?: string | null; purpose?: Purpose; next?: { route: string; params?: object } } };
};

/**
 * Route 'ChatUnlock': idle, checking, wrong, cool-down. Also the confirm step for removing or
 * changing a lock (purpose). Success with `next` replaces this screen so Back leaves the chat.
 */
export default function ChatUnlockScreen({ navigation, route }: Props) {
  const c = useColors();
  const t = useT();
  usePrivacyVersion(); // a passcode or lock changed on another device re-renders this screen
  const focused = useIsFocused();
  const { conversations } = useChats();
  const { chatId, purpose = 'open', next } = route.params;
  const conv = findChat(conversations, chatId);
  const chatName = route.params.chatName || conv?.name || '';
  const avatarUrl = route.params.avatarUrl ?? conv?.avatarUrl ?? null;
  const lock = getChatLock(chatId);
  const slots = lock?.len ?? 4;
  const [value, setValue] = useState('');
  const [state, setState] = useState<'idle' | 'checking' | 'success'>('idle');
  const [wrong, setWrong] = useState(0);
  const [showError, setShowError] = useState(false);
  const [problem, setProblem] = useState('');
  const [left, setLeft] = useState(() => triesLeft(getAttempts(chatId)));
  const [remaining, setRemaining] = useState(() => cooldownRemainingMs(getAttempts(chatId), Date.now()));
  // Digits live in a ref too: fast taps arrive before the next render.
  const typed = useRef('');
  const busy = useRef(false);
  const done = useRef(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);
  const show = (v: string) => {
    typed.current = v;
    setValue(v);
  };

  useEffect(() => {
    void syncChatLocks();
  }, []);

  useEffect(() => {
    if (remaining <= 0) return;
    const timer = setInterval(() => {
      const r = cooldownRemainingMs(getAttempts(chatId), Date.now());
      setRemaining(r);
      if (r <= 0) {
        setLeft(triesLeft(getAttempts(chatId)));
        setWrong(0);
      }
    }, 500);
    return () => clearInterval(timer);
  }, [remaining > 0, chatId]); // eslint-disable-line react-hooks/exhaustive-deps

  const success = useCallback(() => {
    if (done.current) return;
    done.current = true;
    if (purpose === 'remove') {
      removeChatLock(chatId);
      Toast.success(t.lock_removed);
      navigation.pop(2);
    } else if (purpose === 'change') navigation.replace('ChatLockSetup', { chatId, chatName, mode: 'change' });
    else if (next) navigation.replace(next.route, next.params);
    else navigation.goBack();
  }, [purpose, chatId, chatName, next, navigation, t]);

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

  // Lock removed elsewhere: nothing to unlock. Only while this screen is the one in front.
  useEffect(() => {
    if (!lock && focused) success();
  }, [lock, focused, success]);

  const submit = async (code: string) => {
    busy.current = true;
    setState('checking');
    setProblem('');
    await nextFrame();
    const r = await attemptUnlockAsync(chatId, code);
    if (!alive.current) return;
    if (r.ok) {
      setState('success');
      setTimeout(() => { if (alive.current) success(); }, 220);
      return;
    }
    setState('idle');
    if (r.reason) {
      setProblem(t[`lock_${r.reason}`]);
      show('');
      busy.current = false;
      if (r.reason === 'reset') navigation.navigate('ChatLockReset', { kind: 'chat', chatId, chatName });
      return;
    }
    buzzWrong();
    setShowError(true);
    setWrong(w => w + 1);
    setLeft(r.triesLeft);
    setRemaining(r.remainingMs);
    setTimeout(() => {
      if (!alive.current) return;
      show('');
      setShowError(false);
      busy.current = false;
    }, 420);
  };
  const add = (d: string) => {
    if (busy.current || remaining > 0 || typed.current.length >= slots) return;
    const v = typed.current + d;
    show(v);
    if (v.length === slots) void submit(v);
  };
  const del = () => {
    if (!busy.current) show(typed.current.slice(0, -1));
  };

  const paused = remaining > 0;
  const changing = purpose === 'change';
  const time = formatCountdown(remaining);
  const title = paused ? t.lock_try_in.replace('{time}', time) : purpose === 'remove' ? t.lock_confirm_remove : changing ? t.lock_current : t.lock_locked;
  const sub = paused ? t.lock_too_many : state === 'checking' ? t.lock_checking : changing ? t.lock_then_new : scanning ? t.lock_scanning.replace('{method}', bio.label) : useBio ? t.lock_or_bio.replace('{method}', bio.label) : t.lock_enter;
  const count = `${left} ${left === 1 ? t.lock_try : t.lock_tries}`;
  return (
    <View style={{ flex: 1, backgroundColor: c.cardBg }}>
      <NavHeader
        background={c.cardBg}
        title={changing ? t.lock_change : undefined}
        onBack={() => navigation.goBack()}
        right={purpose === 'open' ? (
          <Pressable
            onPress={() => navigation.navigate('ChatLockSettings', { chatId, chatName })}
            accessibilityRole="button"
            accessibilityLabel={t.lock_settings}
            style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
          >
            <Settings size={22} color={c.textPrimary} />
          </Pressable>
        ) : undefined}
      />
      {changing ? <StepBar step={1} total={3} label={t.lock_current_step} /> : null}
      <View style={{ alignItems: 'center', paddingTop: 8, paddingHorizontal: 24 }}>
        <Avatar uri={avatarUrl} name={chatName} size={88} />
        <Text numberOfLines={1} style={[type.title, { fontSize: 22, color: c.textPrimary, marginTop: 10, textAlign: 'center' }]}>{chatName}</Text>
        <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={{ fontSize: 15.5, fontWeight: '600', color: c.textPrimary, marginTop: 6, textAlign: 'center' }}>{title}</Text>
        <Text style={{ fontSize: 14.5, color: c.textSecondary, marginTop: 4, textAlign: 'center' }}>{sub}</Text>
      </View>
      <View style={{ height: 20 }} />
      <PasscodeDots slots={slots} filled={value.length} state={state} error={showError} shakeKey={wrong} />
      <View style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 24 }}>
        {paused ? (
          <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'center', alignItems: 'center' }} accessibilityLiveRegion="polite">
            <Clock size={18} color={c.textSecondary} />
            <Text style={{ fontSize: 14.5, color: c.textPrimary }}>{t.lock_keypad_opens.replace('{time}', time)}</Text>
          </View>
        ) : problem ? (
          <ErrorLine>{problem}</ErrorLine>
        ) : wrong > 0 ? (
          <ErrorLine>{t.lock_wrong.replace('{count}', count)}</ErrorLine>
        ) : null}
      </View>
      <View style={{ flex: 1, justifyContent: 'center' }}>
        <PasscodeKeypad onDigit={add} onDelete={del} disabled={paused} onBio={useBio && !paused ? () => void tryBiometric() : undefined} bioLabel={t.lock_bio_off.replace('{method}', bio.label)} />
      </View>
      <BottomBar>
        <TextLink label={t.lock_forgot} onPress={() => navigation.navigate('ChatLockReset', { kind: 'chat', chatId, chatName })} />
        {paused && useBio ? <TextLink label={t.lock_use_bio.replace('{method}', bio.label)} onPress={() => void tryBiometric()} /> : null}
      </BottomBar>
    </View>
  );
}

import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { KeyboardAwareScrollView, KeyboardStickyView } from 'react-native-keyboard-controller';
import Animated, { FadeIn, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { CircleCheck, EyeOff, KeyRound, Menu, Search, Vibrate } from 'lucide-react-native';
import { useColors } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { fill, hiddenCopy } from '../i18n/hiddenCopy';
import { localNumber } from '../i18n/backupCopy';
import { Button, NavHeader } from '../ui';
import { Toast } from '../components/Toast';
import { PasswordField } from '../components/backup/BackupParts';
import { BottomBar, ErrorLine, Heading, Hero, PointRow, Segments, StepBar, TextLink } from '../components/privacy/parts';
import ShakeDemo from '../components/privacy/ShakeDemo';
import { buzzWrong, nextFrame } from '../components/privacy/PasscodeKeypad';
import { useShake } from '../components/privacy/useShakeToReveal';
import { useBiometrics } from '../components/privacy/useBiometrics';
import {
  HIDDEN_BIO_KEY, SECRET_MIN, authenticateBiometric, getHiddenSettings, hasSecretCode, hideChat, setSecretCodeAsync, shakeForceAvailable,
  unhideChat, updateHiddenSettings, usePrivacyVersion, verifySecretCodeAsync,
} from '../services/v2/chatLock';

type Mode = 'hide' | 'code' | 'practice' | 'open';
type Props = { navigation: any; route: { params: { chatId?: string; chatName?: string; mode?: Mode } } };
type Stage = 'explain' | 'code' | 'shake' | 'done' | 'open';

const FIRST: Record<Mode, Stage> = { hide: 'explain', code: 'code', practice: 'shake', open: 'open' };

/**
 * Route 'HiddenChatsIntro'. mode 'hide' = explain, secret code, try the shake, hidden (with a code already set
 * the first page hides at once). 'code' = set or change the code. 'practice' = only the shake. 'open' = the code opens the list.
 */
export default function HiddenChatsIntroScreen({ navigation, route }: Props) {
  const c = useColors();
  const { lang } = useLanguage();
  const t = hiddenCopy(lang);
  usePrivacyVersion();
  const { chatId, mode = 'hide' } = route.params;
  const name = route.params.chatName || t.thisChat;
  const settings = getHiddenSettings();
  const [hadCode] = useState(hasSecretCode);
  const [stage, setStage] = useState<Stage>(FIRST[mode]);
  const [old, setOld] = useState('');
  const [code, setCode] = useState('');
  const [again, setAgain] = useState('');
  const [wrong, setWrong] = useState(false);
  const [busy, setBusy] = useState(false);
  const [shaken, setShaken] = useState(false);
  const codeRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const againRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);
  useShake(() => setShaken(true), stage === 'shake', settings.sensitivity);

  const back = () => navigation.goBack();
  const hideNow = () => {
    if (chatId) hideChat(chatId);
    setStage('done');
  };

  // A wrong code nudges the box once; still when Reduce Motion is on.
  const still = useReducedMotion();
  const nudge = useSharedValue(0);
  const nudged = useAnimatedStyle(() => ({ transform: [{ translateX: nudge.value }] }));
  const refuse = () => {
    setWrong(true);
    buzzWrong();
    if (!still) nudge.value = withSequence(withTiming(-9, { duration: 50 }), withTiming(9, { duration: 80 }), withTiming(-5, { duration: 70 }), withTiming(0, { duration: 50 }));
  };
  /** Runs slow code work with the button's spinner already on screen. */
  const work = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    await nextFrame();
    await fn();
    if (alive.current) setBusy(false);
  };

  const openList = () => navigation.replace('HiddenChats');
  // The keyboard's own key sends the text it holds: the state can still miss the last letter.
  const submitOpen = (text = old) => {
    const typed = text.trim();
    if (typed.length < SECRET_MIN) return;
    void work(async () => {
      const ok = await verifySecretCodeAsync(typed);
      if (!alive.current) return;
      if (ok) openList();
      else refuse();
    });
  };
  const bio = useBiometrics('strict');
  const canBio = stage === 'open' && settings.faceId && bio.available;
  const tryBio = async () => {
    const r = await authenticateBiometric(HIDDEN_BIO_KEY, t.open);
    if (r.ok && alive.current) openList();
  };
  useEffect(() => {
    if (canBio) void tryBio();
  }, [canBio]); // eslint-disable-line react-hooks/exhaustive-deps

  const changing = mode === 'code' && hadCode;
  const longEnough = code.trim().length >= SECRET_MIN;
  const canSave = (repeat: string) => longEnough && repeat.trim() === code.trim() && (!changing || old.trim().length >= SECRET_MIN);
  const same = longEnough && again.trim() === code.trim();
  const saveCode = (repeat = again) => {
    if (!canSave(repeat)) return;
    void work(async () => {
      if (changing && !(await verifySecretCodeAsync(old.trim()))) {
        if (alive.current) refuse();
        return;
      }
      await setSecretCodeAsync(code.trim());
      if (!alive.current) return;
      if (mode !== 'code') {
        if (settings.shake) setStage('shake');
        else hideNow();
        return;
      }
      Toast.success(t.saved);
      back();
    });
  };
  const forgot = <TextLink label={t.forgot} onPress={() => navigation.navigate('ChatLockReset', { kind: 'hidden' })} />;

  const step = (n: number) => fill(t.step, localNumber(n, lang));
  const page = (body: React.ReactNode, title = '') => (
    <View style={[s.fill, { backgroundColor: c.cardBg }]}>
      <NavHeader background={c.cardBg} title={title} onBack={back} />
      {body}
    </View>
  );

  if (stage === 'explain') {
    return page(
      <>
        <ScrollView contentContainerStyle={s.scroll}>
          <Hero icon={<EyeOff size={30} color={c.primaryStrong} />} title={fill(t.introTitle, name)} body={t.introBody} />
          <PointRow bg="#3A3A44" icon={<EyeOff size={20} color="#fff" />} title={t.p1} body={t.p1b} />
          {settings.shake
            ? <PointRow bg="#7C5CFF" icon={<Vibrate size={20} color="#fff" />} title={t.p2} body={t.p2b} />
            : <PointRow bg="#7C5CFF" icon={<Search size={20} color="#fff" />} title={t.p2off} body={t.p2offb} />}
          <PointRow bg="#0F8A5F" icon={<CircleCheck size={20} color="#fff" />} title={t.p3} body={fill(t.p3b, name)} />
          <Text style={[s.small, { color: c.textSecondary }]}>{t.p4}</Text>
        </ScrollView>
        <BottomBar>
          <Button title={hadCode ? fill(t.hideNow, name) : t.start} onPress={() => (hadCode ? hideNow() : setStage('code'))} />
          <Button title={t.notNow} variant="secondary" onPress={back} />
        </BottomBar>
      </>,
    );
  }

  if (stage === 'open') {
    return page(
      <>
        <KeyboardAwareScrollView bottomOffset={90} keyboardShouldPersistTaps="handled" contentContainerStyle={s.scroll}>
          <Hero icon={<KeyRound size={30} color={c.primaryStrong} />} title={t.openTitle} body={t.openBody} />
          <Animated.View style={nudged}>
            <PasswordField value={old} onChangeText={v => { setOld(v); setWrong(false); }} label={t.code} t={t} status={wrong ? 'bad' : undefined} autoFocus={!settings.faceId} returnKeyType="go" onSubmitEditing={e => submitOpen(e.nativeEvent.text)} />
          </Animated.View>
          <View style={s.under}>{wrong ? <ErrorLine>{t.wrong}</ErrorLine> : null}</View>
          {canBio ? <TextLink label={fill(t.useBio, bio.label)} onPress={() => void tryBio()} /> : null}
          {forgot}
        </KeyboardAwareScrollView>
        <KeyboardStickyView style={{ backgroundColor: c.cardBg }}>
          <BottomBar><Button title={t.open} loading={busy} disabled={old.trim().length < SECRET_MIN} onPress={() => submitOpen()} /></BottomBar>
        </KeyboardStickyView>
      </>,
    );
  }

  if (stage === 'code') {
    const rule = (ok: boolean, text: string) => (
      <View style={s.rule} accessible accessibilityLabel={text} accessibilityState={{ checked: ok }}>
        <CircleCheck size={18} color={ok ? c.success : c.textTertiary} />
        <Text style={[s.ruleText, { color: ok ? c.textPrimary : c.textSecondary }]}>{text}</Text>
      </View>
    );
    return page(
      <>
        {mode === 'code' ? null : <StepBar step={1} total={2} label={t.step1} text={step(1)} />}
        <KeyboardAwareScrollView bottomOffset={90} keyboardShouldPersistTaps="handled" contentContainerStyle={s.scroll}>
          <Heading title={changing ? t.changeTitle : t.codeTitle} body={changing ? t.changeBody : t.codeBody} />
          <View style={s.fields}>
            {changing ? (
              <>
                <Animated.View style={nudged}>
                  <PasswordField value={old} onChangeText={v => { setOld(v); setWrong(false); }} label={t.oldCode} t={t} status={wrong ? 'bad' : undefined} autoFocus returnKeyType="next" onSubmitEditing={() => codeRef.current?.focus()} />
                </Animated.View>
                {wrong ? <ErrorLine>{t.wrong}</ErrorLine> : null}
                {forgot}
              </>
            ) : null}
            <PasswordField inputRef={codeRef} value={code} onChangeText={setCode} label={changing ? t.newCode : t.code} t={t} status={longEnough ? 'ok' : undefined} autoFocus={!changing} returnKeyType="next" onSubmitEditing={() => againRef.current?.focus()} />
            <PasswordField inputRef={againRef} value={again} onChangeText={setAgain} label={t.repeat} t={t} status={same ? 'ok' : undefined} returnKeyType="done" onSubmitEditing={e => saveCode(e.nativeEvent.text)} />
            <View style={s.rules}>
              {rule(longEnough, t.rule)}
              {rule(same, same || !again ? t.same : t.differ)}
            </View>
          </View>
        </KeyboardAwareScrollView>
        <KeyboardStickyView style={{ backgroundColor: c.cardBg }}>
          <BottomBar><Button title={mode === 'code' ? t.save : t.next} loading={busy} disabled={!canSave(again)} onPress={() => saveCode()} /></BottomBar>
        </KeyboardStickyView>
      </>,
    );
  }

  if (stage === 'shake') {
    const levels = [{ value: 'gentle', label: t.gentle }, { value: 'medium', label: t.medium }, { value: 'firm', label: t.firm }];
    return page(
      <>
        {mode === 'practice' ? null : <StepBar step={2} total={2} label={t.step2} text={step(2)} />}
        <ScrollView contentContainerStyle={[s.scroll, s.shake]}>
          <View style={[s.demo, { backgroundColor: c.primaryTint }]}><ShakeDemo done={shaken} label={t.demo} /></View>
          <Heading title={shaken ? t.shakeOk : t.shakeTitle} body={shaken ? t.shakeOkBody : t.shakeBody} />
          <View accessibilityLiveRegion="polite">
            {shaken ? null : (
              <Animated.View entering={FadeIn} style={[s.pill, { backgroundColor: c.surface }]}>
                <Vibrate size={18} color={c.primaryStrong} />
                <Text style={[s.pillText, { color: c.textPrimary }]}>{t.shakeNow}</Text>
              </Animated.View>
            )}
          </View>
          {mode === 'practice' && shakeForceAvailable ? (
            <View style={s.force}>
              <Text style={[s.forceTitle, { color: c.textPrimary }]}>{t.howHard}</Text>
              <Segments value={settings.sensitivity} onChange={v => { updateHiddenSettings({ sensitivity: v as typeof settings.sensitivity }); setShaken(false); }} options={levels} />
              <Text style={[s.small, { color: c.textSecondary }]}>{t.howHardBody}</Text>
            </View>
          ) : null}
        </ScrollView>
        <BottomBar>
          <Button title={chatId ? fill(t.hideNow, name) : t.done} onPress={chatId ? hideNow : back} />
        </BottomBar>
      </>,
    );
  }

  return (
    <View style={[s.fill, { backgroundColor: c.cardBg }]}>
      <NavHeader background={c.cardBg} />
      <ScrollView contentContainerStyle={s.scroll}>
        <Hero size="lg" icon={<EyeOff size={46} color={c.primaryStrong} />} title={fill(t.hiddenTitle, name)} body={t.hiddenBody} />
        {settings.shake ? <PointRow bg="#7C5CFF" icon={<Vibrate size={20} color="#fff" />} title={t.w1} body={t.w1b} /> : null}
        <PointRow bg="#0A84FF" icon={<Search size={20} color="#fff" />} title={t.w2} body={t.w2b} />
        <PointRow bg="#3A3A44" icon={<Menu size={20} color="#fff" />} title={t.w3} body={t.w3b} />
      </ScrollView>
      <BottomBar>
        <Button title={t.done} onPress={back} />
        <Button title={t.undo} variant="secondary" onPress={() => { if (chatId) unhideChat(chatId); Toast.info(fill(t.back, name)); back(); }} />
      </BottomBar>
    </View>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1 },
  scroll: { paddingBottom: 20 },
  small: { fontSize: 13.5, lineHeight: 19, textAlign: 'center', paddingHorizontal: 28, marginTop: 12 },
  under: { minHeight: 34, justifyContent: 'center' },
  fields: { gap: 12, marginTop: 14 },
  rules: { paddingHorizontal: 24, gap: 6 },
  rule: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 24 },
  ruleText: { flex: 1, fontSize: 14.5, fontWeight: '500' },
  shake: { alignItems: 'stretch' },
  demo: { marginHorizontal: 20, marginTop: 4, marginBottom: 18, paddingVertical: 18, borderRadius: 28, alignItems: 'center' },
  pill: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14, marginHorizontal: 20, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 22 },
  pillText: { flexShrink: 1, fontSize: 15, fontWeight: '600' },
  force: { marginTop: 24 },
  forceTitle: { fontSize: 15, fontWeight: '700', textAlign: 'center', marginBottom: 10 },
});

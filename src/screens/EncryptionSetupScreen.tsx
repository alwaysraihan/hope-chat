/**
 * Message backup: the first set-up, changing it, and opening earlier messages on a new phone.
 *
 * One job per page: why, password, backup code, done. A phone that is already open sets a new password or code without the
 * old ones. On a phone that is not, LOSING BOTH THE PASSWORD AND THE CODE MEANS THE OLD BACKUP IS GONE: "Start over" deletes
 * it and begins a new one. Nobody can recover it: anything the server could reset, it could read.
 *
 * The backup code is shown ONCE: the only readable copy is the one in memory right now, the server keeps it locked.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Clipboard, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { KeyboardAwareScrollView, KeyboardStickyView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Check, ClipboardPaste, Copy, KeyRound, Lock, LockOpen, RefreshCw, ShieldCheck, Smartphone, WifiOff, Upload } from 'lucide-react-native';

import { useAppSelector } from '../hooks/redux';
import { selectAuthToken } from '../redux/features/auth/authSlice';
import { useColors } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { Button, Group, NavHeader, Row } from '../ui';
import { ErrorLine, Heading, Hero, Note, PointRow, StepBar, TextLink } from '../components/privacy/parts';
import { CodeCard, PasswordField, Steps, StrengthBar, TickRow } from '../components/backup/BackupParts';
import { backupCopy, localNumber } from '../i18n/backupCopy';
import { CODE_DIGITS, canUsePassword, codeDigits, codeLines, passwordStrength } from '../utils/backupSecret';
import { createVault, fetchVault, openVault, putVault, renewCode, vaultKeyId, type VaultBlob } from '../services/e2ee/masterKey';
import { userIdFromBlob } from '../services/hopenitySharedAuth';
import { historyKey, historyState, keyIdOf, keyToProtect, knownHistoryState, startOver, useHistoryKey as saveHistoryKey } from '../services/e2ee/archive';
import { Dialog } from '../components/AppDialog';

type Mode = 'loading' | 'offline' | 'on' | 'waiting' | 'intro' | 'password' | 'code' | 'done' | 'unlock' | 'enter-code' | 'back';

export const EncryptionSetupScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const c = useColors();
  const { lang } = useLanguage();
  const t = backupCopy(lang);
  const token = useAppSelector(selectAuthToken);
  // The same id the history was started with, or it would count as another person's.
  const userId = useAppSelector(state => userIdFromBlob(state.auth.hopenityBlob));

  const [mode, setMode] = useState<Mode>('loading');
  const [vault, setVault] = useState<VaultBlob | null>(null);
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [codeInput, setCodeInput] = useState('');
  const [code, setCode] = useState('');
  /** The code page after only a new code was asked for, not as step 2 of setting up. */
  const [codeOnly, setCodeOnly] = useState(false);
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);
  const [restored, setRestored] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const againRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const go = useCallback((next: Mode) => {
    setError('');
    setPassword('');
    setAgain('');
    setCodeInput('');
    setMode(next);
  }, []);

  const load = useCallback(async () => {
    if (!token) return;
    setMode('loading');
    // First what is saved already: setting up without knowing it would start a second history next to the first.
    const known = await knownHistoryState(token, userId);
    const existing = known ? await fetchVault(token) : undefined;
    if (existing === undefined) return setMode('offline');
    setVault(existing);
    const key = historyKey();
    if (existing) setMode(key && keyIdOf(key) === vaultKeyId(existing) ? 'on' : 'unlock');
    else setMode(historyState() === 'waiting' ? 'waiting' : 'intro');
  }, [token, userId]);
  useEffect(() => void load(), [load]);

  const strength = passwordStrength(password);
  const matches = again.length > 0 && again === password;
  const canSet = canUsePassword(password) && matches;

  // The keyboard's own ✓ can arrive before the last letter is on screen, so it hands over the text of the box itself.
  const setUp = async (second = again) => {
    if (!canUsePassword(password) || second !== password || !token || busy) return;
    setBusy(true);
    setError('');
    try {
      const key = keyToProtect();
      const made = await createVault(key, keyIdOf(key), password);
      const kept = await putVault(token, made.vault);
      if (kept === 'taken') {
        await load();
        return setError(t.taken);
      }
      if (!kept) return setError(t.saveFailed);
      void saveHistoryKey(key);
      setVault(made.vault);
      setCode(made.recoveryCode);
      setCodeOnly(false);
      setCopied(false);
      setSaved(false);
      go('code');
    } catch {
      setError(t.saveFailed);
    } finally {
      setBusy(false);
    }
  };

  const newCode = async () => {
    const key = historyKey();
    if (!vault || !key || !token || busy) return;
    setBusy(true);
    try {
      const made = await renewCode(vault, key);
      if ((await putVault(token, made.vault)) !== true) return Dialog.alert(t.saveFailed);
      setVault(made.vault);
      setCode(made.recoveryCode);
      setCodeOnly(true);
      setCopied(false);
      setSaved(false);
      go('code');
    } catch {
      Dialog.alert(t.saveFailed);
    } finally {
      setBusy(false);
    }
  };
  const askNewCode = () => Dialog.alert(t.resetCodeAsk, t.resetCodeAskBody, [{ text: t.cancel, style: 'cancel' }, { text: t.goOn, onPress: () => void newCode() }]);

  const beginAgain = async () => {
    if (busy) return;
    setBusy(true);
    const ok = await startOver().catch(() => false);
    setBusy(false);
    if (!ok) return setError(t.lostFailed);
    setVault(null);
    go('password');
  };
  const lostBoth = (
    <TextLink label={t.lostBoth} onPress={() => Dialog.alert(t.lostTitle, t.lostBody, [{ text: t.cancel, style: 'cancel' }, { text: t.lostGo, style: 'destructive', onPress: () => void beginAgain() }])} />
  );

  const open = async (how: 'passphrase' | 'recovery', secret: string) => {
    if (!vault || busy || !secret) return;
    setBusy(true);
    setError('');
    try {
      const key = await openVault(vault, secret, how);
      if (!key) return setError(how === 'recovery' ? t.wrongCode : t.wrongPass);
      setRestored(await saveHistoryKey(key));
      go('back');
    } catch {
      setError(t.error);
    } finally {
      setBusy(false);
    }
  };

  const close = useCallback(() => navigation.goBack(), [navigation]);

  // The code cannot be shown again: no swiping or going back past it by accident.
  const onCode = mode === 'code';
  const leaveCode = useCallback(() => {
    if (saved) return close();
    Dialog.alert(t.leaveTitle, t.leaveBody, [
      { text: t.stay, style: 'cancel' },
      { text: t.leave, style: 'destructive', onPress: close },
    ]);
  }, [t, close, saved]);
  useEffect(() => {
    navigation.setOptions({ gestureEnabled: !onCode });
    if (!onCode) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      leaveCode();
      return true;
    });
    return () => sub.remove();
  }, [navigation, onCode, leaveCode]);

  const copy = () => {
    Clipboard.setString(code);
    setCopied(true);
  };
  const share = () => void Share.share({ message: `${t.shareText}\n${code}` }).catch(() => undefined);

  const icon = { size: 30, color: c.primaryStrong };
  const white = { size: 20, color: '#FFFFFF' };
  const numbers = [1, 2, 3].map(n => localNumber(n, lang));

  const page = (body: React.ReactNode, actions: React.ReactNode, opts: { step?: number; onBack?: () => void; form?: boolean } = {}) => {
    const bar = (
      <View style={[st.actions, { backgroundColor: c.cardBg, paddingBottom: Math.max(insets.bottom, 12) }]}>{actions}</View>
    );
    const Scroll = opts.form ? KeyboardAwareScrollView : ScrollView;
    return (
      <View style={[st.fill, { backgroundColor: c.cardBg }]}>
        <NavHeader title={t.title} background={c.cardBg} onBack={opts.onBack ?? close} />
        {opts.step ? <StepBar step={opts.step} total={2} label={opts.step === 1 ? t.step1 : t.step2} text={t.step.replace('{n}', localNumber(opts.step, lang)).replace('{total}', localNumber(2, lang))} /> : null}
        <Scroll style={st.fill} contentContainerStyle={st.body} keyboardShouldPersistTaps="handled" {...(opts.form ? { bottomOffset: 96 } : null)}>
          {body}
        </Scroll>
        {opts.form ? <KeyboardStickyView offset={{ closed: 0, opened: Math.max(insets.bottom, 12) - 10 }}>{bar}</KeyboardStickyView> : bar}
      </View>
    );
  };

  switch (mode) {
    case 'loading':
      return (
        <View style={[st.fill, { backgroundColor: c.cardBg }]}>
          <NavHeader title={t.title} background={c.cardBg} onBack={close} />
          <ActivityIndicator color={c.primary} style={st.spinner} />
        </View>
      );

    case 'offline':
      return page(<Hero size="lg" icon={<WifiOff {...icon} size={44} />} title={t.offTitle} body={t.offBody} />, <Button title={t.retry} onPress={() => void load()} />);

    case 'intro':
      return page(
        <>
          <Hero size="lg" icon={<ShieldCheck {...icon} size={46} />} title={t.introTitle} body={historyState() === 'device' ? t.introDeviceBody : t.introBody} />
          <View style={st.gap} />
          <PointRow bg="#FF4E8C" icon={<Lock {...white} />} title={t.point1} body={t.point1Body} />
          <PointRow bg="#7C5CFF" icon={<KeyRound {...white} />} title={t.point2} body={t.point2Body} />
          <PointRow bg="#0A84FF" icon={<Smartphone {...white} />} title={t.point3} body={t.point3Body} />
        </>,
        <>
          <Button title={t.start} onPress={() => go('password')} />
          <TextLink label={t.notNow} onPress={close} />
        </>,
      );

    case 'password':
      return page(
        <>
          <Heading title={t.passTitle} body={t.passBody} />
          <View style={st.gap} />
          <PasswordField t={t} label={t.password} value={password} onChangeText={setPassword} autoFocus returnKeyType="next" onSubmitEditing={() => againRef.current?.focus()} status={password && strength === 'weak' ? 'bad' : undefined} />
          <StrengthBar strength={strength} typed={!!password} t={t} />
          <PasswordField t={t} label={t.repeat} inputRef={againRef} value={again} onChangeText={setAgain} returnKeyType="done" onSubmitEditing={e => void setUp(e.nativeEvent.text)} status={matches ? 'ok' : undefined} />
          <Text style={[st.hint, { color: matches ? c.success : c.textSecondary }]}>{!again ? t.tip : matches ? t.match : t.noMatch}</Text>
          {error ? <ErrorLine>{error}</ErrorLine> : null}
        </>,
        <Button title={t.next} disabled={!canSet} loading={busy} onPress={() => void setUp()} />,
        { step: 1, form: true, onBack: () => (vault ? go('on') : go('intro')) },
      );

    case 'code':
      return page(
        <>
          <Heading title={t.codeTitle} body={t.codeBody} />
          <CodeCard code={code} />
          <View style={st.pair}>
            <Button style={st.fill} variant={copied ? 'secondary' : 'dark'} title={copied ? t.copied : t.copy} icon={copied ? <Check size={18} color={c.success} /> : <Copy size={18} color={c.white} />} onPress={copy} />
            <Button style={st.fill} variant="secondary" title={t.share} icon={<Upload size={18} color={c.textPrimary} />} onPress={share} />
          </View>
          <Note tone="warn" title={t.once}>{t.onceBody}</Note>
        </>,
        <>
          <TickRow on={saved} label={t.savedIt} onPress={() => setSaved(v => !v)} />
          <Button title={t.finish} disabled={!saved} onPress={() => { setCode(''); go('done'); }} />
        </>,
        { step: codeOnly ? undefined : 2, onBack: leaveCode },
      );

    case 'done':
      return page(
        <>
          <Hero size="lg" tint={`${c.success}26`} icon={<ShieldCheck size={46} color={c.success} />} title={t.doneTitle} body={t.doneBody} />
          <Steps numbers={numbers} items={[t.done1, t.done2, t.done3]} />
        </>,
        <Button title={t.done} onPress={close} />,
      );

    case 'on':
      return page(
        <>
          <Hero size="lg" tint={`${c.success}26`} icon={<ShieldCheck size={46} color={c.success} />} title={t.onTitle} body={t.onBody} />
          <Group style={{ backgroundColor: c.surface, marginHorizontal: 20 }}>
            <Row first icon={<KeyRound size={18} color="#FFFFFF" />} iconBg="#7C5CFF" title={t.resetPass} subtitle={t.resetPassBody} onPress={() => go('password')} />
            <Row icon={<RefreshCw size={18} color="#FFFFFF" />} iconBg="#0A84FF" title={t.resetCode} subtitle={t.resetCodeBody} onPress={askNewCode} />
          </Group>
          <Text style={[st.hint, { color: c.textSecondary }]}>{t.changeNote}</Text>
        </>,
        <Button title={t.done} variant="secondary" onPress={close} />,
      );

    case 'waiting':
      return page(
        <>
          <Hero size="lg" icon={<Smartphone {...icon} size={44} />} title={t.waitTitle} body={t.waitBody} />
          <Steps numbers={numbers} items={[t.wait1, t.wait2, t.wait3]} />
        </>,
        <>
          <Button title={t.check} onPress={() => void load()} />
          <TextLink
            label={t.noOther}
            onPress={() => Dialog.alert(t.noOtherTitle, t.noOtherBody, [{ text: t.cancel, style: 'cancel' }, { text: t.goOn, onPress: () => go('password') }])}
          />
        </>,
      );

    case 'unlock':
      return page(
        <>
          <Hero icon={<Lock {...icon} />} title={t.unlockTitle} body={t.unlockBody} />
          <PasswordField t={t} label={t.password} value={password} onChangeText={v => { setPassword(v); setError(''); }} autoFocus returnKeyType="done" onSubmitEditing={e => void open('passphrase', e.nativeEvent.text)} status={error ? 'bad' : undefined} />
          <View style={st.gap} />
          {error ? <ErrorLine>{error}</ErrorLine> : null}
        </>,
        <>
          <Button title={t.unlock} disabled={!password} loading={busy} onPress={() => void open('passphrase', password)} />
          <TextLink label={t.forgot} onPress={() => go('enter-code')} />
        </>,
        { form: true },
      );

    case 'enter-code': {
      const digits = codeDigits(codeInput);
      return page(
        <>
          <Heading title={t.codeInTitle} body={t.codeInBody} />
          <View style={st.gap} />
          <TextInput
            value={codeLines(codeInput)}
            onChangeText={v => { setCodeInput(codeDigits(v)); setError(''); }}
            placeholder="0000 0000 0000 0000"
            accessibilityLabel={t.codeInTitle}
            placeholderTextColor={c.textTertiary}
            keyboardType="number-pad"
            autoComplete="off"
            textContentType="none"
            autoFocus
            multiline
            scrollEnabled={false}
            style={[st.codeInput, { backgroundColor: c.surface, color: c.textPrimary, borderColor: error ? c.error : digits.length === CODE_DIGITS ? c.success : 'transparent' }]}
          />
          <View style={st.pasteRow}>
            <Text style={[st.count, { color: digits.length === CODE_DIGITS ? c.success : c.textSecondary }]}>{t.count.replace('{n}', localNumber(digits.length, lang))}</Text>
            <Button size="sm" variant="secondary" title={t.paste} icon={<ClipboardPaste size={16} color={c.textPrimary} />} onPress={() => void Clipboard.getString().then(v => { setCodeInput(codeDigits(v)); setError(''); })} />
          </View>
          {error ? <ErrorLine>{error}</ErrorLine> : null}
        </>,
        <>
          <Button title={t.unlock} disabled={digits.length !== CODE_DIGITS} loading={busy} onPress={() => void open('recovery', codeInput)} />
          <TextLink label={t.usePass} onPress={() => go('unlock')} />
          {lostBoth}
        </>,
        { form: true, onBack: () => go('unlock') },
      );
    }

    case 'back':
      return page(
        <Hero
          size="lg"
          tint={`${c.success}26`}
          icon={<LockOpen size={44} color={c.success} />}
          title={t.backTitle}
          body={restored < 0 ? t.backOffline : restored > 0 ? t.backCount.replace('{n}', localNumber(restored, lang)) : t.backBody}
        />,
        <Button title={t.openChats} onPress={() => navigation.popToTop()} />,
      );
  }
};

const st = StyleSheet.create({
  fill: { flex: 1 },
  body: { paddingBottom: 24 },
  gap: { height: 12 },
  spinner: { marginTop: 80 },
  hint: { fontSize: 13.5, lineHeight: 19, marginHorizontal: 24, marginTop: 10, marginBottom: 8 },
  pair: { flexDirection: 'row', gap: 10, marginHorizontal: 20, marginTop: 14 },
  actions: { paddingHorizontal: 20, paddingTop: 10, gap: 6 },
  codeInput: { marginHorizontal: 20, minHeight: 134, borderRadius: 18, borderWidth: 2, paddingHorizontal: 18, paddingTop: 14, paddingBottom: 14, fontSize: 22, lineHeight: 34, fontWeight: '600', letterSpacing: 1, textAlign: 'center', fontVariant: ['tabular-nums'] },
  pasteRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginHorizontal: 24, marginTop: 10, marginBottom: 8 },
  count: { fontSize: 13.5, fontWeight: '600' },
});

export default EncryptionSetupScreen;

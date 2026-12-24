import React, { useState } from 'react';
import { KeyboardAwareScrollView, KeyboardStickyView } from 'react-native-keyboard-controller';
import { StyleSheet, View } from 'react-native';
import { Check, Eye, KeyRound, LockOpen, UserRound } from 'lucide-react-native';
import { useColors } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { fill, hiddenCopy } from '../i18n/hiddenCopy';
import { localNumber } from '../i18n/backupCopy';
import { Button, Group, NavHeader, Row, SectionLabel } from '../ui';
import { useAppSelector } from '../hooks/redux';
import { selectHopenityProfile } from '../redux/features/auth/authSlice';
import { Dialog } from '../components/AppDialog';
import { PasswordField, Steps, TextField } from '../components/backup/BackupParts';
import { BottomBar, ErrorLine, Hero, TextLink } from '../components/privacy/parts';
import {
  clearSecretCodeAndUnhideAll, lockedChatCount, removeAllChatLocks, removeChatLock, verifyAccountPassword,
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
  const { lang } = useLanguage();
  const t = hiddenCopy(lang);
  const p = route.params;
  const profile = useAppSelector(selectHopenityProfile);
  const me = profile?.displayName ?? 'Hopenity';
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [scopeAll, setScopeAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const total = lockedChatCount();

  // The keyboard's own key sends the text it holds: the state can still miss the last letter.
  const submit = async (typed = password) => {
    if (busy || !identifier.trim() || !typed) return;
    setBusy(true);
    setError('');
    const r = await verifyAccountPassword(identifier, typed, String(profile?.userId ?? ''));
    setBusy(false);
    if (r.otherAccount) return setError(fill(t.notYou, me));
    if (!r.ok) return setError(r.message ?? "That password didn't match.");
    if (p.kind === 'hidden') clearSecretCodeAndUnhideAll();
    else if (scopeAll) removeAllChatLocks();
    else removeChatLock(p.chatId);
    setDone(true);
  };

  if (done) {
    const title = p.kind === 'hidden' ? t.codeCleared : t.lockRemoved;
    const body = p.kind === 'hidden' ? t.codeClearedBody : scopeAll ? t.lockRemovedAll : fill(t.lockRemovedOne, p.chatName);
    const Icon = p.kind === 'hidden' ? Eye : LockOpen;
    return (
      <View style={[s.fill, { backgroundColor: c.cardBg }]}>
        <NavHeader background={c.cardBg} />
        <Hero size="lg" icon={<Icon size={46} color={c.primaryStrong} />} title={title} body={body} />
        <View style={s.fill} />
        <BottomBar>
          {p.kind === 'chat' && !scopeAll ? (
            <>
              <Button title={t.newPass} onPress={() => navigation.replace('ChatLockSetup', { chatId: p.chatId, chatName: p.chatName, mode: 'new' })} />
              <Button title={t.notNow} variant="secondary" onPress={() => navigation.popToTop()} />
            </>
          ) : <Button title={t.done} onPress={() => navigation.popToTop()} />}
        </BottomBar>
      </View>
    );
  }

  const facts = p.kind === 'hidden' ? [t.fCode1, t.fCode2, t.fCode3] : [t.fPass1, t.fPass2, t.fPass3];
  return (
    <View style={[s.fill, { backgroundColor: c.cardBg }]}>
      <NavHeader background={c.cardBg} title={p.kind === 'hidden' ? t.fCode : t.fPass} onBack={() => navigation.goBack()} />
      <KeyboardAwareScrollView bottomOffset={130} keyboardShouldPersistTaps="handled" contentContainerStyle={s.scroll}>
        <Hero icon={<KeyRound size={30} color={c.primaryStrong} />} title={t.fTitle} body={fill(t.fBody, me)} />
        <View style={s.fields}>
          <TextField value={identifier} onChangeText={setIdentifier} label={t.who} icon={<UserRound size={20} color={c.textSecondary} />} keyboardType="email-address" returnKeyType="next" textContentType="username" autoComplete="username" />
          <PasswordField value={password} onChangeText={v => { setPassword(v); setError(''); }} label={t.password} t={t} status={error ? 'bad' : undefined} returnKeyType="done" onSubmitEditing={e => void submit(e.nativeEvent.text)} />
          {error ? <ErrorLine>{error}</ErrorLine> : null}
        </View>
        {p.kind === 'chat' && total > 1 ? (
          <>
            <SectionLabel>{t.which}</SectionLabel>
            <Group style={{ backgroundColor: c.surface }}>
              <Row first title={fill(t.only, p.chatName)} subtitle={t.best} onPress={() => setScopeAll(false)} right={!scopeAll ? <Check size={20} color={c.primaryStrong} /> : undefined} chevron={false} />
              <Row title={t.all} subtitle={fill(t.chats, localNumber(total, lang))} onPress={() => setScopeAll(true)} right={scopeAll ? <Check size={20} color={c.primaryStrong} /> : undefined} chevron={false} />
            </Group>
          </>
        ) : null}
        <View style={s.facts}><Steps items={facts} numbers={facts.map((_, i) => localNumber(i + 1, lang))} /></View>
        <TextLink label={t.lost} onPress={() => Dialog.alert(t.lost, t.lostBody)} />
      </KeyboardAwareScrollView>
      <KeyboardStickyView style={{ backgroundColor: c.cardBg }}>
        <BottomBar><Button title={p.kind === 'hidden' ? t.resetCode : t.resetLock} loading={busy} disabled={!identifier.trim() || !password} onPress={() => void submit()} /></BottomBar>
      </KeyboardStickyView>
    </View>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1 },
  scroll: { paddingBottom: 20 },
  fields: { gap: 12, marginTop: 6, marginBottom: 12 },
  facts: { marginTop: 6, marginBottom: 6 },
});

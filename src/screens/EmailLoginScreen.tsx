import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { UserRound } from 'lucide-react-native';
import { AuthLink, AuthPage, ErrorLine } from '../components/auth/AuthKit';
import { PasswordField, TextField } from '../components/backup/BackupParts';
import { useLanguage } from '../context/LanguageContext';
import { useColors } from '../hooks/useColors';
import { useAppDispatch } from '../hooks/redux';
import { loginCopy, problemText } from '../i18n/loginCopy';
import { login, maskSentTo, type Failed } from '../services/loginApi';
import { PublicStackNavigatorParamList } from '../types/navigators';
import { Avatar, Button } from '../ui';
import { loginIdKind, readLoginId } from '../utils/loginIdentifier';

type Props = NativeStackScreenProps<PublicStackNavigatorParamList, 'EmailLogin'>;

/**
 * Email, phone number or username, and the password: the same account as in Hopenity.
 * An account this phone knows shows its photo and name instead, and asks only for the password.
 */
const EmailLoginScreen: React.FC<Props> = ({ navigation, route }) => {
  const c = useColors();
  const t = loginCopy(useLanguage().lang);
  const dispatch = useAppDispatch();
  const [typed, setTyped] = useState(route.params?.prefill ?? '');
  const [password, setPassword] = useState('');
  const knownId = readLoginId(route.params?.prefill ?? '');
  // Without a usable email, phone or username the password alone would not be enough.
  const [account, setAccount] = useState(knownId ? route.params?.account ?? null : null);
  /** What is wrong, and the box it belongs to (none: not about either). */
  const [error, setError] = useState<{ at?: 'id' | 'password'; text: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const busy = useRef(false);
  const idRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const passwordRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  // From the known account to the full form: typing starts in its first box.
  const wasKnown = !!route.params?.account;
  useEffect(() => { if (wasKnown && !account) idRef.current?.focus(); }, [wasKnown, account]);

  const show = (text: string, at?: 'id' | 'password') => {
    setError({ at, text });
    (at === 'id' ? idRef : at === 'password' ? passwordRef : null)?.current?.focus();
  };

  const explain = (r: Failed) => {
    const kind = loginIdKind(typed);
    // Its email or username has changed since: let them type the new one.
    if (r.why === 'no_account') setAccount(null);
    if (r.why === 'no_account') return show(kind === 'email' ? t.noEmailAccount : kind === 'phone' ? t.noPhoneAccount : t.noUsernameAccount, 'id');
    return show(problemText(r, t), r.why === 'wrong_password' ? 'password' : undefined);
  };

  // From the keyboard's Go key the text comes along: right after the last letter, state can still be one behind.
  const submit = async (secret = password) => {
    if (busy.current) return;
    if (!typed.trim()) return show(t.noId, 'id');
    const id = readLoginId(typed);
    if (!id) return show({ email: t.badEmail, phone: t.badPhone, username: t.badUsername }[loginIdKind(typed)], 'id');
    if (!secret) return show(t.noPassword, 'password');
    busy.current = true;
    setLoading(true);
    setError(null);
    // The password goes as typed: a space at its end belongs to it.
    const r = await login(dispatch, { ...id, password: secret });
    busy.current = false;
    setLoading(false);
    if (r.kind === 'failed') return explain(r);
    if (r.kind === 'pending') {
      navigation.navigate(r.pending.hasTrustedDevices ? 'DeviceApprovalWait' : 'LoginCode', { pending: r.pending, id, password: secret });
    }
  };

  return (
    <AuthPage title={t.title} body={account ? t.knownBody : t.body} onBack={() => navigation.goBack()}>
      {account ? (
        <View accessible style={[s.account, { backgroundColor: c.surface }]}>
          <Avatar uri={account.avatar} name={account.name} size={52} />
          <View style={s.names}>
            <Text numberOfLines={1} style={[s.name, { color: c.textPrimary }]}>{account.name}</Text>
            {/* Partly hidden: the phone may be in someone else's hands. */}
            <Text numberOfLines={1} style={[s.id, { color: c.textSecondary }]}>{knownId?.username ? `@${knownId.username}` : maskSentTo(knownId ?? {})}</Text>
          </View>
        </View>
      ) : (
        <>
      <TextField
        inputRef={idRef}
        status={error?.at === 'id' ? 'bad' : undefined}
        value={typed}
        onChangeText={v => { setTyped(v); setError(null); }}
        label={t.id}
        icon={<UserRound size={20} color={c.textSecondary} />}
        keyboardType="email-address"
        textContentType="username"
        autoComplete="username"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => passwordRef.current?.focus()}
      />
      <ErrorLine text={error?.at === 'id' ? error.text : null} />
        </>
      )}
      <View style={{ height: 12 }} />
      <PasswordField
        inputRef={passwordRef}
        status={error?.at === 'password' ? 'bad' : undefined}
        value={password}
        onChangeText={v => { setPassword(v); setError(null); }}
        label={t.password}
        t={t}
        textContentType="password"
        autoComplete="current-password"
        autoFocus={!!account}
        returnKeyType="go"
        onSubmitEditing={e => submit(e.nativeEvent.text)}
      />
      <ErrorLine text={error && error.at !== 'id' ? error.text : null} />
      <AuthLink title={t.forgot} align="flex-end" onPress={() => navigation.navigate('ForgotPassword', { prefill: typed.trim() })} />
      <Button title={t.login} onPress={() => submit()} loading={loading} style={{ marginHorizontal: 20, marginTop: 8 }} />
      {account ? <AuthLink title={t.notYou} onPress={() => { setAccount(null); setTyped(''); setPassword(''); setError(null); }} /> : null}
    </AuthPage>
  );
};

const s = StyleSheet.create({
  account: { flexDirection: 'row', alignItems: 'center', gap: 14, marginHorizontal: 20, padding: 14, borderRadius: 24 },
  names: { flex: 1 },
  name: { fontSize: 17, lineHeight: 26, fontWeight: '700' },
  id: { fontSize: 14.5, lineHeight: 20 },
});

export default EmailLoginScreen;

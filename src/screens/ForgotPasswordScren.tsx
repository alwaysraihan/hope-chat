import React, { useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Mail } from 'lucide-react-native';
import { Dialog } from '../components/AppDialog';
import { AuthPage, CodeBoxes, ErrorLine, ResendLine } from '../components/auth/AuthKit';
import { PasswordField, TextField } from '../components/backup/BackupParts';
import { useLanguage } from '../context/LanguageContext';
import { useColors } from '../hooks/useColors';
import { loginCopy, problemText } from '../i18n/loginCopy';
import { maskSentTo, resetPassword, sendResetCode } from '../services/loginApi';
import { PublicStackNavigatorParamList } from '../types/navigators';
import { Button } from '../ui';
import { readLoginId, type LoginId } from '../utils/loginIdentifier';

type Props = NativeStackScreenProps<PublicStackNavigatorParamList, 'ForgotPassword'>;

/** A new password for the Hopenity account: where to send a code, then the code and the new password. */
const ForgotPassword: React.FC<Props> = ({ navigation, route }) => {
  const c = useColors();
  const t = loginCopy(useLanguage().lang);
  const [typed, setTyped] = useState(() => {
    const first = route.params?.prefill ?? '';
    return readLoginId(first)?.username ? '' : first;
  });
  const [id, setId] = useState<LoginId | null>(null);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [sentAt, setSentAt] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const busy = useRef(false);

  const run = async (work: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true;
    setLoading(true);
    setError(null);
    try {
      await work();
    } finally {
      busy.current = false;
      setLoading(false);
    }
  };

  const send = (to: LoginId | null) => run(async () => {
    if (!to || to.username) return setError(t.resetBadId);
    const r = await sendResetCode(to);
    if (r.kind === 'failed') return setError(problemText(r, t));
    setCode('');
    setId(to);
    setSentAt(Date.now());
  });

  const save = (secret = password) => run(async () => {
    if (!id || code.length !== 6 || secret.length < 6) return;
    const r = await resetPassword(id, code, secret);
    if (r.kind === 'failed') return setError(problemText(r, t));
    navigation.popTo('EmailLogin', { prefill: typed.trim() });
    Dialog.alert(t.resetDone, t.resetDoneBody);
  });

  if (!id) {
    return (
      <AuthPage title={t.resetTitle} body={t.resetBody} onBack={() => navigation.goBack()}>
        <TextField
          value={typed}
          onChangeText={v => { setTyped(v); setError(null); }}
          label={t.resetId}
          icon={<Mail size={20} color={c.textSecondary} />}
          keyboardType="email-address"
          textContentType="username"
          autoComplete="username"
          returnKeyType="send"
          // The text comes with the event: right after the last letter, state can still be one behind.
          onSubmitEditing={e => { setTyped(e.nativeEvent.text); void send(readLoginId(e.nativeEvent.text)); }}
        />
        <ErrorLine text={error} />
        <Button title={t.resetSend} onPress={() => send(readLoginId(typed))} loading={loading} disabled={!typed.trim()} style={{ marginHorizontal: 20, marginTop: 20 }} />
      </AuthPage>
    );
  }

  const change = () => { setId(null); setError(null); };
  return (
    <AuthPage
      title={t.codeTitle}
      onBack={change}
      body={<>{t.resetSent.replace('{to}', () => maskSentTo(id))} <Text accessibilityRole="link" onPress={change} style={{ color: c.primaryStrong, fontWeight: '600' }}>{t.change}</Text></>}
    >
      <CodeBoxes value={code} onChange={v => { setCode(v); setError(null); }} label={t.codeBox} autoFocus />
      <View style={{ height: 14 }} />
      <PasswordField
        value={password}
        onChangeText={v => { setPassword(v); setError(null); }}
        label={t.newPassword}
        t={t}
        textContentType="newPassword"
        autoComplete="new-password"
        returnKeyType="go"
        onSubmitEditing={e => save(e.nativeEvent.text)}
      />
      {password.length > 0 && password.length < 6 ? <Text style={{ fontSize: 13.5, marginHorizontal: 24, marginTop: 8, color: c.textSecondary }}>{t.short}</Text> : null}
      <ErrorLine text={error} />
      <Button title={t.resetDo} onPress={() => save()} loading={loading} disabled={code.length !== 6 || password.length < 6} style={{ marginHorizontal: 20, marginTop: 20, marginBottom: 4 }} />
      <ResendLine sentAt={sentAt} busy={loading} onResend={() => send(id)} t={t} />
    </AuthPage>
  );
};

export default ForgotPassword;

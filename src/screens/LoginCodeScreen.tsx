import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AuthPage, CodeBoxes, ErrorLine, ResendLine } from '../components/auth/AuthKit';
import { useLanguage } from '../context/LanguageContext';
import { useColors } from '../hooks/useColors';
import { useAppDispatch } from '../hooks/redux';
import { loginCopy, problemText } from '../i18n/loginCopy';
import { sendLoginCode, verifyLoginCode, type Failed } from '../services/loginApi';
import { PublicStackNavigatorParamList } from '../types/navigators';
import { Button } from '../ui';

type Props = NativeStackScreenProps<PublicStackNavigatorParamList, 'LoginCode'>;

/** The 6-digit code that lets a new phone in. It goes to the account's own email or phone. */
const LoginCodeScreen: React.FC<Props> = ({ navigation, route }) => {
  const { pending, id } = route.params;
  const c = useColors();
  const t = loginCopy(useLanguage().lang);
  const dispatch = useAppDispatch();
  const [code, setCode] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [sentAt, setSentAt] = useState<number | null>(null);
  const [problem, setProblem] = useState<Failed | null>(null);
  const [sending, setSending] = useState(true);
  const [checking, setChecking] = useState(false);
  const busy = useRef(false);

  const send = useCallback(async () => {
    setSending(true);
    setProblem(null);
    setCode('');
    const r = await sendLoginCode(pending.requestToken, id);
    setSending(false);
    if (r.kind === 'failed') return setProblem(r);
    setSentTo(r.sentTo);
    setSentAt(Date.now());
  }, [pending.requestToken, id]);

  const asked = useRef(false);
  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    void send();
  }, [send]);

  const verify = async (otp: string) => {
    if (busy.current || otp.length !== 6) return;
    busy.current = true;
    setChecking(true);
    setProblem(null);
    const r = await verifyLoginCode(dispatch, pending.requestToken, id, otp);
    if (r.kind === 'in') return;
    busy.current = false;
    setChecking(false);
    setProblem(r.kind === 'failed' ? r : { kind: 'failed', why: 'closed', message: '' });
    if (r.kind === 'failed' && r.why === 'code_wrong') setCode('');
  };

  // These cannot be put right here: only a new login helps.
  const over = problem?.why === 'closed' || problem?.why === 'no_address' || problem?.why === 'phone_off' || problem?.why === 'deleting';

  return (
    <AuthPage title={t.codeTitle} body={`${sentTo ? t.codeSent.replace('{to}', () => sentTo) : sending ? t.codeSending : t.codeWhy}`} onBack={() => navigation.goBack()}>
      <CodeBoxes
        value={code}
        onChange={v => {
          if (checking) return;
          setCode(v);
          if (v) setProblem(p => (p?.why === 'code_wrong' ? null : p));
          // The last digit sends it, typed, pasted or filled in by the phone.
          if (v.length === 6) void verify(v);
        }}
        label={t.codeBox}
        bad={problem?.why === 'code_wrong'}
        autoFocus
      />
      <ErrorLine text={problem ? problemText(problem, t) : null} />
      {over ? (
        <Button title={t.again} onPress={() => navigation.popTo('EmailLogin')} style={s.button} />
      ) : (
        <>
          <Button title={t.verify} onPress={() => verify(code)} loading={checking} disabled={code.length !== 6} style={s.button} />
          {sending ? null : <ResendLine sentAt={sentAt} busy={checking} onResend={send} t={t} />}
          {sentTo?.includes('@') ? <Text style={[s.spam, { color: c.textSecondary }]}>{t.spam}</Text> : null}
        </>
      )}
    </AuthPage>
  );
};

export default LoginCodeScreen;

const s = StyleSheet.create({
  button: { marginHorizontal: 20, marginTop: 24, marginBottom: 4 },
  spam: { fontSize: 13.5, lineHeight: 19, textAlign: 'center', marginHorizontal: 32, marginTop: 4 },
});

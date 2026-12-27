import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { CircleCheck, CircleX, Smartphone } from 'lucide-react-native';
import { AuthPage, clock, ErrorLine } from '../components/auth/AuthKit';
import { useLanguage } from '../context/LanguageContext';
import { useColors } from '../hooks/useColors';
import { useAppDispatch } from '../hooks/redux';
import { loginCopy, problemText } from '../i18n/loginCopy';
import { approvalStatus, login, type ApprovalStatus } from '../services/loginApi';
import { PublicStackNavigatorParamList } from '../types/navigators';
import { Button } from '../ui';

type Props = NativeStackScreenProps<PublicStackNavigatorParamList, 'DeviceApprovalWait'>;

const CHECK_EVERY_MS = 5000;

/** A login from a phone the account does not know: approve it in Hopenity on another phone, or use a code. */
const DeviceApprovalWaitScreen: React.FC<Props> = ({ navigation, route }) => {
  const { pending, id, password } = route.params;
  const c = useColors();
  const t = loginCopy(useLanguage().lang);
  const dispatch = useAppDispatch();
  const [status, setStatus] = useState<ApprovalStatus>('PENDING');
  const [error, setError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const busy = useRef(false);

  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const ends = pending.expiresAt ? new Date(pending.expiresAt).getTime() : NaN;
  const left = Number.isNaN(ends) ? null : Math.max(0, Math.round((ends - now) / 1000));

  // Approved: log in again with the same details. Once; after a failure the button tries again.
  const signIn = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setSigningIn(true);
    setError(null);
    const r = await login(dispatch, { ...id, password });
    if (r.kind === 'in') return;
    busy.current = false;
    setSigningIn(false);
    setError(r.kind === 'failed' ? problemText(r, t) : t.closed);
  }, [dispatch, id, password, t]);

  // Only while this page is in front: the code page signs in by itself, and a second login would replace its session.
  useFocusEffect(
    useCallback(() => {
      if (status !== 'PENDING') return;
      let gone = false;
      let asking = false;
      const check = async () => {
        if (asking || AppState.currentState !== 'active') return;
        asking = true;
        const next = await approvalStatus(pending.requestToken);
        asking = false;
        if (gone || !next || next === 'PENDING') return;
        setStatus(next);
        if (next === 'APPROVED') void signIn();
      };
      const timer = setInterval(check, CHECK_EVERY_MS);
      const back = AppState.addEventListener('change', state => { if (state === 'active') void check(); });
      void check();
      return () => { gone = true; clearInterval(timer); back.remove(); };
    }, [status, pending.requestToken, signIn]),
  );

  const over = status === 'DENIED' || status === 'EXPIRED';
  const line = status === 'APPROVED' ? t.approved : status === 'DENIED' ? t.denied : status === 'EXPIRED' ? t.expired : t.waiting;

  return (
    <AuthPage title={t.waitTitle} body={t.waitBody} onBack={() => navigation.goBack()}>
      <View style={[s.card, { backgroundColor: c.surface }]}>
        <View style={s.row}>
          <Smartphone size={22} color={c.textPrimary} />
          <View style={{ flex: 1 }}>
            <Text style={[s.small, { color: c.textSecondary }]}>{t.thisPhone}</Text>
            <Text style={[s.name, { color: c.textPrimary }]}>{pending.deviceName ?? 'HopeChat'}</Text>
          </View>
        </View>
        <View style={[s.rule, { backgroundColor: c.border }]} />
        <View style={s.row} accessible accessibilityLiveRegion="polite">
          {over ? <CircleX size={22} color={c.error} /> : status === 'APPROVED' && !signingIn ? <CircleCheck size={22} color={c.success} /> : <ActivityIndicator size="small" color={c.primary} style={{ width: 22 }} />}
          <Text style={[s.status, { color: over ? c.error : c.textPrimary }]}>{line}</Text>
          {status === 'PENDING' && left != null ? <Text style={[s.small, s.clock, { color: c.textSecondary }]}>{t.left.replace('{t}', clock(left))}</Text> : null}
        </View>
      </View>
      {over ? <Text style={[s.more, { color: c.textSecondary }]}>{status === 'DENIED' ? t.deniedBody : t.expiredBody}</Text> : null}
      <ErrorLine text={error} />
      <View style={{ height: 24 }} />
      {over ? (
        <Button title={t.again} onPress={() => navigation.popTo('EmailLogin')} style={s.button} />
      ) : status === 'APPROVED' ? (
        <Button title={t.retry} onPress={signIn} loading={signingIn} style={s.button} />
      ) : (
        <Button title={t.useCode} onPress={() => navigation.navigate('LoginCode', route.params)} style={s.button} />
      )}
    </AuthPage>
  );
};

export default DeviceApprovalWaitScreen;

const s = StyleSheet.create({
  card: { marginHorizontal: 20, borderRadius: 22, paddingHorizontal: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, minHeight: 56 },
  rule: { height: StyleSheet.hairlineWidth, marginLeft: 36 },
  small: { fontSize: 13, lineHeight: 18 },
  clock: { fontVariant: ['tabular-nums'] },
  name: { fontSize: 16, fontWeight: '700', marginTop: 1 },
  status: { flex: 1, fontSize: 15, fontWeight: '600' },
  more: { fontSize: 14.5, lineHeight: 20, marginHorizontal: 24, marginTop: 12 },
  button: { marginHorizontal: 20 },
});

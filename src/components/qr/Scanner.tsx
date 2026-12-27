import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Camera, useCameraDevice, useCameraPermission, useCodeScanner } from 'react-native-vision-camera';
import { CameraOff, ChevronLeft, Flashlight, MessageCircle, QrCode } from 'lucide-react-native';
import { useAppSelector } from '../../hooks/redux';
import { selectHopenityProfile } from '../../redux/features/auth/authSlice';
import { useColors } from '../../context/ThemeContext';
import type { QrCopy } from '../../i18n/qrCopy';
import { setPendingPeerLink } from '../../services/peerDeepLink';
import { fetchPerson, type Person } from '../../services/person';
import { readQr } from '../../services/qrLink';
import { offerSettings } from '../../utils/permissions';
import VerifiedBadge from '../VerifiedBadge';
import { Avatar, Button, haptic, IconButton, Pop, Press } from '../../ui';
import { ScreenBars } from '../../ui/ScreenBars';

/** Reads a HopeChat code. A person is shown first; the chat starts only when Message is pressed. */
export function Scanner({ t, onMyCode }: { t: QrCopy; onMyCode: () => void }) {
  const insets = useSafeAreaInsets();
  const c = useColors();
  const nav = useNavigation<any>();
  const focused = useIsFocused();
  const token = useAppSelector(st => st.auth.token);
  const me = useAppSelector(selectHopenityProfile);
  const { hasPermission, requestPermission } = useCameraPermission();
  const device = useCameraDevice('back');
  const [torch, setTorch] = useState(false);
  const [looking, setLooking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [person, setPerson] = useState<Person | null>(null);
  /** The camera reports the same code many times a second: each one is looked at once. */
  const last = useRef('');
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    if (!hasPermission) void requestPermission();
    return () => { alive.current = false; };
    // Asked once on opening; the button covers a "no".
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onText = async (text: string | undefined) => {
    if (!text || text === last.current || looking || person) return;
    last.current = text;
    const target = readQr(text);
    if (!target) return setProblem(t.notOurs);
    if (target.kind === 'group') {
      haptic('success');
      return nav.replace('JoinGroup', { inviteCode: target.code });
    }
    setProblem(null);
    setLooking(true);
    // The name and photo come from the server, never from the code.
    const found = await fetchPerson(target.id, token);
    if (!alive.current) return;
    setLooking(false);
    if (found === 'failed') { last.current = ''; return setProblem(t.failed); }
    if (found === 'none') return setProblem(t.none);
    if (found.id === String(me?.userId)) return setProblem(t.own);
    haptic('success');
    setPerson(found);
  };
  const codeScanner = useCodeScanner({ codeTypes: ['qr'], onCodeScanned: codes => void onText(codes[0]?.value) });

  const message = () => {
    if (!person) return;
    // The chat list opens it: that finds the existing chat (and its lock) or starts one.
    nav.popTo('BottomTab', { screen: 'Home' });
    setPendingPeerLink({ peerId: person.id, displayName: person.name, avatarUrl: person.image });
  };
  const again = () => { last.current = ''; setProblem(null); setPerson(null); };
  const askCamera = () => void requestPermission().then(ok => { if (!ok) offerSettings('camera'); });

  const ready = hasPermission && !!device;
  return (
    <View style={s.page}>
      <ScreenBars icons="light" />
      {ready ? (
        <Camera style={StyleSheet.absoluteFill} device={device} isActive={focused && !person} codeScanner={codeScanner} torch={torch && focused && !person ? 'on' : 'off'} onError={() => setProblem(t.cameraFailed)} />
      ) : null}

      <View style={[s.top, { paddingTop: insets.top }]}>
        <IconButton label="Back" tint={DIM} onPress={() => nav.goBack()} icon={<ChevronLeft size={24} color="#FFFFFF" />} />
        <Text style={s.title}>{t.scanCode}</Text>
        {ready && device?.hasTorch && !person ? (
          <IconButton label={t.light} tint={torch ? '#FFFFFF' : DIM} onPress={() => setTorch(v => !v)} icon={<Flashlight size={20} color={torch ? '#0E0F14' : '#FFFFFF'} />} />
        ) : <View style={s.gap} />}
      </View>

      <View style={s.middle}>
        {person ? null : (
          <>
            <View style={s.frame}>
              <View style={[s.corner, s.tl]} /><View style={[s.corner, s.tr]} /><View style={[s.corner, s.bl]} /><View style={[s.corner, s.br]} />
              {!ready ? <CameraOff size={38} color="rgba(255,255,255,0.7)" /> : looking ? <ActivityIndicator color="#FFFFFF" size="large" /> : null}
            </View>
            <Text accessibilityLiveRegion="polite" style={s.hint}>
              {!hasPermission ? t.allowTitle : !device ? t.noCamera : problem ?? (looking ? t.looking : t.point)}
            </Text>
            {!hasPermission ? <Button size="md" title={t.allow} onPress={askCamera} /> : null}
          </>
        )}
      </View>

      <View style={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 14 }}>
        {person ? (
          <Pop style={[s.found, { backgroundColor: c.cardBg }]}>
            <Avatar uri={person.image} name={person.name} size={76} />
            <View style={s.nameRow}>
              <Text style={[s.name, { color: c.textPrimary }]} numberOfLines={1}>{person.name}</Text>
              {person.verified ? <VerifiedBadge size={17} /> : null}
            </View>
            {person.username ? <Text style={[s.sub, { color: c.textSecondary }]} numberOfLines={1}>@{person.username}</Text> : null}
            <View style={s.buttons}>
              <Button style={s.grow} variant="secondary" title={t.again} onPress={again} />
              <Button style={s.grow} title={t.message} onPress={message} icon={<MessageCircle size={18} color="#FFFFFF" />} />
            </View>
          </Pop>
        ) : (
          <Press scale={0.96} onPress={onMyCode} accessibilityRole="button" style={s.mine}>
            <QrCode size={20} color="#FFFFFF" />
            <Text style={s.mineText}>{t.myCode}</Text>
          </Press>
        )}
      </View>
    </View>
  );
}

const EDGE = 4;
const DIM = 'rgba(255,255,255,0.16)';
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#0E0F14' },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, minHeight: 52 },
  title: { color: '#FFFFFF', fontSize: 17, fontWeight: '700' },
  gap: { width: 40, height: 40 },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 26, paddingHorizontal: 30 },
  frame: { width: 250, height: 250, alignItems: 'center', justifyContent: 'center' },
  corner: { position: 'absolute', width: 52, height: 52, borderColor: '#FFFFFF' },
  tl: { top: 0, left: 0, borderTopWidth: EDGE, borderLeftWidth: EDGE, borderTopLeftRadius: 32 },
  tr: { top: 0, right: 0, borderTopWidth: EDGE, borderRightWidth: EDGE, borderTopRightRadius: 32 },
  bl: { bottom: 0, left: 0, borderBottomWidth: EDGE, borderLeftWidth: EDGE, borderBottomLeftRadius: 32 },
  br: { bottom: 0, right: 0, borderBottomWidth: EDGE, borderRightWidth: EDGE, borderBottomRightRadius: 32 },
  hint: { color: '#FFFFFF', fontSize: 16, lineHeight: 22, fontWeight: '600', textAlign: 'center', textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 6 },
  mine: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 9, height: 50, paddingHorizontal: 22, borderRadius: 25, backgroundColor: DIM },
  mineText: { color: '#FFFFFF', fontSize: 15.5, fontWeight: '600' },
  found: { alignItems: 'center', padding: 20, borderRadius: 30 },
  grow: { flex: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 10 },
  name: { flexShrink: 1, fontSize: 20, fontWeight: '700', letterSpacing: -0.3 },
  sub: { fontSize: 14.5, marginTop: 2 },
  buttons: { flexDirection: 'row', gap: 10, marginTop: 18 },
});

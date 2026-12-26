import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import { Camera, useCameraDevice, useCameraPermission, useCodeScanner } from 'react-native-vision-camera';
import { CameraOff, Flashlight, MessageCircle } from 'lucide-react-native';
import { useAppSelector } from '../../hooks/redux';
import { selectHopenityProfile } from '../../redux/features/auth/authSlice';
import { useColors } from '../../context/ThemeContext';
import type { QrCopy } from '../../i18n/qrCopy';
import { setPendingPeerLink } from '../../services/peerDeepLink';
import { fetchPerson, type Person } from '../../services/person';
import { readQr } from '../../services/qrLink';
import { offerSettings } from '../../utils/permissions';
import VerifiedBadge from '../VerifiedBadge';
import { Avatar, Button, haptic, IconButton, Pop } from '../../ui';

/** Reads a HopeChat code. A person is shown first; the chat starts only when Message is pressed. */
export function Scanner({ t }: { t: QrCopy }) {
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
      <View style={s.view}>
        {ready ? (
          <Camera style={StyleSheet.absoluteFill} device={device} isActive={focused && !person} codeScanner={codeScanner} torch={torch && focused && !person ? 'on' : 'off'} onError={() => setProblem(t.cameraFailed)} />
        ) : (
          <View style={s.off}>
            <CameraOff size={34} color="rgba(255,255,255,0.7)" />
            <Text style={s.offText}>{hasPermission ? t.noCamera : t.allowTitle}</Text>
            {!hasPermission ? <Button size="md" title={t.allow} onPress={askCamera} /> : null}
          </View>
        )}
        {ready && !person ? (
          <View pointerEvents="none" style={s.frame}>
            <View style={[s.corner, s.tl]} /><View style={[s.corner, s.tr]} /><View style={[s.corner, s.bl]} /><View style={[s.corner, s.br]} />
          </View>
        ) : null}
        {looking ? <View style={s.busy} accessible accessibilityLabel={t.looking}><ActivityIndicator color="#FFFFFF" size="large" /></View> : null}
        {ready && device?.hasTorch && !person ? (
          <IconButton style={s.torch} label={t.light} tint={torch ? '#FFFFFF' : 'rgba(0,0,0,0.45)'} onPress={() => setTorch(v => !v)} icon={<Flashlight size={20} color={torch ? '#0E0F14' : '#FFFFFF'} />} />
        ) : null}
      </View>

      {person ? (
        <Pop style={[s.found, { backgroundColor: c.cardBg }]}>
          <View style={s.who}>
            <Avatar uri={person.image} name={person.name} size={56} />
            <View style={s.grow}>
              <View style={s.nameRow}>
                <Text style={[s.name, { color: c.textPrimary }]} numberOfLines={1}>{person.name}</Text>
                {person.verified ? <VerifiedBadge size={15} /> : null}
              </View>
              {person.username ? <Text style={[s.sub, { color: c.textSecondary }]} numberOfLines={1}>@{person.username}</Text> : null}
            </View>
          </View>
          <View style={s.buttons}>
            <Button style={s.grow} size="md" variant="secondary" title={t.again} onPress={again} />
            <Button style={s.grow} size="md" title={t.message} onPress={message} icon={<MessageCircle size={17} color="#FFFFFF" />} />
          </View>
        </Pop>
      ) : ready ? (
        <Text accessibilityLiveRegion="polite" style={[s.hint, { color: problem ? c.error : c.textSecondary }]}>{problem ?? (looking ? t.looking : t.point)}</Text>
      ) : null}
    </View>
  );
}

const EDGE = 4;
const s = StyleSheet.create({
  page: { flex: 1, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 34 },
  view: { flex: 1, borderRadius: 28, overflow: 'hidden', backgroundColor: '#0E0F14', alignItems: 'center', justifyContent: 'center' },
  off: { alignItems: 'center', gap: 14, paddingHorizontal: 30 },
  offText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600', textAlign: 'center' },
  frame: { width: 232, height: 232 },
  corner: { position: 'absolute', width: 46, height: 46, borderColor: '#FFFFFF' },
  tl: { top: 0, left: 0, borderTopWidth: EDGE, borderLeftWidth: EDGE, borderTopLeftRadius: 26 },
  tr: { top: 0, right: 0, borderTopWidth: EDGE, borderRightWidth: EDGE, borderTopRightRadius: 26 },
  bl: { bottom: 0, left: 0, borderBottomWidth: EDGE, borderLeftWidth: EDGE, borderBottomLeftRadius: 26 },
  br: { bottom: 0, right: 0, borderBottomWidth: EDGE, borderRightWidth: EDGE, borderBottomRightRadius: 26 },
  busy: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.35)' },
  torch: { position: 'absolute', bottom: 18, width: 48, height: 48, borderRadius: 24 },
  hint: { marginTop: 16, fontSize: 15, lineHeight: 20, textAlign: 'center' },
  found: { marginTop: 14, padding: 16, borderRadius: 22, gap: 14 },
  who: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  grow: { flex: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  name: { flexShrink: 1, fontSize: 17, fontWeight: '700' },
  sub: { fontSize: 14, marginTop: 1 },
  buttons: { flexDirection: 'row', gap: 10 },
});

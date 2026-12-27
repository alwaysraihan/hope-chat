import React, { useRef, useState } from 'react';
import { ActivityIndicator, Clipboard, Image, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import RNShare from 'react-native-share';
import { captureRef } from 'react-native-view-shot';
import { Link2, ScanLine, Share2, type LucideIcon } from 'lucide-react-native';
import { useAppSelector } from '../../hooks/redux';
import { selectHopenityProfile } from '../../redux/features/auth/authSlice';
import { useColors } from '../../context/ThemeContext';
import type { QrCopy } from '../../i18n/qrCopy';
import { myQrLink } from '../../services/qrLink';
import { Toast } from '../Toast';
import VerifiedBadge from '../VerifiedBadge';
import { Avatar, EmptyState, Press } from '../../ui';
import { RoundQr } from './RoundQr';

const WORDMARK = require('../../assets/hopechat-wordmark.png');

/** My code on a card. It looks the same in dark mode: scanners need dark on light, and it is what gets shared. */
export function MyCode({ t, onScan }: { t: QrCopy; onScan: () => void }) {
  const { width } = useWindowDimensions();
  const c = useColors();
  const me = useAppSelector(selectHopenityProfile);
  const link = myQrLink(me?.userId);
  const card = useRef<React.ComponentRef<typeof View>>(null);
  const [busy, setBusy] = useState(false);

  if (!link || !me) return <EmptyState title={t.noCode} />;

  const share = async () => {
    setBusy(true);
    try {
      const file = await captureRef(card, { format: 'png', quality: 1, result: 'tmpfile', fileName: 'HopeChat QR code' });
      await RNShare.open({ url: file.startsWith('file://') ? file : `file://${file}`, type: 'image/png', message: `${t.shareText}\n${link}`, failOnCancel: false });
    } catch {
      Toast.error(t.shareFailed);
    } finally {
      setBusy(false);
    }
  };
  const copy = () => { Clipboard.setString(link); Toast.success(t.copied); };

  const qr = Math.min(width - 2 * (SIDE + FRAME + PAD), 250);
  return (
    <ScrollView contentContainerStyle={s.page} showsVerticalScrollIndicator={false}>
      <View ref={card} collapsable={false} style={[s.card, { backgroundColor: c.primary }]}>
        <View style={s.panel}>
          <View style={s.photo}><Avatar uri={me.avatarUrl} name={me.displayName} size={PHOTO} /></View>
          <View style={s.nameRow}>
            <Text style={s.name} numberOfLines={1}>{me.displayName}</Text>
            {me.isVerified ? <VerifiedBadge size={18} /> : null}
          </View>
          <Text style={s.caption}>{t.onCard}</Text>
          <View accessible accessibilityRole="image" accessibilityLabel={t.myCode}>
            <RoundQr value={link} size={qr} accent={c.primary} />
          </View>
        </View>
        <Image source={WORDMARK} style={s.mark} resizeMode="contain" accessibilityLabel="HopeChat" />
      </View>
      <View style={[s.actions, { backgroundColor: c.cardBg }]}>
        <Action label={t.share} icon={Share2} onPress={share} busy={busy} />
        <View style={[s.rule, { backgroundColor: c.hairline }]} />
        <Action label={t.copy} icon={Link2} onPress={copy} />
        <View style={[s.rule, { backgroundColor: c.hairline }]} />
        <Action label={t.scanCode} icon={ScanLine} onPress={onScan} />
      </View>
      <Text style={[s.note, { color: c.textSecondary }]}>{t.note}</Text>
    </ScrollView>
  );
}

function Action({ label, icon: Icon, onPress, busy }: { label: string; icon: LucideIcon; onPress: () => void; busy?: boolean }) {
  const c = useColors();
  return (
    <Press scale={0.94} onPress={onPress} disabled={busy} accessibilityRole="button" accessibilityLabel={label} style={s.action}>
      {busy ? <ActivityIndicator style={s.icon} color={c.primary} /> : <Icon size={24} color={c.primary} strokeWidth={2} />}
      <Text style={[s.label, { color: c.textPrimary }]} numberOfLines={1}>{label}</Text>
    </Press>
  );
}

const SIDE = 32;
const FRAME = 14;
const PAD = 24;
const PHOTO = 84;
const s = StyleSheet.create({
  page: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: SIDE, paddingTop: 12, paddingBottom: 48 },
  card: { paddingTop: FRAME + PHOTO / 2, paddingHorizontal: FRAME, borderRadius: 36 },
  panel: { alignItems: 'center', paddingBottom: PAD, paddingHorizontal: PAD, borderRadius: 26, backgroundColor: '#FFFFFF' },
  photo: { marginTop: -PHOTO / 2, borderRadius: PHOTO, borderWidth: 5, borderColor: '#FFFFFF', backgroundColor: '#FFFFFF' },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 8 },
  name: { flexShrink: 1, fontSize: 23, fontWeight: '800', letterSpacing: -0.5, color: '#0E0F14' },
  caption: { marginTop: 3, marginBottom: 20, fontSize: 14, textAlign: 'center', color: '#5D6170' },
  mark: { alignSelf: 'center', height: 24, width: 88, marginTop: 13, marginBottom: 12, tintColor: '#FFFFFF' },
  actions: { flexDirection: 'row', alignItems: 'center', marginTop: 14, borderRadius: 24 },
  action: { flex: 1, height: 80, alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 4 },
  rule: { width: StyleSheet.hairlineWidth, height: 36 },
  icon: { width: 24, height: 24 },
  label: { fontSize: 14, fontWeight: '600' },
  note: { marginTop: 16, fontSize: 13, lineHeight: 18, textAlign: 'center' },
});

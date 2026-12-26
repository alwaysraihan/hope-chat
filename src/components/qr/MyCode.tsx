import React, { useRef, useState } from 'react';
import { Clipboard, ScrollView, StyleSheet, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import RNShare from 'react-native-share';
import { captureRef } from 'react-native-view-shot';
import { Copy, Share2 } from 'lucide-react-native';
import { useAppSelector } from '../../hooks/redux';
import { selectHopenityProfile } from '../../redux/features/auth/authSlice';
import { useColors } from '../../context/ThemeContext';
import type { QrCopy } from '../../i18n/qrCopy';
import { myQrLink } from '../../services/qrLink';
import { Toast } from '../Toast';
import VerifiedBadge from '../VerifiedBadge';
import { Avatar, Button, EmptyState } from '../../ui';

const LOGO = require('../../assets/hopechat-official.png');

/** My code on a card. The card stays white in dark mode: scanners need dark on light, and it is what gets shared. */
export function MyCode({ t }: { t: QrCopy }) {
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

  return (
    <ScrollView contentContainerStyle={s.page} showsVerticalScrollIndicator={false}>
      <View ref={card} collapsable={false} style={s.card}>
        <Avatar uri={me.avatarUrl} name={me.displayName} size={72} />
        <View style={s.nameRow}>
          <Text style={s.name} numberOfLines={1}>{me.displayName}</Text>
          {me.isVerified ? <VerifiedBadge size={17} /> : null}
        </View>
        <View accessible accessibilityRole="image" accessibilityLabel={t.myCode} style={s.code}>
          <QRCode value={link} size={216} color="#0E0F14" backgroundColor="#FFFFFF" ecl="H" quietZone={8} logo={LOGO} logoSize={44} logoMargin={4} logoBorderRadius={12} logoBackgroundColor="#FFFFFF" />
        </View>
        <Text style={s.caption}>{t.onCard}</Text>
      </View>
      <View style={s.buttons}>
        <Button style={[s.grow, { backgroundColor: c.cardBg }]} variant="secondary" title={t.copy} onPress={copy} icon={<Copy size={18} color={c.textPrimary} />} />
        <Button style={s.grow} title={t.share} loading={busy} onPress={share} icon={<Share2 size={18} color="#FFFFFF" />} />
      </View>
      <Text style={[s.note, { color: c.textSecondary }]}>{t.note}</Text>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  page: { paddingHorizontal: 24, paddingTop: 20, paddingBottom: 40 },
  card: { alignItems: 'center', paddingTop: 24, paddingBottom: 22, paddingHorizontal: 20, borderRadius: 28, backgroundColor: '#FFFFFF' },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 10 },
  name: { flexShrink: 1, fontSize: 20, fontWeight: '700', letterSpacing: -0.3, color: '#0E0F14' },
  code: { marginTop: 14 },
  caption: { marginTop: 10, fontSize: 14, textAlign: 'center', color: '#5D6170' },
  buttons: { flexDirection: 'row', gap: 10, marginTop: 18 },
  grow: { flex: 1 },
  note: { marginTop: 16, fontSize: 13, lineHeight: 18, textAlign: 'center' },
});

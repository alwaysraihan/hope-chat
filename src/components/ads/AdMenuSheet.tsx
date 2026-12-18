import React, { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { CircleHelp, EyeOff, Flag } from 'lucide-react-native';
import { useColors } from '../../context/ThemeContext';
import { Button, Group, Row } from '../../ui';
import { REPORT_REASONS, type Ad, type ReportReason } from '../../services/v2/ads';
import { AdSheet } from './AdBits';

/** Three plain options (hide first, one tap), then a one-choice report step that also hides the ad. */
export default function AdMenuSheet({ ad, visible, onClose, onHide, onWhy, onReport }: { ad: Ad; visible: boolean; onClose: () => void; onHide: () => void; onWhy: () => void; onReport: (r: ReportReason) => void }) {
  const c = useColors();
  const [step, setStep] = useState<'menu' | 'report'>('menu');
  const [reason, setReason] = useState<ReportReason>('scam');
  useEffect(() => {
    if (visible) setStep('menu');
  }, [visible]);
  if (step === 'report') {
    return (
      <AdSheet visible={visible} title="Report this ad" onClose={onClose}>
        <Text style={{ fontSize: 14, color: c.textSecondary, marginHorizontal: 20, marginBottom: 8 }}>What's wrong with it?</Text>
        <Group>
          {REPORT_REASONS.map((r, i) => (
            <Pressable key={r.key} onPress={() => setReason(r.key)} accessibilityRole="radio" accessibilityState={{ checked: reason === r.key }} style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, borderTopWidth: i ? 0.5 : 0, borderTopColor: c.hairline }}>
              <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: reason === r.key ? c.textPrimary : c.textTertiary, alignItems: 'center', justifyContent: 'center' }}>
                {reason === r.key ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.textPrimary }} /> : null}
              </View>
              <Text style={{ flex: 1, fontSize: 15, color: c.textPrimary }}>{r.label}</Text>
            </Pressable>
          ))}
        </Group>
        <Text style={{ fontSize: 13.5, color: c.textSecondary, marginHorizontal: 20, marginVertical: 12 }}>
          We hide this ad now and the HopeChat team reviews it. The shop is not told who reported.
        </Text>
        <View style={{ paddingHorizontal: 16 }}>
          <Button title="Report and hide" onPress={() => onReport(reason)} />
        </View>
      </AdSheet>
    );
  }
  return (
    <AdSheet visible={visible} title={ad.advertiser.name} onClose={onClose}>
      <Group>
        <Row first icon={<EyeOff size={18} color={c.textPrimary} />} iconBg={c.surface2} title="Hide ad" chevron={false} onPress={onHide} />
        <Row icon={<CircleHelp size={18} color={c.textPrimary} />} iconBg={c.surface2} title="Why am I seeing this" chevron={false} onPress={onWhy} />
        <Row icon={<Flag size={18} color="#fff" />} iconBg={c.error} title="Report" destructive chevron={false} onPress={() => setStep('report')} />
      </Group>
    </AdSheet>
  );
}

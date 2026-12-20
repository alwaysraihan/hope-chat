import React from 'react';
import { Text, View } from 'react-native';
import { Pause, Play } from 'lucide-react-native';
import { useColors } from '../../context/ThemeContext';
import { Button, Card, Pill } from '../../ui';
import type { AdResults, Campaign } from '../../services/v2/ads';

const Stat = ({ v, l }: { v: string; l: string }) => {
  const c = useColors();
  return (
    <View accessible accessibilityLabel={`${l}: ${v}`} style={{ flex: 1, borderRadius: 16, backgroundColor: c.cardBg, padding: 14 }}>
      <Text style={{ fontSize: 24, fontWeight: '800', color: c.textPrimary }}>{v}</Text>
      <Text style={{ fontSize: 13, color: c.textSecondary }}>{l}</Text>
    </View>
  );
};

/** Plain numbers, a progress bar with a text value, and an always-visible pause/resume button. */
export default function CampaignResults({ campaign, results, onToggle }: { campaign: Campaign; results: AdResults | null; onToggle: () => void }) {
  const c = useColors();
  const paused = campaign.status === 'PAUSED';
  const pct = results ? Math.min(100, Math.round((results.spendBdt / Math.max(1, results.budgetBdt)) * 100)) : 0;
  const canToggle = campaign.status === 'ACTIVE' || paused;
  return (
    <View style={{ gap: 10, paddingHorizontal: 14 }}>
      <Pill label={campaign.status === 'IN_REVIEW' ? 'In review' : paused ? 'Paused' : campaign.daysLabel} tone={campaign.status === 'IN_REVIEW' || paused ? 'warn' : 'ok'} />
      {!results || results.chats === 0 ? <Text style={{ fontSize: 14, color: c.textSecondary }}>No chats yet. Numbers appear after the first people see your ad.</Text> : null}
      {results ? (
        <>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Stat v={String(results.chats)} l="Chats started" />
            <Stat v={String(results.orders)} l="Orders" />
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Stat v={results.costPerChat == null ? '-' : `৳ ${results.costPerChat}`} l="Per chat" />
            <Stat v={results.reach.toLocaleString()} l="People reached" />
          </View>
          <Card>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ color: c.textPrimary }}>Budget used</Text>
              <Text style={{ fontWeight: '700', color: c.textPrimary }}>{`৳ ${results.spendBdt} of ৳ ${results.budgetBdt}`}</Text>
            </View>
            <View accessibilityRole="progressbar" accessibilityLabel={`${pct} percent of budget used`} style={{ height: 8, borderRadius: 4, backgroundColor: c.surface2, marginTop: 8, overflow: 'hidden' }}>
              <View style={{ width: `${pct}%`, height: 8, backgroundColor: c.primaryStrong }} />
            </View>
          </Card>
          <Text style={{ fontSize: 12.5, color: c.textSecondary }}>Orders count only when a buyer ordered from a chat that began with this ad.</Text>
        </>
      ) : null}
      {canToggle ? (
        <Button title={paused ? 'Resume ad' : 'Pause ad'} variant="secondary" icon={paused ? <Play size={16} color={c.textPrimary} /> : <Pause size={16} color={c.textPrimary} />} onPress={onToggle} />
      ) : null}
    </View>
  );
}

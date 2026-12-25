import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Minus, Plus } from 'lucide-react-native';
import { useColors } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import { Chip } from '../../ui';
import { Bump, Press } from '../../ui/motion';
import { useT } from '../../hooks/useT';
import { CUSTOM_LIVE_MAX, CUSTOM_LIVE_MIN, LIVE_PLANS, customPlan, type LivePlan } from '../../services/v2/interactive';

const STEP = 5;
const clamp = (m: number) => Math.min(CUSTOM_LIVE_MAX, Math.max(CUSTOM_LIVE_MIN, m));

/** How long to share: six fixed times, or hours and minutes of one's own. */
export default function LivePlanPicker({ plan, custom, onPlan, onCustom }: {
  plan: LivePlan; custom: boolean; onPlan: (p: LivePlan) => void; onCustom: (p: LivePlan) => void;
}) {
  const c = useColors();
  const t = useT();
  const { lang } = useLanguage();
  const num = (n: number) => n.toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-US');
  const label = (p: LivePlan) => {
    const min = p.ms / 60_000;
    return min < 60 ? t.loc_n_min.replace('{n}', num(min)) : min === 60 ? t.loc_1h : t.loc_n_hours.replace('{n}', num(min / 60));
  };
  const total = Math.round(plan.ms / 60_000);
  const hours = Math.floor(total / 60);
  const minutes = total % 60;

  const stepper = (name: string, value: number, step: number) => {
    const set = (by: number) => onCustom(customPlan(clamp(total + by)));
    const button = (by: number, Icon: typeof Plus, says: string) => {
      const off = clamp(total + by) === total;
      return (
        <Press scale={0.8} feel="select" onPress={() => set(by)} disabled={off} accessibilityRole="button" accessibilityLabel={`${says} ${name}`} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', opacity: off ? 0.3 : 1 }}>
          <Icon size={18} color={c.textPrimary} />
        </Press>
      );
    };
    return (
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', borderRadius: 14, backgroundColor: c.cardBg }}>
        {button(-step, Minus, t.loc_less)}
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Bump value={value}><Text style={{ color: c.textPrimary, fontSize: 17, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{num(value)}</Text></Bump>
          <Text style={{ color: c.textSecondary, fontSize: 11.5 }}>{name}</Text>
        </View>
        {button(step, Plus, t.loc_more)}
      </View>
    );
  };

  return (
    <View style={{ gap: 12 }}>
      {/* One line that slides, edge to edge: the last one cut off shows there is more. */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="radiogroup" style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
        {LIVE_PLANS.map(p => <Chip key={p.id} label={label(p)} active={!custom && plan.id === p.id} onPress={() => onPlan(p)} />)}
        <Chip label={t.loc_custom} active={custom} onPress={() => onCustom(customPlan(clamp(Math.round(total / STEP) * STEP)))} />
      </ScrollView>
      {custom ? (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {stepper(t.loc_hours, hours, 60)}
          {stepper(t.loc_minutes, minutes, STEP)}
        </View>
      ) : null}
    </View>
  );
}

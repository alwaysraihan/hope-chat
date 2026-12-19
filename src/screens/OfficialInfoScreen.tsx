import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { ShieldAlert } from 'lucide-react-native';
import { useColors } from '../context/ThemeContext';
import { Group, NavHeader, Row, SectionLabel } from '../ui';
import { OfficialAvatar, OfficialBadge } from '../components/official/OfficialAvatar';
import {
  getOfficialAccount,
  getOfficialPrefs,
  refreshOfficial,
  OFFICIAL_CATEGORIES,
  setOfficialPref,
  type OfficialCategory,
} from '../services/v2/officialAccount';

/** What the official account sends: per-category switches plus the fake-account warning. */
export default function OfficialInfoScreen() {
  const c = useColors();
  const nav = useNavigation();
  const account = useMemo(() => getOfficialAccount(), []);
  const [prefs, setPrefs] = useState(getOfficialPrefs());
  useEffect(() => {
    let live = true;
    refreshOfficial().then(ok => { if (live && ok) setPrefs(getOfficialPrefs()); });
    return () => { live = false; };
  }, []);

  const change = (cat: OfficialCategory, v: boolean) => setPrefs(setOfficialPref(cat, v));

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <NavHeader title="HopeChat" onBack={() => nav.goBack()} />
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        <View style={{ alignItems: 'center', paddingTop: 20, paddingBottom: 14 }}>
          <OfficialAvatar size={84} />
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 10 }}>
            <Text style={{ fontSize: 20, fontWeight: '800', color: c.textPrimary }}>{account.name}</Text>
            <OfficialBadge size={18} />
          </View>
          <Text style={{ fontSize: 13.5, color: c.textSecondary }}>Official account · read-only</Text>
        </View>

        <SectionLabel>What we send</SectionLabel>
        <Group>
          {OFFICIAL_CATEGORIES.map((cat, i) => (
            <Row
              key={cat.key}
              first={i === 0}
              title={cat.title}
              subtitle={cat.locked ? `${cat.sub}. Always on.` : cat.sub}
              toggle={{ value: prefs[cat.key], onChange: v => change(cat.key, v), disabled: cat.locked }}
            />
          ))}
        </Group>
        <Text style={{ marginHorizontal: 30, marginTop: 8, fontSize: 12.5, color: c.textSecondary }}>
          Safety alerts can’t be turned off, so you never miss a warning about your account.
        </Text>

        <View style={{ marginHorizontal: 14, marginTop: 18, borderRadius: 18, backgroundColor: c.primaryTint, padding: 14, flexDirection: 'row', gap: 12 }}>
          <ShieldAlert size={22} color={c.primary} />
          <Text style={{ flex: 1, fontSize: 13.5, lineHeight: 19, color: c.textSecondary }}>
            <Text style={{ fontWeight: '700', color: c.textPrimary }}>Spot a fake. </Text>
            The real HopeChat account has the pink badge, can’t receive messages, and never asks for codes, PINs or money.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

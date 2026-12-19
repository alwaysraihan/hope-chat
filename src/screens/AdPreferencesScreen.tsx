import React, { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Check, Eye, EyeOff, Megaphone, ShieldCheck, X } from 'lucide-react-native';
import { useColors } from '../context/ThemeContext';
import { EmptyState, Group, NavHeader, Row, SectionLabel } from '../ui';
import { getAdPreferences, getHiddenAdvertisers, setAdPreferences, unhideAdvertiser } from '../services/v2/ads';

const fmt = (t: number) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

/** Ad preferences + the hidden advertisers list (the undo for one-tap hide) as one screen with two views. */
export default function AdPreferencesScreen() {
  const c = useColors();
  const nav = useNavigation<any>();
  const [prefs, setPrefs] = useState(getAdPreferences);
  const [hidden, setHidden] = useState(getHiddenAdvertisers);
  const [view, setView] = useState<'prefs' | 'hidden'>('prefs');
  const update = (p: Partial<typeof prefs>) => setPrefs(setAdPreferences(p));

  if (view === 'hidden') {
    return (
      <View style={{ flex: 1, backgroundColor: c.background }}>
        <NavHeader title="Hidden advertisers" onBack={() => setView('prefs')} />
        <ScrollView>
          {hidden.length === 0 ? (
            <EmptyState icon={<Eye size={32} color={c.textSecondary} />} title="You haven’t hidden any advertisers" body="Shops you hide with one tap show up here, so you can bring them back." />
          ) : (
            <>
              <Text style={{ fontSize: 14, color: c.textSecondary, marginHorizontal: 20, marginVertical: 10 }}>You won’t see ads from these shops.</Text>
              <Group>
                {hidden.map((h, i) => (
                  <Row
                    key={h.advertiserId}
                    first={i === 0}
                    title={h.name}
                    subtitle={`Hidden ${fmt(h.hiddenAt)}`}
                    right={
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Unhide ${h.name}`}
                        onPress={() => {
                          unhideAdvertiser(h.advertiserId);
                          setHidden(getHiddenAdvertisers());
                        }}
                        hitSlop={6} style={{ minHeight: 36, paddingHorizontal: 14, borderRadius: 18, backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center' }}
                      >
                        <Text style={{ fontWeight: '700', color: c.textPrimary }}>Unhide</Text>
                      </Pressable>
                    }
                  />
                ))}
              </Group>
            </>
          )}
        </ScrollView>
      </View>
    );
  }

  const where: [boolean, string][] = [
    [true, 'Chat list: one sponsored row'],
    [true, 'Business offers chat'],
    [false, 'Inside personal or group chats: never'],
    [false, 'Calls, Chithi and Stories: never'],
  ];
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <NavHeader title="Ad preferences" onBack={() => nav.goBack()} />
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        <View style={{ flexDirection: 'row', gap: 10, marginHorizontal: 14, marginBottom: 14, padding: 14, borderRadius: 16, backgroundColor: c.cardBg }}>
          <ShieldCheck size={20} color={c.textPrimary} />
          <Text style={{ flex: 1, fontSize: 14, lineHeight: 20, color: c.textPrimary }}>
            <Text style={{ fontWeight: '700' }}>Personal messages are never used for ads.</Text> Chats, calls and Chithi are never part of ad choices.
          </Text>
        </View>
        <Group>
          <Row first icon={<EyeOff size={18} color={c.textPrimary} />} iconBg={c.surface2} title="Limit ads" subtitle="Hide the sponsored row and business offers. Click-to-chat ads you tap still open chats." toggle={{ value: prefs.limitAds, onChange: v => update({ limitAds: v }) }} />
        </Group>
        <SectionLabel>Interests we use</SectionLabel>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16 }}>
          {prefs.interests.length === 0 ? <Text style={{ fontSize: 14, color: c.textSecondary }}>No interests are used.</Text> : null}
          {prefs.interests.map(t => (
            <Pressable key={t} onPress={() => update({ interests: prefs.interests.filter(x => x !== t) })} accessibilityRole="button" accessibilityLabel={`Remove ${t}`} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, borderRadius: 22, backgroundColor: c.textPrimary }}>
              <Text style={{ fontSize: 14, fontWeight: '600', color: c.white }}>{t}</Text>
              <X size={14} color={c.white} />
            </Pressable>
          ))}
        </View>
        <Text style={{ fontSize: 13, color: c.textSecondary, marginHorizontal: 20, marginTop: 8 }}>From what you do on Hopenity and Hoppi. Removing one means fewer ads about it.</Text>
        <SectionLabel>Advertisers</SectionLabel>
        <Group>
          <Row first icon={<EyeOff size={18} color={c.textPrimary} />} iconBg={c.surface2} title="Hidden advertisers" subtitle={hidden.length === 0 ? 'None hidden' : hidden.length === 1 ? hidden[0].name : `${hidden[0].name} and ${hidden.length - 1} other${hidden.length > 2 ? 's' : ''}`} value={String(hidden.length)} onPress={() => { setHidden(getHiddenAdvertisers()); setView('hidden'); }} />
        </Group>
        <Group>
          <Row first icon={<Megaphone size={18} color={c.textPrimary} />} iconBg={c.surface2} title="Business offers" subtitle="Read-only chat of sponsored offers" onPress={() => nav.navigate('BusinessOffers')} />
        </Group>
        <SectionLabel>Where ads can appear</SectionLabel>
        <Group>
          {where.map(([yes, t]) => (
            <View key={t} accessible accessibilityLabel={`${yes ? 'Yes' : 'No'}: ${t}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44, paddingHorizontal: 16 }}>
              {yes ? <Check size={18} color={c.textPrimary} /> : <X size={18} color={c.textPrimary} />}
              <Text style={{ flex: 1, fontSize: 14.5, color: c.textPrimary }}>{t}</Text>
            </View>
          ))}
        </Group>
      </ScrollView>
    </View>
  );
}

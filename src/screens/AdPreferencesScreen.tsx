import React, { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Check, Eye, EyeOff, ShieldCheck, X } from 'lucide-react-native';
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
        <NavHeader title="Hidden Advertisers" onBack={() => setView('prefs')} />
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
    [true, 'Stories: sometimes, between stories'],
    [true, 'Chithi: sometimes, on the main page'],
    [false, 'Personal and group chats: never'],
    [false, 'Voice and video calls: never'],
  ];
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <NavHeader title="Ad Preferences" onBack={() => nav.goBack()} />
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        <View style={{ flexDirection: 'row', gap: 10, marginHorizontal: 14, marginBottom: 14, padding: 14, borderRadius: 16, backgroundColor: c.cardBg }}>
          <ShieldCheck size={20} color={c.textPrimary} />
          <Text style={{ flex: 1, fontSize: 14, lineHeight: 20, color: c.textPrimary }}>
            <Text style={{ fontWeight: '700' }}>Personal messages are never used for ads.</Text> What you say in chats, calls and Chithi never decides which ads you see.
          </Text>
        </View>
        <Group>
          <Row first icon={<EyeOff size={18} color={c.textPrimary} />} iconBg={c.surface2} title="Limit Ads" subtitle="Hide the sponsored row in your chat list." toggle={{ value: prefs.limitAds, onChange: v => update({ limitAds: v }) }} />
        </Group>
        <SectionLabel>Advertisers</SectionLabel>
        <Group>
          <Row first icon={<EyeOff size={18} color={c.textPrimary} />} iconBg={c.surface2} title="Hidden Advertisers" subtitle={hidden.length === 0 ? 'None hidden' : hidden.length === 1 ? hidden[0].name : `${hidden[0].name} and ${hidden.length - 1} other${hidden.length > 2 ? 's' : ''}`} value={String(hidden.length)} onPress={() => { setHidden(getHiddenAdvertisers()); setView('hidden'); }} />
        </Group>
        <SectionLabel>Where Ads Can Appear</SectionLabel>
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

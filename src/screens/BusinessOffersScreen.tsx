import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Megaphone, Settings, ShieldCheck } from 'lucide-react-native';
import { useColors } from '../context/ThemeContext';
import { Button, EmptyState, ErrorState, IconButton, NavHeader, type } from '../ui';
import { Toast } from '../components/Toast';
import { AdLogo, SponsoredTag } from '../components/ads/AdBits';
import WhyThisAdSheet from '../components/ads/WhyThisAdSheet';
import { getAdPreferences, getBusinessOffers, hideAdvertiser, type Ad } from '../services/v2/ads';

/**
 * adbiz: the read-only "Business offers" chat in the official area. Sponsored cards only live here,
 * never in personal or group chats. No composer: you reply by tapping Message on an offer.
 */
export default function BusinessOffersScreen() {
  const c = useColors();
  const nav = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const [offers, setOffers] = useState<Ad[] | null>(null);
  const [why, setWhy] = useState<Ad | null>(null);
  const limited = getAdPreferences().limitAds;
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => { setFailed(false); getBusinessOffers().then(setOffers).catch(() => setFailed(true)); }, []);
  useEffect(load, [load]);
  const prefs = () => nav.navigate('AdPreferences');
  const hide = (ad: Ad) => {
    hideAdvertiser(ad);
    setWhy(null);
    setOffers(o => (o ?? []).filter(x => x.advertiser.id !== ad.advertiser.id));
    Toast.info(`Hidden. Bring ${ad.advertiser.name} back in Ad preferences`);
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <NavHeader
        onBack={() => nav.goBack()}
        left={
          <View>
            <Text style={[type.headline, { color: c.textPrimary }]}>Business offers</Text>
            <Text style={[type.caption, { color: c.textSecondary }]}>Sponsored · read-only</Text>
          </View>
        }
        right={<IconButton label="Ad preferences" onPress={prefs} icon={<Settings size={22} color={c.textPrimary} />} />}
      />
      {offers === null && failed ? (
        <ErrorState onRetry={load} />
      ) : offers === null ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={c.textSecondary} accessibilityLabel="Loading offers" /></View>
      ) : (
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 24, gap: 12 }}>
          <View accessible style={{ flexDirection: 'row', gap: 10, alignItems: 'center', backgroundColor: c.surface2, borderRadius: 14, padding: 12 }}>
            <ShieldCheck size={20} color={c.textSecondary} />
            <Text style={[type.sub, { flex: 1, color: c.textSecondary }]}>Offers from businesses live only here. They never appear inside your personal or group chats.</Text>
          </View>
          {offers.length === 0 ? (
            <EmptyState
              icon={<Megaphone size={32} color={c.textSecondary} />}
              title={limited ? 'Business offers are off' : 'No offers right now'}
              body={limited ? 'You limited ads in Ad preferences. Turn that off to see offers here.' : 'Offers from businesses will show up here when there are any.'}
              action={limited ? <Button title="Ad preferences" size="md" variant="secondary" onPress={prefs} style={{ height: 44 }} /> : undefined}
            />
          ) : offers.map(ad => (
            <View key={ad.adId} style={{ gap: 8 }}>
              <View style={{ borderRadius: 20, backgroundColor: c.cardBg, padding: 14, gap: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <AdLogo ad={ad} size={36} />
                  <Text style={[type.rowTitle, { flex: 1, color: c.textPrimary }]} numberOfLines={1}>{ad.advertiser.name}</Text>
                  <SponsoredTag />
                </View>
                <Text style={{ fontSize: 16, fontWeight: '700', color: c.textPrimary }}>{ad.headline}</Text>
                <Text style={[type.sub, { color: c.textSecondary }]}>{ad.body} This is an ad.</Text>
                <Button title={ad.cta} size="md" style={{ height: 44 }} onPress={() => nav.navigate('ClickToChatAd', { ad })} />
              </View>
              <View style={{ flexDirection: 'row', gap: 8, marginLeft: 4 }}>
                <Pressable onPress={() => hide(ad)} accessibilityRole="button" accessibilityLabel={`Hide ads from ${ad.advertiser.name}`} style={{ minHeight: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ color: c.textPrimary, fontWeight: '600', fontSize: 13.5 }}>Hide ad</Text>
                </Pressable>
                <Pressable onPress={() => setWhy(ad)} accessibilityRole="button" accessibilityLabel={`Why am I seeing the ${ad.advertiser.name} ad`} style={{ minHeight: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ color: c.textPrimary, fontWeight: '600', fontSize: 13.5 }}>Why this ad</Text>
                </Pressable>
              </View>
            </View>
          ))}
        </ScrollView>
      )}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 12, paddingBottom: Math.max(insets.bottom, 12), backgroundColor: c.glass, borderTopWidth: 0.5, borderTopColor: c.glassBorder }}>
        <Text style={{ flex: 1, fontSize: 13.5, lineHeight: 18, color: c.textSecondary }}>You can’t reply here. Tap Message on an offer to chat.</Text>
        <Button title="Mute" size="md" variant="secondary" onPress={prefs} style={{ height: 44, minWidth: 64 }} />
      </View>
      {why ? <WhyThisAdSheet ad={why} visible onClose={() => setWhy(null)} onHide={() => hide(why)} onPrefs={() => { setWhy(null); prefs(); }} /> : null}
    </View>
  );
}

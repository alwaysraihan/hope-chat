import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Lock } from 'lucide-react-native';
import { useColors } from '../../context/ThemeContext';
import { Button } from '../../ui';
import { getWhyThisAd, type Ad, type AdWhy } from '../../services/v2/ads';
import { AdSheet } from './AdBits';

/**
 * Honest explanation: only what the adapter reports (what the advertiser chose and, when known, what matched you).
 * The fixed line says message content is not an input; nothing else is promised.
 */
export default function WhyThisAdSheet({ ad, visible, onClose, onHide, onPrefs }: { ad: Ad; visible: boolean; onClose: () => void; onHide: () => void; onPrefs: () => void }) {
  const c = useColors();
  const [why, setWhy] = useState<AdWhy | null | undefined>(undefined);
  useEffect(() => {
    if (!visible) return;
    setWhy(undefined);
    getWhyThisAd(ad).then(setWhy);
  }, [visible, ad]);
  const label = { fontSize: 14, color: c.textSecondary, marginHorizontal: 20, marginTop: 6, marginBottom: 8 } as const;
  const line = { fontSize: 15, color: c.textPrimary, marginHorizontal: 20, minHeight: 32 } as const;
  return (
    <AdSheet visible={visible} title="Why you’re seeing this ad" onClose={onClose}>
      {why === undefined ? <Text style={label}>Loading...</Text> : null}
      {why === null ? <Text style={label}>The reasons for this ad are not available right now.</Text> : null}
      {why ? (
        <>
          <Text style={label}>{ad.advertiser.name} chose to reach</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginHorizontal: 20, marginBottom: 12 }}>
            {why.criteria.map(t => (
              <View key={t} style={{ backgroundColor: c.surface2, borderRadius: 14, paddingHorizontal: 12, minHeight: 32, justifyContent: 'center' }}>
                <Text style={{ fontSize: 13.5, color: c.textPrimary }}>{t}</Text>
              </View>
            ))}
          </View>
          {why.matched ? <Text style={label}>What matched you</Text> : null}
          {!why.matched ? null : why.matched.length ? why.matched.map(t => <Text key={t} style={line}>{t}</Text>) : <Text style={line}>Nothing personal. This ad was shown broadly.</Text>}
        </>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 10, marginHorizontal: 16, marginVertical: 14, padding: 12, borderRadius: 14, backgroundColor: c.cardBg }}>
        <Lock size={18} color={c.textPrimary} />
        <Text style={{ flex: 1, fontSize: 13.5, lineHeight: 19, color: c.textSecondary }}>
          <Text style={{ fontWeight: '700', color: c.textPrimary }}>Your messages are never read for ads.</Text> Ads are never chosen from the content of your chats or calls.
        </Text>
      </View>
      <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 16 }}>
        <Button title="Hide this ad" variant="secondary" size="md" onPress={onHide} style={{ flex: 1 }} />
        <Button title="Ad preferences" variant="plain" size="md" onPress={onPrefs} style={{ flex: 1 }} />
      </View>
    </AdSheet>
  );
}

import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Bus, Check, History, Hospital, Landmark, MapPin, MoonStar, School, ShoppingBag, Trees, Utensils } from 'lucide-react-native';
import { useColors } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import { useT } from '../../hooks/useT';
import type { Suggestion, Suggestions } from '../../services/location/suggestions';

const ICONS = { before: History, school: School, hospital: Hospital, restaurant: Utensils, worship: MoonStar, shopping: ShoppingBag, park: Trees, transport: Bus, landmark: Landmark, other: MapPin } as const;

/** Places to tap instead of dragging the map. Tapping only selects: nothing is sent until the send button. */
export default function PlaceSuggestions({ data, loading, selectedId, onPick }: {
  data: Suggestions | null; loading: boolean; selectedId: string | null; onPick: (p: Suggestion, name: string) => void;
}) {
  const c = useColors();
  const t = useT();
  const { lang } = useLanguage();
  if (!loading && !data?.places.length) return null;

  const locale = lang === 'bn' ? 'bn-BD' : 'en-US';
  const kind: Record<Suggestion['type'], string> = {
    before: t.loc_place_before, school: t.loc_place_school, hospital: t.loc_place_hospital, restaurant: t.loc_place_food,
    worship: t.loc_place_worship, shopping: t.loc_place_shopping, park: t.loc_place_park, transport: t.loc_place_transport,
    landmark: t.loc_place_landmark, other: t.loc_place_other,
  };
  const away = (m: number) => (m < 950
    ? t.loc_away_m.replace('{n}', (Math.max(1, Math.round(m / 50)) * 50).toLocaleString(locale))
    : t.loc_away_km.replace('{n}', (m / 1000).toLocaleString(locale, { maximumFractionDigits: 1 })));
  const title = data?.source === 'account' ? t.loc_places_account : data?.source === 'ip' ? t.loc_places_ip : data?.source === 'none' ? t.loc_places_before : t.loc_places_near;

  return (
    <View>
      <Text accessibilityRole="header" style={{ color: c.textSecondary, fontSize: 13, fontWeight: '700', paddingHorizontal: 20, paddingTop: 14, paddingBottom: 4 }}>{title}</Text>
      {!data?.places.length ? [0, 1, 2].map(i => (
        <View key={i} accessible={i === 0} accessibilityLabel={i === 0 ? t.loc_places_loading : undefined} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, height: 60 }}>
          <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.surface2 }} />
          <View style={{ gap: 7 }}>
            <View style={{ width: 150 - i * 20, height: 12, borderRadius: 6, backgroundColor: c.surface2 }} />
            <View style={{ width: 90, height: 10, borderRadius: 5, backgroundColor: c.surface2 }} />
          </View>
        </View>
      )) : data.places.map(p => {
        const Icon = ICONS[p.type];
        const on = selectedId === p.id;
        const name = lang === 'bn' && p.nameBn ? p.nameBn : p.name;
        const sub = [kind[p.type], p.meters != null ? away(p.meters) : ''].filter(Boolean).join(' · ');
        return (
          <Pressable
            key={p.id}
            onPress={() => onPick(p, name)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`${name}. ${sub}`}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, minHeight: 60, paddingVertical: 8, backgroundColor: on ? 'rgba(255,78,140,0.10)' : 'transparent', opacity: pressed ? 0.7 : 1 })}
          >
            <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center', marginHorizontal: 2 }}>
              <Icon size={19} color={on ? c.primary : c.textPrimary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={{ color: c.textPrimary, fontSize: 15, fontWeight: '600' }}>{name}</Text>
              <Text numberOfLines={1} style={{ color: c.textSecondary, fontSize: 13, marginTop: 1 }}>{sub}</Text>
            </View>
            {on ? <Check size={20} color={c.primary} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

import { reportPickerError } from '../../utils/permissions';
import React, { useState } from 'react';
import { Image, Pressable, Text, useWindowDimensions, TextInput, View } from 'react-native';
import { launchImageLibrary } from 'react-native-image-picker';
import { Check, ImageIcon } from 'lucide-react-native';
import { useColors } from '../../hooks/useColors';
import { Button, Group, SectionLabel } from '../../ui';
import { Stepper } from './ThemeParts';
import { NIGHT_DIM, PLAIN_URI, WALLPAPERS, WALLPAPER_GROUPS, builtInOf, builtInUri } from '../../services/v2/wallpapers';
import { WALLPAPER_COLORS, type WallpaperSettings } from '../../services/v2/expression';

const TABS = ['Designs', 'Photo', 'Colour'] as const;
type Tab = (typeof TABS)[number];

type Props = {
  uri: string;
  settings: WallpaperSettings;
  onChange: (next: { uri: string; settings: WallpaperSettings }) => void;
  /** Only when a wallpaper is set. */
  onRemove?: () => void;
  /** Nothing is set and the theme has no picture, so the chat is already plain. */
  plainNow?: boolean;
};

/** HopeChat's own designs, a photo or a solid colour, with blur and dim shown as numbers. */
export default function WallpaperPanel({ uri, settings, onChange, onRemove, plainNow }: Props) {
  const c = useColors();
  const [tab, setTab] = useState<Tab>(settings.color ? 'Colour' : uri && uri !== PLAIN_URI && !builtInOf(uri) ? 'Photo' : 'Designs');
  const set = (patch: Partial<WallpaperSettings>) => onChange({ uri, settings: { ...settings, ...patch } });
  const plain = !settings.color && (uri === PLAIN_URI || (!uri && !!plainNow));
  const chosen = settings.color ? null : builtInOf(uri);
  const tile = (useWindowDimensions().width - 28 - 20) / 3;
  const pickPhoto = async () => {
    const res = await launchImageLibrary({ mediaType: 'photo', selectionLimit: 1 });
    if (reportPickerError('photos', res)) return;
    const u = res.assets?.[0]?.uri;
    if (u) onChange({ uri: u, settings: { color: null, blur: 0, dim: 10, darkDim: 30 } });
  };
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', marginHorizontal: 16, padding: 2, borderRadius: 12, backgroundColor: c.surface2 }} accessibilityRole="tablist">
        {TABS.map(t => (
          <Pressable key={t} onPress={() => setTab(t)} accessibilityRole="tab" accessibilityState={{ selected: tab === t }} style={{ flex: 1, minHeight: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: tab === t ? c.cardBg : 'transparent' }}>
            <Text style={{ color: c.textPrimary, fontWeight: tab === t ? '700' : '500', fontSize: 14.5 }}>{t}</Text>
          </Pressable>
        ))}
      </View>
      {onRemove ? <Pressable onPress={onRemove} accessibilityRole="button" style={{ alignSelf: 'center', minHeight: 44, paddingHorizontal: 16, justifyContent: 'center' }}>
        <Text style={{ color: c.primaryStrong, fontSize: 15, fontWeight: '600' }}>Remove wallpaper</Text>
      </Pressable> : null}
      {tab === 'Designs' ? (
        WALLPAPER_GROUPS.map(g => (
          <View key={g}>
            <SectionLabel>{g === 'HopeChat' ? 'HopeChat Originals' : g}</SectionLabel>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: 14 }}>
              {g === 'Popular' ? (
                <Pressable onPress={() => onChange({ uri: PLAIN_URI, settings: { color: null, blur: 0, dim: 0, darkDim: 0 } })} accessibilityRole="button" accessibilityLabel="Default wallpaper, plain" accessibilityState={{ selected: plain }} style={{ width: tile }}>
                  <View style={{ height: tile * 1.9, borderRadius: 18, borderWidth: plain ? 3 : 1, borderColor: plain ? c.primary : c.hairline, backgroundColor: c.cardBg }}>
                    {plain ? (
                      <View style={{ position: 'absolute', top: 6, right: 6, width: 24, height: 24, borderRadius: 12, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center' }}>
                        <Check size={15} color="#FFFFFF" strokeWidth={3} />
                      </View>
                    ) : null}
                  </View>
                  <Text numberOfLines={1} style={{ textAlign: 'center', marginTop: 6, fontSize: 13, fontWeight: '600', color: c.textPrimary }}>Default</Text>
                </Pressable>
              ) : null}
              {WALLPAPERS.filter(w => w.group === g).map(w => {
                const on = chosen?.id === w.id;
                return (
                  <Pressable
                    key={w.id}
                    onPress={() => onChange({ uri: builtInUri(w.id), settings: { color: null, blur: 0, dim: 0, darkDim: w.dark || w.night ? 0 : NIGHT_DIM } })}
                    accessibilityRole="button"
                    accessibilityLabel={`${w.name} wallpaper`}
                    accessibilityState={{ selected: on }}
                    style={{ width: tile }}
                  >
                    <View style={{ height: tile * 1.9, borderRadius: 18, overflow: 'hidden', borderWidth: on ? 3 : 0.5, borderColor: on ? c.primary : c.hairline }}>
                      <Image source={w.thumb} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
                      {on ? (
                        <View style={{ position: 'absolute', top: 6, right: 6, width: 24, height: 24, borderRadius: 12, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center' }}>
                          <Check size={15} color="#FFFFFF" strokeWidth={3} />
                        </View>
                      ) : null}
                    </View>
                    <Text numberOfLines={1} style={{ textAlign: 'center', marginTop: 6, fontSize: 13, fontWeight: '600', color: c.textPrimary }}>{w.name}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))
      ) : tab === 'Photo' ? (
        <Group style={{ padding: 14, gap: 10 }}>
          <Button title="Choose from your gallery" variant="secondary" size="md" icon={<ImageIcon size={18} color={c.textPrimary} />} onPress={pickPhoto} />
          <Text style={{ color: c.textSecondary, fontSize: 13, fontWeight: '600' }}>Or paste a photo link</Text>
          <TextInput value={/^https?:/.test(uri) ? uri : undefined} onChangeText={t => onChange({ uri: t, settings: { ...settings, color: null } })} placeholder="https://…" placeholderTextColor={c.placeholder} accessibilityLabel="Wallpaper link" autoCapitalize="none" autoCorrect={false} style={{ minHeight: 44, borderRadius: 12, paddingHorizontal: 14, fontSize: 15, color: c.textPrimary, backgroundColor: c.surface }} />
        </Group>
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, paddingHorizontal: 12 }}>
          {WALLPAPER_COLORS.map((col, k) => {
            const on = settings.color === col;
            return (
              <Pressable key={col} onPress={() => onChange({ uri: '', settings: { color: col, blur: 0, dim: 0, darkDim: NIGHT_DIM } })} accessibilityRole="button" accessibilityLabel={`Solid colour ${k + 1}${on ? ', selected' : ''}`} accessibilityState={{ selected: on }} style={{ width: 66, height: 66, alignItems: 'center', justifyContent: 'center' }}>
                <View style={{ width: 58, height: 58, borderRadius: 16, backgroundColor: col, borderWidth: on ? 3 : 1, borderColor: on ? c.primaryStrong : c.hairline, alignItems: 'center', justifyContent: 'center' }}>
                  {on ? <Check size={18} color={c.primaryStrong} strokeWidth={3} /> : null}
                </View>
              </Pressable>
            );
          })}
        </View>
      )}
      <SectionLabel>Adjust</SectionLabel>
      <Group>
        <Stepper label="Blur" value={settings.blur} max={20} onChange={v => set({ blur: v })} />
        <Stepper label="Dim" value={settings.dim} max={60} onChange={v => set({ dim: v })} />
        <Stepper label="Extra dim in dark mode" value={settings.darkDim} max={80} onChange={v => set({ darkDim: v })} />
      </Group>
      <Text style={{ color: c.textSecondary, fontSize: 13, paddingHorizontal: 20 }}>Bright wallpapers are dimmed more at night, so message text stays readable. Everyone in this chat sees HopeChat designs and colours. Your own photo stays on this phone.</Text>
    </View>
  );
}

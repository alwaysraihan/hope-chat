import React, { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { launchImageLibrary } from 'react-native-image-picker';
import { Check, ImageIcon } from 'lucide-react-native';
import { useColors } from '../../hooks/useColors';
import { Button, Group, SectionLabel } from '../../ui';
import { Stepper } from './ThemeParts';
import { WALLPAPER_COLORS, type WallpaperSettings } from '../../services/v2/expression';

type Props = {
  uri: string;
  settings: WallpaperSettings;
  onChange: (next: { uri: string; settings: WallpaperSettings }) => void;
  onSave: () => void;
  onRemove: () => void;
};

/** Photo or solid colour, with blur and dim shown as numbers. */
export default function WallpaperPanel({ uri, settings, onChange, onSave, onRemove }: Props) {
  const c = useColors();
  const [tab, setTab] = useState<'Photo' | 'Solid'>(settings.color ? 'Solid' : 'Photo');
  const set = (patch: Partial<WallpaperSettings>) => onChange({ uri, settings: { ...settings, ...patch } });
  const pickPhoto = async () => {
    const res = await launchImageLibrary({ mediaType: 'photo', selectionLimit: 1 });
    const u = res.assets?.[0]?.uri;
    if (u) onChange({ uri: u, settings: { ...settings, color: null } });
  };
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', marginHorizontal: 16, padding: 2, borderRadius: 12, backgroundColor: c.surface2 }} accessibilityRole="tablist">
        {(['Photo', 'Solid'] as const).map(t => (
          <Pressable key={t} onPress={() => setTab(t)} accessibilityRole="tab" accessibilityState={{ selected: tab === t }} style={{ flex: 1, minHeight: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: tab === t ? c.cardBg : 'transparent' }}>
            <Text style={{ color: c.textPrimary, fontWeight: tab === t ? '700' : '500', fontSize: 14.5 }}>{t}</Text>
          </Pressable>
        ))}
      </View>
      {tab === 'Photo' ? (
        <Group style={{ padding: 14, gap: 10 }}>
          <Button title="Choose from your gallery" variant="secondary" size="md" icon={<ImageIcon size={18} color={c.textPrimary} />} onPress={pickPhoto} />
          <Text style={{ color: c.textSecondary, fontSize: 13, fontWeight: '600' }}>Or paste a photo link</Text>
          <TextInput value={uri} onChangeText={t => onChange({ uri: t, settings })} placeholder="https://…" placeholderTextColor={c.placeholder} accessibilityLabel="Wallpaper link" autoCapitalize="none" autoCorrect={false} style={{ minHeight: 44, borderRadius: 12, paddingHorizontal: 14, fontSize: 15, color: c.textPrimary, backgroundColor: c.surface }} />
        </Group>
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, paddingHorizontal: 12 }}>
          {WALLPAPER_COLORS.map((col, k) => {
            const on = settings.color === col;
            return (
              <Pressable key={col} onPress={() => set({ color: col })} accessibilityRole="button" accessibilityLabel={`Solid colour ${k + 1}${on ? ', selected' : ''}`} accessibilityState={{ selected: on }} style={{ width: 66, height: 66, alignItems: 'center', justifyContent: 'center' }}>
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
        <Stepper label="Extra dim in dark mode" value={settings.darkDim} max={60} onChange={v => set({ darkDim: v })} />
      </Group>
      <Text style={{ color: c.textSecondary, fontSize: 13, paddingHorizontal: 20 }}>Bright photos are dimmed more at night, so message text stays readable. Wallpaper stays on this phone.</Text>
      <Button title="Set wallpaper" onPress={onSave} style={{ marginHorizontal: 16 }} />
      <Pressable onPress={onRemove} accessibilityRole="button" style={{ alignSelf: 'center', minHeight: 44, paddingHorizontal: 16, justifyContent: 'center' }}>
        <Text style={{ color: c.primaryStrong, fontSize: 15, fontWeight: '600' }}>Remove wallpaper</Text>
      </Pressable>
    </View>
  );
}

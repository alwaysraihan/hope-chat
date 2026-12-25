import React, { useMemo, useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { launchImageLibrary } from 'react-native-image-picker';
import { Check, ImageIcon, SlidersHorizontal, Trash2 } from 'lucide-react-native';
import { useAppTheme } from '../../context/ThemeContext';
import { reportPickerError } from '../../utils/permissions';
import { Chip } from '../../ui';
import { Pop, Press, Segments } from '../../ui/motion';
import { DEFAULT_WALLPAPER, WALLPAPER_COLORS, type ThemeEntry, type WallpaperSettings } from '../../services/v2/expression';
import { NIGHT_DIM, PLAIN_URI, WALLPAPERS, WALLPAPER_GROUPS, builtInOf, builtInUri, wallpaperById, type WallpaperGroup } from '../../services/v2/wallpapers';
import { Dial, DesignStrip, viewLook, type StripItem } from './ThemeParts';

type Tab = 'designs' | 'photo' | 'colour';
type Choice = { uri: string; settings: WallpaperSettings };
type Props = Choice & {
  themes: ThemeEntry[];
  themeId: number;
  /** The one the chat has now. */
  savedUri: string;
  onChange: (next: Choice) => void;
  /** Only when a wallpaper is set. */
  onRemove?: () => void;
  /** Nothing is set and the theme has no picture, so the chat is already plain. */
  plainNow?: boolean;
};

const PLAIN = 'plain';
/** In the order of the strip, so a swipe on the preview and the strip agree. */
const ORDER = [PLAIN, ...WALLPAPER_GROUPS.flatMap(g => WALLPAPERS.filter(w => w.group === g).map(w => w.id))];
const design = (id: string): Choice => {
  const w = wallpaperById(id);
  return w
    ? { uri: builtInUri(id), settings: { color: null, blur: 0, dim: 0, darkDim: w.dark || w.night ? 0 : NIGHT_DIM } }
    : { uri: PLAIN_URI, settings: { color: null, blur: 0, dim: 0, darkDim: 0 } };
};
/** The design after or before this one; null when the look is a photo or a colour. */
export function nextDesign(uri: string, settings: WallpaperSettings, by: 1 | -1): Choice | null {
  if (settings.color || (uri && uri !== PLAIN_URI && !builtInOf(uri))) return null;
  const to = ORDER[ORDER.indexOf(builtInOf(uri)?.id ?? PLAIN) + by];
  return to ? design(to) : null;
}

/** HopeChat's own designs, a photo or a colour, with blur and dim. The preview above shows it all at once. */
export default function WallpaperPanel({ uri, settings, themes, themeId, savedUri, onChange, onRemove, plainNow }: Props) {
  const { isDark, colors: c } = useAppTheme();
  const [tab, setTab] = useState<Tab>(settings.color ? 'colour' : uri && uri !== PLAIN_URI && !builtInOf(uri) ? 'photo' : 'designs');
  const [group, setGroup] = useState<'All' | WallpaperGroup>('All');
  const [adjust, setAdjust] = useState(false);
  const set = (patch: Partial<WallpaperSettings>) => onChange({ uri, settings: { ...settings, ...patch } });
  const items = useMemo<StripItem[]>(() => ORDER.filter(id => group === 'All' || (id !== PLAIN && wallpaperById(id)!.group === group)).map(id => {
    const d = design(id);
    const name = wallpaperById(id)?.name ?? 'Default';
    return { id, name, label: `${name} wallpaper`, look: viewLook(c, isDark, themes, themeId, d.uri, d.settings) };
  }), [group, c, isDark, themes, themeId]);
  const idOf = (u: string) => (u === PLAIN_URI || (!u && plainNow) ? PLAIN : builtInOf(u)?.id ?? '');
  const pickPhoto = async () => {
    const res = await launchImageLibrary({ mediaType: 'photo', selectionLimit: 1 });
    if (reportPickerError('photos', res)) return;
    const u = res.assets?.[0]?.uri;
    if (u) onChange({ uri: u, settings: { ...DEFAULT_WALLPAPER } });
  };
  const picture = !settings.color && !!uri && uri !== PLAIN_URI;
  // The dials take the picker's place, so the preview stays large while they move.
  const adjusting = adjust && (picture || !!settings.color);
  const pill = { flex: 1, height: 44, borderRadius: 22, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: c.cardBg } as const;
  return (
    <>
      {adjusting ? null : <Segments value={tab} onChange={setTab} items={[{ key: 'designs', label: 'Designs' }, { key: 'photo', label: 'Photo' }, { key: 'colour', label: 'Colour' }]} />}
      {adjusting ? null : <Animated.View key={tab} entering={FadeIn.duration(180)} style={{ gap: 12 }}>
        {tab === 'designs' ? (
          <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 14, gap: 8 }}>
              {(['All', ...WALLPAPER_GROUPS] as const).map(g => <Chip key={g} label={g === 'HopeChat' ? 'Originals' : g} active={group === g} onPress={() => setGroup(g)} />)}
            </ScrollView>
            <DesignStrip key={group} items={items} value={settings.color ? '' : idOf(uri)} current={idOf(savedUri)} bubbles={false} onPick={id => onChange(design(id))} />
          </>
        ) : tab === 'photo' ? (
          <View style={{ paddingHorizontal: 16, gap: 10 }}>
            <Press scale={0.98} onPress={pickPhoto} accessibilityRole="button" accessibilityLabel="Choose from your gallery" style={{ height: 104, borderRadius: 20, borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.textTertiary, alignItems: 'center', justifyContent: 'center', gap: 6 }}>
              <ImageIcon size={26} color={c.textPrimary} strokeWidth={2} />
              <Text style={{ fontSize: 15, fontWeight: '700', color: c.textPrimary }}>Choose from Your Gallery</Text>
              <Text style={{ fontSize: 12.5, color: c.textSecondary }}>Your photo stays on this phone</Text>
            </Press>
            <TextInput value={/^https?:/.test(uri) ? uri : undefined} onChangeText={t => onChange({ uri: t, settings: { ...settings, color: null } })} placeholder="Or paste a photo link" placeholderTextColor={c.placeholder} accessibilityLabel="Wallpaper link" autoCapitalize="none" autoCorrect={false} style={{ height: 46, borderRadius: 23, paddingHorizontal: 18, fontSize: 15, color: c.textPrimary, backgroundColor: c.cardBg }} />
          </View>
        ) : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 14, rowGap: 12 }}>
            {WALLPAPER_COLORS.map((col, k) => {
              const on = settings.color === col;
              return (
                <Pop key={col} i={k} style={{ width: '25%', alignItems: 'center' }}>
                  <Press scale={0.88} feel={on ? undefined : 'select'} onPress={() => onChange({ uri: '', settings: { color: col, blur: 0, dim: 0, darkDim: NIGHT_DIM } })} accessibilityRole="button" accessibilityLabel={`Colour ${k + 1}`} accessibilityState={{ selected: on }} style={{ width: 62, height: 62, borderRadius: 31, borderWidth: on ? 3 : 1, borderColor: on ? c.primary : c.hairline, padding: 3 }}>
                    <View style={{ flex: 1, borderRadius: 28, backgroundColor: col, alignItems: 'center', justifyContent: 'center' }}>{on ? <Check size={20} color={c.primary} strokeWidth={3.2} /> : null}</View>
                  </Press>
                </Pop>
              );
            })}
          </View>
        )}
      </Animated.View>}
      {adjusting ? (
        <Animated.View entering={FadeIn.duration(180)} style={{ marginHorizontal: 16, padding: 16, paddingBottom: 8, borderRadius: 20, backgroundColor: c.cardBg, gap: 4 }}>
          {picture ? <Dial label="Blur" value={settings.blur} max={20} step={1} unit="" onChange={v => set({ blur: v })} /> : null}
          <Dial label="Dim" value={settings.dim} max={60} onChange={v => set({ dim: v })} />
          <Dial label="Extra Dim in Dark Mode" value={settings.darkDim} max={80} onChange={v => set({ darkDim: v })} />
        </Animated.View>
      ) : null}
      {picture || settings.color || onRemove ? (
        <View style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 16 }}>
          {picture || settings.color ? (
            <Press scale={0.96} feel="light" onPress={() => setAdjust(a => !a)} accessibilityRole="button" accessibilityState={{ expanded: adjusting }} style={pill}>
              {adjusting ? <Check size={17} color={c.textPrimary} strokeWidth={2.6} /> : <SlidersHorizontal size={17} color={c.textPrimary} strokeWidth={2.2} />}
              <Text style={{ fontSize: 14.5, fontWeight: '600', color: c.textPrimary }}>{adjusting ? 'Done' : 'Adjust'}</Text>
            </Press>
          ) : null}
          {onRemove ? (
            <Press scale={0.96} feel="light" onPress={onRemove} accessibilityRole="button" accessibilityLabel="Remove wallpaper" style={pill}>
              <Trash2 size={17} color={c.error} strokeWidth={2.2} />
              <Text style={{ fontSize: 14.5, fontWeight: '600', color: c.error }}>Remove</Text>
            </Press>
          ) : null}
        </View>
      ) : null}
    </>
  );
}

import FastImage from '@d11/react-native-fast-image';
import {
  BottomSheetBackdrop,
  BottomSheetFlatList,
  BottomSheetModal,
  BottomSheetTextInput,
} from '@gorhom/bottom-sheet';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '../../../context/ThemeContext';
import { useAppSelector } from '../../../hooks/redux';
import { selectAuthToken } from '../../../redux/features/auth/authSlice';
import {
  DEFAULT_MUSIC_IMAGE,
  fetchMusicList,
  mapMusicItemToDisplay,
} from '../../../services/story/storyHopenityApi';
import { ParallelAudio } from './ParallelAudio';
import { StoryIcon } from './StoryIcon';

const PAGE_SIZE = 20;

/** A track the person picked (Hopenity's ChosenPostMusic). */
export type ChosenStoryMusic = {
  id: number | string;
  title: string;
  artist?: string;
  audioUrl: string;
  /** Seconds. */
  duration?: number;
  cover?: string;
  timeFrame?: string;
};

type Track = ChosenStoryMusic;

type Props = {
  visible: boolean;
  onClose: () => void;
  onSelect: (track: Track) => void;
  /** The chosen track, by id or (for tracks without an id) by audio URL. */
  selectedId?: number | string | null;
  selectedAudioUrl?: string | null;
  /** A screen that must prepare the track first shows a spinner on that row. */
  busyAudioUrl?: string | null;
};

/** "1:05" -> 65; numbers pass through. */
const toSeconds = (value: unknown): number | undefined => {
  if (typeof value === 'number') return Number.isFinite(value) && value > 0 ? value : undefined;
  if (typeof value !== 'string') return undefined;
  const parts = value.trim().split(':').map(Number);
  if (parts.some(n => !Number.isFinite(n))) return undefined;
  const total = parts.reduce((acc, n) => acc * 60 + n, 0);
  return total > 0 ? total : undefined;
};
const mmss = (s?: number) => (s ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}` : '');

/** Hopenity's literal theme values (Global/Ftheme/theme.ts) for the picker. */
const FTHEME = {
  light: { base_100: '#FFFFFF', base_200: '#F9F9F9', base_300: '#F3F4F6', on_base_100: '#000000', primary: '#FF4E8C' },
  dark: { base_100: '#17181c', base_200: '#1e1f24', base_300: '#27292f', on_base_100: '#ffffff', primary: '#FF4E8C' },
};

/**
 * Ported from Hopenity Ui/Molecules/PostMusic/MusicPickerSheet: the approved list (the admin's pinned trending
 * tracks first), searchable by title or artist, with a preview to play / pause. Tap a row to pick it.
 */
export const MusicPickerSheet = ({ visible, onClose, onSelect, selectedId, selectedAudioUrl, busyAudioUrl }: Props) => {
  const { isDark } = useAppTheme();
  const colors = { dark: isDark, ...(isDark ? FTHEME.dark : FTHEME.light) };
  const insets = useSafeAreaInsets();
  const token = useAppSelector(selectAuthToken);
  const [query, setQuery] = useState('');
  const [tracks, setTracks] = useState<Track[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState(false);
  const [previewId, setPreviewId] = useState<number | string | null>(null);
  const offsetRef = useRef(0);
  const requestRef = useRef(0);
  // Opens at half the screen, drags up to 85% (never full screen).
  const sheetRef = useRef<BottomSheetModal>(null);
  const snapPoints = useMemo(() => ['50%', '85%'], []);
  /** Dismissing a sheet that is not open (never opened, or already swiped away) keeps it from ever opening again. */
  const open = useRef(false);
  useEffect(() => {
    if (visible) { open.current = true; sheetRef.current?.present(); }
    else if (open.current) { open.current = false; sheetRef.current?.dismiss(); }
  }, [visible]);
  const dismissed = useCallback(() => { open.current = false; onClose(); }, [onClose]);

  const load = useCallback(
    async (append: boolean, search: string) => {
      const request = ++requestRef.current;
      if (append) setLoadingMore(true);
      else {
        setLoading(true);
        setError(false);
      }
      try {
        const offset = append ? offsetRef.current : 0;
        const res: any = await fetchMusicList(
          { limit: PAGE_SIZE, offset, search: search.trim() || undefined },
          token ?? null,
        );
        if (request !== requestRef.current) return; // a newer search replaced this one
        const raw: any[] = res?.responseObject?.music ?? res?.responseObject ?? [];
        const rows: Track[] = (Array.isArray(raw) ? raw : [])
          .filter((m: any) => m?.audio || m?.audio_url)
          .map((m: any) => {
            const display = mapMusicItemToDisplay(m, DEFAULT_MUSIC_IMAGE);
            return {
              id: m.id ?? display.audio,
              title: display.title,
              artist: display.artist || undefined,
              audioUrl: display.audio,
              duration: toSeconds(m.duration) ?? toSeconds(display.timeFrame),
              cover: display.cover,
              timeFrame: typeof display.timeFrame === 'string' ? display.timeFrame : undefined,
            };
          });
        offsetRef.current = offset + rows.length;
        setHasMore(rows.length >= PAGE_SIZE);
        setTracks(prev => (append ? [...prev, ...rows.filter(r => !prev.some(p => p.id === r.id))] : rows));
      } catch {
        if (request === requestRef.current && !append) {
          setTracks([]);
          setError(true);
        }
      } finally {
        if (request === requestRef.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [token],
  );

  // Load when opened and (debounced) when the search changes; stop any preview when closed.
  useEffect(() => {
    if (!visible) {
      setPreviewId(null);
      return;
    }
    const timer = setTimeout(() => void load(false, query), query ? 300 : 0);
    return () => clearTimeout(timer);
  }, [visible, query, load]);

  const previewing = tracks.find(t => t.id === previewId);
  const text = colors.on_base_100;
  const muted = colors.dark ? '#9CA3AF' : '#6B7280';
  const isSelected = (t: Track) =>
    (selectedId != null && String(t.id) === String(selectedId)) || (!!selectedAudioUrl && t.audioUrl === selectedAudioUrl);

  return (
    <BottomSheetModal
      ref={sheetRef}
      index={0}
      snapPoints={snapPoints}
      enableDynamicSizing={false}
      enablePanDownToClose
      onDismiss={dismissed}
      keyboardBehavior="interactive"
      keyboardBlurBehavior="restore"
      android_keyboardInputMode="adjustResize"
      backdropComponent={props => (
        <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} pressBehavior="close" />
      )}
      backgroundStyle={{ backgroundColor: colors.dark ? colors.base_100 : '#FFFFFF' }}
      handleIndicatorStyle={{ backgroundColor: colors.dark ? colors.base_300 : '#D1D5DB' }}
    >
      <View style={styles.sheet}>
        <View style={styles.header}>
          <Text style={[styles.title, { color: text }]}>Select music</Text>
        </View>
        <View style={[styles.search, { backgroundColor: colors.dark ? colors.base_200 : '#F0F1F3' }]}>
          <StoryIcon name="search" size={18} color={muted} />
          {/* BottomSheetTextInput lifts the sheet above the keyboard; typing opens it to 85%. */}
          <BottomSheetTextInput
            value={query}
            onChangeText={setQuery}
            onFocus={() => sheetRef.current?.snapToIndex(1)}
            placeholder="Search music or artist"
            placeholderTextColor={muted}
            style={[styles.searchInput, { color: text }]}
            returnKeyType="search"
            autoCorrect={false}
          />
          {query ? (
            <TouchableOpacity onPress={() => setQuery('')} hitSlop={8} accessibilityLabel="Clear search">
              <StoryIcon name="close-circle" size={18} color={muted} />
            </TouchableOpacity>
          ) : null}
        </View>

        {loading ? (
          <ActivityIndicator style={styles.center} color={colors.primary} />
        ) : (
          <BottomSheetFlatList
            data={tracks}
            keyExtractor={(item: Track) => String(item.id)}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingBottom: insets.bottom + 16 }}
            onEndReached={() => {
              if (hasMore && !loadingMore && !loading) void load(true, query);
            }}
            onEndReachedThreshold={0.5}
            ListEmptyComponent={
              <Text style={[styles.empty, { color: muted }]}>
                {error ? 'Could not load music. Try again.' : query ? 'No music found.' : 'No music yet.'}
              </Text>
            }
            ListFooterComponent={
              loadingMore ? <ActivityIndicator style={styles.footer} color={colors.primary} /> : undefined
            }
            renderItem={({ item }: { item: Track }) => {
              const selected = isSelected(item);
              const isPreviewing = item.id === previewId;
              const busy = !!busyAudioUrl && busyAudioUrl === item.audioUrl;
              const sub = [item.artist, mmss(item.duration)].filter(Boolean).join('  ·  ') || item.timeFrame || '';
              return (
                <TouchableOpacity
                  activeOpacity={0.8}
                  disabled={!!busyAudioUrl}
                  onPress={() => {
                    setPreviewId(null);
                    onSelect(item);
                  }}
                  style={[
                    styles.row,
                    { borderBottomColor: colors.dark ? colors.base_300 : 'rgba(0,0,0,0.06)' },
                    selected && { backgroundColor: colors.primary + '12' },
                  ]}
                  testID={`music-row-${item.id}`}
                >
                  <FastImage source={{ uri: item.cover || DEFAULT_MUSIC_IMAGE }} style={styles.cover} />
                  <View style={styles.rowText}>
                    <Text style={[styles.rowTitle, { color: text }]} numberOfLines={2}>
                      {item.title}
                    </Text>
                    {sub ? (
                      <Text style={[styles.rowSub, { color: muted }]} numberOfLines={1}>
                        {sub}
                      </Text>
                    ) : null}
                  </View>
                  <TouchableOpacity
                    onPress={() => setPreviewId(isPreviewing ? null : item.id)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    accessibilityLabel={isPreviewing ? 'Stop preview' : 'Play preview'}
                  >
                    <StoryIcon
                      name={isPreviewing ? 'pause-circle-outline' : 'play-circle-outline'}
                      size={32}
                      color={text}
                    />
                  </TouchableOpacity>
                  <View style={styles.pick}>
                    {busy ? (
                      <ActivityIndicator size="small" color={colors.primary} />
                    ) : (
                      <StoryIcon
                        name={selected ? 'checkmark-circle' : 'add-circle-outline'}
                        size={28}
                        color={colors.primary}
                      />
                    )}
                  </View>
                </TouchableOpacity>
              );
            }}
          />
        )}
      </View>
      {previewing ? (
        <ParallelAudio
          uri={previewing.audioUrl}
          active={visible}
          muted={false}
          mode="loop"
          duration={previewing.duration}
        />
      ) : null}
    </BottomSheetModal>
  );
};

const styles = StyleSheet.create({
  sheet: { flex: 1, paddingTop: 4 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    marginBottom: 12,
  },
  title: { fontSize: 19, fontWeight: '700' },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    paddingHorizontal: 14,
    height: 44,
    borderRadius: 12,
    marginBottom: 6,
  },
  searchInput: { flex: 1, height: '100%', fontSize: 15, paddingVertical: 0 },
  center: { marginTop: 40 },
  footer: { margin: 12 },
  empty: { textAlign: 'center', marginTop: 40, fontSize: 14 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  cover: { width: 50, height: 50, borderRadius: 10, backgroundColor: '#E5E7EB' },
  rowText: { flex: 1, minWidth: 0 },
  rowTitle: { fontSize: 15, fontWeight: '600' },
  rowSub: { fontSize: 12, marginTop: 3 },
  pick: { width: 30, alignItems: 'center' },
});

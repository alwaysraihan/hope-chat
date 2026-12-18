/** Ported from Hopenity CreateStory/overlay/StickerSheet: the sticker library sheet with the interactive tiles. */
import FastImage from '@d11/react-native-fast-image';
import React, { memo, useCallback, useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StoryIcon } from '../../shared/StoryIcon';
import type { LibrarySticker } from '../../../../services/story/storyHopenityApi';
import { searchStickers, useStickerLibrary } from '../../../../services/story/stickerLibrary';
import { useStorySheetColors } from '../../shared/storyColors';
import { STORY_PINK } from '../StoryChrome';
import { OverlayArt } from './StoryOverlayLayer';
import type { OverlayContent } from './useStoryOverlays';
import { fiStyle } from '../../shared/fastImageStyle';

const COLUMNS = 4;

const content = (s: LibrarySticker): OverlayContent =>
  s.kind === 'TEXT'
    ? { kind: 'word', text: s.text ?? '', color: s.color ?? '#0E0F14' }
    : { kind: 'image', uri: s.url ?? '' };

const Cell = memo(
  ({ sticker, size, onPick }: { sticker: LibrarySticker; size: number; onPick: (s: LibrarySticker) => void }) => (
    <Pressable
      onPress={() => onPick(sticker)}
      accessibilityRole="button"
      accessibilityLabel={sticker.text || sticker.keywords || 'Sticker'}
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
    >
      {sticker.kind === 'IMAGE' ? (
        <FastImage
          source={{ uri: sticker.url ?? '' }}
          style={fiStyle({ width: size - 18, height: size - 18 })}
          resizeMode={FastImage.resizeMode.contain}
        />
      ) : (
        <OverlayArt item={{ id: String(sticker.id), ...content(sticker) }} size={size - 14} />
      )}
    </Pressable>
  )
);
Cell.displayName = 'StickerCell';

const INTERACTIVE = {
  POLL: { label: 'Poll', icon: 'stats-chart-outline', color: '#0A84FF' },
  QUESTION: { label: 'Question', icon: 'help-circle-outline', color: '#7C5CFF' },
  CHITHI: { label: 'My Chithi', icon: 'mail-outline', color: '#FF4E8C' },
};

const pad = (n: number) => String(n).padStart(2, '0');

/** Word stickers shown under the interactive tiles. */
const FEATURED_WORDS = 8;

/** The library from admin: search, interactive stickers first, then the packs. Tap to put one on the story. */
export const StickerSheet = ({
  visible,
  onClose,
  onPick,
  interactive,
  onInteractive,
  onMusic,
}: {
  visible: boolean;
  onClose: () => void;
  onPick: (content: OverlayContent) => void;
  /** Which interactive stickers can be added; none when empty. */
  interactive: Array<'POLL' | 'QUESTION' | 'CHITHI'>;
  onInteractive: (type: 'POLL' | 'QUESTION' | 'CHITHI') => void;
  /** Absent where music is added elsewhere (Feels). */
  onMusic?: () => void;
}) => {
  const sc = useStorySheetColors();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const packs = useStickerLibrary();
  // null = the Interactive tab.
  const [packId, setPackId] = useState<number | null>(null);
  const [query, setQuery] = useState('');

  const searching = !!query.trim();
  const pack = packs.find((p) => p.id === packId);
  const found = useMemo(() => searchStickers(packs, query), [packs, query]);
  const featured = useMemo(
    () => packs.flatMap((p) => p.stickers ?? []).filter((s) => s.kind === 'TEXT').slice(0, FEATURED_WORDS),
    [packs]
  );
  const data = searching ? found : pack ? (pack.stickers ?? []) : featured;
  const size = Math.floor((width - 24) / COLUMNS);

  const pick = useCallback(
    (s: LibrarySticker) => {
      onPick(content(s));
      setQuery('');
      onClose();
    },
    [onPick, onClose]
  );
  const renderItem = useCallback(
    ({ item }: { item: LibrarySticker }) => <Cell sticker={item} size={size} onPick={pick} />,
    [size, pick]
  );

  const addTime = () => {
    const now = new Date();
    onPick({ kind: 'word', text: `${now.getHours() % 12 || 12}:${pad(now.getMinutes())} ${now.getHours() < 12 ? 'AM' : 'PM'}`, color: '#0E0F14' });
    onClose();
  };
  const addDate = () => {
    onPick({ kind: 'word', text: new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }), color: STORY_PINK });
    onClose();
  };
  const addMusic = () => {
    onClose();
    // iOS will not open a sheet over one that is still closing.
    if (onMusic) setTimeout(onMusic, 350);
  };

  const tiles = [
    ...interactive.map((type) => ({
      ...INTERACTIVE[type],
      onPress: () => {
        onInteractive(type);
        onClose();
      },
    })),
    ...(onMusic ? [{ label: 'Music', icon: 'musical-notes-outline', color: '#14B8A6', onPress: addMusic }] : []),
    { label: 'Time', icon: 'time-outline', color: sc.ink, onPress: addTime },
    { label: 'Date', icon: 'calendar-outline', color: STORY_PINK, onPress: addDate },
  ];

  const tab = (key: string | number, label: string, on: boolean, onPress: () => void) => (
    <Pressable
      key={key}
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: on }}
      hitSlop={5}
      style={[styles.tab, { backgroundColor: on ? sc.ink : sc.card }]}
    >
      <Text style={[styles.tabText, { color: on ? sc.card : sc.ink }]}>{label}</Text>
    </Pressable>
  );

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close stickers" />
      <View style={[styles.sheet, { backgroundColor: sc.page, height: height * 0.7, paddingBottom: insets.bottom }]}>
        <View style={[styles.grab, { backgroundColor: sc.ink3 }]} />
        <View style={[styles.search, { backgroundColor: sc.card }]}>
          <StoryIcon name="search" size={18} color={sc.ink2} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search stickers · try “জোস”"
            placeholderTextColor={sc.ink2}
            style={[styles.searchInput, { color: sc.ink }]}
            autoCorrect={false}
            returnKeyType="search"
          />
        </View>
        {!searching ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabsWrap} contentContainerStyle={styles.tabs}>
            {tab('interactive', 'Interactive', !pack, () => setPackId(null))}
            {packs.map((p) => tab(p.id, p.name, p.id === pack?.id, () => setPackId(p.id)))}
          </ScrollView>
        ) : null}
        <FlatList
          key={searching ? 'search' : (pack?.id ?? 'interactive')}
          data={data}
          numColumns={COLUMNS}
          keyExtractor={(s) => String(s.id)}
          renderItem={renderItem}
          initialNumToRender={6}
          maxToRenderPerBatch={4}
          windowSize={5}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.grid}
          ListHeaderComponent={
            !searching && !pack ? (
              <View style={styles.tiles}>
                {tiles.map((tile) => (
                  <View key={tile.label} style={styles.tileCell}>
                    <Pressable onPress={tile.onPress} accessibilityRole="button" style={[styles.tile, { backgroundColor: sc.card }]}>
                      <StoryIcon name={tile.icon} size={17} color={tile.color} />
                      <Text numberOfLines={1} style={[styles.tileText, { color: tile.color }]}>{tile.label}</Text>
                    </Pressable>
                  </View>
                ))}
              </View>
            ) : undefined
          }
          ListEmptyComponent={
            searching || pack ? (
              <Text style={[styles.empty, { color: sc.ink2 }]}>{searching ? 'No stickers match' : 'No stickers yet'}</Text>
            ) : undefined
          }
        />
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28 },
  grab: { alignSelf: 'center', width: 36, height: 5, borderRadius: 3, marginTop: 8, opacity: 0.5 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    margin: 14,
    marginBottom: 10,
    paddingHorizontal: 14,
    height: 44,
    borderRadius: 14,
  },
  // Full height: Bangla in the hint is taller than the font's own line and gets cut off otherwise.
  searchInput: { flex: 1, height: '100%', fontSize: 15, paddingVertical: 0 },
  tabsWrap: { flexGrow: 0 },
  tabs: { paddingHorizontal: 14, paddingBottom: 10, gap: 8, alignItems: 'center' },
  tab: { height: 34, paddingHorizontal: 14, borderRadius: 17, justifyContent: 'center' },
  tabText: { fontSize: 13, fontWeight: '600' },
  grid: { paddingHorizontal: 12, paddingBottom: 12 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', paddingBottom: 8 },
  tileCell: { width: '33.33%', padding: 4 },
  tile: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 46, borderRadius: 14, paddingHorizontal: 6 },
  tileText: { fontSize: 13.5, fontWeight: '700', flexShrink: 1 },
  empty: { textAlign: 'center', marginTop: 30 },
});

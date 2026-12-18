import React, { useMemo, useState } from 'react';
import { Dimensions, Image, Pressable, SectionList, StyleSheet, Text, View } from 'react-native';
import ImageViewing from 'react-native-image-viewing';
import { Image as ImageIcon } from 'lucide-react-native';
import { IC_PROFILE } from '../assets';
import { useColors } from '../hooks/useColors';
import { getSharedPhotos } from '../services/v2/chatInfo';

const GAP = 2;
const COLS = 3;
const ITEM = (Dimensions.get('window').width - GAP * (COLS - 1)) / COLS;

const MediaFilesLinksScreen = (_props: { navigation?: any }) => {
  const c = useColors();
  const [visible, setVisible] = useState(false);
  const [imageIndex, setImageIndex] = useState(0);
  const photos = useMemo(() => getSharedPhotos(), []);

  // One section per month, rows of 3 (tight grid, 2px gutters).
  const sections = useMemo(() => {
    const byMonth = new Map<string, typeof photos>();
    photos.forEach(p => byMonth.set(p.month, [...(byMonth.get(p.month) ?? []), p]));
    return [...byMonth.entries()].map(([title, items]) => {
      const rows: (typeof photos)[] = [];
      for (let i = 0; i < items.length; i += COLS) rows.push(items.slice(i, i + COLS));
      return { title, data: rows };
    });
  }, [photos]);

  const images = photos.map(p => ({ uri: p.uri ?? Image.resolveAssetSource(IC_PROFILE)?.uri ?? "" }));

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <SectionList
        sections={sections}
        keyExtractor={(row, i) => row[0]?.id ?? String(i)}
        stickySectionHeadersEnabled={false}
        showsVerticalScrollIndicator={false}
        renderSectionHeader={({ section }) => (
          <Text style={[styles.month, { color: c.textPrimary }]}>{section.title}</Text>
        )}
        renderItem={({ item: row }) => (
          <View style={{ flexDirection: 'row', gap: GAP, marginBottom: GAP }}>
            {row.map(p => (
              <Pressable
                key={p.id}
                onPress={() => { setImageIndex(photos.findIndex(x => x.id === p.id)); setVisible(true); }}
                style={{ width: ITEM, height: ITEM, backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center' }}
              >
                {p.uri
                  ? <Image source={{ uri: p.uri }} style={{ width: '100%', height: '100%' }} />
                  : <ImageIcon size={22} color={c.textTertiary} />}
              </Pressable>
            ))}
          </View>
        )}
        ListEmptyComponent={<Text style={{ color: c.textSecondary, textAlign: 'center', marginTop: 60 }}>No photos yet</Text>}
      />
      <ImageViewing key={imageIndex} images={images} imageIndex={imageIndex} visible={visible} onRequestClose={() => setVisible(false)} />
    </View>
  );
};

export default MediaFilesLinksScreen;

const styles = StyleSheet.create({
  month: { fontWeight: '700', fontSize: 15, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 },
});

import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import FastImage from '@d11/react-native-fast-image';
import { Search } from 'lucide-react-native';
import { useColors } from '../../hooks/useColors';
import { Button } from '../../ui';
import { fetchGifs, type GifInfo } from '../../services/v2/expression';

type Props = { onPick: (gif: GifInfo) => void; height?: number };

/** GIF search in two columns. One tap sends. */
export default function GifPanel({ onPick, height = 340 }: Props) {
  const c = useColors();
  const [q, setQ] = useState('');
  const [retry, setRetry] = useState(0);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [results, setResults] = useState<GifInfo[]>([]);
  // Search the server's GIF proxy a moment after typing stops.
  useEffect(() => {
    let live = true;
    const t = setTimeout(() => {
      fetchGifs(q).then(r => {
        if (!live) return;
        setResults(r.items.filter(g => g.text));
        setState(r.available ? 'ready' : 'failed');
      });
    }, q ? 350 : 0);
    return () => { live = false; clearTimeout(t); };
  }, [q, retry]);

  /** Each GIF goes under the shorter column, so none is cropped and there are no gaps. */
  const columns = useMemo(() => {
    const cols: GifInfo[][] = [[], []];
    const tall = [0, 0];
    results.forEach(g => {
      const i = tall[0] <= tall[1] ? 0 : 1;
      cols[i].push(g);
      tall[i] += 1 / g.ratio;
    });
    return cols;
  }, [results]);

  return (
    <View style={{ height, backgroundColor: c.cardBg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginHorizontal: 16, marginBottom: 8, paddingHorizontal: 12, height: 40, borderRadius: 12, backgroundColor: c.surface, gap: 8 }}>
        <Search size={18} color={c.textSecondary} />
        <TextInput value={q} onChangeText={setQ} placeholder="Search GIFs" placeholderTextColor={c.placeholder} accessibilityLabel="Search GIFs" style={{ flex: 1, fontSize: 15, color: c.textPrimary, paddingVertical: 0 }} autoCorrect={false} autoCapitalize="none" />
      </View>
      {state === 'loading' ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={c.primary} /></View>
      ) : state === 'failed' ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 10 }} accessibilityRole="alert">
          <Text style={{ color: c.textPrimary, fontSize: 16, fontWeight: '700', textAlign: 'center' }}>GIFs could not load</Text>
          <Button title="Try again" variant="secondary" onPress={() => { setState('loading'); setRetry(n => n + 1); }} />
        </View>
      ) : results.length === 0 ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 6 }} accessibilityRole="alert">
          <Text style={{ color: c.textPrimary, fontSize: 16, fontWeight: '700' }}>No GIFs found</Text>
          <Text style={{ color: c.textSecondary, fontSize: 14 }}>Try another word.</Text>
        </View>
      ) : (
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 14 }}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {columns.map((col, i) => (
              <View key={i} style={{ flex: 1, gap: 8 }}>
                {col.map(g => (
                  <Pressable key={g.id} onPress={() => onPick(g)} accessibilityRole="button" accessibilityLabel={`Send GIF: ${g.title}`} style={({ pressed }) => ({ width: '100%', aspectRatio: g.ratio, borderRadius: 14, backgroundColor: g.color, overflow: 'hidden', opacity: pressed ? 0.7 : 1 })}>
                    <FastImage source={{ uri: g.url }} style={FILL} resizeMode={FastImage.resizeMode.cover} />
                  </Pressable>
                ))}
              </View>
            ))}
          </View>
          <Text style={{ textAlign: 'center', color: c.textSecondary, fontSize: 12, paddingVertical: 8 }}>Powered by GIPHY</Text>
        </ScrollView>
      )}
    </View>
  );
}

/** The library's own style type only knows numbers. */
const FILL = { width: '100%', height: '100%' } as object;

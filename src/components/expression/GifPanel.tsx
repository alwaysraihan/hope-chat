import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import FastImage from '@d11/react-native-fast-image';
import { Search } from 'lucide-react-native';
import { useColors } from '../../hooks/useColors';
import { Button } from '../../ui';
import { fetchGifs, loadGifs, savedGifs, type GifInfo } from '../../services/v2/expression';

type Props = { onPick: (gif: GifInfo) => void; height?: number };

const GAP = 8;

/** GIF search in two columns, with more as you scroll. One tap sends. */
export default function GifPanel({ onPick, height = 340 }: Props) {
  const c = useColors();
  const [q, setQ] = useState('');
  const [retry, setRetry] = useState(0);
  // What this phone already has shows at once; only the very first time is there anything to wait for.
  const [first] = useState(() => savedGifs(''));
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>(first ? 'ready' : 'loading');
  const [results, setResults] = useState<GifInfo[]>(() => (first?.items ?? []).filter(g => g.text));
  const [more, setMore] = useState(false);
  const [screen, setScreen] = useState(0);
  const next = useRef<string | undefined>(undefined);
  const loading = useRef(false);
  const search = useRef(0);
  const list = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const colWidth = (useWindowDimensions().width - 28 - GAP) / 2;
  // Search the server's GIF proxy a moment after typing stops.
  useEffect(() => {
    let live = true;
    // Drops a page of the previous search that is still on its way.
    search.current += 1;
    loading.current = false;
    next.current = undefined;
    setMore(false);
    const show = (r: { items: GifInfo[]; next?: string }) => {
      next.current = r.next;
      setResults(r.items.filter(g => g.text));
      setScreen(0);
      list.current?.scrollTo({ y: 0, animated: false });
      setState('ready');
    };
    const saved = savedGifs(q);
    if (saved) show(saved);
    const t = setTimeout(() => {
      loadGifs(q).then(r => {
        // Newer ones wait for the next opening: nothing changes under the finger.
        if (!live || saved) return;
        if (r.available) show(r);
        else { setResults([]); setState('failed'); }
      });
    }, q ? 350 : 0);
    return () => { live = false; clearTimeout(t); };
  }, [q, retry]);

  /** The next page, when the end is near. A page that fails is asked for again on the next scroll. */
  const loadMore = () => {
    const cursor = next.current;
    if (!cursor || loading.current) return;
    loading.current = true;
    setMore(true);
    const mine = search.current;
    fetchGifs(q, cursor).then(r => {
      if (mine !== search.current) return;
      loading.current = false;
      setMore(false);
      if (!r.available) return;
      next.current = r.next;
      setResults(old => {
        const seen = new Set(old.map(g => g.id));
        return [...old, ...r.items.filter(g => g.text && !seen.has(g.id))];
      });
    });
  };

  /** Each GIF goes under the shorter column, so none is cropped, there are no gaps, and a new page moves nothing. */
  const { columns, tall } = useMemo(() => {
    const cols: { gif: GifInfo; top: number; bottom: number }[][] = [[], []];
    const end = [0, 0];
    results.forEach(gif => {
      const i = end[0] <= end[1] ? 0 : 1;
      const h = colWidth / gif.ratio;
      cols[i].push({ gif, top: end[i], bottom: end[i] + h });
      end[i] += h + GAP;
    });
    return { columns: cols, tall: Math.min(...end) };
  }, [results, colWidth]);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = e.nativeEvent.contentOffset.y;
    const at = Math.max(0, Math.floor(y / height));
    if (at !== screen) setScreen(at);
    if (y + height * 4 > tall) loadMore();
  };
  /** Only GIFs within about a screen of the view play, so a long scroll does not fill the memory. */
  const near = (top: number, bottom: number) => bottom > (screen - 1) * height && top < (screen + 3) * height;

  return (
    <View style={{ height, backgroundColor: c.cardBg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginHorizontal: 16, marginBottom: 8, paddingHorizontal: 12, height: 40, borderRadius: 12, backgroundColor: c.surface, gap: 8 }}>
        <Search size={18} color={c.textSecondary} />
        <TextInput value={q} onChangeText={setQ} placeholder="Search GIFs" placeholderTextColor={c.placeholder} accessibilityLabel="Search GIFs" style={{ flex: 1, fontSize: 15, color: c.textPrimary, paddingVertical: 0 }} autoCorrect={false} autoCapitalize="none" />
      </View>
      {state === 'loading' ? (
        <View accessible accessibilityLabel="Loading GIFs" style={{ flex: 1, flexDirection: 'row', gap: GAP, paddingHorizontal: 14, overflow: 'hidden' }}>
          {[[1.3, 0.8, 1], [0.9, 1.4, 1]].map((col, i) => (
            <View key={i} style={{ width: colWidth, gap: GAP }}>
              {col.map((ratio, k) => <View key={k} style={{ aspectRatio: ratio, borderRadius: 14, backgroundColor: c.surface }} />)}
            </View>
          ))}
        </View>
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
        <ScrollView ref={list} onScroll={onScroll} scrollEventThrottle={100} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 14 }}>
          <View style={{ flexDirection: 'row', gap: GAP }}>
            {columns.map((col, i) => (
              <View key={i} style={{ width: colWidth, gap: GAP }}>
                {col.map(({ gif: g, top, bottom }) => (
                  <Pressable key={g.id} onPress={() => onPick(g)} accessibilityRole="button" accessibilityLabel={`Send GIF: ${g.title}`} style={({ pressed }) => ({ width: '100%', aspectRatio: g.ratio, borderRadius: 14, backgroundColor: g.color, overflow: 'hidden', opacity: pressed ? 0.7 : 1 })}>
                    {near(top, bottom) ? <FastImage source={{ uri: g.url }} style={FILL} resizeMode={FastImage.resizeMode.cover} /> : null}
                  </Pressable>
                ))}
              </View>
            ))}
          </View>
          {more ? <ActivityIndicator color={c.primary} style={{ marginTop: 12 }} accessibilityLabel="Loading more GIFs" /> : null}
          <Text style={{ textAlign: 'center', color: c.textSecondary, fontSize: 12, paddingVertical: 8 }}>Powered by GIPHY</Text>
        </ScrollView>
      )}
    </View>
  );
}

/** The library's own style type only knows numbers. */
const FILL = { width: '100%', height: '100%' } as object;

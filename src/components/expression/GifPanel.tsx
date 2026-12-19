import React, { useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Search } from 'lucide-react-native';
import { useColors } from '../../hooks/useColors';
import { Button } from '../../ui';
import { fetchGifs, type GifInfo } from '../../services/v2/expression';

type Props = { onPick: (gif: GifInfo) => void; height?: number };

/** GIF search. Results show as still tiles; tap one to select it, then send. */
export default function GifPanel({ onPick, height = 340 }: Props) {
  const c = useColors();
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<GifInfo | null>(null);
  const [results, setResults] = useState<GifInfo[]>([]);
  const [available, setAvailable] = useState(true);
  // Search the server's GIF proxy a moment after typing stops.
  useEffect(() => {
    let live = true;
    const t = setTimeout(() => {
      fetchGifs(q).then(r => { if (live) { setAvailable(r.available); setResults(r.items); } });
    }, q ? 350 : 0);
    return () => { live = false; clearTimeout(t); };
  }, [q]);

  return (
    <View style={{ height, backgroundColor: c.cardBg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginHorizontal: 16, marginBottom: 8, paddingHorizontal: 12, height: 40, borderRadius: 12, backgroundColor: c.surface, gap: 8 }}>
        <Search size={18} color={c.textSecondary} />
        <TextInput value={q} onChangeText={t => { setQ(t); setSel(null); }} placeholder="Search GIFs. Try ঈদ or haha" placeholderTextColor={c.placeholder} accessibilityLabel="Search GIFs" style={{ flex: 1, fontSize: 15, color: c.textPrimary, paddingVertical: 0 }} autoCorrect={false} autoCapitalize="none" />
      </View>
      {!available ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 6 }}>
          <Text style={{ color: c.textPrimary, fontSize: 16, fontWeight: '700', textAlign: 'center' }}>GIFs are not available yet</Text>
          <Text style={{ color: c.textSecondary, fontSize: 14, textAlign: 'center' }}>Stickers and emoji work as usual.</Text>
        </View>
      ) : results.length === 0 ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 6 }} accessibilityRole="alert">
          <Text style={{ color: c.textPrimary, fontSize: 16, fontWeight: '700' }}>No GIFs found</Text>
          <Text style={{ color: c.textSecondary, fontSize: 14 }}>Try another word.</Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 14, flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {results.map((g, i) => {
            const on = sel?.id === g.id;
            return (
              <Pressable key={g.id} onPress={() => setSel(on ? null : g)} accessibilityRole="button" accessibilityLabel={`GIF: ${g.title}. ${on ? 'Selected' : 'Tap to select'}`} accessibilityState={{ selected: on }} style={{ width: '48.5%', height: i % 3 ? 96 : 124, borderRadius: 14, backgroundColor: g.color, overflow: 'hidden', justifyContent: 'flex-end', padding: 8, borderWidth: on ? 3 : 0, borderColor: c.primaryStrong }}>
                {g.url ? <Image source={{ uri: g.url }} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} resizeMode="cover" /> : <Text style={{ position: 'absolute', alignSelf: 'center', top: 22, fontSize: 38 }}>{g.emoji}</Text>}
                <Text style={{ color: '#0E0F14', fontSize: 12.5, fontWeight: '700' }}>{g.title}</Text>
                <Text style={{ position: 'absolute', right: 8, top: 8, color: '#0E0F14', fontSize: 11, fontWeight: '800', backgroundColor: 'rgba(255,255,255,0.8)', paddingHorizontal: 6, borderRadius: 6, overflow: 'hidden' }}>GIF</Text>
              </Pressable>
            );
          })}
          <Text style={{ width: '100%', textAlign: 'center', color: c.textSecondary, fontSize: 12, paddingVertical: 8 }}>Powered by a GIF provider. Your chat is not shared with them.</Text>
        </ScrollView>
      )}
      {sel ? <Button title={`Send ${sel.title} GIF`} onPress={() => onPick(sel)} style={{ margin: 12 }} /> : null}
    </View>
  );
}

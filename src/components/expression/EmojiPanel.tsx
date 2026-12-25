import React, { useMemo, useState } from 'react';
import { SheetFlatList } from '../../ui/SheetModal';
import { FlatList, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Check, Search, X } from 'lucide-react-native';
import EmojiGlyph from '../emoji/EmojiGlyph';
import { useColors } from '../../hooks/useColors';
import {
  EMOJI_CATEGORIES,
  SEARCH_SUGGESTIONS,
  SKIN_TONE_NAMES,
  SKIN_TONE_SWATCHES,
  addRecentEmoji,
  applySkinTone,
  canTone,
  getExpressionPrefs,
  searchEmoji,
  setExpressionPrefs,
} from '../../services/v2/expression';

type Props = {
  onPick: (emoji: string) => void;
  height?: number | 'fill';
  /** Hide the skin-tone row (e.g. in the compact reaction picker). */
  hideTone?: boolean;
  /** Keep recents out of the list (e.g. while editing a slot). */
  noRecents?: boolean;
};

const COLS = 8;
type Section = { name: string; items: { e: string; label: string }[] };

/** Emoji keyboard: search in Bangla, English or romanised, categories, recents, one skin-tone row. */
export default function EmojiPanel({ onPick, height = 300, hideTone, noRecents }: Props) {
  const c = useColors();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState(0); // the list opens at the top, so mark the first tab
  const [tone, setTone] = useState(() => getExpressionPrefs().skinTone);
  const [recents, setRecents] = useState(() => getExpressionPrefs().recents);

  const hasRecents = !noRecents && recents.length > 0;
  const tabs = useMemo(
    () => [...(hasRecents ? [{ name: 'Recent', icon: '🕘' }] : []), ...EMOJI_CATEGORIES.map(x => ({ name: x.name, icon: x.icon }))],
    [hasRecents],
  );
  const sections: Section[] = useMemo(() => {
    const toned = (e: string, t?: boolean) => (t ? applySkinTone(e, tone) : e);
    if (q.trim()) {
      const hits = searchEmoji(q);
      return hits.length ? [{ name: 'Results', items: hits.map(h => ({ e: toned(h.e, h.tone), label: h.k.split(' ')[0] })) }] : [];
    }
    const out: Section[] = [];
    if (hasRecents) out.push({ name: 'Recently used', items: recents.map(e => ({ e: canTone(e) ? applySkinTone(e.replace(/[\u{1F3FB}-\u{1F3FF}]/gu, ''), tone) : e, label: 'Recent emoji' })) });
    EMOJI_CATEGORIES.forEach(k => out.push({ name: k.name, items: k.items.map(i => ({ e: toned(i.e, i.tone), label: i.k.split(' ')[0] })) }));
    return out;
  }, [q, tone, recents, hasRecents]);
  const rows = useMemo(() => {
    const r: Array<{ key: string; head?: string; items?: Section['items'] }> = [];
    sections.forEach(s => {
      r.push({ key: `h-${s.name}`, head: s.name });
      for (let i = 0; i < s.items.length; i += COLS) r.push({ key: `${s.name}-${i}`, items: s.items.slice(i, i + COLS) });
    });
    return r;
  }, [sections]);

  const pick = (e: string) => {
    setRecents(addRecentEmoji(e));
    onPick(e);
  };
  const activeTab = Math.min(cat, tabs.length - 1);
  const listRef = React.useRef<FlatList>(null);
  const jump = (i: number) => {
    setCat(i);
    const name = tabs[i].name === 'Recent' ? 'h-Recently used' : `h-${tabs[i].name}`;
    const idx = rows.findIndex(r => r.key === name);
    if (idx >= 0) listRef.current?.scrollToIndex({ index: idx, animated: false });
  };

  return (
    <View style={height === 'fill' ? { flex: 1, paddingTop: 12, backgroundColor: c.cardBg } : { height, backgroundColor: c.cardBg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginHorizontal: 16, marginBottom: 6, paddingHorizontal: 12, height: 40, borderRadius: 12, backgroundColor: c.surface, gap: 8 }}>
        <Search size={18} color={c.textSecondary} />
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder="Search emoji. Try হাসি or brishti"
          placeholderTextColor={c.placeholder}
          accessibilityLabel="Search emoji"
          style={{ flex: 1, fontSize: 15, color: c.textPrimary, paddingVertical: 0 }}
          autoCorrect={false}
          autoCapitalize="none"
        />
        {q ? (
          <Pressable onPress={() => setQ('')} accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={10} style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', marginRight: -12 }}>
            <X size={16} color={c.textSecondary} />
          </Pressable>
        ) : null}
      </View>
      {!q ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 12, gap: 2 }} style={{ flexGrow: 0, flexShrink: 0, height: 46 }} accessibilityRole="tablist">
          {tabs.map((t, i) => (
            <Pressable
              key={t.name}
              onPress={() => jump(i)}
              accessibilityRole="tab"
              accessibilityState={{ selected: i === activeTab }}
              accessibilityLabel={t.name}
              style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 2.5, borderBottomColor: i === activeTab ? c.primaryStrong : 'transparent' }}
            >
              <EmojiGlyph emoji={t.icon} size={21} />
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
      {rows.length === 0 ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 6 }} accessibilityRole="alert">
          <Text style={{ color: c.textPrimary, fontSize: 16, fontWeight: '700', textAlign: 'center' }}>{`No emoji for “${q.trim()}”`}</Text>
          <Text style={{ color: c.textSecondary, fontSize: 14, textAlign: 'center' }}>Try a shorter word, or the English name. For example:</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 }}>
            {SEARCH_SUGGESTIONS.map(s => (
              <Pressable key={s} onPress={() => setQ(s)} accessibilityRole="button" style={{ minHeight: 44, paddingHorizontal: 14, borderRadius: 22, backgroundColor: c.surface, justifyContent: 'center' }}>
                <Text style={{ color: c.textPrimary, fontSize: 14 }}>{s}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : (
        <SheetFlatList
          ref={listRef}
          data={rows}
          keyExtractor={r => r.key}
          keyboardShouldPersistTaps="handled"
          onScrollToIndexFailed={() => {}}
          renderItem={({ item }) =>
            item.head ? (
              <Text style={{ color: c.textSecondary, fontSize: 12.5, fontWeight: '600', paddingHorizontal: 16, paddingTop: 10, paddingBottom: 2 }} accessibilityRole="header">{item.head}</Text>
            ) : (
              <View style={{ flexDirection: 'row', paddingHorizontal: 8 }}>
                {item.items!.map((it: Section['items'][number], i: number) => (
                  <Pressable key={`${it.e}-${i}`} onPress={() => pick(it.e)} accessibilityRole="button" accessibilityLabel={`${it.e} ${it.label}`} style={{ flex: 1 / COLS, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                    <EmojiGlyph emoji={it.e} size={27} />
                  </Pressable>
                ))}
                {item.items!.length < COLS ? <View style={{ flex: (COLS - item.items!.length) / COLS }} /> : null}
              </View>
            )
          }
        />
      )}
      {!hideTone ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, minHeight: 48, gap: 6, borderTopWidth: 0.5, borderTopColor: c.hairline }}>
          <Text style={{ color: c.textSecondary, fontSize: 13, flex: 1 }}>Skin tone</Text>
          {SKIN_TONE_SWATCHES.map((col, i) => (
            <Pressable
              key={col}
              onPress={() => {
                setTone(i);
                setExpressionPrefs({ skinTone: i });
                // Faces have no skin tone: show the hands, where the choice can be seen.
                const hands = tabs.findIndex(x => x.name === 'Hands');
                if (!q && hands >= 0) jump(hands);
              }}
              accessibilityRole="button"
              accessibilityLabel={`${SKIN_TONE_NAMES[i]}${i === tone ? ', selected' : ''}`}
              accessibilityState={{ selected: i === tone }}
              style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
            >
              <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: col, alignItems: 'center', justifyContent: 'center', borderWidth: i === tone ? 2 : 0, borderColor: c.textPrimary }}>
                {i === tone ? <Check size={14} color="#0E0F14" strokeWidth={3} /> : null}
              </View>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

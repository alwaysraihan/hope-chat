import React, { useCallback, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import Animated from 'react-native-reanimated';
import { Clock3, Search, X } from 'lucide-react-native';
import { SheetFlatList } from '../../ui/SheetModal';
import { Press } from '../../ui/motion';
import EmojiGlyph from '../emoji/EmojiGlyph';
import { useMotion } from '../emoji/EmojiAlive';
import { motionOf } from '../emoji/motions';
import { useColors } from '../../hooks/useColors';
import { useLanguage } from '../../context/LanguageContext';
import { EMOJI_CATEGORIES, SEARCH_SUGGESTIONS, addRecentEmoji, getExpressionPrefs, searchEmoji } from '../../services/v2/expression';

type Props = {
  onPick: (emoji: string) => void;
  height?: number | 'fill';
  /** Keep recents out of the list (e.g. while editing a slot). */
  noRecents?: boolean; /** Margins left and right of the panel, together. */ inset?: number;
};

const COLS = 7;
const RECENT = 'Recent';
const BN: Record<string, string> = { [RECENT]: 'সম্প্রতি', Smileys: 'মুখ', Hands: 'হাত', Hearts: 'হৃদয়', Food: 'খাবার', Celebrate: 'উৎসব', Nature: 'প্রকৃতি', Places: 'জায়গা', Signs: 'চিহ্ন' };
type Cell = { e: string; label: string };
type Line = { key: string; section: string; head?: string; items?: Cell[] };

/** A category at the bottom of the panel. The open one wakes up and moves. */
function Tab({ icon, name, on, onPress }: { icon: string | null; name: string; on: boolean; onPress: () => void }) {
  const c = useColors();
  const alive = useMotion(motionOf(icon ?? ''), 26, on ? 1 : 0, 2);
  return (
    <Press scale={0.88} feel={on ? undefined : 'select'} onPress={onPress} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={name} style={[s.tab, on ? { backgroundColor: c.primaryTint } : null]}>
      <Animated.View style={[alive, on ? null : s.quiet]}>
        {icon ? <EmojiGlyph emoji={icon} size={23} /> : <Clock3 size={23} color={on ? c.textPrimary : c.textSecondary} strokeWidth={2.1} />}
      </Animated.View>
    </Press>
  );
}

const Row = React.memo(({ items, cell, onPick }: { items: Cell[]; cell: number; onPick: (e: string) => void }) => (
  <View style={s.row}>
    {items.map((it, i) => (
      <Press key={`${it.e}-${i}`} scale={1.32} feel="light" onPress={() => onPick(it.e)} accessibilityRole="button" accessibilityLabel={`${it.e} ${it.label}`} style={[s.cell, { width: cell, height: cell }]}>
        <EmojiGlyph emoji={it.e} size={Math.min(34, cell * 0.66)} />
      </Press>
    ))}
  </View>
));

/** Without skin tones: one picture of each, also for those picked in an older version. */
const recentEmoji = () => [...new Set(getExpressionPrefs().recents.map(e => e.replace(/[\u{1F3FB}-\u{1F3FF}]/gu, '')))];

/** HopeChat's emoji: search in Bangla, English or romanised Bangla, what you used last, and one tab per group. */
export default function EmojiPanel({ onPick, height = 300, noRecents, inset = 0 }: Props) {
  const c = useColors();
  const bn = useLanguage().lang === 'bn';
  const cell = Math.floor((useWindowDimensions().width - 16 - inset) / COLS);
  const [q, setQ] = useState('');
  const [recents, setRecents] = useState(recentEmoji);
  const hasRecents = !noRecents && recents.length > 0;
  const title = useCallback((n: string) => (bn ? BN[n] ?? n : n), [bn]);

  const tabs = useMemo(() => [...(hasRecents ? [{ name: RECENT, icon: null }] : []), ...EMOJI_CATEGORIES.map(x => ({ name: x.name, icon: x.icon }))], [hasRecents]);
  const [section, setSection] = useState<string>(() => (hasRecents ? RECENT : EMOJI_CATEGORIES[0].name));

  const lines = useMemo<Line[]>(() => {
    const out: Line[] = [];
    const add = (name: string, items: Cell[]) => {
      out.push({ key: `h-${name}`, section: name, head: name });
      for (let i = 0; i < items.length; i += COLS) out.push({ key: `${name}-${i}`, section: name, items: items.slice(i, i + COLS) });
    };
    if (q.trim()) {
      const hits = searchEmoji(q);
      if (hits.length) add('Results', hits.map(h => ({ e: h.e, label: h.k.split(' ')[0] })));
      return out;
    }
    if (hasRecents) add(RECENT, recents.slice(0, COLS * 2).map(e => ({ e, label: RECENT })));
    EMOJI_CATEGORIES.forEach(k => add(k.name, k.items.map(i => ({ e: i.e, label: i.k.split(' ')[0] }))));
    return out;
  }, [q, recents, hasRecents]);
  const offsets = useMemo(() => {
    let y = 0;
    return lines.map(l => { const at = y; y += l.head ? HEAD : cell; return at; });
  }, [lines, cell]);

  // The row of recents stays put while the panel is open: a tap must not move what is under the finger.
  const pick = useCallback((e: string) => { addRecentEmoji(e); onPick(e); }, [onPick]);
  const list = useRef<FlatList>(null);
  const jumping = useRef(0);
  const jump = (name: string) => {
    setSection(name);
    jumping.current = Date.now();
    const i = lines.findIndex(l => l.head === name);
    if (i >= 0) list.current?.scrollToOffset({ offset: offsets[i], animated: true });
  };
  // The tabs follow the list.
  const onSeen = useRef(({ viewableItems }: { viewableItems: { item: unknown }[] }) => {
    const top = viewableItems[0]?.item as Line | undefined;
    if (top && Date.now() - jumping.current > 700) setSection(top.section);
  }).current;
  React.useEffect(() => { if (!q) setRecents(recentEmoji()); }, [q]);

  return (
    <View style={[height === 'fill' ? s.fill : { height }, { backgroundColor: c.cardBg }]}>
      <View style={[s.search, { backgroundColor: c.surface }]}>
        <Search size={18} color={c.textSecondary} />
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder={bn ? 'ইমোজি খুঁজুন: হাসি, brishti, love' : 'Search emoji: হাসি, brishti, love'}
          placeholderTextColor={c.textSecondary}
          accessibilityLabel={bn ? 'ইমোজি খুঁজুন' : 'Search emoji'}
          style={[s.input, { color: c.textPrimary }]}
          autoCorrect={false}
          autoCapitalize="none"
        />
        {q ? (
          <Pressable onPress={() => setQ('')} accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={10} style={s.clear}>
            <X size={16} color={c.textSecondary} />
          </Pressable>
        ) : null}
      </View>
      {lines.length === 0 ? (
        <View style={s.none} accessibilityRole="alert">
          <EmojiGlyph emoji="🥺" size={48} />
          <Text style={[s.noneTitle, { color: c.textPrimary }]}>{bn ? `“${q.trim()}” নামে কিছু নেই` : `Nothing for “${q.trim()}”`}</Text>
          <View style={s.tips}>
            {SEARCH_SUGGESTIONS.map(x => (
              <Press key={x} onPress={() => setQ(x)} accessibilityRole="button" style={[s.tip, { backgroundColor: c.surface }]}>
                <Text style={{ color: c.textPrimary, fontSize: 14 }}>{x}</Text>
              </Press>
            ))}
          </View>
        </View>
      ) : (
        <SheetFlatList
          ref={list}
          data={lines}
          keyExtractor={(r: Line) => r.key}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          initialNumToRender={10}
          windowSize={7}
          getItemLayout={(_: unknown, index: number) => ({ index, length: lines[index]?.head ? HEAD : cell, offset: offsets[index] ?? 0 })}
          onViewableItemsChanged={onSeen}
          viewabilityConfig={SEEN}
          renderItem={({ item }: { item: Line }) =>
            item.head
              ? <Text style={[s.head, { color: c.textSecondary }]} accessibilityRole="header">{title(item.head)}</Text>
              : <Row items={item.items!} cell={cell} onPick={pick} />
          }
        />
      )}
      {!q ? (
        <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.hairline }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.tabs} accessibilityRole="tablist">
            {tabs.map(t => <Tab key={t.name} icon={t.icon} name={title(t.name)} on={t.name === section} onPress={() => jump(t.name)} />)}
          </ScrollView>
        </View>
      ) : null}
    </View>
  );
}

const HEAD = 34;
const SEEN = { itemVisiblePercentThreshold: 60 };
const s = StyleSheet.create({
  fill: { flex: 1, paddingTop: 12 },
  search: { flexDirection: 'row', alignItems: 'center', marginHorizontal: 14, marginBottom: 4, paddingHorizontal: 14, height: 40, borderRadius: 20, gap: 8 },
  input: { flex: 1, fontSize: 15, paddingVertical: 0 },
  clear: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', marginRight: -12 },
  row: { flexDirection: 'row', paddingHorizontal: 8 },
  cell: { alignItems: 'center', justifyContent: 'center' },
  head: { height: HEAD, fontSize: 13, fontWeight: '700', paddingHorizontal: 18, paddingTop: 12 },
  tabs: { flexGrow: 1, justifyContent: 'space-between', paddingHorizontal: 10, paddingVertical: 5, gap: 2 },
  tab: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  quiet: { opacity: 0.55 },
  none: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 8 },
  noneTitle: { fontSize: 16, fontWeight: '700', textAlign: 'center' },
  tips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
  tip: { minHeight: 44, paddingHorizontal: 14, borderRadius: 22, justifyContent: 'center' },
});

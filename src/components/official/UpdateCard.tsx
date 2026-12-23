import React from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { Play } from 'lucide-react-native';
import { useColors } from '../../context/ThemeContext';
import { Button } from '../../ui';
import type { OfficialUpdate } from '../../services/v2/officialAccount';

const QUICK = ['❤️', '👍', '🎉'];

/** One official update: hero, kicker, title, body, one action, reactions. */
export default function UpdateCard({
  update,
  mine,
  onReact,
  onAction,
  onMedia,
}: {
  update: OfficialUpdate;
  mine: string[];
  onReact: (emoji: string) => void;
  onAction?: () => void;
  /** The photo or video was tapped: show it full screen. */
  onMedia?: () => void;
}) {
  const c = useColors();
  const kickColor = update.category === 'safety' ? '#B7791F' : update.category === 'offers' ? c.success : c.primary;
  const hero = update.hero;
  // The quick reactions are always offered, so someone can be the first to react.
  const reactions = [...update.reactions, ...QUICK.filter(e => !update.reactions.some(r => r.emoji === e)).map(emoji => ({ emoji, count: '' }))];
  return (
    <View style={{ width: '82%', maxWidth: 320, borderRadius: 20, borderBottomLeftRadius: 6, overflow: 'hidden', backgroundColor: c.cardBg, borderWidth: 0.5, borderColor: c.hairline }}>
      {update.image || update.video ? (
        <Pressable
          onPress={onMedia}
          accessibilityRole="button"
          accessibilityLabel={update.video ? `Play video: ${update.title}` : `Open photo: ${update.title}`}
          style={{ height: update.video ? 180 : 150, backgroundColor: '#1C1C22', alignItems: 'center', justifyContent: 'center' }}
        >
          {update.image ? <Image source={{ uri: update.image }} style={{ position: 'absolute', width: '100%', height: '100%' }} resizeMode="cover" accessibilityIgnoresInvertColors /> : null}
          {update.video ? (
            <View style={{ width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.55)' }}>
              <Play size={24} color="#fff" fill="#fff" style={{ marginLeft: 3 }} />
            </View>
          ) : null}
        </Pressable>
      ) : null}
      {hero && !update.image && !update.video ? (
        <View
          style={{
            height: hero.kind === 'bar' ? 6 : hero.emojis ? 110 : 130,
            backgroundColor: hero.colors[0],
            alignItems: 'center',
            justifyContent: 'center',
            flexDirection: 'row',
            gap: 6,
          }}
        >
          {hero.emojis?.map((e, i) => (
            <Text key={e} style={{ fontSize: i === 1 ? 52 : 40 }}>
              {e}
            </Text>
          ))}
        </View>
      ) : null}
      <View style={{ padding: 14, gap: 4 }}>
        <Text style={{ fontSize: 11.5, fontWeight: '700', letterSpacing: 0.4, textTransform: 'uppercase', color: kickColor }}>{update.kicker}</Text>
        <Text style={{ fontSize: 16.5, fontWeight: '700', color: c.textPrimary }}>{update.title}</Text>
        <Text style={{ fontSize: 14, lineHeight: 20, color: c.textSecondary }}>{update.body}</Text>
        {update.action ? <Button title={update.action.label} size="md" variant="secondary" onPress={onAction} style={{ marginTop: 10 }} /> : null}
        {reactions.length ? (
          <View style={{ flexDirection: 'row', gap: 6, marginTop: 10 }}>
            {reactions.map(r => {
              const on = mine.includes(r.emoji);
              return (
                <Pressable
                  key={r.emoji}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`${r.emoji} ${r.count}`.trim()}
                  onPress={() => onReact(r.emoji)}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 4, height: 28, paddingHorizontal: 10, borderRadius: 14, backgroundColor: on ? c.primaryTint : c.surface }}
                >
                  <Text style={{ fontSize: 14 }}>{r.emoji}</Text>
                  {r.count ? <Text style={{ fontSize: 12.5, fontWeight: '600', color: on ? c.primary : c.textSecondary }}>{r.count}</Text> : null}
                </Pressable>
              );
            })}
          </View>
        ) : null}
      </View>
    </View>
  );
}

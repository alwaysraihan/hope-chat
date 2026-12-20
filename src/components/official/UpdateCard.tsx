import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useColors } from '../../context/ThemeContext';
import { Button } from '../../ui';
import type { OfficialUpdate } from '../../services/v2/officialAccount';

/** One official update: hero, kicker, title, body, one action, reactions. */
export default function UpdateCard({
  update,
  mine,
  onReact,
  onAction,
}: {
  update: OfficialUpdate;
  mine: string[];
  onReact: (emoji: string) => void;
  onAction?: () => void;
}) {
  const c = useColors();
  const kickColor = update.category === 'safety' ? '#B7791F' : update.category === 'offers' ? c.success : c.primary;
  const hero = update.hero;
  return (
    <View style={{ width: '82%', maxWidth: 320, borderRadius: 20, borderBottomLeftRadius: 6, overflow: 'hidden', backgroundColor: c.cardBg, borderWidth: 0.5, borderColor: c.hairline }}>
      {hero ? (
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
        {update.reactions.length ? (
          <View style={{ flexDirection: 'row', gap: 6, marginTop: 10 }}>
            {update.reactions.map(r => {
              const on = mine.includes(r.emoji);
              return (
                <Pressable
                  key={r.emoji}
                  onPress={() => onReact(r.emoji)}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 4, height: 28, paddingHorizontal: 10, borderRadius: 14, backgroundColor: on ? c.primaryTint : c.surface }}
                >
                  <Text style={{ fontSize: 14 }}>{r.emoji}</Text>
                  <Text style={{ fontSize: 12.5, fontWeight: '600', color: on ? c.primary : c.textSecondary }}>{r.count}</Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}
      </View>
    </View>
  );
}

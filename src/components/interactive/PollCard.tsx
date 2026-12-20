import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { BarChart3, Check, EyeOff } from 'lucide-react-native';
import { useColors } from '../../context/ThemeContext';
import { Group, Row } from '../../ui';
import { PollData, formatWhen, isPollClosed, nextVotes, pollPercent, pollTotalVotes } from '../../services/v2/interactive';

/**
 * Poll card for the thread. Open: tap to vote (change until it closes). Closed: results only.
 * `showResults` switches to the results layout: totals first, then each option (voter names on named polls),
 * and Close poll for the creator. The percentage is written as text, and your own choice is ticked and outlined: never colour alone.
 */
export default function PollCard({
  poll,
  onVote,
  onClosePoll,
  showResults,
  onOpenResults,
}: {
  poll: PollData;
  onVote?: (optionIds: string[]) => void;
  onClosePoll?: () => void;
  showResults?: boolean;
  onOpenResults?: () => void;
}) {
  const c = useColors();
  const closed = isPollClosed(poll);
  const total = pollTotalVotes(poll);
  const status = closed ? 'Closed' : poll.closesAt ? `Closes ${formatWhen(poll.closesAt)}` : 'Open';
  const top = Math.max(0, ...poll.options.map(o => o.votes));

  if (showResults) {
    return (
      <View accessibilityLabel={`Poll results: ${poll.question}`}>
        <View style={{ paddingHorizontal: 30, paddingTop: 4, paddingBottom: 8 }}>
          <Text style={{ color: c.textPrimary, fontWeight: '800', fontSize: 20, lineHeight: 25 }}>{poll.question}</Text>
          <Text style={{ color: c.textSecondary, fontSize: 13.5, marginTop: 4 }}>
            {`${total} ${total === 1 ? 'vote' : 'votes'}${poll.multiple ? ' (multiple answers)' : ''}${poll.anonymous ? ' · Anonymous' : ''} · ${status}`}
          </Text>
        </View>
        <Group>
          {poll.options.map((o, i) => {
            const pct = pollPercent(poll, o);
            const leading = top > 0 && o.votes === top;
            return (
              <View key={o.id} style={{ paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: i ? 0.5 : 0, borderColor: c.hairline }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={{ color: c.textPrimary, fontSize: 15.5, fontWeight: '700', flexShrink: 1 }}>
                    {o.text}
                    {leading ? '  Leading' : ''}
                  </Text>
                  <Text style={{ color: c.textSecondary, fontSize: 14 }}>{`${o.votes} ${o.votes === 1 ? 'vote' : 'votes'} · ${pct}%`}</Text>
                </View>
                <View style={{ height: 12, borderRadius: 6, backgroundColor: c.surface2, marginTop: 8, overflow: 'hidden' }}>
                  <View style={{ width: `${pct}%`, height: 12, backgroundColor: c.primaryStrong }} />
                </View>
                {!poll.anonymous && o.voters?.length ? <Text style={{ color: c.textSecondary, fontSize: 12.5, marginTop: 6 }}>{o.voters.join(', ')}</Text> : null}
              </View>
            );
          })}
        </Group>
        {poll.anonymous ? (
          <View style={{ margin: 14, marginBottom: 6, borderRadius: 18, backgroundColor: c.cardBg, padding: 14, flexDirection: 'row', gap: 12 }}>
            <EyeOff size={20} color={c.primaryStrong} />
            <Text style={{ flex: 1, color: c.textSecondary, fontSize: 13.5, lineHeight: 19 }}>
              <Text style={{ color: c.textPrimary, fontWeight: '700' }}>Anonymous poll. </Text>
              Voters are not shown in the chat.
            </Text>
          </View>
        ) : null}
        {poll.createdByMe && !closed && onClosePoll ? (
          <Group style={{ marginTop: 8 }}>
            <Row first title="Close poll now" subtitle="Voting stops for everyone. It cannot be reopened." destructive onPress={onClosePoll} />
          </Group>
        ) : null}
      </View>
    );
  }

  return (
    <View style={{ borderRadius: 20, backgroundColor: c.cardBg, paddingHorizontal: 14, paddingTop: 14, paddingBottom: 6, width: 272, maxWidth: '100%' }} accessibilityLabel={`Poll: ${poll.question}`}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <BarChart3 size={15} color={c.textSecondary} />
        <Text style={{ color: c.textSecondary, fontSize: 12.5, fontWeight: '600' }}>{`Poll · ${status}`}</Text>
      </View>
      <Text style={{ color: c.textPrimary, fontWeight: '800', fontSize: 16, lineHeight: 21, marginTop: 6, marginBottom: 10 }}>{poll.question}</Text>
      {poll.options.map(o => {
        const mine = poll.myVotes.includes(o.id);
        const pct = pollPercent(poll, o);
        return (
          <Pressable
            key={o.id}
            disabled={closed || !onVote}
            onPress={() => onVote?.(nextVotes(poll, o.id))}
            accessibilityRole={poll.multiple ? 'checkbox' : 'radio'}
            accessibilityState={{ checked: mine, disabled: closed }}
            accessibilityLabel={`${o.text}, ${pct} percent, ${o.votes} ${o.votes === 1 ? 'vote' : 'votes'}${mine ? ', your choice' : ''}`}
            style={{ minHeight: 44, borderRadius: 12, overflow: 'hidden', justifyContent: 'center', paddingHorizontal: 12, marginBottom: 6, backgroundColor: c.background, borderWidth: mine ? 2 : 0, borderColor: c.primaryStrong }}
          >
            <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${pct}%`, backgroundColor: c.primaryTint }} />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ width: 22, height: 22, borderRadius: poll.multiple ? 6 : 11, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: mine ? c.primaryStrong : c.textSecondary, backgroundColor: mine ? c.primaryStrong : 'transparent' }}>
                {mine ? <Check size={14} color="#fff" strokeWidth={3} /> : null}
              </View>
              <Text style={{ flex: 1, color: c.textPrimary, fontSize: 14.5, fontWeight: mine ? '700' : '500' }}>{o.text}</Text>
              <Text style={{ color: c.textSecondary, fontSize: 13 }}>{`${o.votes} · ${pct}%`}</Text>
            </View>
          </Pressable>
        );
      })}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 2 }}>
        <Text style={{ color: c.textSecondary, fontSize: 12.5 }}>{`${total} ${total === 1 ? 'vote' : 'votes'}${poll.anonymous ? ' · Anonymous' : ''}`}</Text>
        {onOpenResults ? (
          <Pressable onPress={onOpenResults} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}>
            <Text style={{ color: c.primaryStrong, fontWeight: '700', fontSize: 12.5 }}>See results</Text>
          </Pressable>
        ) : <View style={{ height: 44 }} />}
      </View>
      {!closed && onVote && poll.myVotes.length ? <Text style={{ color: c.textSecondary, fontSize: 12.5, textAlign: 'center', paddingBottom: 6 }}>You voted · tap again to undo</Text> : null}
      {closed ? <Text style={{ color: c.textSecondary, fontSize: 12.5, paddingBottom: 8 }}>Voting has stopped</Text> : null}
    </View>
  );
}

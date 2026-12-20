import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, Text, View } from 'react-native';
import { Check, EyeOff } from 'lucide-react-native';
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
  width,
}: {
  poll: PollData;
  onVote?: (optionIds: string[]) => void;
  onClosePoll?: () => void;
  showResults?: boolean;
  onOpenResults?: () => void;
  /** Card width; the bubble's max width so option rows fill the card. */
  width?: number;
}) {
  const c = useColors();
  const [showVoters, setShowVoters] = useState(false);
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

  const voted = poll.myVotes.length > 0;
  // Before voting an open poll shows plain tappable rows with no counts.
  const revealed = closed || voted || !onVote;
  const subtitle = [
    poll.anonymous ? 'Anonymous poll' : 'Public poll',
    poll.multiple ? 'Multiple answers' : 'Select one',
    closed ? 'Closed' : poll.closesAt ? `Closes ${formatWhen(poll.closesAt)}` : null,
  ].filter(Boolean).join(' · ');
  const votesLabel = `${total} ${total === 1 ? 'vote' : 'votes'}`;
  const canViewVotes = !poll.anonymous && total > 0 && revealed;
  return (
    <View
      style={{ borderRadius: 20, backgroundColor: c.cardBg, paddingHorizontal: 14, paddingTop: 12, paddingBottom: 4, width: width ?? 272, maxWidth: '100%' }}
      accessibilityLabel={`Poll: ${poll.question}. ${subtitle}. ${votesLabel}`}
    >
      <Text style={{ color: c.textPrimary, fontWeight: '800', fontSize: 16, lineHeight: 21 }}>{poll.question}</Text>
      <Text style={{ color: c.textSecondary, fontSize: 12.5, marginTop: 2, marginBottom: 10 }}>{subtitle}</Text>
      {poll.options.map(o => (
        <PollOptionRow
          key={o.id}
          option={o}
          pct={pollPercent(poll, o)}
          mine={poll.myVotes.includes(o.id)}
          multiple={poll.multiple}
          revealed={revealed}
          disabled={closed || !onVote}
          onPress={() => onVote?.(nextVotes(poll, o.id))}
          showVoters={showVoters && !poll.anonymous}
        />
      ))}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={{ color: c.textSecondary, fontSize: 12.5 }} accessibilityLiveRegion="polite">
          {revealed || total > 0 ? votesLabel : 'Tap an option to vote'}
        </Text>
        {canViewVotes ? (
          <Pressable
            onPress={onOpenResults ?? (() => setShowVoters(v => !v))}
            accessibilityRole="button"
            accessibilityLabel={showVoters && !onOpenResults ? 'Hide votes' : 'View votes'}
            style={{ minHeight: 44, justifyContent: 'center' }}
          >
            <Text style={{ color: c.primaryStrong, fontWeight: '700', fontSize: 13 }}>{showVoters && !onOpenResults ? 'Hide votes' : 'View votes'}</Text>
          </Pressable>
        ) : <View style={{ height: 36 }} />}
      </View>
      {!closed && onVote && voted ? <Text style={{ color: c.textSecondary, fontSize: 12.5, textAlign: 'center', paddingBottom: 6 }}>You voted · tap again to undo</Text> : null}
      {closed ? <Text style={{ color: c.textSecondary, fontSize: 12.5, paddingBottom: 8 }}>Voting has stopped</Text> : null}
    </View>
  );
}

/** One option. The bar grows with scaleX on the native driver, so no JS runs per frame. */
function PollOptionRow({
  option, pct, mine, multiple, revealed, disabled, onPress, showVoters,
}: {
  option: PollData['options'][number];
  pct: number;
  mine: boolean;
  multiple: boolean;
  revealed: boolean;
  disabled: boolean;
  onPress: () => void;
  showVoters: boolean;
}) {
  const c = useColors();
  const [w, setW] = useState(0);
  const fill = useRef(new Animated.Value(revealed ? pct / 100 : 0)).current;
  useEffect(() => {
    Animated.timing(fill, { toValue: revealed ? pct / 100 : 0, duration: 320, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [fill, pct, revealed]);
  const label = revealed
    ? `${option.text}, ${pct} percent, ${option.votes} ${option.votes === 1 ? 'vote' : 'votes'}${mine ? ', your choice' : ''}`
    : option.text;
  return (
    <View style={{ marginBottom: 6 }}>
      <Pressable
        disabled={disabled}
        onPress={onPress}
        accessibilityRole={multiple ? 'checkbox' : 'radio'}
        accessibilityState={{ checked: mine, disabled }}
        accessibilityLabel={label}
        onLayout={e => setW(e.nativeEvent.layout.width)}
        style={{ minHeight: 44, borderRadius: 12, overflow: 'hidden', justifyContent: 'center', paddingHorizontal: 12, backgroundColor: c.background, borderWidth: mine && revealed ? 1.5 : 0, borderColor: c.primaryStrong }}
      >
        {revealed && w > 0 ? (
          <Animated.View
            pointerEvents="none"
            style={{
              position: 'absolute', left: 0, top: 0, bottom: 0, width: w, backgroundColor: c.primaryTint,
              transform: [{ translateX: fill.interpolate({ inputRange: [0, 1], outputRange: [-w / 2, 0] }) }, { scaleX: fill }],
            }}
          />
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          {revealed ? (
            <Text style={{ width: 40, color: c.textPrimary, fontSize: 13, fontWeight: '700' }}>{`${pct}%`}</Text>
          ) : null}
          <Text style={{ flex: 1, color: c.textPrimary, fontSize: 14.5, fontWeight: mine ? '700' : '500' }}>{option.text}</Text>
          {revealed ? (
            mine ? <Check size={16} color={c.primaryStrong} strokeWidth={3} /> : <Text style={{ color: c.textSecondary, fontSize: 12.5 }}>{option.votes}</Text>
          ) : (
            <View style={{ width: 22, height: 22, borderRadius: multiple ? 6 : 11, borderWidth: 2, borderColor: c.textSecondary, alignItems: 'center', justifyContent: 'center' }} />
          )}
        </View>
      </Pressable>
      {showVoters && option.voters?.length ? <Text style={{ color: c.textSecondary, fontSize: 12.5, marginTop: 4, marginLeft: 12 }}>{option.voters.join(', ')}</Text> : null}
    </View>
  );
}

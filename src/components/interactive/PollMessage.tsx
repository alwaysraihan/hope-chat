import React, { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { useInboxRowActions } from '../../context/InboxContext';
import { useColors } from '../../context/ThemeContext';
import { Toast } from '../Toast';
import { closePoll, getPollForMessage, votePoll, type PollData } from '../../services/v2/interactive';
import PollCard from './PollCard';
import { callSocket } from '../../services/callSocket';
import { isMockGroupId, mockPollData } from '../../services/v2/mockGroup';

/**
 * A poll inside the chat. The question and options come from the decrypted
 * message; the counts and your own vote come from the server. Until the server
 * answers, the options show without counts, never invented numbers.
 */
export default function PollMessage({ pollId, question, options, width }: { pollId: string; question: string; options: string[]; width?: number }) {
  const { conversationId } = useInboxRowActions();
  const c = useColors();
  const [data, setData] = useState<PollData | null>(null);
  const chatId = String(conversationId ?? '');

  const load = useCallback(async () => {
    if (!chatId) return;
    if (isMockGroupId(chatId)) { setData(mockPollData(pollId)); return; }
    const d = await getPollForMessage(chatId, pollId, question, options);
    if (d) setData(d);
  }, [chatId, pollId, question, options]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => callSocket.onPollUpdated(e => {
    if (e.pollId === String(pollId) && e.chatId === chatId) void load();
  }), [pollId, chatId, load]);

  if (!data) {
    return (
      <View style={{ padding: 12, borderRadius: 16, backgroundColor: c.cardBg, width: width ?? 272, maxWidth: '100%' }} accessibilityRole="summary" accessibilityLabel={`Poll: ${question}`}>
        <Text style={{ fontSize: 16, fontWeight: '700', color: c.textPrimary, marginBottom: 6 }}>{question}</Text>
        {options.map((o, i) => (
          <Text key={i} style={{ fontSize: 15, color: c.textSecondary, paddingVertical: 4 }}>{o}</Text>
        ))}
      </View>
    );
  }

  return (
    <PollCard
      poll={data}
      width={width}
      onVote={async ids => {
        if (isMockGroupId(chatId)) {
          setData(d => d ? { ...d, myVotes: ids, options: d.options.map(o => ({ ...o, votes: o.votes + (ids.includes(o.id) && !d.myVotes.includes(o.id) ? 1 : !ids.includes(o.id) && d.myVotes.includes(o.id) ? -1 : 0) })) } : d);
          return;
        }
        const r = await votePoll(chatId, pollId, ids);
        if (!r.ok) Toast.error(r.message ?? 'Could not record your vote. Please try again.');
        void load();
      }}
      onClosePoll={data.createdByMe ? async () => {
        const r = await closePoll(chatId, pollId);
        if (!r.ok) Toast.error(r.message ?? 'Could not close the poll. Please try again.');
        void load();
      } : undefined}
    />
  );
}

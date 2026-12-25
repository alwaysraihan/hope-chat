import React, { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { Plus, X } from 'lucide-react-native';
import { useColors } from '../../context/ThemeContext';
import { Button, Group, Row, SectionLabel } from '../../ui';
import RadioRow from './RadioRow';
import { Toast } from '../Toast';
import SheetFrame from './SheetFrame';
import { skipWhileClosed } from '../../ui/skipWhileClosed';
import {
  POLL_MAX_OPTIONS, POLLS_NOT_AVAILABLE, PollDraft, createPoll, formatWhen, pollCloseChoices, pollDraftValid, pollsAvailable,
} from '../../services/v2/interactive';

/** Create a poll. Defaults are the safe ones: anonymous, one answer, closes in 24 hours. Send stays off until the question and two options are filled. */
function PollComposer({
  visible,
  chatId,
  groupName,
  onClose,
  onCreated,
  sealOutgoing,
}: {
  visible: boolean;
  chatId: string;
  groupName?: string;
  onClose: () => void;
  onCreated?: (d: PollDraft) => void;
  /** The open chat's encryption. */
  sealOutgoing: (plain: string) => Promise<string | null>;
}) {
  const c = useColors();
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState(['', '']);
  const [anonymous, setAnonymous] = useState(true);
  const [multiple, setMultiple] = useState(false);
  const [closeKey, setCloseKey] = useState('24h');
  const [busy, setBusy] = useState(false);
  const [closePick, setClosePick] = useState(false);
  const choices = pollCloseChoices();
  const closesAt = choices.find(x => x.key === closeKey)?.at ?? null;
  const valid = pollDraftValid(question, options);

  const input = { backgroundColor: c.cardBg, color: c.textPrimary, borderRadius: 14, paddingHorizontal: 14, minHeight: 48, fontSize: 16, marginHorizontal: 14 } as const;

  const send = async () => {
    setBusy(true);
    const draft: PollDraft = { question: question.trim(), options: options.map(o => o.trim()).filter(Boolean), multiple, anonymous, closesAt };
    const r = await createPoll(chatId, draft, plain => sealOutgoing(plain));
    setBusy(false);
    if (!r.ok) {
      Toast.error(r.reason === 'unavailable' ? POLLS_NOT_AVAILABLE : r.message ?? 'Could not send the poll. Please try again.');
      return;
    }
    onCreated?.(draft);
    setQuestion('');
    setOptions(['', '']);
    onClose();
  };

  return (
    <>
    <SheetFrame visible={visible && !closePick} title="New poll" onClose={onClose} scroll>
      {!pollsAvailable() ? (
        <Text style={{ marginHorizontal: 30, marginBottom: 10, color: c.textSecondary, fontSize: 13.5 }}>{POLLS_NOT_AVAILABLE}</Text>
      ) : null}
      <SectionLabel>Question</SectionLabel>
      <TextInput value={question} onChangeText={setQuestion} placeholder="Ask a question" placeholderTextColor={c.placeholder} style={input} accessibilityLabel="Poll question" maxLength={200} />
      <SectionLabel>{`Options · ${options.length} of ${POLL_MAX_OPTIONS}`}</SectionLabel>
      <Group>
        {options.map((o, i) => (
          <View key={i} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingRight: 14 }}>
            {options.length > 2 ? (
              <Pressable onPress={() => setOptions(prev => prev.filter((_, j) => j !== i))} accessibilityRole="button" accessibilityLabel={`Remove option ${i + 1}`} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                <X size={20} color={c.error} />
              </Pressable>
            ) : <View style={{ width: 14 }} />}
            <TextInput value={o} onChangeText={t => setOptions(prev => prev.map((p, j) => (j === i ? t : p)))} placeholder={`Option ${i + 1}`} placeholderTextColor={c.placeholder} style={{ flex: 1, color: c.textPrimary, fontSize: 16, minHeight: 44 }} accessibilityLabel={`Option ${i + 1}`} maxLength={80} />
          </View>
        ))}
        {options.length < POLL_MAX_OPTIONS ? (
          <Pressable onPress={() => setOptions(p => [...p, ''])} accessibilityRole="button" accessibilityLabel="Add option" style={{ flexDirection: 'row', alignItems: 'center', minHeight: 52 }}>
            <View style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Plus size={20} color={c.primaryStrong} /></View>
            <Text style={{ color: c.primaryStrong, fontWeight: '700', fontSize: 15.5 }}>Add option</Text>
          </Pressable>
        ) : null}
      </Group>
      <SectionLabel>Settings</SectionLabel>
      <Group>
        <Row first title="Allow Multiple Answers" subtitle="People can pick more than one" toggle={{ value: multiple, onChange: setMultiple }} />
        <Row title="Anonymous" subtitle="Voters are hidden. The server still records who voted, to stop double votes." toggle={{ value: anonymous, onChange: setAnonymous }} />
        <Row title="Closes" subtitle="Then results lock" value={choices.find(x => x.key === closeKey)?.label} onPress={() => setClosePick(true)} />
      </Group>
      <Text style={{ marginHorizontal: 30, marginTop: 10, color: c.textSecondary, fontSize: 13, lineHeight: 18 }}>
        {groupName ? `${groupName} will see` : 'The chat will see'} this poll. You can close it early.
      </Text>
      <View style={{ paddingHorizontal: 16, marginTop: 12 }}>
        <Button title="Send poll" onPress={send} disabled={!valid} loading={busy} />
      </View>
    </SheetFrame>
    <SheetFrame visible={visible && closePick} title="Close poll" onClose={() => setClosePick(false)}>
      <Group>
        {choices.map((ch, i) => (
          <RadioRow key={ch.key} first={i === 0} title={ch.label} subtitle={ch.at ? formatWhen(ch.at) : 'You close it yourself'} on={closeKey === ch.key} onPress={() => setCloseKey(ch.key)} />
        ))}
      </Group>
      <View style={{ paddingHorizontal: 16, marginTop: 12 }}>
        <Button title="Done" onPress={() => setClosePick(false)} />
      </View>
    </SheetFrame>
    </>
  );
}

export default React.memo(PollComposer, skipWhileClosed);

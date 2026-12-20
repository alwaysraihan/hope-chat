import { Image } from 'react-native';
import type { ExtendedMessage } from '../../components/types/chat';
import type { ConversationSummary } from '../../context/ChatsContext';
import { formatChatListPreview } from '../chatMessagePreview';
import { V2_MOCKS_ENABLED } from './mockFlag';
import type { PollData } from './interactiveCore';

/**
 * A demo group with one message of every kind, for checking how a group thread
 * and the chat list look. Dev builds only: V2_MOCKS_ENABLED is __DEV__, so every
 * entry point here returns nothing in a release build. Names are made up.
 */
export const MOCK_GROUP_ID = 'mock-group-demo';
export const MOCK_GROUP_NAME = 'Demo group · sample';

export function isMockGroupId(id: unknown): boolean {
  return V2_MOCKS_ENABLED && String(id ?? '') === MOCK_GROUP_ID;
}

const MEMBERS = [
  { id: 'mock-u-asha', name: 'Asha Demo' },
  { id: 'mock-u-bela', name: 'Bela Sample' },
  { id: 'mock-u-chan', name: 'Chan Example' },
] as const;

export function mockGroupMemberNames(): Record<string, string> {
  return Object.fromEntries(MEMBERS.map(m => [m.id, m.name]));
}

/** Local placeholder picture (the app has no remote placeholder service). */
function placeholderImage(): string {
  try {
    return Image.resolveAssetSource(require('../../assets/download.jpg'))?.uri ?? '';
  } catch {
    return '';
  }
}

export function mockPollData(pollId: string): PollData | null {
  if (!V2_MOCKS_ENABLED) return null;
  return {
    id: pollId,
    question: 'Which day for the demo meetup?',
    multiple: true,
    anonymous: false,
    closesAt: null,
    closedAt: null,
    myVotes: [],
    createdByMe: false,
    options: [
      { id: 'a', text: 'Friday', votes: 3, voters: ['Asha', 'Bela', 'Chan'] },
      { id: 'b', text: 'Saturday', votes: 1, voters: ['Asha'] },
      { id: 'c', text: 'Next week', votes: 0, voters: [] },
    ],
  };
}

/** Newest first, as the thread expects. `meId` is the signed-in user's id. */
export function mockGroupMessages(meId: string): ExtendedMessage[] {
  if (!V2_MOCKS_ENABLED) return [];
  const [asha, bela, chan] = MEMBERS.map(m => ({ _id: m.id as string, name: m.name as string }));
  const img = placeholderImage();
  const base = Date.now() - 60 * 60_000;
  let n = 0;
  const at = () => new Date(base + ++n * 60_000);
  const me = { _id: meId, name: 'You' };
  const mk = (id: string, user: { _id: string; name: string }, extra: Partial<ExtendedMessage>): ExtendedMessage => ({
    _id: `mock-${id}`,
    text: '',
    createdAt: at(),
    user,
    ...(user._id === meId ? { outgoingHint: true } : {}),
    ...extra,
  });

  const list: ExtendedMessage[] = [
    mk('sys-added', asha, { text: 'Asha Demo added Bela Sample', messageKind: 'system' }),
    mk('sys-name', asha, { text: 'Asha Demo changed the group name to "Demo group · sample"', messageKind: 'system' }),
    mk('sys-settings', asha, { text: 'Asha Demo changed the group settings: only admins can edit group info', messageKind: 'system' }),
    mk('text', asha, { text: 'Hello everyone, this is a sample text message.' }),
    mk('photo', bela, { text: '', media: { type: 'image', url: img, size: 184_000 } }),
    mk('video', chan, { text: '', media: { type: 'video', url: '', thumbnail: img, duration: 9, size: 2_400_000 } }),
    mk('voice', asha, { text: '', messageKind: 'voice_note', media: { type: 'voice', duration: 12 } }),
    mk('file', bela, { text: '📎 File · demo-plan.pdf', kind: 'file', kindMeta: { name: 'demo-plan.pdf', size: 482_000 } }),
    mk('sticker', chan, { text: 'Sticker', kind: 'sticker', kindMeta: { url: img, width: 1, height: 1 } }),
    mk('gif', asha, { text: 'GIF', kind: 'gif', kindMeta: { url: img, width: 4, height: 3 } }),
    mk('poll', bela, { text: 'Which day for the demo meetup?', poll: { pollId: 'mock-poll-1', question: 'Which day for the demo meetup?', options: ['Friday', 'Saturday', 'Next week'] } }),
    mk('location', chan, { text: '📍 Location', kind: 'location', kindMeta: { lat: 23.8103, lng: 90.4125, label: 'Sample place' } }),
    mk('location-live', asha, { text: '📍 Live location', kind: 'location_live', kindMeta: { lat: 23.8103, lng: 90.4125, expiresAt: Date.now() + 3_600_000 } }),
    mk('contact', bela, { text: '👤 Contact · Demo Person', kind: 'contact', kindMeta: { name: 'Demo Person', phone: '+000 000 0000' } }),
    mk('call', chan, { text: '📞 Voice call · 2:31', messageKind: 'call_log' }),
    mk('reply', me, {
      text: 'Replying to the sample text.',
      replyTo: { _id: 'mock-text', text: 'Hello everyone, this is a sample text message.', user: asha },
    }),
    mk('forwarded', bela, { text: 'A forwarded sample message.', forwarded: true }),
    mk('edited', chan, { text: 'This sample message was edited.', editedAt: new Date(base).toISOString() }),
    mk('mine', me, {
      text: 'A message from me, with a reaction.',
      reactions: [{ emoji: '👍', userId: asha._id, userName: asha.name }],
    }),
    mk('deleted', asha, { text: 'This message was deleted', deleted: true }),
    mk('sys-left', chan, { text: 'Chan Example left', messageKind: 'system' }),
  ];
  return list.reverse();
}

export function mockGroupSummary(): ConversationSummary | null {
  if (!V2_MOCKS_ENABLED) return null;
  const last = { content: 'Hello everyone, this is a sample text message.', senderId: MEMBERS[0].id };
  return {
    id: MOCK_GROUP_ID,
    name: MOCK_GROUP_NAME,
    isGroup: true,
    groupName: MOCK_GROUP_NAME,
    groupMemberCount: MEMBERS.length + 1,
    groupMemberNames: mockGroupMemberNames(),
    preview: formatChatListPreview(last, 'me', { isGroup: true, senderName: MEMBERS[0].name }),
    time: 'now',
    unreadCount: 0,
    sortAt: 1,
    messages: [],
  };
}

/** Adds the demo group to the end of a list (dev builds only). */
export function withMockGroup(list: ConversationSummary[]): ConversationSummary[] {
  if (!V2_MOCKS_ENABLED || list.some(c => c.id === MOCK_GROUP_ID)) return list;
  const m = mockGroupSummary();
  return m ? [...list, m] : list;
}

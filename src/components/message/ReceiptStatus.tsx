import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Check } from 'lucide-react-native';
import { Avatar } from '../../ui';
import { isSameUser, type ReceiptIndicator } from '../../utils/receipts';

// Same grey reads well on light and dark chat backgrounds.
const GREY = '#8E8E93';
const SIZE = 14;

type Props = { status: ReceiptIndicator; peerName?: string | null; peerAvatarUrl?: string | null };

const LABEL = { sending: 'Sending', sent: 'Sent', delivered: 'Delivered' } as const;

/** Messenger's delivery mark: hollow circle, check in a circle, filled circle, then the reader's avatar. */
export default function ReceiptStatus({ status, peerName, peerAvatarUrl }: Props) {
  if (status === 'seen') {
    return (
      <View accessible accessibilityRole="image" accessibilityLabel={peerName ? `Seen by ${peerName}` : 'Seen'}>
        <Avatar uri={peerAvatarUrl} name={peerName ?? undefined} size={15} />
      </View>
    );
  }
  const filled = status === 'delivered';
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={LABEL[status]}
      style={{
        width: SIZE,
        height: SIZE,
        borderRadius: SIZE / 2,
        borderWidth: 1.3,
        borderColor: GREY,
        backgroundColor: filled ? GREY : 'transparent',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {status === 'sending' ? null : (
        <Check size={9} strokeWidth={3.5} color={filled ? '#FFFFFF' : GREY} />
      )}
    </View>
  );
}

const HEAD = 15;
const MAX_HEADS = 5;

type Member = { userId: string; name: string; avatar?: string | null };

/** Messenger's group "seen by": overlapping member avatars, right-aligned under the message. */
export function SeenByRow({
  readerIds,
  members,
  onPress,
}: {
  readerIds: string[];
  members: ReadonlyArray<Member>;
  /** Opens the full "Seen by" list. */
  onPress?: () => void;
}) {
  const readers = readerIds.map(id => members.find(m => isSameUser(m.userId, id)));
  const names = readers.map(m => m?.name).filter(Boolean);
  const extra = readerIds.length - MAX_HEADS;
  const label = names.length === readerIds.length ? `Seen by ${names.join(', ')}` : `Seen by ${readerIds.length}`;
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      hitSlop={8}
      accessibilityRole={onPress ? 'button' : 'image'}
      accessibilityLabel={label}
      accessibilityHint={onPress ? 'Shows everyone who has seen it' : undefined}
      style={{ flexDirection: 'row', alignSelf: 'flex-end', alignItems: 'center', marginTop: 2, marginRight: 12 }}
    >
      {readers.slice(0, MAX_HEADS).map((m, i) => (
        <View key={readerIds[i]} style={{ marginLeft: i ? -4 : 0 }}>
          <Avatar uri={m?.avatar} name={m?.name} size={HEAD} />
        </View>
      ))}
      {extra > 0 ? <Text style={{ color: GREY, fontSize: 10, marginLeft: 2 }}>+{extra}</Text> : null}
    </Pressable>
  );
}

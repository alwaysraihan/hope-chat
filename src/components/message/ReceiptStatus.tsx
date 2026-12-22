import React from 'react';
import { View } from 'react-native';
import { Check } from 'lucide-react-native';
import { Avatar } from '../../ui';
import type { ReceiptIndicator } from '../../utils/receipts';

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

import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Check, Video, X } from 'lucide-react-native';
import { Avatar, radius } from '../../../ui';
import { useColors } from '../../../context/ThemeContext';
import type { CallBooking } from '../../../services/premiumCallService';
import { convertFromUSD } from '../../../utils/currency';
import { fmtDay, fmtTime } from '../caller/format';
import { statusWord } from './status';
import { StatusChip } from './StatusChip';

export type PeerInfo = { name: string; avatarUrl: string | null };
type Tab = 'booked' | 'received';

export function ReceivedCard({
  booking,
  role,
  peerInfo,
  viewerCurrency,
  onPress,
  onPressPeer,
  isOpening,
  isAccepting,
  isRejecting,
  isUploading,
  onAccept,
  onReject,
  onSendVideo,
}: {
  booking: CallBooking;
  role: Tab;
  peerInfo?: PeerInfo;
  viewerCurrency: string;
  onPress: () => void;
  onPressPeer: () => void;
  isOpening: boolean;
  isAccepting: boolean;
  isRejecting: boolean;
  isUploading: boolean;
  onAccept?: () => void;
  onReject?: () => void;
  onSendVideo?: () => void;
}) {
  const c = useColors();
  const when = new Date(booking.scheduledAt);
  const st = statusWord(booking, c, viewerCurrency);
  const isWish = booking.isHopeWish;
  const busy = isOpening || isAccepting || isRejecting || isUploading;
  const showActions = role === 'received' && !isWish && booking.status === 'PENDING' && !!onAccept && !!onReject;
  const showSendVideo = role === 'received' && isWish && (booking.status === 'PENDING' || booking.status === 'CONFIRMED') && !!onSendVideo;
  const amount = booking.totalAmount > 0
    ? convertFromUSD(role === 'booked' ? booking.totalAmount : booking.calleePayout, viewerCurrency).display
    : null;

  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      style={({ pressed }) => ({ marginHorizontal: 14, marginBottom: 10, borderRadius: radius.card, backgroundColor: c.cardBg, padding: 14, gap: 10, opacity: pressed ? 0.85 : 1 })}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Pressable onPress={onPressPeer} hitSlop={6}>
          <Avatar uri={peerInfo?.avatarUrl} name={peerInfo?.name} size={46} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 15.5, fontWeight: '700', color: c.textPrimary }} numberOfLines={1}>
            {peerInfo?.name || 'Hopenity user'}
          </Text>
          <Text style={{ fontSize: 13, color: c.textSecondary }} numberOfLines={1}>
            {isWish ? 'Hope Wish video' : `Video call · ${booking.durationMinutes} min${booking.callType === 'group' ? ' · Group' : ''}`}
          </Text>
        </View>
        <StatusChip kind={st.kind} label={st.label} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={{ fontSize: 14, fontWeight: '600', color: c.textPrimary }}>
          {fmtDay(when)}, {fmtTime(when)}
        </Text>
        {amount ? (
          <Text style={{ fontSize: 14, color: c.textSecondary }}>
            {role === 'booked' ? 'You paid' : 'Your payout'} <Text style={{ fontWeight: '800', color: c.textPrimary }}>{amount}</Text>
          </Text>
        ) : null}
      </View>

      {role === 'received' && booking.callerNote ? (
        <View style={{ borderRadius: 12, backgroundColor: c.surface, padding: 10 }}>
          <Text style={{ fontSize: 13, color: c.textSecondary, lineHeight: 18 }} numberOfLines={2}>
            {booking.callerNote}
          </Text>
        </View>
      ) : null}

      {showActions && (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <TouchableOpacity
            style={{ flex: 1, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,59,78,0.12)', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}
            onPress={onReject}
            disabled={isRejecting || isAccepting}
          >
            {isRejecting ? <ActivityIndicator size="small" color={c.error} /> : (
              <>
                <X size={14} color={c.error} />
                <Text style={{ fontSize: 13.5, fontWeight: '700', color: c.error }}>Decline</Text>
              </>
            )}
          </TouchableOpacity>
          <TouchableOpacity
            style={{ flex: 1, height: 44, borderRadius: 22, backgroundColor: c.primaryStrong, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}
            onPress={onAccept}
            disabled={isAccepting || isRejecting}
          >
            {isAccepting ? <ActivityIndicator size="small" color="#fff" /> : (
              <>
                <Check size={14} color="#fff" />
                <Text style={{ fontSize: 13.5, fontWeight: '700', color: '#fff' }}>Accept</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      )}

      {showSendVideo && (
        <TouchableOpacity
          style={{ height: 44, borderRadius: 22, backgroundColor: c.primaryStrong, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}
          onPress={onSendVideo}
          disabled={isUploading}
        >
          {isUploading ? (
            <>
              <ActivityIndicator size="small" color="#fff" />
              <Text style={{ fontSize: 13.5, fontWeight: '700', color: '#fff' }}>Sending…</Text>
            </>
          ) : (
            <>
              <Video size={15} color="#fff" />
              <Text style={{ fontSize: 13.5, fontWeight: '700', color: '#fff' }}>Send Video Response</Text>
            </>
          )}
        </TouchableOpacity>
      )}

      {(isOpening || isUploading) && !showSendVideo && (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.12)', borderRadius: radius.card, alignItems: 'center', justifyContent: 'center' }]}>
          <ActivityIndicator size="small" color={c.primary} />
        </View>
      )}
    </Pressable>
  );
}


/**
 * HopeChat 2.0 `bookroom`: opens 5 minutes early so the caller can check
 * camera and mic before the call. It only says what is true: the start time,
 * the caller's note, and presence from the adapter. "Join call" opens the
 * booking chat, where the call lives.
 */
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronLeft, Mic, MicOff, Video, VideoOff } from 'lucide-react-native';
import { mediaDevices, RTCView, type MediaStream } from '@livekit/react-native-webrtc';
import { ScreenBars } from '../ui/ScreenBars';
import { useColors } from '../context/ThemeContext';
import { Avatar } from '../ui';
import { JoinButton } from '../components/booking/after/Buttons';
import type { RootStackNavigatorParamList } from '../types/navigators';
import { useBooking, usePeerInfo } from '../components/booking/caller/useBooking';
import { fmtTime, useNow } from '../components/booking/caller/format';
import { getCreatorBookingMetaSync, getCreatorPresence } from '../services/v2/bookingCaller';
import { getChatForBooking } from '../services/bookingChatMap';
import { getOrCreatePeerChatWithInfo } from '../services/chatService';
import { Toast } from '../components/Toast';

export default function BookingWaitingRoomScreen() {
  const c = useColors();
  const nav = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const { params } = useRoute<RouteProp<RootStackNavigatorParamList, 'BookingWaitingRoom'>>();
  const { booking, token } = useBooking(params?.bookingId);
  const peer = usePeerInfo(booking?.calleeId);
  const now = useNow(1000);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [camOn, setCamOn] = useState(true);
  const [micOn, setMicOn] = useState(true);
  const [camError, setCamError] = useState(false);
  const [online, setOnline] = useState<boolean | null>(null);
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    let live = true;
    let s: MediaStream | null = null;
    mediaDevices
      .getUserMedia({ audio: true, video: { facingMode: 'user' } })
      .then((m: MediaStream) => {
        s = m;
        if (live) setStream(m);
        else m.getTracks().forEach(t => t.stop());
      })
      .catch(() => live && setCamError(true));
    return () => {
      live = false;
      s?.getTracks().forEach(t => t.stop());
    };
  }, []);

  useEffect(() => {
    stream?.getVideoTracks().forEach(t => (t.enabled = camOn));
  }, [stream, camOn]);
  useEffect(() => {
    stream?.getAudioTracks().forEach(t => (t.enabled = micOn));
  }, [stream, micOn]);

  useEffect(() => {
    if (booking?.calleeId) getCreatorPresence(booking.calleeId).then(p => setOnline(p.online));
  }, [booking?.calleeId]);

  const start = booking ? new Date(booking.scheduledAt).getTime() : 0;
  const left = Math.max(0, start - now);
  const mm = Math.floor(left / 60_000);
  const ss = Math.floor((left % 60_000) / 1000);
  const first = (peer?.name ?? 'The creator').split(' ')[0];
  const meta = getCreatorBookingMetaSync(booking?.calleeId ?? '');
  const started = !!start && now >= start;

  const join = async () => {
    if (!booking || !token || joining) return;
    setJoining(true);
    try {
      const info = await getOrCreatePeerChatWithInfo(booking.calleeId, token);
      const chatId = getChatForBooking(booking.id) ?? info?.chatId;
      if (!chatId) {
        Toast.error('Could not open the call. Please try again.');
        return;
      }
      stream?.getTracks().forEach(t => t.stop());
      nav.navigate('Inbox', {
        conversationId: chatId,
        displayName: info?.peerName,
        avatarUrl: info?.peerAvatarUrl ?? null,
        bookingId: booking.id,
        messagingEnabled: booking.messagingEnabled,
        isGroupBooking: booking.callType === 'group',
      });
    } finally {
      setJoining(false);
    }
  };

  const ctl = (on: boolean) => ({
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    backgroundColor: on ? 'rgba(255,255,255,0.22)' : '#fff',
  });
  // Only what is known: presence comes from the adapter, never guessed.
  const status = online
    ? `${first} is online.`
    : started
      ? `Waiting for ${first} to join.`
      : left > 0
        ? `Opens in ${mm}:${String(ss).padStart(2, '0')}`
        : '';

  return (
    <View style={{ flex: 1, backgroundColor: c.darkBg }}>
      <ScreenBars icons="light" />
      <Pressable onPress={() => nav.goBack()} style={{ position: 'absolute', top: insets.top + 2, left: 4, zIndex: 5, width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }} accessibilityRole="button" accessibilityLabel="Back">
        <ChevronLeft size={28} color="#fff" />
      </Pressable>
      <View style={{ marginTop: insets.top + 56, marginHorizontal: 16, height: 400, borderRadius: 28, overflow: 'hidden', backgroundColor: '#1B1C24', alignItems: 'center', justifyContent: 'center' }}>
        {stream && camOn ? (
          <RTCView streamURL={(stream as any).toURL()} style={StyleSheet.absoluteFill} objectFit="cover" mirror />
        ) : camError ? (
          <View style={{ paddingHorizontal: 30, alignItems: 'center', gap: 6 }}>
            <Text style={{ color: '#fff', fontSize: 16, fontWeight: '700', textAlign: 'center' }}>Camera or mic is off</Text>
            <Text style={{ color: 'rgba(255,255,255,0.8)', textAlign: 'center', fontSize: 14, lineHeight: 20 }}>Allow them in Settings to check how you look and sound before the call.</Text>
            <Pressable onPress={() => Linking.openSettings()} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}>
              <Text style={{ color: '#fff', fontSize: 15, fontWeight: '700', textDecorationLine: 'underline' }}>Open Settings</Text>
            </Pressable>
          </View>
        ) : stream ? (
          <Avatar name="You" size={90} />
        ) : (
          <ActivityIndicator color="#fff" />
        )}
        <View style={{ position: 'absolute', top: 14, left: 14, backgroundColor: 'rgba(0,0,0,0.5)', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12 }}>
          <Text style={{ color: '#fff', fontSize: 13, fontWeight: '600' }}>
            {stream ? `Camera ${camOn ? 'on' : 'off'} · Mic ${micOn ? 'on' : 'muted'}` : camError ? 'Camera and mic unavailable' : 'Checking camera and mic…'}
          </Text>
        </View>
        <View style={{ position: 'absolute', bottom: 14, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 14 }}>
          <Pressable style={ctl(micOn)} onPress={() => setMicOn(v => !v)} accessibilityRole="button" accessibilityLabel={micOn ? 'Mute microphone' : 'Unmute microphone'}>
            {micOn ? <Mic size={22} color="#fff" /> : <MicOff size={22} color="#0E0F14" />}
          </Pressable>
          <Pressable style={ctl(camOn)} onPress={() => setCamOn(v => !v)} accessibilityRole="button" accessibilityLabel={camOn ? 'Turn camera off' : 'Turn camera on'}>
            {camOn ? <Video size={22} color="#fff" /> : <VideoOff size={22} color="#0E0F14" />}
          </Pressable>
        </View>
      </View>

      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center', marginHorizontal: 20, marginTop: 18 }}>
        <Avatar uri={peer?.avatarUrl} name={peer?.name} size={48} online={!!online} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: '#fff', fontSize: 16, fontWeight: '700' }} numberOfLines={1}>{peer?.name ?? first}</Text>
          <Text style={{ color: 'rgba(255,255,255,0.8)', fontSize: 14, lineHeight: 19 }}>
            {start ? `Starts at ${fmtTime(new Date(start))}.` : ''}{status ? ` ${status}` : ''}
          </Text>
        </View>
      </View>

      {booking?.callerNote ? (
        <View style={{ marginHorizontal: 20, marginTop: 14, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.1)', paddingHorizontal: 14, paddingVertical: 12 }}>
          <Text style={{ color: 'rgba(255,255,255,0.75)', fontSize: 14 }}>Your note to {first}</Text>
          <Text style={{ color: '#fff', fontSize: 14, lineHeight: 20 }} numberOfLines={3}>{booking.callerNote}</Text>
        </View>
      ) : null}

      <View style={{ position: 'absolute', left: 16, right: 16, bottom: insets.bottom + 16 }}>
        <JoinButton title="Join call" onPress={join} loading={joining} disabled={!booking} />
        <Text style={{ textAlign: 'center', fontSize: 13, color: 'rgba(255,255,255,0.8)', marginTop: 10 }}>
          If {first} doesn’t join in {meta.noShowMinutes} minutes, you’re refunded in full.
        </Text>
      </View>
    </View>
  );
}

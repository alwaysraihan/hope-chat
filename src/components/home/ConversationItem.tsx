import { emojiText } from '../emoji/EmojiText';
import React, { useMemo } from 'react';
import { StyleSheet, View, Text } from 'react-native';
import VerifiedBadge from '../VerifiedBadge';
import { BellOff, Pin, Phone, PhoneMissed, Video, Image as ImageIcon, Mic, Headphones, FileText, Heart, Droplet, Utensils, Package, Reply, Ban, CalendarCheck, Paperclip, MapPin, UserRound, Navigation, UserRoundSearch } from 'lucide-react-native';
import { CallIcon, callFromText, callVisual } from '../call/callVisual';
import { splitPreviewIcon, type PreviewIconKey } from './previewIcon';
import { useColors, useAppTheme } from '../../context/ThemeContext';
import { Avatar, CountBadge, haptic } from '../../ui';
import { Press, TypingDots } from '../../ui/motion';
import { useT } from '../../hooks/useT';

const ICONS: Record<PreviewIconKey, React.ComponentType<any>> = {
  voice: Mic,
  audio: Headphones,
  call: Phone,
  callMissed: PhoneMissed,
  video: Video,
  photo: ImageIcon,
  post: FileText,
  donation: Heart,
  blood: Droplet,
  food: Utensils,
  package: Package,
  reply: Reply,
  deleted: Ban,
  booking: CalendarCheck,
  file: Paperclip,
  location: MapPin,
  contact: UserRound,
};

/** Kinds that get a small coloured disc. The rest (reply, unsent) stay quiet: they are not something to open. */
const TONES: Partial<Record<PreviewIconKey, string>> = {
  voice: '#FF9F0A',
  audio: '#FF9F0A',
  video: '#7C5CFF',
  photo: '#1FB37A',
  donation: '#FF4E8C',
  blood: '#E5243B',
  food: '#FF9F0A',
  package: '#1FB37A',
  booking: '#FF4E8C',
  file: '#5856D6',
  location: '#FF4E8C',
  contact: '#0A84FF',
};

/** Location, live location and a request for one are three different things to do. */
const locationIcon = (text: string) =>
  text.startsWith('Live location') ? { Icon: Navigation, tone: TONES.location! } : text === 'Location request' ? { Icon: UserRoundSearch, tone: TONES.location! } : null;

type Item = {
  id: string;
  name: string;
  emoji?: string;
  preview: string;
  time: string;
  unreadCount: number;
  isTyping?: boolean;
  isUnread?: boolean;
  avatarUrl?: string | null;
  pinned?: boolean;
  muted?: boolean;
  /** Peer presence (DMs only — undefined for groups). */
  isOnline?: boolean;
  /** Verified Hopenity peer (DMs only) — renders the badge after the name. */
  peerIsVerified?: boolean;
  /** The separate chat of a booking or Hope Wish: labelled, so it is not taken for the ordinary chat. */
  bookingKind?: 'call' | 'wish';
};

/** HopeChat 2.0 conversation row (prototype `.cv`). */
const ConversationItem = ({
  item,
  onPress,
  onLongPress,
  avatarNode,
  nameSuffix,
  previewIconNode,
}: {
  item: Item;
  onPress?: () => void;
  onLongPress?: () => void;
  /** Replaces the avatar (e.g. the official account tile). */
  avatarNode?: React.ReactNode;
  nameSuffix?: React.ReactNode;
  /** Replaces the inline preview icon (e.g. the quiet envelope on a sealed Chithi row). */
  previewIconNode?: React.ReactNode;
}) => {
  const c = useColors();
  const t = useT();
  const bookingLabel = item.bookingKind ? (item.bookingKind === 'wish' ? t.booking_chat_wish : t.booking_chat_call) : null;
  const unread = item.unreadCount > 0;
  const bold = unread || item.isUnread;
  const split = useMemo(() => splitPreviewIcon(item.preview), [item.preview]);
  const call =
    split.icon === 'call' || split.icon === 'callMissed' || split.icon === 'video'
      ? callFromText(split.text, split.prefix === 'You: ')
      : null;
  const { isDark } = useAppTheme();
  const place = split.icon === 'location' ? locationIcon(split.text) : null;
  const PIcon = place?.Icon ?? (split.icon ? ICONS[split.icon] : null);
  const tone = call ? callVisual(call.outcome, call.media, isDark).color : place?.tone ?? (split.icon ? TONES[split.icon] : undefined);
  const previewColor = item.isTyping ? c.primaryStrong : call?.outcome === 'missed' ? tone! : bold ? c.textPrimary : c.textSecondary;
  const label = `${item.name}, ${bookingLabel ? `${bookingLabel}, ` : ''}${item.isTyping ? 'typing' : split.prefix + split.text}${unread ? `, ${item.unreadCount} unread` : ''}, ${item.time}`;
  return (
    <Press
      scale={0.985}
      tint={c.surface}
      unstable_pressDelay={50}
      onPress={onPress}
      onLongPress={onLongPress ? () => { haptic('medium'); onLongPress(); } : undefined}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[styles.row, bold && !item.muted ? { backgroundColor: c.primaryTint } : null]}
    >
      {avatarNode ?? <Avatar uri={item.avatarUrl} name={item.name} size={56} square online={item.isOnline === true} />}

      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
          <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center' }}>
            <Text style={{ fontSize: 16.5, fontWeight: bold ? '800' : '700', letterSpacing: -0.2, color: c.textPrimary, flexShrink: 1 }} numberOfLines={1}>
              {emojiText(item.name, 16.5)}
            </Text>
            {item.peerIsVerified ? <VerifiedBadge size={14} /> : null}
            {bookingLabel ? (
              <View style={{ marginLeft: 6, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 8, backgroundColor: c.surface2 }}>
                <Text style={{ fontSize: 11.5, fontWeight: '600', color: c.textSecondary }}>{bookingLabel}</Text>
              </View>
            ) : null}
            {nameSuffix}
          </View>
          <Text style={{ fontSize: 12.5, color: bold ? c.primaryStrong : c.textSecondary, fontWeight: bold ? '600' : '400' }}>{item.time}</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
          {!item.isTyping && split.prefix && (previewIconNode || PIcon) ? (
            <Text style={{ fontSize: 14, color: previewColor }}>{split.prefix.trim()}</Text>
          ) : null}
          {item.isTyping ? (
            <TypingDots color={c.primaryStrong} />
          ) : previewIconNode ?? (PIcon ? (
            tone ? (
              <View style={[styles.disc, { backgroundColor: `${tone}20` }]}>
                {call ? <CallIcon {...call} size={13} strokeWidth={2.3} isDark={isDark} /> : <PIcon size={12.5} color={tone} strokeWidth={2.4} />}
              </View>
            ) : <PIcon size={15} color={previewColor} strokeWidth={2} />
          ) : null)}
          <Text
            style={{
              flex: 1,
              minWidth: 0,
              fontSize: 14,
              color: previewColor,
              fontWeight: item.isTyping ? '500' : bold ? '600' : '400',
            }}
            numberOfLines={1}
          >
            {item.isTyping ? 'typing' : emojiText(split.text, 14)}
          </Text>
          {item.muted ? <BellOff size={16} color={c.textTertiary} /> : null}
          {item.pinned ? <Pin size={16} color={c.textTertiary} /> : null}
          <CountBadge count={item.unreadCount} muted={item.muted} />
        </View>
      </View>
    </Press>
  );
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 13, marginHorizontal: 8, paddingHorizontal: 9, paddingVertical: 8, marginBottom: 2, borderRadius: 26 },
  disc: { width: 21, height: 21, borderRadius: 10.5, alignItems: 'center', justifyContent: 'center' },
});

// The list re-renders whenever the directory refreshes (every poll / socket
// nudge). Rows only need to repaint when their own data changed.
function sameItem(a: Item, b: Item): boolean {
  const ka = Object.keys(a) as Array<keyof Item>;
  if (ka.length !== Object.keys(b).length) return false;
  return ka.every(k => a[k] === b[k]);
}

export default React.memo(ConversationItem, (prev, next) => sameItem(prev.item, next.item));

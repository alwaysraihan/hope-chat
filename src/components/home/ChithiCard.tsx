import React from 'react';
import { Mail } from 'lucide-react-native';
import { useColors } from '../../context/ThemeContext';
import { useChithiLang } from '../../services/chithiLang';
import { formatChatTime } from '../../services/chatService';
import type { Chirkut } from '../../services/chirkutService';
import ChithiMark from '../chirkut/ChithiMark';
import ConversationItem from './ConversationItem';

/**
 * A sealed Chithi letter shown as an ordinary chat row with a quiet envelope.
 * Tapping opens the letter (the caller navigates to ChirkutNote, still sealed).
 * The sender is only named when they chose to show their name.
 */
export default function ChithiCard({ note, onPress }: { note: Chirkut; onPress: () => void }) {
  const c = useColors();
  const { lang } = useChithiLang();
  const bn = lang === 'bn';
  const name = !note.anonymous && note.sender?.name ? note.sender.name : bn ? 'একজন অচেনা মানুষ' : 'Someone';
  return (
    <ConversationItem
      item={{
        id: `chithi_${note.id}`,
        name,
        preview: note.replyTo
          ? bn ? 'তোমার চিঠির উত্তর দিয়েছে · খুলতে ট্যাপ করো' : 'Replied to your Chithi · tap to open'
          : bn ? 'চিঠি · খুলতে ট্যাপ করো' : 'Chithi · tap to open',
        time: formatChatTime(note.createdAt),
        unreadCount: 1,
      }}
      avatarNode={
        <ChithiMark size={54} nudge />
      }
      previewIconNode={<Mail size={15} color={c.primary} strokeWidth={2.3} />}
      onPress={onPress}
    />
  );
}

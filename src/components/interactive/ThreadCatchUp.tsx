import React, { useMemo, useState } from 'react';
import { ScrollView } from 'react-native';
import CatchUpCard from './CatchUpCard';
import { useInbox } from '../../context/InboxContext';
import { isChatHidden, isChatLocked } from '../../services/v2/chatLock';
import { shouldOfferCatchUp } from '../../services/v2/interactive';

/** Offers a summary when a busy chat is opened with 50+ unread. Never in locked or hidden chats. */
export default function ThreadCatchUp({ chatId, unread, onOpenMessage }: { chatId: string; unread: number; onOpenMessage: (id: string) => void }) {
  const { messages, user } = useInbox() as any;
  // The list zeroes the count once the chat is read, so keep the number it opened with.
  const [openedWith] = useState(unread);
  const [gone, setGone] = useState(false);
  const show = !gone && shouldOfferCatchUp(openedWith) && !isChatLocked(chatId) && !isChatHidden(chatId);
  const rows = useMemo(
    () =>
      !show
        ? []
        : (messages as any[])
            .slice(0, openedWith)
            .filter(m => m.text && !m.system && !m.deletedAt && !/^(HC1:|HCG1:|🔒)/.test(m.text) && String(m.user?._id) !== String(user?._id))
            .map(m => ({ id: String(m._id), sender: m.user?.name || 'Someone', text: m.text as string, at: +new Date(m.createdAt) })),
    [show, messages, openedWith, user?._id],
  );
  if (!show || rows.length === 0) return null;
  return (
    <ScrollView style={{ maxHeight: 380, flexGrow: 0 }} keyboardShouldPersistTaps="handled">
      <CatchUpCard unread={openedWith} messages={rows} me={user?.name} onDismiss={() => setGone(true)} onOpenMessage={id => { setGone(true); onOpenMessage(id); }} />
    </ScrollView>
  );
}

import React, { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Archive, Bell, BellOff, CheckCheck, EyeOff, Lock, LogOut, Pin, PinOff, Search, Trash2, UserRound, Users } from 'lucide-react-native';
import SheetModal, { SheetScrollView } from '../../ui/SheetModal';
import { Avatar, Button, Group, Row } from '../../ui';
import { useColors } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import { fill, hiddenCopy } from '../../i18n/hiddenCopy';
import type { ConversationSummary } from '../../context/ChatsContext';
import { Toast } from '../Toast';
import QuickActions, { type QuickAction } from '../chatinfo/QuickActions';
import { getHiddenSettings, hasSecretCode, hideChat, isChatLocked, lockKeyOf } from '../../services/v2/chatLock';
import { useChatActions } from './useChatActions';

type Ask = 'hide' | 'leave' | 'delete';
type Props = { chat: ConversationSummary | null; onClose: () => void; navigation: { navigate: (...a: any[]) => void } };

/** Press and hold a chat: the everyday actions. Anything that cannot be undone asks once more, in the same sheet. */
export default function ChatMenuSheet({ chat, onClose, navigation }: Props) {
  // Still drawn while the sheet slides away.
  const last = useRef(chat);
  if (chat) last.current = chat;
  const shown = last.current;
  return (
    <SheetModal visible={!!chat} onClose={onClose}>
      {shown ? <Menu key={`${lockKeyOf(shown)}`} chat={shown} onClose={onClose} navigation={navigation} /> : null}
    </SheetModal>
  );
}

function Menu({ chat, onClose, navigation }: Props & { chat: ConversationSummary }) {
  const c = useColors();
  const { lang } = useLanguage();
  const t = hiddenCopy(lang);
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const act = useChatActions();
  const [ask, setAsk] = useState<Ask | null>(null);
  const { name } = chat;
  const isGroup = !!chat.isGroup;
  const key = lockKeyOf(chat);
  const locked = isChatLocked(key);
  const unread = (chat.unreadCount ?? 0) > 0 || !!chat.isUnread;

  /** Closes first, then says how it went. */
  const run = (job: Promise<boolean>, said?: string) => {
    onClose();
    void job.then(ok => {
      if (!ok) Toast.error(t.failed);
      else if (said) Toast.success(said);
    });
  };
  const go = (route: string, params: object) => {
    onClose();
    navigation.navigate(route, params);
  };
  const openInfo = () =>
    isGroup
      ? go('GroupInfo', { groupId: chat.id, conversationId: chat.id })
      : go('ConversationAction', {
          conversationId: chat.id, conversationName: name, isGroup, isV1Chat: chat.isV1Chat,
          isMuted: !!chat.isMuted, isPinned: !!chat.pinned, peerUserId: chat.peerUserId ?? undefined,
        });

  const icon = { size: 22, color: c.primary };
  const quick: QuickAction[] = [
    { id: 'pin', label: chat.pinned ? t.mUnpin : t.mPin, icon: chat.pinned ? <PinOff {...icon} /> : <Pin {...icon} />, onPress: () => run(act.pin(chat, !chat.pinned)) },
    { id: 'mute', label: chat.isMuted ? t.mUnmute : t.mMute, icon: chat.isMuted ? <Bell {...icon} /> : <BellOff {...icon} />, onPress: () => run(act.mute(chat, !chat.isMuted)) },
    unread
      ? { id: 'read', label: t.mRead, icon: <CheckCheck {...icon} />, onPress: () => run(act.markRead(chat)) }
      : { id: 'search', label: t.mSearch, icon: <Search {...icon} />, onPress: () => go('ChatSearch', { chatId: chat.id, chatName: name }) },
    { id: 'archive', label: t.mArchive, icon: <Archive {...icon} />, onPress: () => run(act.archive(chat), t.archivedNow) },
  ];

  const tile = { size: 18, color: '#FFFFFF' };
  let body: React.ReactNode;
  if (ask) {
    const text = {
      hide: { title: fill(t.introTitle, name), body: getHiddenSettings().shake ? t.mHideBody : t.mHideBodyNoShake, yes: t.mHide, Icon: EyeOff },
      leave: { title: fill(t.mLeaveTitle, name), body: t.mLeaveBody, yes: t.leave, Icon: LogOut },
      delete: { title: fill(isGroup ? t.mDeleteGroupTitle : t.mDeleteTitle, name), body: isGroup ? t.mDeleteGroupBody : fill(t.mDeleteBody, name), yes: t.del, Icon: Trash2 },
    }[ask];
    const confirm = () => {
      if (ask === 'hide') {
        onClose();
        hideChat(key);
        Toast.success(fill(t.hiddenNow, name));
      } else if (ask === 'leave') run(act.leave(chat), fill(t.leftNow, name));
      else run(act.remove(chat), t.deletedNow);
    };
    const danger = ask !== 'hide';
    body = (
      <View style={s.ask}>
        <View style={[s.askIcon, { backgroundColor: danger ? c.error + '1F' : c.primaryTint }]}><text.Icon size={28} color={danger ? c.error : c.primaryStrong} /></View>
        <Text accessibilityRole="header" style={[s.askTitle, { color: c.textPrimary }]}>{text.title}</Text>
        <Text style={[s.askBody, { color: c.textSecondary }]}>{text.body}</Text>
        <Button style={s.wide} title={text.yes} variant={danger ? 'danger' : 'primary'} onPress={confirm} />
        <Button style={[s.wide, { backgroundColor: c.cardBg }]} title={t.cancel} variant="secondary" onPress={() => setAsk(null)} />
      </View>
    );
  } else {
    body = (
      <>
        <View style={s.head}>
          <Avatar uri={chat.avatarUrl} name={name} size={48} online={chat.isOnline === true} />
          <Text accessibilityRole="header" numberOfLines={1} style={[s.name, { color: c.textPrimary }]}>{name}</Text>
        </View>
        <QuickActions items={quick} />
        <View style={s.gap} />
        <Group>
          <Row first icon={isGroup ? <Users {...tile} /> : <UserRound {...tile} />} iconBg={c.primary} title={isGroup ? t.mGroup : t.mProfile} subtitle={isGroup ? t.mGroupSub : t.mProfileSub} onPress={openInfo} />
          <Row icon={<Lock {...tile} />} iconBg="#1FB37A" title={locked ? t.mLocked : t.mLock} subtitle={locked ? undefined : t.mLockSub} onPress={() => go(locked ? 'ChatLockSettings' : 'ChatLockIntro', { chatId: key, chatName: name })} />
          <Row icon={<EyeOff {...tile} />} iconBg="#7C5CFF" title={t.mHide} subtitle={t.mHideSub} onPress={() => (hasSecretCode() ? setAsk('hide') : go('HiddenChatsIntro', { chatId: key, chatName: name }))} />
        </Group>
        <View style={s.gap} />
        <Group>
          {isGroup ? <Row first icon={<LogOut {...tile} />} iconBg={c.error} destructive chevron={false} title={t.mLeave} onPress={() => setAsk('leave')} /> : null}
          <Row first={!isGroup} icon={<Trash2 {...tile} />} iconBg={c.error} destructive chevron={false} title={t.mDelete} onPress={() => setAsk('delete')} />
        </Group>
      </>
    );
  }

  return (
    <View style={[s.sheet, { backgroundColor: c.background, maxHeight: height * 0.88, paddingBottom: Math.max(insets.bottom, 16) }]}>
      <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t.close} hitSlop={{ top: 6, bottom: 6, left: 60, right: 60 }} style={[s.grab, { backgroundColor: c.textTertiary }]} />
      <SheetScrollView bounces={false} showsVerticalScrollIndicator={false}>{body}</SheetScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  sheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingTop: 10 },
  grab: { width: 40, height: 5, borderRadius: 3, opacity: 0.5, alignSelf: 'center', marginBottom: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20 },
  name: { flex: 1, fontSize: 19, lineHeight: 30, fontWeight: '700' },
  gap: { height: 14 },
  ask: { alignItems: 'center', paddingHorizontal: 20, paddingTop: 10 },
  askIcon: { width: 64, height: 64, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  askTitle: { fontSize: 21, lineHeight: 31, fontWeight: '800', textAlign: 'center', marginTop: 14 },
  askBody: { fontSize: 15, lineHeight: 22, textAlign: 'center', marginTop: 6, marginBottom: 18 },
  wide: { alignSelf: 'stretch', marginBottom: 8 },
});

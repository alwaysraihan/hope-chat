/**
 * Full-screen story viewer: a port of Hopenity's Story screen (Home/Story/index.tsx + StoryComponent), see
 * src/components/story/viewer. This screen keeps HopeChat's data flow: the rings come from the storyFeedCache
 * handoff (`ringIndex` param), ownership follows the active identity (page or personal), replies go to the author's
 * chat (friends only), and deletes go through storyEvents so every mounted rail drops the story at once.
 */
import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Linking, Pressable, StatusBar, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import StoryComponent from '../components/story/viewer/StoryComponent';
import { ringToGroup, type StoryViewerGroup } from '../components/story/viewer/storyGroups';
import { useAppTheme } from '../context/ThemeContext';
import { getStoryFeedRings, setStoryFeedRings, type StoryRing } from '../data/storyFeedCache';
import { useAppSelector } from '../hooks/redux';
import {
  selectActivePage,
  selectAuthToken,
  selectHopenityProfile,
} from '../redux/features/auth/authSlice';
import { getOrCreatePeerChatWithVersion } from '../services/chatService';
import { fetchMyFriends } from '../services/friendsService';
import { emitStoryDeleted } from '../services/story/storyEvents';
import { deleteStory } from '../services/story/storyInteractions';
import type { RootStackNavigatorParamList } from '../types/navigators';

import { Dialog } from '../components/AppDialog';
type Props = NativeStackScreenProps<RootStackNavigatorParamList, 'StoryViewer'>;

/** Author identity a ring resolves to, for chat / friend / ownership checks. */
function authorIdOf(ring?: { authorPublicId?: string; authorId?: string }): string {
  return ring?.authorPublicId ?? ring?.authorId ?? '';
}

const StoryViewerScreen: React.FC<Props> = ({ navigation, route }) => {
  const token = useAppSelector(selectAuthToken);
  const profile = useAppSelector(selectHopenityProfile);
  const activePage = useAppSelector(selectActivePage);
  const { isDark } = useAppTheme();

  // White status bar icons over the story while this screen is in front.
  useFocusEffect(
    useCallback(() => {
      StatusBar.setBarStyle('light-content');
      return () => StatusBar.setBarStyle(isDark ? 'light-content' : 'dark-content');
    }, [isDark]),
  );

  const isOwnRing = useCallback(
    (ring: StoryRing) =>
      activePage
        ? !!ring.isPage && authorIdOf(ring) === String(activePage.id)
        : !ring.isPage && authorIdOf(ring) === String(profile?.userId ?? ''),
    [activePage, profile?.userId],
  );

  const { groups, initialIndex } = useMemo(() => {
    const rings = getStoryFeedRings();
    const parsed = Number(route.params?.ringIndex ?? 0);
    const wanted = rings[Number.isFinite(parsed) ? Math.max(0, Math.min(parsed, rings.length - 1)) : 0];
    const list = rings.map(r => ringToGroup(r, isOwnRing(r))).filter(g => g.stories.length > 0);
    const idx = wanted ? list.findIndex(g => g.ringId === wanted.id) : 0;
    return { groups: list, initialIndex: Math.max(0, idx) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route.params?.ringIndex]);

  // Replies are for friends (as before the port): everyone else gets the "React to …" pill.
  const [friendIds, setFriendIds] = useState<Set<string> | null>(null);
  useEffect(() => {
    if (!token || !profile?.userId) return;
    let cancelled = false;
    fetchMyFriends(String(profile.userId), token, { limit: 500 }).then(page => {
      if (cancelled) return;
      setFriendIds(new Set(page.friends.map(f => String(f.userId))));
    });
    return () => {
      cancelled = true;
    };
  }, [token, profile?.userId]);

  const canReplyToGroup = useCallback(
    (group: StoryViewerGroup) => !group.user.isPage && !!friendIds && friendIds.has(group.user.user_id ?? ''),
    [friendIds],
  );

  const openChat = useCallback(
    async (targetId: string, displayName: string, avatarUrl: string | null) => {
      if (!targetId || !token) return;
      const chat = await getOrCreatePeerChatWithVersion(targetId, token);
      if (!chat) return;
      // replace, not navigate/push: pushing left the story mounted (and playing) underneath the chat.
      navigation.replace('Inbox', { conversationId: chat.chatId, displayName, avatarUrl });
    },
    [navigation, token],
  );

  const onOpenAuthor = useCallback(
    (group: StoryViewerGroup) => {
      // No chat with a Page or yourself.
      if (group.user.isPage || group.user.isOwn) return;
      void openChat(group.user.user_id ?? '', group.user.name ?? '', group.user.image ?? null);
    },
    [openChat],
  );

  // Running out of stories and a swipe down can both ask to close: leave once.
  const closedRef = useRef(false);
  const finishOnce = useCallback(() => {
    if (closedRef.current) return;
    closedRef.current = true;
    if (navigation.canGoBack()) navigation.goBack();
  }, [navigation]);

  const onDeleteStory = useCallback(
    (storyId: string | number, group: StoryViewerGroup) => {
      const id = String(storyId);
      // Drop it from every mounted rail right away, then reconcile with the server in the background.
      emitStoryDeleted(id);
      setStoryFeedRings(
        getStoryFeedRings()
          .map(r => (r.id === group.ringId ? { ...r, slides: r.slides.filter(s => s.id !== id) } : r))
          .filter(r => r.slides.length > 0),
      );
      void deleteStory(id, token).then(ok => {
        if (!ok) Dialog.alert('Error', 'Failed to delete story. Please try again.');
      });
    },
    [token],
  );

  const onChithi = useCallback((username: string) => {
    void Linking.openURL(`https://hopenity.com/chithi/${encodeURIComponent(username)}`).catch(() => undefined);
  }, []);

  if (groups.length === 0) {
    return (
      <SafeAreaView style={[styles.shell, styles.center]} edges={['top']}>
        <Text style={styles.muted}>No stories to show.</Text>
        <Pressable onPress={() => navigation.goBack()} style={styles.close}>
          <Text style={styles.closeTxt}>Close</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  return (
    // Own provider: this screen is a native full-screen modal, and sheets portalled to the app-level provider
    // would open underneath it.
    <BottomSheetModalProvider>
      <View style={styles.shell}>
        <StatusBar barStyle="light-content" />
        <StoryComponent
          onFinishStory={finishOnce}
          storyGroups={groups}
          initialGroupIndex={initialIndex}
          origin={route.params?.origin}
          token={token}
          canReplyToGroup={canReplyToGroup}
          onOpenAuthor={onOpenAuthor}
          onOpenPerson={(userId, name, image) => void openChat(userId, name, image)}
          onChithi={onChithi}
          onDeleteStory={onDeleteStory}
        />
      </View>
    </BottomSheetModalProvider>
  );
};

const styles = StyleSheet.create({
  shell: { flex: 1 },
  center: { backgroundColor: 'black', alignItems: 'center', justifyContent: 'center', gap: 16 },
  muted: { color: 'rgba(255,255,255,0.7)', fontSize: 15 },
  close: { paddingHorizontal: 20, paddingVertical: 10, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.16)' },
  closeTxt: { color: '#FFFFFF', fontWeight: '600' },
});

export default StoryViewerScreen;

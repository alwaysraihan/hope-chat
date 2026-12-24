/** Ported from Hopenity Story/src/components/StoryCubeFace. */
/**
 * The other side of the cube while you swipe from one person to the next: a still copy of that person's first story
 * (picture, video poster or text card) with their header, drawn where the real story will be once the turn ends.
 * No player and no state, so it costs one image (already preloaded) and never re-renders while the cube turns.
 */
import FastImage from '@d11/react-native-fast-image';
import React, { memo } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { DEMO_PROFILE_PIC1 } from '../../../assets/story';
import VerifiedBadge from '../../VerifiedBadge';
import { StoryIcon } from '../shared/StoryIcon';
import type { ViewerStory } from './StoryComponent';
import styles from './styles';
import { findPostLink } from '../../../utils/postLinks';
import { StoryPostEmbed } from './StoryPostEmbed';
import { StoryScrim } from './StoryScrim';

interface Props {
  story: ViewerStory;
  storyCount: number;
  topInset: number;
  bottomInset: number;
  muted: boolean;
  /** Your own story: no reply bar (the real viewer shows viewers there). */
  own: boolean;
  /** Replies are for friends; everyone else gets "React to …", as in the real viewer. */
  reply: boolean;
}

const mediaUri = (story: ViewerStory): string | null => {
  if (!story) return null;
  if (story.type === 'image') return story.image?.uri ?? null;
  if (story.type === 'video') return story.thumbnail ?? null;
  return null;
};

export const StoryCubeFace = memo(({ story, storyCount, topInset, bottomInset, muted, own, reply }: Props) => {
  if (!story) return <View style={styles.container} />;
  const uri = mediaUri(story);
  const postLink = story.type === 'text' ? findPostLink(story.content) : null;
  return (
    <View style={styles.container} pointerEvents="none">
      {/* Same box as the real story's media card, so the picture does not move at the swap. */}
      <View style={[styles.mediaCard, { top: topInset, bottom: bottomInset + 72 }]}>
      {postLink ? (
        <StoryPostEmbed link={postLink} backgroundColor={story.background_color ?? '#0084FF'} />
      ) : story.type === 'text' ? (
        <View
          style={[
            styles.backgroundImage,
            {
              backgroundColor: story.background_color ?? '#0084FF',
              justifyContent: 'center',
              alignItems: 'center',
              paddingHorizontal: 32,
            },
          ]}
        >
          <Text style={face.text}>{story.content}</Text>
        </View>
      ) : uri ? (
        <FastImage source={{ uri }} style={still} resizeMode={FastImage.resizeMode.contain} />
      ) : null}
        <StoryScrim />
      </View>
      <View style={[styles.progressBarContainer, { marginTop: 10 + topInset }]}>
        {Array.from({ length: Math.max(storyCount, 1) }, (_, i) => (
          <View key={i} style={styles.progressBarBackground} />
        ))}
      </View>
      <View style={[styles.topBar, { top: 22 + topInset, right: 118 }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1 }}>
          {story.profile ? (
            <FastImage source={{ uri: story.profile }} style={styles.logo} resizeMode={FastImage.resizeMode.cover} />
          ) : (
            <Image source={DEMO_PROFILE_PIC1} style={styles.logo} resizeMode="cover" />
          )}
          <View style={{ flexShrink: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <Text numberOfLines={1} style={face.name}>
                {story.name}
              </Text>
              {story.is_verified ? <VerifiedBadge size={14} /> : null}
              <Text style={face.time}>{story.time}</Text>
            </View>
            {story.musicTitle ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <StoryIcon name="musical-notes" size={12} color="white" />
                <Text numberOfLines={1} style={face.music}>
                  {story.musicTitle}
                </Text>
              </View>
            ) : null}
          </View>
        </View>
      </View>
      <View style={[styles.buttonContainer, { top: 22 + topInset }]}>
        {own ? (
          <View style={styles.headerButton}>
            <StoryIcon name="trash-outline" color="white" size={22} />
          </View>
        ) : null}
        <View style={styles.headerButton}>
          <StoryIcon name={muted ? 'volume-mute' : 'volume-high'} color="white" size={22} />
        </View>
        <View style={styles.headerButton}>
          <StoryIcon name="pause" color="white" size={22} />
        </View>
        <View style={styles.headerButton}>
          <StoryIcon name="close" color="white" size={27} />
        </View>
      </View>
      {own ? null : (
        <View style={styles.replyDock}>
          <View style={[styles.replyRow, { paddingBottom: 12 + bottomInset }]}>
            <View style={[styles.reactPill, styles.replyInput]}>
              <Text style={{ color: 'rgba(255,255,255,0.8)', fontSize: 15 }} numberOfLines={1}>
                {`${reply ? 'Reply' : 'React'}${story.name ? ` to ${story.name.split(' ')[0]}` : ''}…`}
              </Text>
            </View>
            <View style={styles.heartButton}>
              <StoryIcon name="heart-outline" size={28} color="white" />
            </View>
            {reply ? (
              <View style={[styles.heartButton, { opacity: 0.45 }]}>
                <StoryIcon name="paper-plane-outline" size={26} color="white" />
              </View>
            ) : null}
          </View>
        </View>
      )}
    </View>
  );
});
StoryCubeFace.displayName = 'StoryCubeFace';

const still = { width: '100%' as const, height: '100%' as const, position: 'absolute' as const, backgroundColor: 'transparent' };
const face = StyleSheet.create({
  text: { color: 'white', fontSize: 24, fontWeight: '700', textAlign: 'center' },
  name: { color: 'white', fontSize: 14.5, fontWeight: '700', flexShrink: 1 },
  time: { color: 'white', opacity: 0.75, fontSize: 13 },
  music: { color: 'white', opacity: 0.85, fontSize: 12.5, flexShrink: 1 },
});

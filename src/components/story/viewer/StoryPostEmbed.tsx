/**
 * A text story that links a Hopenity post shows the post itself: author, text and photo, and a video post plays right
 * in the card, following the viewer's pause / mute / progress. Without `video` it is a still copy (the cube face).
 *
 * The card itself takes no touches: the viewer's tap zones lie over it, so the viewer puts its own "open" area where
 * `onCardLayout` says the card is.
 */
import FastImage from '@d11/react-native-fast-image';
import React, { useCallback, useEffect, useRef } from 'react';
import { Dimensions, StyleSheet, Text, View, type LayoutRectangle } from 'react-native';
import { ExternalLink, Play } from 'lucide-react-native';
import type { VideoRef } from 'react-native-video';
import { useHopenityPost } from '../../../hooks/useHopenityPost';
import { useT } from '../../../hooks/useT';
import type { PostLink } from '../../../utils/postLinks';
import VerifiedBadge from '../../VerifiedBadge';
import { StoryVideo } from './StoryVideo';

/** The longest story video HopeChat lets anyone post; a longer post video is cut there. */
export const POST_STORY_MAX_MS = 120000;

export type PostEmbedVideo = {
  canLoad: boolean;
  paused: boolean;
  muted: boolean;
  repeat: boolean;
  videoRef: React.RefObject<VideoRef | null>;
  /** The card shows what it is going to show; the duration is the video's, or null without one. */
  onReady: (durationMs: number | null) => void;
};

interface Props {
  link: PostLink;
  backgroundColor: string;
  video?: PostEmbedVideo;
  onCardLayout?: (rect: LayoutRectangle) => void;
}

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window');
// Room is left at both sides so tapping beside the card still moves between stories.
const CARD_W = Math.min(SCREEN_W - 88, 360);
const MEDIA_MAX_H = Math.round(SCREEN_H * 0.4);

export const StoryPostEmbed: React.FC<Props> = ({ link, backgroundColor, video, onCardLayout }) => {
  const t = useT();
  const post = useHopenityPost(link.postId);
  const videoUrl = post && !post.sensitive ? post.videoUrl : null;
  const onReady = video?.onReady;
  const reported = useRef(false);
  const report = useCallback(
    (durationMs: number | null) => {
      if (reported.current) return;
      reported.current = true;
      onReady?.(durationMs == null ? null : Math.min(durationMs, POST_STORY_MAX_MS));
    },
    [onReady],
  );
  useEffect(() => {
    if (post !== undefined && !videoUrl) report(null);
  }, [post, videoUrl, report]);

  const image = post && !post.sensitive ? post.hangout?.coverUrl ?? post.thumbnailUrl : null;
  const hasMedia = !!(image || videoUrl);
  const mediaHeight = Math.min(MEDIA_MAX_H, Math.round(CARD_W / (post?.aspectRatio || (videoUrl ? 9 / 16 : 4 / 3))));
  const caption = post?.hangout?.title || post?.caption;

  return (
    <View style={[styles.fill, { backgroundColor }]}>
      {link.before ? (
        <Text style={styles.around} numberOfLines={4}>
          {link.before}
        </Text>
      ) : null}

      {post === undefined ? (
        <View style={styles.placeholder} />
      ) : (
        <View style={styles.card} onLayout={e => onCardLayout?.(e.nativeEvent.layout)}>
          {post === null ? (
            <View style={styles.body}>
              <Text style={styles.quiet}>{t.post_unavailable}</Text>
              <Text style={styles.url} numberOfLines={2}>
                {link.url}
              </Text>
            </View>
          ) : (
            <>
              <View style={styles.authorRow}>
                {post.authorAvatar ? <FastImage source={{ uri: post.authorAvatar }} style={avatar} /> : null}
                <Text style={styles.author} numberOfLines={1}>
                  {post.authorName ?? 'Hopenity'}
                </Text>
                {post.authorVerified ? <VerifiedBadge size={13} /> : null}
              </View>
              {caption ? (
                <Text style={styles.caption} numberOfLines={hasMedia ? 3 : 10}>
                  {caption}
                </Text>
              ) : null}
              {post.sensitive ? <Text style={[styles.quiet, styles.pad]}>{t.post_sensitive}</Text> : null}
              {hasMedia ? (
                <View style={[styles.media, { height: mediaHeight }]}>
                  {image ? (
                    <FastImage source={{ uri: image }} style={picture} resizeMode={FastImage.resizeMode.contain} />
                  ) : null}
                  {videoUrl && video ? (
                    <StoryVideo
                      uri={videoUrl}
                      hasStill={!!image}
                      canLoad={video.canLoad}
                      paused={video.paused}
                      muted={video.muted}
                      repeat={video.repeat}
                      videoRef={video.videoRef}
                      onReady={report}
                    />
                  ) : videoUrl ? (
                    <View style={styles.play}>
                      <Play size={34} color="#FFFFFF" fill="#FFFFFF" />
                    </View>
                  ) : null}
                </View>
              ) : null}
            </>
          )}
          <View style={styles.open}>
            <ExternalLink size={13} color="#FF4E8C" />
            <Text style={styles.openText}>{t.post_open_hopenity}</Text>
          </View>
        </View>
      )}

      {link.after ? (
        <Text style={styles.around} numberOfLines={3}>
          {link.after}
        </Text>
      ) : null}
    </View>
  );
};

const avatar = { width: 24, height: 24, borderRadius: 12, backgroundColor: '#EEEEF2' };
const picture = { width: '100%' as const, height: '100%' as const, backgroundColor: 'transparent' };

const styles = StyleSheet.create({
  fill: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: 14 },
  around: { color: '#FFFFFF', fontSize: 19, fontWeight: '700', textAlign: 'center', paddingHorizontal: 32 },
  placeholder: { width: CARD_W, height: 180, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.14)' },
  card: { width: CARD_W, borderRadius: 16, overflow: 'hidden', backgroundColor: '#FFFFFF' },
  body: { padding: 16, gap: 6 },
  authorRow: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10 },
  author: { flexShrink: 1, color: '#111827', fontSize: 13.5, fontWeight: '700' },
  caption: { color: '#111827', fontSize: 14, lineHeight: 19, paddingHorizontal: 10, paddingBottom: 8 },
  quiet: { color: '#6B7280', fontSize: 13.5, textAlign: 'center' },
  pad: { padding: 14 },
  url: { color: '#FF4E8C', fontSize: 13, textAlign: 'center' },
  media: { width: '100%', backgroundColor: '#000000' },
  play: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  open: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingVertical: 10 },
  openText: { color: '#FF4E8C', fontSize: 13, fontWeight: '700' },
});

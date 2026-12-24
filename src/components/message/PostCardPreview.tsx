/**
 * In-chat preview for a shared hopenity.com post / feel.
 *
 * Mirrors ProductCardPreview: its own neutral surface rather than a tint of the
 * bubble, so the text keeps contrast on both the pink outgoing bubble and the
 * grey incoming one.
 */

import React, { useContext, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import FastImage from '@d11/react-native-fast-image';
import { CalendarDays, ExternalLink, MapPin, Play, Users } from 'lucide-react-native';
import { NavigationContext } from '@react-navigation/native';
import Video from 'react-native-video';

import { useHopenityPost } from '../../hooks/useHopenityPost';
import { useT } from '../../hooks/useT';
import { useAutoDownload } from '../../services/v2/interactive';
import type { HopenityPost } from '../../services/hopenityPostService';
import { themedStyles, colorss } from '../../theme';

interface Props {
  postId: string;
  /** The link as sent, shown when the post itself cannot be. */
  url: string;
  onPress: () => void;
  isDark?: boolean;
}

// One inline video at a time.
let stopPlaying: (() => void) | null = null;

/** A video post plays inside the card after a tap (never by itself), and stops when the chat is left. */
function CardMedia({ post }: { post: HopenityPost }) {
  const t = useT();
  const autoPhoto = useAutoDownload('photo');
  const [wanted, setWanted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [paused, setPaused] = useState(false);
  const navigation = useContext(NavigationContext);
  const stop = useRef(() => setPlaying(false)).current;
  useEffect(() => navigation?.addListener('blur', stop), [navigation, stop]);
  useEffect(
    () => () => {
      if (stopPlaying === stop) stopPlaying = null;
    },
    [stop],
  );

  const videoUrl = post.mediaType === 'VIDEO' ? post.videoUrl : null;
  const showPoster = autoPhoto || wanted;
  if (post.sensitive || (!post.thumbnailUrl && !videoUrl)) return null;

  const press = () => {
    if (playing) {
      setPaused(p => !p);
    } else if (videoUrl) {
      stopPlaying?.();
      stopPlaying = stop;
      setPaused(false);
      setPlaying(true);
    } else {
      setWanted(true);
    }
  };
  // A photo that is already showing opens the post like the rest of the card.
  if (!videoUrl && showPoster) {
    return (
      <FastImage
        source={{ uri: post.thumbnailUrl! }}
        style={styles.media}
        resizeMode={FastImage.resizeMode.cover}
      />
    );
  }

  return (
    <Pressable
      onPress={press}
      accessibilityRole="button"
      accessibilityLabel={videoUrl ? (playing && !paused ? t.post_pause : t.post_play) : t.post_load_photo}
      style={[styles.mediaBox, playing && styles.mediaPlaying]}
    >
      {playing && videoUrl ? (
        <Video
          source={{ uri: videoUrl }}
          style={StyleSheet.absoluteFill}
          resizeMode="contain"
          paused={paused}
          playInBackground={false}
          playWhenInactive={false}
          onEnd={stop}
          onError={stop}
        />
      ) : showPoster && post.thumbnailUrl ? (
        <FastImage source={{ uri: post.thumbnailUrl }} style={styles.media} resizeMode={FastImage.resizeMode.cover} />
      ) : null}
      {!playing || paused ? (
        <View style={styles.playBadge}>
          {videoUrl ? (
            <View style={styles.playCircle}>
              <Play size={20} color="#fff" fill="#fff" />
            </View>
          ) : (
            <Text style={styles.loadText}>{t.post_load_photo}</Text>
          )}
        </View>
      ) : null}
    </Pressable>
  );
}

export const PostCardPreview: React.FC<Props> = ({ postId, url, onPress, isDark }) => {
  const t = useT();
  const post = useHopenityPost(postId);

  const cardBg = isDark ? '#1E1E2E' : '#FFFFFF';
  const cardBorder = isDark ? '#33334A' : '#E6E6EF';
  const titleColor = isDark ? '#F0F0F0' : '#111827';
  const subColor = isDark ? '#9A9AB0' : '#6B7280';

  if (post === undefined) {
    return (
      <View style={[styles.card, { backgroundColor: cardBg, borderColor: cardBorder }]}>
        <ActivityIndicator size="small" color={colorss.primary} style={styles.spinner} />
      </View>
    );
  }

  // Private, deleted, blocked or not reachable: say so and keep the link (the bubble may show nothing else).
  if (post === null) {
    return (
      <TouchableOpacity
        style={[styles.card, styles.info, { backgroundColor: cardBg, borderColor: cardBorder }]}
        onPress={onPress}
        activeOpacity={0.85}
        accessibilityRole="link"
      >
        <Text style={[styles.caption, { color: subColor }]}>{t.post_unavailable}</Text>
        <Text style={[styles.caption, { color: colorss.primary }]} numberOfLines={2}>{url}</Text>
      </TouchableOpacity>
    );
  }

  if (post?.hangout) {
    const h = post.hangout;
    const when = formatWhen(h.startsAt);
    const cover = post.sensitive ? null : h.coverUrl ?? post.thumbnailUrl;
    return (
      <TouchableOpacity
        style={[styles.card, styles.hangoutCard, { backgroundColor: cardBg, borderColor: cardBorder }]}
        onPress={onPress}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel={`Hangout ${h.title}, ${when}. Open in Hopenity`}
      >
        {cover ? (
          <FastImage source={{ uri: cover }} style={styles.hangoutCover} resizeMode={FastImage.resizeMode.cover} />
        ) : (
          <View style={[styles.hangoutCover, styles.hangoutCoverEmpty]}>
            <Text style={styles.hangoutEmoji}>🤝</Text>
          </View>
        )}
        <View style={styles.hangoutPill}>
          <Text style={styles.hangoutPillText}>{h.cancelled ? 'Cancelled' : 'Hangout'}</Text>
        </View>
        <View style={styles.info}>
          <Text style={[styles.hangoutTitle, { color: titleColor }]} numberOfLines={2}>
            {h.title}
          </Text>
          <View style={styles.hangoutRow}>
            <CalendarDays size={13} color={subColor} />
            <Text style={[styles.hangoutMeta, { color: subColor }]} numberOfLines={1}>{when}</Text>
          </View>
          {h.areaName ? (
            <View style={styles.hangoutRow}>
              <MapPin size={13} color={subColor} />
              <Text style={[styles.hangoutMeta, { color: subColor }]} numberOfLines={1}>{h.areaName}</Text>
            </View>
          ) : null}
          {h.spots ? (
            <View style={styles.hangoutRow}>
              <Users size={13} color={subColor} />
              <Text style={[styles.hangoutMeta, { color: subColor }]} numberOfLines={1}>
                {`${h.going} of ${h.spots} going`}
              </Text>
            </View>
          ) : null}
          <View style={styles.hangoutActions}>
            <View style={[styles.viewBtn, { flex: 1, marginTop: 0 }]}>
              <ExternalLink size={12} color="#fff" />
              <Text style={styles.viewBtnText}>Details</Text>
            </View>
            <View style={[styles.mapBtn, { borderColor: colorss.primaryStrong }]}>
              <MapPin size={13} color={colorss.primaryStrong} />
              <Text style={[styles.viewBtnText, { color: colorss.primaryStrong }]}>Map</Text>
            </View>
          </View>
          <Text style={[styles.domain, { color: subColor }]}>Opens in Hopenity</Text>
        </View>
      </TouchableOpacity>
    );
  }

  return (
    <TouchableOpacity
      style={[styles.card, { backgroundColor: cardBg, borderColor: cardBorder }]}
      onPress={onPress}
      activeOpacity={0.85}
    >
      <CardMedia key={post.id} post={post} />

      <View style={styles.info}>
        {post?.authorName ? (
          <View style={styles.authorRow}>
            {post.authorAvatar ? (
              <FastImage
                source={{ uri: post.authorAvatar }}
                style={styles.authorAvatar}
              />
            ) : null}
            <Text style={[styles.author, { color: titleColor }]} numberOfLines={1}>
              {post.authorName}
            </Text>
          </View>
        ) : null}

        {post?.caption ? (
          <Text style={[styles.caption, { color: titleColor }]} numberOfLines={3}>
            {post.caption}
          </Text>
        ) : null}

        {post.sensitive ? (
          <Text style={[styles.caption, { color: subColor }]}>{t.post_sensitive}</Text>
        ) : null}

        <View style={styles.viewBtn}>
          <ExternalLink size={12} color="#fff" />
          <Text style={styles.viewBtnText}>{t.post_view}</Text>
        </View>
        <Text style={[styles.domain, { color: subColor }]} numberOfLines={1}>
        Hopenity
        </Text>
      </View>
    </TouchableOpacity>
  );
};

/** "Sat, 6 Dec · 7:30 PM" in the phone's locale. */
function formatWhen(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const day = d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
  const time = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  return `${day} · ${time}`;
}

const styles = themedStyles(() => StyleSheet.create({
  card: {
    borderRadius: 12,
    overflow: 'hidden',
    marginTop: 6,
    width: 210,
    borderWidth: StyleSheet.hairlineWidth,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.12,
    shadowRadius: 3,
  },
  spinner: { padding: 16 },
  media: { width: '100%', height: 130, backgroundColor: 'transparent' },
  mediaBox: { width: '100%', height: 130, backgroundColor: '#000' },
  mediaPlaying: { height: 260 },
  playCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadText: { color: '#fff', fontSize: 12.5, fontWeight: '700' },
  playBadge: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: { padding: 10, gap: 3 },
  authorRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  authorAvatar: { width: 18, height: 18, borderRadius: 9 },
  author: { flex: 1, fontSize: 12, fontWeight: '700' },
  caption: { fontSize: 12.5, lineHeight: 17, marginTop: 2 },
  viewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    marginTop: 6,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: colorss.primaryStrong,
  },
  viewBtnText: { fontSize: 12.5, fontWeight: '700', color: '#fff' },
  domain: { fontSize: 10.5, textAlign: 'center', marginTop: 4 },
  hangoutCard: { width: 240 },
  hangoutCover: { width: '100%', height: 120 },
  hangoutCoverEmpty: { backgroundColor: '#FFE4EF', alignItems: 'center', justifyContent: 'center' },
  hangoutEmoji: { fontSize: 36 },
  hangoutPill: {
    position: 'absolute',
    top: 8,
    left: 8,
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderRadius: 10,
    paddingHorizontal: 8,
    height: 20,
    justifyContent: 'center',
  },
  hangoutPillText: { color: '#fff', fontSize: 11, fontWeight: '800' },
  hangoutTitle: { fontSize: 14.5, fontWeight: '800', lineHeight: 19 },
  hangoutRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  hangoutMeta: { fontSize: 12.5, flexShrink: 1 },
  hangoutActions: { flexDirection: 'row', gap: 6, marginTop: 8 },
  mapBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1.5,
  },
}));

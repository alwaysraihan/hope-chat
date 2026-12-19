import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { themedStyles, colors, fonts, colorss } from '../../theme';
import { useColors } from '../../context/ThemeContext';
import FastImage from '@d11/react-native-fast-image';

// Messenger-style circle: photo, a thin gap in the page colour, then the ring.
const IMG_W = 52;
const IMG_H = IMG_W;
const IMG_R = IMG_W / 2;
const RING_GAP = 2;
const RING_BORDER = 2;
const RING_W = IMG_W + (RING_GAP + RING_BORDER) * 2;
const RING_H = RING_W;
const RING_R = RING_W / 2;
/** Column width: a little wider than the ring so names have room. */
const COL_W = RING_W + 8;

// Same ring as Hopenity's circle stories, so a story looks the same in both apps.
const UNSEEN_GRADIENT = ['#FF4E8C', '#FF4E8C', '#FF7AA8'];
const SEEN_GRADIENT = ['#D9D9E0', '#D9D9E0', '#D9D9E0'];

type StoryLike = {
  isAdd?: boolean;
  id: string;
  name?: string;
  emoji?: string;
  avatarUrl?: string | null;
  active?: boolean;
  /** Has a live story — draws a ring so the card visibly reads as a story, not just a contact. */
  hasStory?: boolean;
  /** All slides viewed — ring goes muted instead of the bright unseen gradient. */
  storySeen?: boolean;
};

/**
 * Wraps the avatar in a gradient ring when there's a story, or renders it
 * plain otherwise. The ring is drawn as an absolutely-positioned gradient
 * square sitting BEHIND the avatar (both pinned to the same explicitly-sized
 * parent box, `avatarWrap`) rather than a padding-centered wrapper around
 * it — padding-based centering inside an auto-sized parent was rendering
 * the ring incompletely (only the top/left edge visible) once nested inside
 * the FlatList's cell measurement, so this avoids relying on any of that.
 */
function StoryFrame({ item }: { item: StoryLike }) {
  const bg = useColors().background;
  if (!item.hasStory) return null;
  return (
    <LinearGradient
      colors={item.storySeen ? SEEN_GRADIENT : UNSEEN_GRADIENT}
      start={{ x: 0, y: 1 }}
      end={{ x: 1, y: 0 }}
      style={styles.ring}
    >
      <View style={[styles.ringGap, { backgroundColor: bg }]} />
    </LinearGradient>
  );
}

const StoryItem = ({
  item,
  onPress,
  onBadgePress,
}: {
  item: StoryLike;
  onPress?: () => void;
  /** "+" badge tap, when it should do something different from the main
   * tap (e.g. main tap views an existing story, badge always adds a new one). */
  onBadgePress?: () => void;
}) => {
  const initial = (item.name ?? '?').trim().charAt(0).toUpperCase() || '?';
  // The stylesheet's colour is the static light theme; follow the live theme so
  // names stay readable (white) in dark mode.
  const themeColors = useColors();
  const pageBg = themeColors.background;
  const nameStyle = [styles.recentName, { color: themeColors.textPrimary }];

  // "Your story" — own avatar with a + badge, opens the story composer.
  if (item.isAdd) {
    return (
      <TouchableOpacity
        style={styles.recentItem}
        onPress={onPress}
        activeOpacity={0.7}
      >
        <View style={styles.avatarWrap}>
          <StoryFrame item={item} />
          {item.avatarUrl ? (
            <FastImage
              source={{ uri: item.avatarUrl }}
              style={styles.miniAvatar}
            />
          ) : (
            <View style={styles.initialCircle}>
              <Text style={styles.initialText}>{initial}</Text>
            </View>
          )}
          <TouchableOpacity
            style={[styles.addBadge, { borderColor: pageBg }]}
            onPress={onBadgePress ?? onPress}
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          >
            <Text style={styles.addIcon}>+</Text>
          </TouchableOpacity>
        </View>
        <Text style={nameStyle} numberOfLines={1}>
          {item.name ?? 'You'}
        </Text>
      </TouchableOpacity>
    );
  }

  return (
    <TouchableOpacity style={styles.recentItem} onPress={onPress}>
      <View style={styles.avatarWrap}>
        <StoryFrame item={item} />
        {item.avatarUrl ? (
          <FastImage
            source={{ uri: item.avatarUrl }}
            style={styles.miniAvatar}
          />
        ) : item.emoji ? (
          <View style={[styles.miniAvatar, styles.emojiWrap]}>
            <Text style={styles.emoji}>{item.emoji}</Text>
          </View>
        ) : (
          <View style={styles.initialCircle}>
            <Text style={styles.initialText}>{initial}</Text>
          </View>
        )}
        {item.active && <View style={[styles.onlineDot, { borderColor: pageBg }]} />}
      </View>
      <Text style={nameStyle} numberOfLines={1}>
        {item.name ?? '…'}
      </Text>
    </TouchableOpacity>
  );
};

const styles = themedStyles(() => StyleSheet.create({
  recentItem: {
    alignItems: 'center',
    width: COL_W,
  },
  recentName: {
    fontSize: 11,
    color: colorss.textPrimary,
    marginTop: 4,
    textAlign: 'center',
    maxWidth: COL_W,
    fontWeight: fonts.medium,
  },
  // Explicitly sized and centers its children itself — the ring (absolute,
  // behind) and the avatar (normal flow, on top) both key off this fixed
  // box instead of auto-sizing from content, which is what was leaving the
  // ring's bottom/right edge unmeasured.
  avatarWrap: {
    position: 'relative',
    width: RING_W,
    height: RING_H,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: RING_W,
    height: RING_H,
    borderRadius: RING_R,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringGap: {
    width: RING_W - RING_BORDER * 2,
    height: RING_H - RING_BORDER * 2,
    borderRadius: (RING_W - RING_BORDER * 2) / 2,
  },
  miniAvatar: {
    width: IMG_W,
    height: IMG_H,
    borderRadius: IMG_R,
  },
  emojiWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colorss.surface,
  },
  initialCircle: {
    width: IMG_W,
    height: IMG_H,
    borderRadius: IMG_R,
    backgroundColor: colorss.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initialText: {
    color: '#fff',
    fontSize: 20,
    fontWeight: fonts.bold,
  },
  emoji: {
    fontSize: 26,
  },
  onlineDot: {
    position: 'absolute',
    bottom: 4,
    right: 4,
    width: 15,
    height: 15,
    borderRadius: 8,
    backgroundColor: colors.online,
    borderWidth: 2.5,
  },
  addBadge: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colorss.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
  },
  addIcon: {
    fontSize: 14,
    color: '#ffffff',
    fontWeight: fonts.bold,
    lineHeight: 16,
  },
}));

/** Redraw only when what the tile shows changes (handlers are rebuilt on every list refresh). */
function sameTile(a: { item: StoryLike }, b: { item: StoryLike }): boolean {
  const x = a.item;
  const y = b.item;
  return (
    x.id === y.id &&
    x.name === y.name &&
    x.avatarUrl === y.avatarUrl &&
    x.active === y.active &&
    x.hasStory === y.hasStory &&
    x.storySeen === y.storySeen &&
    x.isAdd === y.isAdd &&
    x.emoji === y.emoji
  );
}

export default React.memo(StoryItem, sameTile);

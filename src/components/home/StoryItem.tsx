import React, { useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Plus } from 'lucide-react-native';
import LinearGradient from 'react-native-linear-gradient';
import { themedStyles, colors, fonts, colorss } from '../../theme';
import { useColors } from '../../context/ThemeContext';
import FastImage from '@d11/react-native-fast-image';

// A rounded square, like the photos in the chat list: photo, a thin gap in the page colour, then the ring.
const IMG_W = 56;
const IMG_H = IMG_W;
const IMG_R = 20;
const RING_GAP = 2;
const RING_BORDER = 2.5;
const RING_W = IMG_W + (RING_GAP + RING_BORDER) * 2;
const RING_H = RING_W;
const RING_R = IMG_R + RING_GAP + RING_BORDER;
/** Column width: a little wider than the ring so names have room. */
const COL_W = RING_W + 8;

// Same ring as Hopenity's circle stories, so a story looks the same in both apps.
const UNSEEN_GRADIENT = ['#FF4E8C', '#FF4E8C', '#FF7AA8'];
const SEEN_GRADIENT = ['#D9D9E0', '#D9D9E0', '#D9D9E0'];

/** Where the tapped circle is on screen: the story opens out of it. */
export type StoryOrigin = { x: number; y: number; width: number; height: number };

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
}: {
  item: StoryLike;
  onPress?: (origin?: StoryOrigin) => void;
}) => {
  const circle = useRef<React.ComponentRef<typeof View>>(null);
  const press = () => {
    if (!onPress) return;
    if (!item.hasStory || !circle.current) onPress();
    else circle.current.measureInWindow((x, y, width, height) => onPress({ x, y, width, height }));
  };
  const initial = (item.name ?? '?').trim().charAt(0).toUpperCase() || '?';
  // The stylesheet's colour is the static light theme; follow the live theme so
  // names stay readable (white) in dark mode.
  const themeColors = useColors();
  const pageBg = themeColors.background;
  const nameStyle = [styles.recentName, { color: themeColors.textPrimary }];

  // "My story": own photo with a light shade and a small + on the bottom edge of the circle.
  if (item.isAdd) {
    return (
      <TouchableOpacity
        style={styles.recentItem}
        onPress={press}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel={item.hasStory ? 'My story. View it or add another' : 'Add to my story'}
      >
        <View ref={circle} collapsable={false} style={styles.avatarWrap}>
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
          <View style={styles.addShade} />
          <View style={[styles.addPlus, { borderColor: pageBg }]}>
            <Plus size={12} color="#FFFFFF" strokeWidth={3.4} />
          </View>
        </View>
        <Text style={nameStyle} numberOfLines={1}>
          {item.name ?? 'You'}
        </Text>
      </TouchableOpacity>
    );
  }

  return (
    <TouchableOpacity style={styles.recentItem} onPress={press}>
      <View ref={circle} collapsable={false} style={styles.avatarWrap}>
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
    borderRadius: RING_R - RING_BORDER,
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
    bottom: 1,
    right: 1,
    width: 15,
    height: 15,
    borderRadius: 8,
    backgroundColor: colors.online,
    borderWidth: 2.5,
  },
  addShade: {
    position: 'absolute',
    top: (RING_H - IMG_H) / 2,
    left: (RING_W - IMG_W) / 2,
    width: IMG_W,
    height: IMG_H,
    borderRadius: IMG_R,
    backgroundColor: 'rgba(0,0,0,0.15)',
  },
  addPlus: {
    position: 'absolute',
    bottom: -1,
    left: (RING_W - 22) / 2,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colorss.primary,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));

/** Redraw only when what the tile shows changes (handlers are rebuilt on every list refresh). */
export function sameTile(a: { item: StoryLike }, b: { item: StoryLike }): boolean {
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

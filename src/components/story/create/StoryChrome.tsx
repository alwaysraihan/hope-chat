/** Ported from Hopenity CreateStory/StoryChrome: glass buttons, the music chip and the destination / send bar. */
import FastImage from '@d11/react-native-fast-image';
import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { StoryIcon } from '../shared/StoryIcon';

export const STORY_PINK = '#FF4E8C';

/** Round, see-through button that sits on top of a photo or the camera. */
export const GlassButton = ({
  icon,
  label,
  onPress,
  active,
}: {
  icon: string;
  label: string;
  onPress: () => void;
  /** A toggle that is on: white button, dark icon. */
  active?: boolean;
}) => (
  <Pressable
    onPress={onPress}
    accessibilityRole="button"
    accessibilityLabel={label}
    accessibilityState={active === undefined ? undefined : { selected: active }}
    hitSlop={6}
    style={[styles.glass, active && styles.glassOn]}
  >
    {icon === 'Aa' || /^\d/.test(icon) ? (
      <Text style={styles.glassText}>{icon}</Text>
    ) : (
      <StoryIcon name={icon} size={22} color={active ? '#0E0F14' : '#FFFFFF'} />
    )}
  </Pressable>
);

/** The chosen track, shown on the story. Tap to change it, the cross removes it. */
export const MusicChip = ({
  title,
  onPress,
  onRemove,
}: {
  title: string;
  onPress: () => void;
  onRemove: () => void;
}) => (
  <View style={styles.musicChip}>
    <Pressable onPress={onPress} accessibilityRole="button" style={styles.musicMain}>
      <StoryIcon name="musical-notes" size={15} color={STORY_PINK} />
      <Text style={styles.musicTitle} numberOfLines={1}>
        {title}
      </Text>
    </Pressable>
    <Pressable onPress={onRemove} accessibilityRole="button" accessibilityLabel="Remove music" hitSlop={8}>
      <StoryIcon name="close-circle" size={18} color="#6B6B76" />
    </Pressable>
  </View>
);

export type StoryVisibility = 'PUBLIC' | 'FRIENDS' | 'CIRCLE';

const DESTINATIONS: Record<StoryVisibility, { label: string; icon: string }> = {
  PUBLIC: { label: 'Public', icon: 'globe-outline' },
  FRIENDS: { label: 'Friends', icon: 'people' },
  CIRCLE: { label: 'Circle', icon: 'aperture-outline' },
};

/** Bottom bar of the story editor: who can see it, then send. */
export const DestinationBar = ({
  visibility,
  onChange,
  friendsOnly,
  allowCircle,
  avatar,
  canSend,
  sending,
  onSend,
}: {
  visibility: StoryVisibility;
  onChange: (next: StoryVisibility) => void;
  friendsOnly: boolean;
  /** Circle is for personal accounts only. */
  allowCircle: boolean;
  avatar?: string;
  canSend: boolean;
  sending: boolean;
  onSend: () => void;
}) => (
  <View style={styles.bar}>
    {(['PUBLIC', 'FRIENDS', 'CIRCLE'] as const)
      .filter((option) => (option === 'PUBLIC' ? !friendsOnly : option !== 'CIRCLE' || allowCircle))
      .map((option) => {
      const on = visibility === option;
      return (
        <Pressable
          key={option}
          onPress={() => onChange(option)}
          accessibilityRole="button"
          accessibilityState={{ selected: on }}
          style={[styles.destination, on && styles.destinationOn]}
        >
          {option === 'PUBLIC' && avatar ? (
            <FastImage source={{ uri: avatar }} style={styles.destinationAvatar} />
          ) : (
            <StoryIcon
              name={DESTINATIONS[option].icon}
              size={18}
              color={on ? '#0E0F14' : '#FFFFFF'}
            />
          )}
          <Text style={[styles.destinationText, on && styles.destinationTextOn]} numberOfLines={1}>
            {DESTINATIONS[option].label}
          </Text>
        </Pressable>
      );
    })}
    <Pressable
      onPress={onSend}
      disabled={!canSend || sending}
      accessibilityRole="button"
      accessibilityLabel="Post story"
      testID="story-send"
      style={[styles.send, !canSend && styles.sendOff]}
    >
      {sending ? (
        <ActivityIndicator color="#FFFFFF" />
      ) : (
        <StoryIcon name="send" size={21} color="#FFFFFF" />
      )}
    </Pressable>
  </View>
);

const styles = StyleSheet.create({
  glass: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(0,0,0,0.38)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  glassOn: { backgroundColor: '#FFFFFF' },
  glassText: { color: '#FFFFFF', fontSize: 17, fontWeight: '700' },
  musicChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    maxWidth: '78%',
    paddingVertical: 8,
    paddingLeft: 12,
    paddingRight: 8,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.94)',
  },
  musicMain: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  musicTitle: { color: '#0E0F14', fontSize: 13, fontWeight: '600', flexShrink: 1 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingTop: 12 },
  destination: {
    flex: 1,
    height: 52,
    borderRadius: 26,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  destinationOn: { backgroundColor: '#FFFFFF' },
  destinationAvatar: { width: 26, height: 26, borderRadius: 13 },
  destinationText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  destinationTextOn: { color: '#0E0F14' },
  send: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: STORY_PINK,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendOff: { opacity: 0.45 },
});

/**
 * Ported from Hopenity CreateStory/StoryCamera: the screen the story composer opens on — close, the mode rail
 * (Text · Collage · Camera · Music), the newest-photo shortcut to the library, the shutter and the camera flip.
 *
 * HopeChat has no live camera (react-native-vision-camera is not installed), so there is no viewfinder: the shutter
 * opens the system camera (react-native-image-picker launchCamera) facing the chosen side. Hopenity's flash and
 * self-timer only work on its own viewfinder and are left out; Flick is not part of HopeChat.
 */
import { CameraRoll, iosReadGalleryPermission } from '@react-native-camera-roll/camera-roll';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  PermissionsAndroid,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { launchCamera } from 'react-native-image-picker';
import { StoryIcon } from '../shared/StoryIcon';
import { GlassButton, STORY_PINK } from './StoryChrome';

export type StoryMode = 'text' | 'collage' | 'camera' | 'music';

const MODES: Array<{ key: StoryMode; label: string }> = [
  { key: 'text', label: 'Text' },
  { key: 'collage', label: 'Collage' },
  { key: 'camera', label: 'Camera' },
  { key: 'music', label: 'Music' },
];

/**
 * Newest photo in the library, for the shortcut next to the shutter. Only read when access was already given:
 * a thumbnail is not worth a permission prompt (the system picker behind it needs none).
 */
const useLatestPhoto = () => {
  const [uri, setUri] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const granted =
        Platform.OS === 'ios'
          ? ['granted', 'limited'].includes(await iosReadGalleryPermission('readWrite'))
          : await PermissionsAndroid.check(
              Number(Platform.Version) >= 33
                ? PermissionsAndroid.PERMISSIONS.READ_MEDIA_IMAGES
                : PermissionsAndroid.PERMISSIONS.READ_EXTERNAL_STORAGE,
            );
      if (!granted) return;
      const result = await CameraRoll.getPhotos({ first: 1, assetType: 'Photos' });
      const next = result.edges[0]?.node?.image?.uri;
      if (!cancelled && next) setUri(next);
    };
    load().catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);
  return uri;
};

/** The story screen opens straight into this; the other ways to make a story sit on the rail below. */
export const StoryCamera = ({
  onClose,
  onCapture,
  onOpenLibrary,
  onMode,
  children,
}: {
  /** Kept for parity with Hopenity's prop list (the live camera paused while the screen was hidden). */
  active?: boolean;
  onClose: () => void;
  onCapture: (path: string) => void;
  onOpenLibrary: () => void;
  onMode: (mode: StoryMode) => void;
  /** Overlay above the mode rail (the chosen music). */
  children?: React.ReactNode;
}) => {
  const [position, setPosition] = useState<'back' | 'front'>('back');
  const [capturing, setCapturing] = useState(false);
  const latest = useLatestPhoto();

  const shoot = useCallback(async () => {
    if (capturing) return;
    setCapturing(true);
    try {
      const res = await launchCamera({
        mediaType: 'photo',
        cameraType: position,
        saveToPhotos: false,
        presentationStyle: 'fullScreen',
      });
      const uri = res.assets?.[0]?.uri;
      if (!res.didCancel && uri) onCapture(uri);
    } catch {
      // the shutter stays usable
    } finally {
      setCapturing(false);
    }
  }, [capturing, onCapture, position]);

  return (
    <View style={styles.fill}>
      <View style={styles.unavailable}>
        <StoryIcon name="camera-outline" size={44} color="rgba(255,255,255,0.7)" />
        <Text style={styles.unavailableText}>Tap the shutter to take a story photo</Text>
      </View>

      <View style={styles.top}>
        <GlassButton icon="close" label="Close" onPress={onClose} />
      </View>

      <View style={styles.bottom} pointerEvents="box-none">
        {children}
        <View style={styles.rail}>
          {MODES.map(m => (
            <Pressable
              key={m.key}
              onPress={() => onMode(m.key)}
              accessibilityRole="button"
              accessibilityState={{ selected: m.key === 'camera' }}
              hitSlop={8}
            >
              <Text style={[styles.mode, m.key === 'camera' && styles.modeOn]}>{m.label}</Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.shutterRow}>
          <Pressable
            onPress={onOpenLibrary}
            accessibilityRole="button"
            accessibilityLabel="Choose from your photos and videos"
            testID="story-library"
            style={styles.library}
          >
            {latest ? (
              <Image source={{ uri: latest }} style={StyleSheet.absoluteFill} />
            ) : (
              <StoryIcon name="images" size={22} color="#FFFFFF" />
            )}
          </Pressable>
          <Pressable
            onPress={() => void shoot()}
            disabled={capturing}
            accessibilityRole="button"
            accessibilityLabel="Take photo"
            style={styles.shutter}
          >
            <View style={styles.shutterCore}>{capturing ? <ActivityIndicator color={STORY_PINK} /> : null}</View>
          </Pressable>
          <GlassButton
            icon="camera-reverse"
            label={position === 'back' ? 'Use the front camera' : 'Use the back camera'}
            onPress={() => setPosition(p => (p === 'back' ? 'front' : 'back'))}
          />
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: '#0B0B0F' },
  unavailable: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 40,
    paddingBottom: 120,
    gap: 12,
  },
  unavailableText: { color: 'rgba(255,255,255,0.8)', fontSize: 15, textAlign: 'center' },
  top: {
    position: 'absolute',
    top: 12,
    left: 14,
    right: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 18, alignItems: 'center', gap: 18 },
  rail: { flexDirection: 'row', gap: 22 },
  mode: {
    color: 'rgba(255,255,255,0.65)',
    fontSize: 14,
    fontWeight: '600',
    textShadowColor: 'rgba(0,0,0,0.5)',
    textShadowRadius: 6,
  },
  modeOn: { color: '#FFFFFF' },
  shutterRow: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 34,
  },
  library: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  shutter: {
    width: 80,
    height: 80,
    borderRadius: 40,
    borderWidth: 4,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterCore: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
});

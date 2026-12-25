/** Ported from Hopenity CreateStory/StoryCamera (without Flick, which is not part of HopeChat). */
import { CameraRoll, iosReadGalleryPermission } from '@react-native-camera-roll/camera-roll';
import React, { useCallback, useEffect, useRef, useState } from 'react';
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
import { Camera, useCameraDevice, useCameraPermission } from 'react-native-vision-camera';
import { offerSettings } from '../../../utils/permissions';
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
                : PermissionsAndroid.PERMISSIONS.READ_EXTERNAL_STORAGE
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

/** The story screen opens straight into this camera; the other ways to make a story sit on the rail below. */
export const StoryCamera = ({
  active,
  onClose,
  onCapture,
  onOpenLibrary,
  onMode,
  children,
}: {
  active: boolean;
  onClose: () => void;
  onCapture: (path: string) => void;
  onOpenLibrary: () => void;
  onMode: (mode: StoryMode) => void;
  /** Overlay above the mode rail (the chosen music). */
  children?: React.ReactNode;
}) => {
  const camera = useRef<Camera>(null);
  const { hasPermission, requestPermission } = useCameraPermission();
  const [position, setPosition] = useState<'back' | 'front'>('back');
  const [flash, setFlash] = useState(false);
  const [capturing, setCapturing] = useState(false);
  // Self-timer: off, 3 or 10 seconds. `count` is the countdown while it runs.
  const [delay, setDelay] = useState<0 | 3 | 10>(0);
  const [count, setCount] = useState(0);
  const device = useCameraDevice(position);
  const latest = useLatestPhoto();

  useEffect(() => {
    if (!hasPermission) void requestPermission();
    // Ask once when the camera opens; the button below covers a "no".
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const ready = hasPermission && !!device;

  const shoot = useCallback(async () => {
    if (!camera.current || capturing) return;
    setCapturing(true);
    try {
      const photo = await camera.current.takePhoto({
        flash: flash && device?.hasFlash ? 'on' : 'off',
        enableShutterSound: true,
      });
      onCapture(photo.path.startsWith('file://') ? photo.path : `file://${photo.path}`);
    } catch {
      // the shutter stays usable
    } finally {
      setCapturing(false);
    }
  }, [capturing, flash, device?.hasFlash, onCapture]);

  useEffect(() => {
    if (!active) setCount(0);
  }, [active]);

  useEffect(() => {
    if (!count) return;
    const id = setTimeout(() => {
      setCount(count - 1);
      if (count === 1) void shoot();
    }, 1000);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count]);

  const pressShutter = () => {
    if (count) setCount(0);
    else if (delay) setCount(delay);
    else void shoot();
  };

  return (
    <View style={styles.fill}>
      {ready ? (
        <Camera
          ref={camera}
          style={StyleSheet.absoluteFill}
          device={device}
          isActive={active}
          photo
        />
      ) : (
        <View style={styles.unavailable}>
          <StoryIcon name="camera-outline" size={44} color="rgba(255,255,255,0.7)" />
          <Text style={styles.unavailableText}>
            {hasPermission ? 'No camera on this device' : 'Allow the camera to take a story photo'}
          </Text>
          {!hasPermission ? (
            <Pressable
              onPress={() => {
                void requestPermission().then((granted) => {
                  if (!granted) offerSettings('camera');
                });
              }}
              accessibilityRole="button"
              style={styles.allow}
            >
              <Text style={styles.allowText}>Allow camera</Text>
            </Pressable>
          ) : null}
        </View>
      )}

      <View style={styles.top}>
        <GlassButton icon="close" label="Close" onPress={onClose} />
        <View style={styles.topRight}>
          {ready && device?.hasFlash ? (
            <GlassButton
              icon={flash ? 'flash' : 'flash-off'}
              label={flash ? 'Flash on' : 'Flash off'}
              onPress={() => setFlash((v) => !v)}
            />
          ) : null}
          {ready ? (
            <GlassButton
              icon={delay ? `${delay}s` : 'timer-outline'}
              label={delay ? `Timer ${delay} seconds` : 'Timer off'}
              onPress={() => setDelay((d) => (d === 0 ? 3 : d === 3 ? 10 : 0))}
            />
          ) : null}
        </View>
      </View>
      {count ? (
        <View style={styles.countdown} pointerEvents="none">
          <Text style={styles.countdownText}>{count}</Text>
        </View>
      ) : null}

      <View style={styles.bottom} pointerEvents="box-none">
        {children}
        <View style={styles.rail}>
          {MODES.map((m) => (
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
            onPress={pressShutter}
            disabled={!ready || capturing}
            accessibilityRole="button"
            accessibilityLabel={count ? 'Cancel timer' : 'Take photo'}
            style={[styles.shutter, !ready && styles.dim]}
          >
            <View style={styles.shutterCore}>
              {capturing ? <ActivityIndicator color={STORY_PINK} /> : null}
            </View>
          </Pressable>
          <GlassButton
            icon="camera-reverse"
            label="Switch camera"
            onPress={() => setPosition((p) => (p === 'back' ? 'front' : 'back'))}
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
  allow: { paddingHorizontal: 20, paddingVertical: 11, borderRadius: 22, backgroundColor: STORY_PINK },
  allowText: { color: '#FFFFFF', fontWeight: '700' },
  top: {
    position: 'absolute',
    top: 12,
    left: 14,
    right: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  topRight: { flexDirection: 'row', gap: 8 },
  countdown: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  countdownText: { color: '#FFFFFF', fontSize: 96, fontWeight: '800', textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 16 },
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
  dim: { opacity: 0.4 },
});

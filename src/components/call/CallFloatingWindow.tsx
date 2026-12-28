import React, { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { DeviceEventEmitter, StyleSheet, View } from 'react-native';
import { VideoTrack } from '@livekit/react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '../../ui';
import { navigationRef } from '../../navigation/navigationRef';
import { callWindow, onCallWindow } from '../../services/livekit/callWindow';
import { OPEN_ACTIVE_CALL_EVENT } from '../../services/livekit/pendingCallScreenOpen';
import DraggablePip from './DraggablePip';
import { CALL_PIP } from './callPip';

/** The running-call bar is above it. */
const BELOW_BAR = 72;

/** The other person of a video call in a small window, while you use the rest of the app or (Android) another app. */
const CallFloatingWindow: React.FC = () => {
  const { view, overApps } = useSyncExternalStore(onCallWindow, callWindow);
  const { top } = useSafeAreaInsets();
  const [onCallScreen, setOnCallScreen] = useState(true);
  useEffect(() => {
    const update = () => setOnCallScreen(navigationRef.getCurrentRoute()?.name === 'VideoCall');
    update();
    return navigationRef.addListener('state', update);
  }, [view]);
  const back = useCallback(() => {
    DeviceEventEmitter.emit(OPEN_ACTIVE_CALL_EVENT, { liveKitRoom: view?.liveKitRoom ?? '', callKind: 'video', displayName: view?.name ?? '' });
  }, [view]);

  if (!view || (onCallScreen && !overApps)) return null;
  const picture = view.track ? (
    <VideoTrack key={view.track.publication.trackSid} trackRef={view.track} style={styles.fill} objectFit={view.fit} zOrder={1} iosPIP={CALL_PIP} />
  ) : (
    <View style={[styles.fill, styles.center]}>
      <Avatar uri={view.avatarUrl} name={view.name} size={64} />
    </View>
  );
  // The whole app is the small window now: only the picture.
  if (overApps) return <View style={styles.whole}>{picture}</View>;
  return <DraggablePip top={top + BELOW_BAR} onPress={back} label={`Return to call with ${view.name}`}>{picture}</DraggablePip>;
};

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#1B1B1F' },
  whole: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, zIndex: 100, elevation: 100, backgroundColor: '#000' },
});

export default CallFloatingWindow;

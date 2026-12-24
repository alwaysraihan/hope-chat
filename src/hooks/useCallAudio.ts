import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform, ToastAndroid } from 'react-native';
import { AudioSession } from '@livekit/react-native';

import { ensureBluetoothAudioPermission } from '../utils/permissions';
import {
  chooseCallAudioRoute,
  settleCallAudioRoute,
  syncCallAudioRoute,
  type CallRouteSnapshot,
} from '../components/call/callAudioSession';
import type { CallRoute } from '../components/call/callAudioRoute';

/**
 * Audio-output kinds the UI shows. `route_picker` is an iOS-only row that opens
 * the system picker for AirPlay and other output-only devices.
 */
export type AudioOutputKind = CallRoute | 'route_picker';

export type AudioOutputDevice = {
  id: AudioOutputKind;
  label: string;
  isActive: boolean;
};

const KIND_LABEL: Record<AudioOutputKind, string> = {
  earpiece: 'Phone earpiece',
  speaker: 'Speaker',
  wired: 'Headphones',
  bluetooth: 'Bluetooth',
  route_picker: 'AirPlay & other devices…',
};

const ORDER: CallRoute[] = ['bluetooth', 'wired', 'earpiece', 'speaker'];
/** Neither platform gives JS a route-change event, so re-read on a timer. */
const POLL_MS = 1500;

function toOutputs(snapshot: CallRouteSnapshot | null): AudioOutputDevice[] {
  const devices = snapshot?.devices ?? [{ id: 'earpiece' as const }, { id: 'speaker' as const }];
  const list: AudioOutputDevice[] = ORDER.flatMap(id => {
    const device = devices.find(d => d.id === id);
    if (!device) return [];
    return [
      {
        id,
        // iOS knows the headset's own name ("AirPods Pro").
        label: id === 'bluetooth' && device.name ? device.name : KIND_LABEL[id],
        isActive: snapshot?.activeId === id,
      },
    ];
  });
  if (Platform.OS === 'ios') {
    list.push({ id: 'route_picker', label: KIND_LABEL.route_picker, isActive: false });
  }
  return list;
}

/**
 * The in-call view of the audio route. The session and the routing rules live in
 * `callAudioSession`, so they survive the voice <-> video screen swap.
 */
export function useCallAudio() {
  const [snapshot, setSnapshot] = useState<CallRouteSnapshot | null>(null);
  const [autoSwitchMessage, setAutoSwitchMessage] = useState<string | null>(null);
  const mountedRef = useRef(true);

  const publish = useCallback((next: CallRouteSnapshot | null) => {
    if (!next || !mountedRef.current) return;
    setSnapshot(prev => (JSON.stringify(prev) === JSON.stringify({ ...next, connected: null }) ? prev : { ...next, connected: null }));
    if (next.connected) {
      const msg =
        next.connected === 'bluetooth' ? 'Audio routed to Bluetooth' : 'Audio routed to headphones';
      // iOS has no toast; the call screens show the banner.
      if (Platform.OS === 'android') ToastAndroid.show(msg, ToastAndroid.SHORT);
      setAutoSwitchMessage(msg);
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    const refresh = () =>
      void syncCallAudioRoute()
        .then(publish)
        .catch(err => console.warn('[useCallAudio] refresh', err));
    // The stage mounts as the call connects, which is when iOS reconfigures audio.
    settleCallAudioRoute();
    refresh();
    const interval = setInterval(refresh, POLL_MS);
    const appStateSub = AppState.addEventListener('change', state => {
      if (state === 'active') refresh();
    });
    return () => {
      mountedRef.current = false;
      clearInterval(interval);
      appStateSub.remove();
    };
  }, [publish]);

  const select = useCallback(
    async (kind: AudioOutputKind) => {
      try {
        if (kind === 'route_picker') {
          await AudioSession.showAudioRoutePicker();
          return;
        }
        // Android 12+ needs BLUETOOTH_CONNECT to route to a headset. Asked at
        // the moment the user picks it, so the prompt is obviously about that.
        if (kind === 'bluetooth' && Platform.OS === 'android' && !(await ensureBluetoothAudioPermission())) {
          ToastAndroid.show('Allow nearby devices access to use Bluetooth audio', ToastAndroid.SHORT);
          return;
        }
        publish(await chooseCallAudioRoute(kind));
      } catch (err) {
        console.warn('[useCallAudio] select', err);
      }
    },
    [publish],
  );

  const clearAutoSwitchMessage = useCallback(() => setAutoSwitchMessage(null), []);

  return useMemo(
    () => ({
      outputs: toOutputs(snapshot),
      activeId: snapshot?.activeId ?? null,
      select,
      autoSwitchMessage,
      clearAutoSwitchMessage,
    }),
    [snapshot, select, autoSwitchMessage, clearAutoSwitchMessage],
  );
}

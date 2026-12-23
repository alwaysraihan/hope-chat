import { useEffect } from 'react';
import { DeviceEventEmitter } from 'react-native';

import { ACTIVE_CALL_MUTED_EVENT, TOGGLE_CALL_MUTE_EVENT } from '../services/livekit/activeCallStatusBus';

/** Keeps the running-call bar's mute button in step with the call screen. */
export function useCallBarMute(micOn: boolean, toggle: () => void): void {
  useEffect(() => {
    DeviceEventEmitter.emit(ACTIVE_CALL_MUTED_EVENT, !micOn);
  }, [micOn]);
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener(TOGGLE_CALL_MUTE_EVENT, toggle);
    return () => sub.remove();
  }, [toggle]);
}

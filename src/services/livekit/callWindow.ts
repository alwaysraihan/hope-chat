/**
 * The small call window: over other screens of the app, and (Android) over other apps.
 *
 * The video call screen says here whose picture to show; CallFloatingWindow, mounted once above every screen, shows it.
 * On an iPhone the window over other apps belongs to the video view itself (`iosPIP`).
 */
import { DeviceEventEmitter, NativeModules, Platform } from 'react-native';
import type { TrackReference } from '@livekit/react-native';

export type CallWindowView = {
  liveKitRoom: string;
  name: string;
  avatarUrl?: string | null;
  /** Their live picture, or null while their camera is off. */
  track: TrackReference | null;
  fit: 'cover' | 'contain';
};

type State = { view: CallWindowView | null; overApps: boolean };
let state: State = { view: null, overApps: false };
const listeners = new Set<() => void>();
function set(next: Partial<State>): void {
  state = { ...state, ...next };
  listeners.forEach(l => l());
}

export const callWindow = (): State => state;
export function onCallWindow(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

const native = () =>
  Platform.OS === 'android'
    ? (NativeModules.HopeChatCallRingtone as { setCallWindowEnabled?: (on: boolean) => void } | undefined)
    : undefined;

export function showInCallWindow(view: CallWindowView): void {
  const first = !state.view;
  set({ view });
  if (first) native()?.setCallWindowEnabled?.(true);
}
/** Only the call that opened it closes it: a second call may have taken over. */
export function closeCallWindow(liveKitRoom: string): void {
  if (state.view?.liveKitRoom !== liveKitRoom) return;
  set({ view: null });
  native()?.setCallWindowEnabled?.(false);
}

// Sent by MainActivity when the app shrinks into the small window and when it is back.
if (Platform.OS === 'android') {
  DeviceEventEmitter.addListener('hopechat:call_window_v1', (small: boolean) => set({ overApps: small === true }));
}

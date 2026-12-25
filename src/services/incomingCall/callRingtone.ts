import { NativeModules, Platform } from 'react-native';

import {
  readPendingReject,
  writePendingReject,
} from './pendingCallAction';

type NativeRing = {
  startIncomingRingtone?: () => void;
  stopIncomingRingtone?: () => void;
  startOutgoingRingback?: () => void;
  stopOutgoingRingback?: () => void;
  consumePendingAutoAcceptData?: () => Promise<string | null>;
  setKeepScreenOn?: (on: boolean) => void;
  setPendingRejectData?: (json: string) => void;
  consumePendingRejectData?: () => Promise<string | null>;
  setActiveCallRoom?: (room: string) => void;
};

const native = NativeModules.HopeChatCallRingtone as NativeRing | undefined;

/** Play system/default ringtone (Android: looping Ringtone; iOS: alert + vibration loop). */
export function startIncomingCallRingtone(): void {
  native?.startIncomingRingtone?.();
  if (__DEV__ && Platform.OS !== 'android' && Platform.OS !== 'ios') {
    console.warn('[HopeChatCallRingtone] unsupported platform');
  }
}

export function stopIncomingCallRingtone(): void {
  native?.stopIncomingRingtone?.();
}

/** Tells the push receiver which call this phone is in: a late copy of its invite must not ring. */
export function setNativeActiveCallRoom(room: string | null): void {
  if (Platform.OS === 'android') native?.setActiveCallRoom?.(room ?? '');
}

/** Outgoing call: ring-back while waiting for the other party (WhatsApp-style). */
export function startOutgoingCallRingback(): void {
  native?.startOutgoingRingback?.();
}

export function stopOutgoingCallRingback(): void {
  native?.stopOutgoingRingback?.();
}

/** The call answered on the Android notification, once. Null when nothing is waiting. */
export async function consumePendingAutoAcceptData(): Promise<string | null> {
  if (Platform.OS !== 'android') return null;
  try {
    return (await native?.consumePendingAutoAcceptData?.()) ?? null;
  } catch {
    return null;
  }
}

export function setPendingRejectData(json: string): void {
  if (Platform.OS !== 'android') return;
  native?.setPendingRejectData?.(json);
  writePendingReject(json);
}

export async function consumePendingRejectData(): Promise<string | null> {
  if (Platform.OS !== 'android') return null;
  let fromNative: string | null = null;
  try {
    fromNative = (await native?.consumePendingRejectData?.()) ?? null;
  } catch {
    fromNative = null;
  }
  const fromStore = readPendingReject();
  return fromNative ?? fromStore;
}

/**
 * Hold the device screen on (Android FLAG_KEEP_SCREEN_ON). Used for video calls.
 * Returns whether the native path was available, so the caller can fall back.
 */
export function setNativeKeepScreenOn(on: boolean): boolean {
  if (Platform.OS !== 'android') return false;
  const fn = native?.setKeepScreenOn;
  if (typeof fn !== 'function') return false;
  try {
    fn(on);
    return true;
  } catch {
    return false;
  }
}

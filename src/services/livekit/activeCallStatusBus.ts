/**
 * Live status for the in-app "return to call" banner (WhatsApp-style bar
 * pinned above the navigator while a call is active but minimized).
 *
 * activeCallRegistry.ts is an imperative snapshot — nothing outside the call
 * screen is notified when status changes. This bus is the missing reactive
 * piece: the call screens emit on every connection-state change, and
 * CallStatusBanner (mounted once in App.tsx) subscribes and renders.
 */
import { DeviceEventEmitter } from 'react-native';
import type { ActiveCallKind } from './activeCallRegistry';

export const ACTIVE_CALL_STATUS_EVENT = 'hopechat:active_call_status_v1';
export const ACTIVE_CALL_ENDED_EVENT = 'hopechat:active_call_ended_v1';
/** Call screen to bar: is the microphone off? Bar to call screen: switch it. */
export const ACTIVE_CALL_MUTED_EVENT = 'hopechat:active_call_muted_v1';
export const TOGGLE_CALL_MUTE_EVENT = 'hopechat:toggle_call_mute_v1';

export type ActiveCallStatus =
  | 'connecting'
  | 'ringing'
  | 'connected'
  | 'reconnecting';

export type ActiveCallStatusPayload = {
  liveKitRoom: string;
  kind: ActiveCallKind;
  status: ActiveCallStatus;
  peerName: string;
  peerAvatarUrl?: string | null;
  /** Set once, the first moment a remote participant is actually connected. */
  connectedAtMs?: number;
};

/** When each room's call first connected; read at hangup to report talk time. */
const connectedAtByRoom = new Map<string, number>();

export function emitActiveCallStatus(payload: ActiveCallStatusPayload): void {
  if (payload.connectedAtMs && !connectedAtByRoom.has(payload.liveKitRoom)) {
    connectedAtByRoom.set(payload.liveKitRoom, payload.connectedAtMs);
    // Rooms are reused by the same two people; keep the map small.
    if (connectedAtByRoom.size > 20) {
      connectedAtByRoom.delete(connectedAtByRoom.keys().next().value as string);
    }
  }
  DeviceEventEmitter.emit(ACTIVE_CALL_STATUS_EVENT, payload);
}

/** Seconds talked in this room's call, once; undefined if it never connected. */
export function takeTalkSeconds(liveKitRoom: string, now = Date.now()): number | undefined {
  const at = connectedAtByRoom.get(liveKitRoom);
  connectedAtByRoom.delete(liveKitRoom);
  if (!at || now < at) return undefined;
  return Math.round((now - at) / 1000);
}

/** The call screen unmounted / the room disconnected — hide the banner. */
export function emitActiveCallEnded(liveKitRoom: string): void {
  DeviceEventEmitter.emit(ACTIVE_CALL_ENDED_EVENT, { liveKitRoom });
}

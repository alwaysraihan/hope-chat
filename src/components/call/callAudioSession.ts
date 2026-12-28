import { NativeModules, Platform } from 'react-native';
import { AndroidAudioTypePresets, AudioSession, setupIOSAudioManagement } from '@livekit/react-native';
import RNCallKeep from 'react-native-callkeep';

import {
  INITIAL_ROUTE_STATE,
  parseAndroidRoutes,
  parseIOSRoutes,
  planCallRoute,
  type CallMediaKind,
  type CallRoute,
  type NativeCallRoute,
  type RouteState,
} from './callAudioRoute';

/**
 * One owner for the call's audio session and output route.
 *
 * The audio and video screens swap with `navigation.replace`, so the session is
 * reference counted and stopped a moment after the last screen leaves. Stopping
 * it in the middle of the swap dropped Bluetooth.
 */
const STOP_DELAY_MS = 800;
const SETTLE_MS = 5000;

let holders = 0;
let live = false;
let stopTimer: ReturnType<typeof setTimeout> | null = null;
let mediaKind: CallMediaKind = 'audio';
let routeState: RouteState = INITIAL_ROUTE_STATE;
let settleUntil = 0;
let queue: Promise<unknown> = Promise.resolve();

export type CallRouteSnapshot = {
  devices: NativeCallRoute[];
  activeId: CallRoute;
  connected: 'bluetooth' | 'wired' | null;
};

export function settleCallAudioRoute(ms: number = SETTLE_MS): void {
  settleUntil = Math.max(settleUntil, Date.now() + ms);
}

export async function acquireCallAudio(kind: CallMediaKind): Promise<void> {
  holders += 1;
  if (stopTimer) {
    clearTimeout(stopTimer);
    stopTimer = null;
  }
  if (!live) {
    live = true;
    routeState = INITIAL_ROUTE_STATE;
  } else if (kind !== mediaKind) {
    // Voice <-> video: earpiece/speaker follow the new kind; a headset stays.
    const c = routeState.userChoice;
    routeState = { ...routeState, userChoice: c === 'bluetooth' || c === 'wired' ? c : null };
  }
  mediaKind = kind;
  settleCallAudioRoute();

  // Earpiece-first on iOS: the speaker is then an explicit override, so both
  // can actually be selected. (With the speaker as default, "Phone" did nothing.)
  setupIOSAudioManagement(false);
  const builtIn: ('earpiece' | 'speaker')[] =
    kind === 'video' ? ['speaker', 'earpiece'] : ['earpiece', 'speaker'];
  await AudioSession.configureAudio({
    android: {
      preferredOutputList: ['bluetooth', 'headset', ...builtIn],
      audioTypeOptions: AndroidAudioTypePresets.communication,
    },
    ios: { defaultOutput: 'earpiece' },
  });
  // iOS: call mode first, then switch the session on. After ringing, the session is still in
  // ringtone mode (SoloAmbient); switched on like that it has no microphone, and changing the
  // mode afterwards does not bring it back: whoever answered could hear but was silent.
  // The other options come from configureAudio above.
  await AudioSession.setAppleAudioConfiguration({ audioCategory: 'playAndRecord' });
  await AudioSession.startAudioSession();
  // So a video call rings out on the speaker before anyone answers.
  syncCallAudioRoute().catch(() => undefined);
}

export function releaseCallAudio(): void {
  holders = Math.max(0, holders - 1);
  if (holders > 0 || stopTimer) return;
  stopTimer = setTimeout(() => {
    stopTimer = null;
    live = false;
    routeState = INITIAL_ROUTE_STATE;
    nativeRoute()?.setCallAudioRoute?.('');
    AudioSession.stopAudioSession().catch(() => undefined);
  }, STOP_DELAY_MS);
}

type NativeRoute = { getCallAudioRoute?: () => Promise<string | null>; setCallAudioRoute?: (route: string) => void };
const nativeRoute = (): NativeRoute | undefined =>
  Platform.OS === 'android' ? (NativeModules.HopeChatCallRingtone as NativeRoute | undefined) : undefined;

async function readNative(): Promise<{ devices: NativeCallRoute[]; active: CallRoute | null } | null> {
  if (Platform.OS === 'ios') {
    try {
      const raw = (await RNCallKeep.getAudioRoutes()) as unknown;
      if (Array.isArray(raw) && raw.length > 0) return parseIOSRoutes(raw);
    } catch {
      /* fall through to the two routes that always exist */
    }
    return { devices: [{ id: 'earpiece' }, { id: 'speaker' }], active: null };
  }
  const raw = await AudioSession.getAudioOutputs();
  // Empty until the native audio switch has started.
  if (raw.length === 0) return null;
  // What Android really plays through. The list says a headset is there, not that the sound reached it.
  const active = (await nativeRoute()?.getCallAudioRoute?.().catch(() => null)) ?? null;
  return { devices: parseAndroidRoutes(raw), active: active as CallRoute | null };
}

async function selectNative(route: CallRoute, devices: NativeCallRoute[]): Promise<void> {
  if (Platform.OS !== 'ios') {
    await AudioSession.selectAudioOutput(route === 'wired' ? 'headset' : route);
    // On Android 12 and later the older switch is only a request and often stays where it was; this one is not.
    nativeRoute()?.setCallAudioRoute?.(route);
    return;
  }
  if (route === 'speaker') {
    await AudioSession.selectAudioOutput('force_speaker');
    return;
  }
  await AudioSession.selectAudioOutput('default');
  // Clearing the override is not enough with a headset connected: name the port.
  const portName = devices.find(d => d.id === route)?.name;
  if (portName) await RNCallKeep.setAudioRoute('', portName);
}

async function syncNow(): Promise<CallRouteSnapshot | null> {
  if (!live) return null;
  const native = await readNative();
  if (!native) return null;
  const settling = Date.now() < settleUntil;
  const plan = planCallRoute({
    state: routeState,
    kind: mediaKind,
    available: native.devices.map(d => d.id),
    actual: native.active,
    settling,
  });
  routeState = plan.state;
  let active = native.active;
  if (plan.apply) {
    try {
      await selectNative(plan.apply, native.devices);
      active = native.active === null ? null : (await readNative())?.active ?? null;
    } catch (err) {
      console.warn('[callAudio] select', err);
    }
  }
  // A headset takes a second or two to take over on Android: until then show where the sound is going.
  if (Platform.OS === 'android' && settling) active = null;
  return { devices: native.devices, activeId: active ?? plan.desired, connected: plan.connected };
}

/** Read the native route, apply the rules, and report what is really in use. */
export function syncCallAudioRoute(): Promise<CallRouteSnapshot | null> {
  const run = queue.then(syncNow);
  queue = run.catch(() => undefined);
  return run;
}

export function chooseCallAudioRoute(route: CallRoute): Promise<CallRouteSnapshot | null> {
  routeState = { ...routeState, userChoice: route };
  // The native route takes a moment to move; don't mistake the old one for a choice.
  settleCallAudioRoute(Platform.OS === 'android' ? 4000 : 2000);
  return syncCallAudioRoute();
}

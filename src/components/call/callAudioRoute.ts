/**
 * Pure routing rules for call audio (no native imports, so they can be tested).
 *
 * One default everywhere: Bluetooth, else wired, else earpiece for a voice call
 * and speaker for a video call.
 */
export type CallMediaKind = 'audio' | 'video';

export type CallRoute = 'earpiece' | 'speaker' | 'wired' | 'bluetooth';

export type NativeCallRoute = {
  id: CallRoute;
  /** Port name on iOS (the Bluetooth device's own name). */
  name?: string;
};

export function defaultCallRoute(kind: CallMediaKind, available: CallRoute[]): CallRoute {
  if (available.includes('bluetooth')) return 'bluetooth';
  if (available.includes('wired')) return 'wired';
  return kind === 'video' ? 'speaker' : 'earpiece';
}

type IOSAudioRoute = { name?: string; type?: string; selected?: boolean };

const IOS_ROUTE_BY_TYPE: Record<string, CallRoute> = {
  Speaker: 'speaker',
  Phone: 'earpiece',
  Headset: 'wired',
  Bluetooth: 'bluetooth',
  CarAudio: 'bluetooth',
};

/**
 * Reads react-native-callkeep's `getAudioRoutes()`: the session's inputs plus
 * "Speaker", with `selected` taken from AVAudioSession.currentRoute.
 */
export function parseIOSRoutes(raw: IOSAudioRoute[]): {
  devices: NativeCallRoute[];
  active: CallRoute | null;
} {
  const devices: NativeCallRoute[] = [];
  let active: CallRoute | null = null;
  for (const r of raw) {
    // The speaker row carries the AVFoundation port constant as its type.
    const kind = r.name === 'Speaker' ? 'speaker' : IOS_ROUTE_BY_TYPE[String(r.type ?? '')];
    if (!kind) continue;
    if (r.selected) active = kind;
    if (!devices.some(d => d.id === kind)) devices.push({ id: kind, name: r.name });
  }
  if (!devices.some(d => d.id === 'earpiece')) devices.push({ id: 'earpiece' });
  // Headphones without a microphone are an output only: no input row matches, so
  // nothing comes back selected.
  if (!active && raw.length > 0) {
    active = 'wired';
    if (!devices.some(d => d.id === 'wired')) devices.push({ id: 'wired' });
  }
  return { devices, active };
}

const ANDROID_ROUTE_BY_NATIVE: Record<string, CallRoute> = {
  speaker: 'speaker',
  earpiece: 'earpiece',
  headset: 'wired',
  bluetooth: 'bluetooth',
};

/** LiveKit's Android list is what is available; it does not say which is in use. */
export function parseAndroidRoutes(raw: string[]): NativeCallRoute[] {
  const ids = new Set<CallRoute>();
  for (const r of raw) {
    const id = ANDROID_ROUTE_BY_NATIVE[r];
    if (id) ids.add(id);
  }
  ids.add('speaker');
  // A wired headset replaces the earpiece on Android.
  if (!ids.has('wired')) ids.add('earpiece');
  return [...ids].map(id => ({ id }));
}

export type RouteState = {
  /** What the user (or the system picker) chose; null = follow the default. */
  userChoice: CallRoute | null;
  /** Availability at the last read, to spot a newly connected device. */
  previous: CallRoute[] | null;
};

export const INITIAL_ROUTE_STATE: RouteState = { userChoice: null, previous: null };

export function planCallRoute(p: {
  state: RouteState;
  kind: CallMediaKind;
  available: CallRoute[];
  /** The real current route; null where the platform can't tell us. */
  actual: CallRoute | null;
  /** Just after joining or switching, while the engine is still configuring. */
  settling: boolean;
}): {
  state: RouteState;
  desired: CallRoute;
  /** Route to select now, or null to leave things alone. */
  apply: CallRoute | null;
  connected: 'bluetooth' | 'wired' | null;
} {
  const { state, kind, available, actual, settling } = p;
  const previous = state.previous;
  const connected =
    (['bluetooth', 'wired'] as const).find(
      k => previous !== null && available.includes(k) && !previous.includes(k),
    ) ?? null;
  const changed =
    previous === null ||
    previous.length !== available.length ||
    available.some(k => !previous.includes(k));

  let userChoice = connected ? null : state.userChoice;
  if (userChoice && !available.includes(userChoice)) userChoice = null;
  const desired = connected ?? userChoice ?? defaultCallRoute(kind, available);

  let apply: CallRoute | null = null;
  if (actual === null) {
    if (changed || settling) apply = desired;
  } else if (actual !== desired) {
    // An audio-engine restart drops the speaker override back to the earpiece.
    if (changed || settling || (desired === 'speaker' && actual === 'earpiece')) {
      apply = desired;
    } else {
      // Picked outside the app (Control Center, AirPlay picker): keep it.
      userChoice = actual;
    }
  }

  return {
    state: { userChoice, previous: available },
    desired: userChoice ?? desired,
    apply,
    connected,
  };
}

/**
 * The in-call audio button. It is always a speaker control: "Speaker" whether it
 * is off (earpiece) or on. A headset or Bluetooth device shows its own name.
 */
export function describeAudioControl(
  active: CallRoute | 'route_picker' | null,
  deviceName: string | undefined,
  t: {
    audio_speaker: string;
    audio_headphones: string;
    audio_bluetooth: string;
    audio_a11y_on: string;
    audio_a11y_off: string;
    audio_a11y_device: string;
  },
): { icon: 'speaker' | 'wired' | 'bluetooth'; label: string; on: boolean; a11y: string } {
  if (active === 'bluetooth' || active === 'wired') {
    const label = active === 'wired' ? t.audio_headphones : deviceName && deviceName !== 'Bluetooth' ? deviceName : t.audio_bluetooth;
    return { icon: active, label, on: true, a11y: t.audio_a11y_device.replace('{name}', label) };
  }
  const on = active === 'speaker';
  return { icon: 'speaker', label: t.audio_speaker, on, a11y: on ? t.audio_a11y_on : t.audio_a11y_off };
}

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, Platform, Text, View } from 'react-native';
import { MapPin } from 'lucide-react-native';
import { useColors } from '../../context/ThemeContext';
import { Button, Group } from '../../ui';
import { Dialog } from '../AppDialog';
import RadioRow from './RadioRow';
import {
  LIVE_PLANS, formatCoords, formatWhen, getCurrentCoords, locationMessageText, nativeMapsUrl, requestLocationPermission, startLiveWatch,
  type Coords, type LivePlan,
} from '../../services/v2/interactive';
import { cachedPlaceName, geocodeKey, reverseGeocode } from '../../services/geocode';

export type LocationCardState =
  | { status: 'live'; expiresAt: number; who: string; mine: boolean; coords?: Coords }
  | { status: 'ended'; who: string }
  /** A one-off shared place (not live). */
  | { status: 'shared'; who: string; mine?: boolean; coords?: Coords; label?: string };

const confirmStop = (who: string, stop: () => void) =>
  Dialog.alert('Stop sharing?', `${who} will no longer get your live location. Sharing also ends by itself when the time is up.`, [
    { text: 'Stop sharing', style: 'destructive', onPress: stop },
    { text: 'Keep sharing', style: 'cancel' },
  ]);

const openInMaps = (c: Coords) => { void Linking.openURL(nativeMapsUrl(c, Platform.OS)).catch(() => Linking.openURL(nativeMapsUrl(c, 'ios'))); };

// Live sharing has no backend yet: nobody in the chat would receive the updates. Turn on only when the server relays them.
const LIVE_SHARING_READY: boolean = false;

/** Place name for `coords`: the sender's `label` if there is one, else this phone's geocoder. undefined = still looking. */
function usePlaceName(coords?: Coords, label?: string): string | null | undefined {
  const key = coords && !label ? geocodeKey(coords.lat, coords.lng) : null;
  const [found, setFound] = useState<{ key: string; name: string | null } | null>(null);
  useEffect(() => {
    if (!key) return;
    let on = true;
    const [lat, lng] = key.split(',').map(Number);
    void reverseGeocode(lat!, lng!).then(name => { if (on) setFound({ key, name }); });
    return () => { on = false; };
  }, [key]);
  if (label) return label;
  if (!coords || !key) return null;
  if (found?.key === key) return found.name;
  return cachedPlaceName(coords.lat, coords.lng) ?? undefined;
}

/** The place name; coordinates only when no name could be found. */
function PlaceLine({ coords, name, size }: { coords: Coords; name: string | null | undefined; size: number }) {
  const c = useColors();
  return (
    <Text selectable style={{ color: name === undefined ? c.textSecondary : c.textPrimary, fontSize: size }}>
      {name === undefined ? 'Finding place name…' : name ?? formatCoords(coords)}
    </Text>
  );
}

/**
 * A location card: "Live" badge (text, not colour), time left, place name and Open in Maps. No map is drawn: there is
 * no map package. Your own live share has a visible Stop sharing button.
 */
export default function LocationCard({ state, onStop }: { state: LocationCardState; onStop?: () => void }) {
  const c = useColors();
  const live = state.status === 'live';
  const shared = state.status === 'shared';
  const coords = live || shared ? state.coords : undefined;
  const label = shared ? state.label : undefined;
  const place = usePlaceName(coords, label);
  return (
    <View style={{ width: 270, borderRadius: 20, backgroundColor: c.cardBg, padding: 14, gap: 8 }} accessibilityLabel={live ? `${state.who} is sharing live location` : shared ? `${state.who} shared a location` : `${state.who} stopped sharing location`}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <MapPin size={18} color={c.textPrimary} />
        <Text style={{ color: c.textPrimary, fontWeight: '700', flex: 1 }}>{live && state.mine ? 'Your live location' : shared && state.mine ? 'Your location' : `${state.who}'s location`}</Text>
        {shared ? null : <Text style={{ color: live ? '#fff' : c.textSecondary, backgroundColor: live ? c.primaryStrong : c.surface2, fontSize: 12, fontWeight: '800', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 13, overflow: 'hidden' }}>{live ? 'LIVE' : 'Ended'}</Text>}
      </View>
      {coords ? <PlaceLine coords={coords} name={place} size={15} /> : label ? <Text style={{ color: c.textPrimary, fontSize: 14 }}>{label}</Text> : null}
      {shared ? null : <Text style={{ color: c.textSecondary, fontSize: 13 }}>{live ? `Ends ${formatWhen(state.expiresAt)}` : 'Sharing has stopped. The last place is not kept.'}</Text>}
      {coords ? <Button title="Open in Maps" variant="secondary" size="md" onPress={() => openInMaps(coords)} /> : null}
      {live && state.mine && onStop ? <Button title="Stop sharing" variant="secondary" size="md" onPress={() => confirmStop('Everyone in this chat', onStop)} /> : null}
    </View>
  );
}

type Phase = 'idle' | 'asking' | 'denied' | 'error' | 'sharing' | 'ended';

/**
 * Body of the "Location" share sheet. Share once, or live for 15 min / 1 h / 8 h. Nothing is sent to the chat by itself:
 * the person taps "Send to chat", which calls onSendText with "📍 Location: <place name>\n<maps link>".
 * The watch stops on unmount, on Stop sharing and when the time is up.
 */
export function LocationShare({ onSendText, onDone }: { onSendText: (text: string) => void; onDone?: () => void }) {
  const c = useColors();
  const [phase, setPhase] = useState<Phase>('idle');
  const [plan, setPlan] = useState<LivePlan>(LIVE_PLANS[0]);
  const [coords, setCoords] = useState<Coords | null>(null);
  const [expiresAt, setExpiresAt] = useState(0);
  const watch = useRef<{ stop: () => void } | null>(null);
  const place = usePlaceName(coords ?? undefined);
  useEffect(() => () => watch.current?.stop(), []);

  const ensure = useCallback(async () => {
    setPhase('asking');
    if ((await requestLocationPermission()) !== 'granted') { setPhase('denied'); return false; }
    return true;
  }, []);

  const shareOnce = async () => {
    if (!(await ensure())) return;
    try {
      const p = await getCurrentCoords();
      setCoords(p);
      onSendText(locationMessageText(p, await reverseGeocode(p.lat, p.lng)));
      onDone?.();
    } catch { setPhase('error'); }
  };
  const startLive = async () => {
    if (!(await ensure())) return;
    setExpiresAt(Date.now() + plan.ms);
    watch.current = startLiveWatch(plan.ms, setCoords, why => { watch.current = null; setPhase(why === 'error' ? 'error' : 'ended'); });
    setPhase('sharing');
  };
  const stop = () => confirmStop('The chat', () => watch.current?.stop());

  const box = { margin: 14, borderRadius: 16, backgroundColor: c.surface2, padding: 14, gap: 8 } as const;
  const title = { color: c.textPrimary, fontWeight: '700' } as const;
  const body = { color: c.textSecondary, fontSize: 13 } as const;

  if (phase === 'denied') {
    return (
      <View style={box} accessibilityLiveRegion="polite">
        <Text style={title}>Location is off for HopeChat</Text>
        <Text style={body}>Allow location in Settings to share where you are. Nothing is shared until you tap send.</Text>
        <Button title="Open Settings" onPress={() => void Linking.openSettings()} />
        <Button title="Not now" variant="plain" onPress={onDone} />
      </View>
    );
  }
  if (phase === 'sharing' || phase === 'ended') {
    const live = phase === 'sharing';
    return (
      <View style={box} accessibilityLiveRegion="polite">
        <Text style={title}>{live ? 'Sharing your live location here' : 'Sharing has stopped'}</Text>
        <Text style={body}>{live ? `Until ${formatWhen(expiresAt)}. Your chat only gets a message when you tap Send to chat.` : 'The last place is not kept.'}</Text>
        {coords ? <PlaceLine coords={coords} name={place} size={16} /> : <Text style={body}>Finding your position…</Text>}
        {coords ? <Button title="Open in Maps" variant="secondary" onPress={() => openInMaps(coords)} /> : null}
        {live && coords ? <Button title="Send to chat" onPress={() => { onSendText(locationMessageText(coords, place)); onDone?.(); }} /> : null}
        {live ? <Button title="Stop sharing" variant="secondary" onPress={stop} /> : <Button title="Done" onPress={onDone} />}
      </View>
    );
  }
  return (
    <View style={box}>
      <Text style={title}>{LIVE_SHARING_READY ? 'Share live location' : 'Share your current location'}</Text>
      <Text style={body}>Nothing is sent until you choose. Your location is sent as a map link.</Text>
      <Button title={phase === 'asking' ? 'Finding you…' : 'Send current location once'} variant={LIVE_SHARING_READY ? 'secondary' : 'primary'} disabled={phase === 'asking'} onPress={shareOnce} />
      {phase === 'error' ? <Text style={{ color: c.error, fontSize: 13 }} accessibilityLiveRegion="polite">Couldn't find your position. Check that location is on and try again.</Text> : null}
      {LIVE_SHARING_READY ? <>
      <Text style={[body, { marginTop: 6 }]}>Or share live. You can stop any time, and it ends by itself.</Text>
      <Group>
        {LIVE_PLANS.map((p, i) => <RadioRow key={p.id} first={i === 0} title={p.label} subtitle={`Ends ${formatWhen(Date.now() + p.ms)}${p.id === '8h' ? ' · uses more battery' : ''}`} on={plan.id === p.id} onPress={() => setPlan(p)} />)}
      </Group>
      <Button title={`Share for ${plan.label}`} disabled={phase === 'asking'} onPress={startLive} />
      </> : null}
    </View>
  );
}

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Modal, ScrollView, Text, View } from 'react-native';
import Animated, { FadeInDown, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { ChevronDown, LocateFixed, MapPin, MapPinCheck, MapPinOff, Navigation, UserRoundSearch, type LucideIcon } from 'lucide-react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { createMMKV } from 'react-native-mmkv';
import { useColors } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import { useT } from '../../hooks/useT';
import { Button, haptic } from '../../ui';
import { IconTile } from '../../ui/IconTile';
import { Press, SPRING, Waves, usePressValue } from '../../ui/motion';
import { MapButton, MapPanel, MapTop } from './MapChrome';
import { skipWhileClosed } from '../../ui/skipWhileClosed';
import { usePlaceName } from '../../hooks/usePlaceName';
import { formatClock, locationText, type LatLng } from '../../services/location/geo';
import { locate, openLocationSettings, type LocateFailure } from '../../services/location/locate';
import type { StartLiveResult } from '../../services/location/liveStore';
import { rememberPlace } from '../../services/location/recentPlaces';
import { loadSuggestions, type Suggestion, type Suggestions } from '../../services/location/suggestions';
import { LIVE_PLANS, type LivePlan } from '../../services/v2/interactive';
import LivePlanPicker from './LivePlanPicker';
import PlaceSuggestions from './PlaceSuggestions';
import LeafletMap, { type MapHandle } from './MapView';
import { Pin } from './StaticMap';

const LIVE = '#1FB37A';
const PLACE = '#0A84FF';

/** The explanation before the first permission request has been read on this phone (2: it now covers suggestions). */
const EXPLAINED = 'explained2';
/** Without a position by then, suggestions start from the account's or the connection's area. */
const SUGGEST_WITHOUT_ME_MS = 3_000;
let _kv: ReturnType<typeof createMMKV> | null = null;
const kv = () => (_kv ??= createMMKV({ id: 'hc-location' }));

type Props = {
  visible: boolean;
  onClose: () => void;
  onSendOnce: (text: string) => void;
  /** Ask the other person for theirs. Absent while answering such a request. */
  onRequest?: () => void;
  /** Absent where live sharing is not supported. */
  onStartLive?: (coords: LatLng, plan: LivePlan['id']) => Promise<StartLiveResult>;
};

function LocationPicker(props: Props) {
  return (
    <Modal visible={props.visible} animationType="slide" onRequestClose={props.onClose} statusBarTranslucent navigationBarTranslucent>
      <SafeAreaProvider>{props.visible ? <PickerBody {...props} /> : null}</SafeAreaProvider>
    </Modal>
  );
}

export default React.memo(LocationPicker, skipWhileClosed);

function PickerBody({ onClose, onSendOnce, onRequest, onStartLive }: Props) {
  const c = useColors();
  const t = useT();
  const { lang } = useLanguage();
  const insets = useSafeAreaInsets();
  const map = useRef<MapHandle>(null);
  const [explained, setExplained] = useState(() => kv().getBoolean(EXPLAINED) === true);
  const [me, setMe] = useState<LatLng | null>(null);
  const [picked, setPicked] = useState<(LatLng & { id?: string; name?: string }) | null>(null);
  const [suggestions, setSuggestions] = useState<Suggestions | null>(null);
  const [suggesting, setSuggesting] = useState(false);
  const suggestRun = useRef(0);
  const [failure, setFailure] = useState<LocateFailure | null>(null);
  const [liveOpen, setLiveOpen] = useState(false);
  const [plan, setPlan] = useState<LivePlan>(LIVE_PLANS[0]!);
  const [custom, setCustom] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [dragging, setDragging] = useState(false);
  const locating = useRef(false);
  const alive = useRef(true);
  const failureRef = useRef(failure);
  failureRef.current = failure;

  const find = useCallback(async (move = false) => {
    if (locating.current) return;
    locating.current = true;
    const r = await locate();
    locating.current = false;
    if (!alive.current) return;
    if (r.ok) {
      setFailure(null);
      setMe(r.coords);
      map.current?.set(r.coords);
      if (move) { setPicked(null); map.current?.recenter(r.coords); }
    } else setFailure(r.reason);
  }, []);

  useEffect(() => {
    alive.current = true;
    // Back from Settings: try again.
    const sub = AppState.addEventListener('change', s => { if (s === 'active' && failureRef.current) void find(); });
    return () => { alive.current = false; sub.remove(); };
  }, [find]);

  // Nothing asks for the location until the reason for it has been shown once.
  useEffect(() => { if (explained) void find(); }, [explained, find]);

  // Once with the phone's position; without one, after a short wait or as soon as it is clear there is none.
  const hasMe = !!me;
  const meRef = useRef(me);
  meRef.current = me;
  useEffect(() => {
    if (!explained) return;
    const run = ++suggestRun.current;
    setSuggesting(true);
    const load = () => void loadSuggestions(meRef.current).then(r => {
      if (!alive.current || run !== suggestRun.current) return;
      setSuggestions(r);
      setSuggesting(false);
    });
    if (hasMe || failure) { load(); return; }
    const timer = setTimeout(load, SUGGEST_WITHOUT_ME_MS);
    return () => clearTimeout(timer);
  }, [explained, hasMe, failure]);

  const placeName = usePlaceName(picked ?? me, picked?.name);
  const pickPlace = (p: Suggestion, name: string) => {
    const at = { lat: p.lat, lng: p.lng };
    setPicked({ ...at, id: p.id, name });
    map.current?.recenter(at);
  };

  const acceptExplanation = () => {
    kv().set(EXPLAINED, true);
    setExplained(true);
  };

  const sendOnce = () => {
    const at = picked ?? me;
    if (!at) return;
    // The name goes along only for a place chosen from the list; otherwise each phone looks it up itself.
    haptic('success');
    onSendOnce(locationText(at, false, null, picked?.name));
    if (placeName) rememberPlace(at, placeName);
    onClose();
  };

  const startLive = async () => {
    if (!me || !onStartLive || busy) return;
    setBusy(true);
    setError('');
    const r = await onStartLive(me, plan.id).catch(() => 'error' as const);
    if (!alive.current) return;
    setBusy(false);
    if (r === 'ok') { haptic('success'); onClose(); }
    else setError(r === 'already' ? t.loc_already : r === 'duration' ? t.loc_bad_duration : r === 'unavailable' ? t.loc_live_unavailable : r === 'insecure' ? t.loc_insecure : t.loc_live_failed);
  };


  const target = picked ?? me;
  const where = dragging ? t.loc_pinned : picked
    ? placeName ?? t.loc_pinned
    : placeName ?? (me ? t.loc_pinned : failure ? t.loc_unavailable : t.loc_finding);
  const near = !picked && me?.accuracy ? t.loc_accuracy.replace('{m}', String(Math.max(1, Math.round(me.accuracy)))) : '';

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <View style={{ flex: 1 }}>
        {target ? (
          <>
            <LeafletMap
              ref={map}
              initial={(me ?? picked)!}
              showMe={hasMe}
              mode="pick"
              onDrag={() => { haptic('select'); setDragging(true); }}
              onMoved={at => { setDragging(false); haptic('light'); setPicked(at); }}
              onReady={() => { if (meRef.current) map.current?.set(meRef.current); }}
              label={t.loc_map_label}
            />
            <CentrePin shown={!!picked || dragging} lifted={dragging} place={picked?.id} />
            <MapButton label={t.loc_recenter} onPress={() => { if (me) { setPicked(null); map.current?.recenter(me); } void find(true); }}>
              <LocateFixed size={22} color={picked ? c.textPrimary : c.primary} strokeWidth={2.2} />
            </MapButton>
          </>
        ) : !explained ? (
          <ScrollView contentContainerStyle={{ flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 32, paddingTop: insets.top + 64, gap: 12 }}>
            <Beacon Icon={MapPin} color={PLACE} />
            <Text style={{ color: c.textPrimary, fontSize: 20, fontWeight: '800', textAlign: 'center', marginTop: 18 }}>{t.loc_why_title}</Text>
            <Text style={{ color: c.textSecondary, textAlign: 'center', lineHeight: 21 }}>{t.loc_why_body}</Text>
            <Button title={t.loc_continue} onPress={acceptExplanation} style={{ alignSelf: 'stretch', marginTop: 8 }} />
          </ScrollView>
        ) : (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, paddingTop: insets.top + 56, gap: 12 }} accessibilityLiveRegion="polite">
            {failure ? (
              <>
                <Beacon Icon={MapPinOff} color="#8E8E93" still />
                <Text style={{ color: c.textPrimary, fontSize: 18, fontWeight: '700', textAlign: 'center', marginTop: 12 }}>
                  {failure === 'off' ? t.loc_off_title : failure === 'timeout' ? t.loc_timeout_title : t.loc_denied_title}
                </Text>
                <Text style={{ color: c.textSecondary, textAlign: 'center' }}>
                  {failure === 'off' ? t.loc_off_body : failure === 'timeout' ? t.loc_timeout_body : t.loc_denied_body}
                </Text>
                {failure === 'denied' || failure === 'timeout' ? (
                  <Button title={failure === 'denied' ? t.loc_allow : t.loc_retry} onPress={() => { setFailure(null); void find(); }} style={{ alignSelf: 'stretch' }} />
                ) : null}
                {failure !== 'timeout' ? (
                  <Button title={t.loc_open_settings} variant={failure === 'denied' ? 'secondary' : 'primary'} onPress={() => openLocationSettings(failure)} style={{ alignSelf: 'stretch' }} />
                ) : null}
              </>
            ) : (
              <>
                <Beacon Icon={Navigation} color={c.primary} />
                <Text style={{ color: c.textSecondary, marginTop: 18 }}>{t.loc_finding}</Text>
              </>
            )}
          </View>
        )}
      </View>
      <MapTop title={t.loc_share_title} closeLabel={t.loc_close} onClose={onClose} />

      <MapPanel>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: 16, paddingBottom: Math.max(insets.bottom, 12) }}>
          {explained ? (
            <View style={{ paddingHorizontal: 16, gap: 14 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }} accessible accessibilityLiveRegion="polite">
                <IconTile size={44} round={14} color={c.primary} glow>
                  {picked ? <MapPinCheck size={22} color="#FFFFFF" strokeWidth={2.2} /> : <MapPin size={22} color="#FFFFFF" strokeWidth={2.2} />}
                </IconTile>
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={2} style={{ color: c.textPrimary, fontSize: 16.5, fontWeight: '700' }}>{where}</Text>
                  {near ? <Text style={{ color: c.textSecondary, fontSize: 13, marginTop: 1 }}>{near}</Text> : null}
                </View>
              </View>
              <Button title={picked ? t.loc_send_selected : t.loc_send_current} onPress={sendOnce} disabled={!target || dragging} />
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 12 }}>
            {explained && onStartLive ? (
              <Choice Icon={Navigation} color={LIVE} title={t.loc_share_live} sub={t.loc_live_note} open={liveOpen && !!me} disabled={!me} onPress={() => { haptic('select'); setLiveOpen(o => !o); }} />
            ) : null}
            {onRequest ? (
              <Choice Icon={UserRoundSearch} color={PLACE} title={t.loc_request} sub={t.loc_request_sub} onPress={() => { haptic('success'); onRequest(); onClose(); }} />
            ) : null}
          </View>
          {explained && onStartLive && liveOpen && me ? (
            <Animated.View entering={FadeInDown.springify().damping(20).stiffness(230).mass(0.7)} style={{ marginHorizontal: 16, marginTop: 10, padding: 12, borderRadius: 20, backgroundColor: c.cardBg, gap: 12 }}>
              <LivePlanPicker
                plan={plan}
                custom={custom}
                onPlan={p => { setCustom(false); setPlan(p); setError(''); }}
                onCustom={p => { setCustom(true); setPlan(p); setError(''); }}
              />
              <Button title={t.loc_send_live.replace('{time}', formatClock(Date.now() + plan.ms, lang))} loading={busy} onPress={startLive} style={{ backgroundColor: '#14895C' }} />
            </Animated.View>
          ) : null}
          {error ? <Text accessibilityLiveRegion="polite" style={{ color: c.error, fontSize: 13, paddingHorizontal: 20, paddingTop: 8 }}>{error}</Text> : null}
          {explained ? <PlaceSuggestions data={suggestions} loading={suggesting} selectedId={picked?.id ?? null} onPick={pickPlace} /> : null}
        </ScrollView>
      </MapPanel>
    </View>
  );
}

/** Stays in the middle of the map. Lifts while the map moves under it and lands where it stops. */
function CentrePin({ shown, lifted, place }: { shown: boolean; lifted: boolean; place?: string }) {
  const up = useSharedValue(0);
  const seen = useSharedValue(0);
  useEffect(() => { seen.value = withTiming(shown ? 1 : 0, { duration: 140 }); }, [shown, seen]);
  useEffect(() => { up.value = lifted ? withSpring(1, SPRING.settle) : withSpring(0, SPRING.pop); }, [lifted, up]);
  // A place chosen from the list drops in as well.
  useEffect(() => { if (place) { up.value = 1.6; up.value = withSpring(0, SPRING.pop); } }, [place, up]);
  const pin = useAnimatedStyle(() => ({ opacity: seen.value, transform: [{ translateY: -16 * up.value }] }));
  const shade = useAnimatedStyle(() => ({ opacity: seen.value * (0.35 - 0.15 * Math.min(1, up.value)), transform: [{ scale: 1 + 0.5 * up.value }] }));
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: '50%', top: '50%' }}>
      <Animated.View style={[{ position: 'absolute', left: -6, top: -3, width: 12, height: 6, borderRadius: 3, backgroundColor: '#000' }, shade]} />
      <Animated.View style={[{ position: 'absolute', left: -14, top: -34 }, pin]}><Pin /></Animated.View>
    </View>
  );
}

function Beacon({ Icon, color, still }: { Icon: LucideIcon; color: string; still?: boolean }) {
  return (
    <View style={{ width: 80, height: 80 }}>
      {still ? null : <Waves size={80} color={color} times={12} />}
      <IconTile size={80} round={40} color={color} glow={!still}><Icon size={34} color="#FFFFFF" strokeWidth={2} /></IconTile>
    </View>
  );
}

function Choice({ Icon, color, title, sub, open, disabled, onPress }: { Icon: LucideIcon; color: string; title: string; sub: string; open?: boolean; disabled?: boolean; onPress: () => void }) {
  const c = useColors();
  const { p, handlers } = usePressValue();
  const turn = useSharedValue(0);
  useEffect(() => { turn.value = withSpring(open ? 1 : 0, SPRING.settle); }, [open, turn]);
  const icon = useAnimatedStyle(() => ({ transform: [{ scale: 1 + 0.12 * p.value }] }));
  const arrow = useAnimatedStyle(() => ({ transform: [{ rotate: `${180 * turn.value}deg` }] }));
  return (
    <Press
      scale={0.97}
      {...handlers}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${sub}`}
      accessibilityState={{ disabled: !!disabled, ...(open === undefined ? {} : { expanded: open }) }}
      style={{ flex: 1, borderRadius: 20, padding: 12, gap: 9, backgroundColor: c.cardBg, borderWidth: 1.5, borderColor: open ? color : 'transparent', opacity: disabled ? 0.5 : 1 }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Animated.View style={icon}><IconTile size={36} round={12} color={color}><Icon size={18} color="#FFFFFF" strokeWidth={2.2} /></IconTile></Animated.View>
        {open === undefined ? null : <Animated.View style={arrow}><ChevronDown size={18} color={c.textTertiary} /></Animated.View>}
      </View>
      <View>
        <Text style={{ color: c.textPrimary, fontSize: 14.5, fontWeight: '700' }}>{title}</Text>
        <Text style={{ color: c.textSecondary, fontSize: 12, lineHeight: 16, marginTop: 2 }}>{sub}</Text>
      </View>
    </Press>
  );
}

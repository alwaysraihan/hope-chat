import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Platform, Modal, ScrollView, Text, View } from 'react-native';
import Animated, { FadeIn, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { LocateFixed, MapPin, MapPinCheck, MapPinOff, Navigation, UserRoundSearch, type LucideIcon } from 'lucide-react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { createMMKV } from 'react-native-mmkv';
import { useColors } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import { useT } from '../../hooks/useT';
import { Button, Group, haptic, Row } from '../../ui';
import { IconTile } from '../../ui/IconTile';
import { Press, Segments, SPRING, Waves } from '../../ui/motion';
import { MapButton, MapPanel, MapTop } from './MapChrome';
import { skipWhileClosed } from '../../ui/skipWhileClosed';
import { usePlaceName } from '../../hooks/usePlaceName';
import { formatClock, locationText, type LatLng } from '../../services/location/geo';
import { followPosition, locate, openLocationSettings, type LocateFailure } from '../../services/location/locate';
import type { StartLiveResult } from '../../services/location/liveStore';
import { lastArea, rememberArea, rememberPlace } from '../../services/location/recentPlaces';
import { WIDE_AREA, areaOf, loadSuggestions, zoomFor, type Suggestion, type Suggestions } from '../../services/location/suggestions';
import { LIVE_PLANS, type LivePlan } from '../../services/v2/interactive';
import LivePlanPicker from './LivePlanPicker';
import PlaceSuggestions from './PlaceSuggestions';
import LeafletMap, { type MapHandle } from './MapView';
import { Pin } from './StaticMap';
import { useMyFace } from './useMyFace';

/** The explanation before the first permission request has been read on this phone (2: it now covers suggestions). */
const EXPLAINED = 'explained2';
/** Without a position by then, suggestions start from the account's or the connection's area. */
const SUGGEST_WITHOUT_ME_MS = 2_000;
let _kv: ReturnType<typeof createMMKV> | null = null;
const NO_PLACES: Suggestion[] = [];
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
  const face = useMyFace();
  const map = useRef<MapHandle>(null);
  const [explained, setExplained] = useState(() => kv().getBoolean(EXPLAINED) === true);
  const [me, setMe] = useState<LatLng | null>(null);
  const [picked, setPicked] = useState<(LatLng & { id?: string; name?: string; /** The account's place, put there by the app. */ auto?: boolean }) | null>(null);
  const pickedRef = useRef(picked);
  pickedRef.current = picked;
  /** The map is there from the start: where it last was, else the whole country. */
  const start = useRef(lastArea() ?? WIDE_AREA);
  const area = useRef(start.current);
  const [suggestions, setSuggestions] = useState<Suggestions | null>(null);
  const [suggesting, setSuggesting] = useState(false);
  const suggestRun = useRef(0);
  const [failure, setFailure] = useState<LocateFailure | null>(null);
  const [tab, setTab] = useState<'place' | 'live'>('place');
  const live = tab === 'live';
  const [plan, setPlan] = useState<LivePlan>(LIVE_PLANS[0]!);
  const [custom, setCustom] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [dragging, setDragging] = useState(false);
  const locating = useRef(false);
  const alive = useRef(true);
  const draggingRef = useRef(dragging);
  draggingRef.current = dragging;
  const meRef = useRef(me);
  meRef.current = me;
  const failureRef = useRef(failure);
  failureRef.current = failure;

  /** `ask` false: look again without Android's permission dialog. */
  const find = useCallback(async (move = false, ask = true) => {
    if (locating.current) return null;
    locating.current = true;
    const r = await locate(ask);
    locating.current = false;
    if (!alive.current) return null;
    if (r.ok) {
      const first = !meRef.current;
      setFailure(null);
      setMe(r.coords);
      rememberArea({ ...areaOf(r.coords), radiusKm: 2 });
      map.current?.set(r.coords);
      // The real position replaces the stand-in, never a place the person chose.
      if (move || (first && (!pickedRef.current || pickedRef.current.auto) && !draggingRef.current)) { setPicked(null); map.current?.recenter(r.coords); }
    } else if (ask || r.reason !== 'denied') setFailure(r.reason);
    return r.ok ? null : r.reason;
  }, []);
  /** Always asks first. Settings opens by itself only when Android no longer shows its question. */
  const retry = useCallback(async () => {
    const before = failureRef.current;
    setFailure(null);
    if ((await find()) === 'blocked' && before === 'denied' && Platform.OS === 'android') openLocationSettings('blocked');
  }, [find]);

  useEffect(() => {
    alive.current = true;
    // Back from Settings: try again. Never with the dialog: closing it also brings the app back, and a second "no"
    // would make Android stop asking for good.
    const again = () => { if (failureRef.current) void find(false, false); };
    const sub = AppState.addEventListener('change', s => { if (s === 'active') again(); });
    // Location can be switched on from the quick settings, which does not count as leaving the app.
    const timer = setInterval(() => { if (failureRef.current === 'off' && AppState.currentState === 'active') again(); }, 2_500);
    return () => { alive.current = false; sub.remove(); clearInterval(timer); };
  }, [find]);

  // The first position is quick but can be rough, or a minute old: better ones follow while this is open.
  const found = !!me;
  useEffect(() => (found ? followPosition(at => { setMe(at); map.current?.set(at); }) : undefined), [found]);

  // Nothing asks for the location until the reason for it has been shown once.
  useEffect(() => { if (explained) void find(); }, [explained, find]);

  // Once with the phone's position; without one, after a short wait or as soon as it is clear there is none.
  const hasMe = !!me;
  useEffect(() => {
    if (!explained) return;
    const run = ++suggestRun.current;
    setSuggesting(true);
    const load = () => void loadSuggestions(meRef.current).then(r => {
      if (!alive.current || run !== suggestRun.current) return;
      setSuggestions(r);
      setSuggesting(false);
      if (!r.center || meRef.current) return;
      area.current = r.center;
      rememberArea(r.center);
      if (pickedRef.current || draggingRef.current) return;
      map.current?.recenter(r.center, zoomFor(r.center.radiusKm));
      // The account's own place can be sent as it is. A connection only gives an area, so there the person chooses.
      if (r.source === 'account' && r.center.exact) setPicked({ lat: r.center.lat, lng: r.center.lng, id: 'account', auto: true });
    });
    if (hasMe || failure) { load(); return; }
    const timer = setTimeout(load, SUGGEST_WITHOUT_ME_MS);
    return () => clearTimeout(timer);
  }, [explained, hasMe, failure]);

  const shownPlaces = suggestions?.places ?? NO_PLACES;
  useEffect(() => { map.current?.places(shownPlaces); }, [shownPlaces]);
  // The page loads later than the answers: bring it up to date once it is there.
  const syncRef = useRef(() => {});
  syncRef.current = () => {
    map.current?.places(shownPlaces);
    if (me) map.current?.set(me);
    if (picked && !picked.auto) map.current?.recenter(picked);
    else if (me) map.current?.recenter(me);
    else map.current?.recenter(area.current, zoomFor(area.current.radiusKm));
  };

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
    // A chosen place always carries a name: that is how the other phone knows it is not where I am.
    // For my own position each phone looks the name up itself.
    haptic('success');
    onSendOnce(locationText(at, false, null, picked ? picked.name ?? placeName ?? 'Pinned place' : null));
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
  const HeadIcon = live ? Navigation : picked ? MapPinCheck : MapPin;
  // A live share always follows the person, so a chosen place is put aside.
  const chooseTab = (next: 'place' | 'live') => {
    setTab(next);
    setError('');
    setDragging(false);
    if (next === 'live') { setPicked(null); if (me) map.current?.recenter(me); }
  };
  const where = dragging ? t.loc_pinned : picked
    ? placeName ?? t.loc_pinned
    : placeName ?? (me ? t.loc_pinned : t.loc_choose);
  const near = !picked && me?.accuracy ? t.loc_accuracy.replace('{m}', String(Math.max(1, Math.round(me.accuracy)))) : dragging ? '' : picked?.auto ? t.loc_saved_here : target ? '' : t.loc_choose_sub;

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <View style={{ flex: 1 }}>
        {explained ? (
          <>
            <LeafletMap
              ref={map}
              initial={start.current}
              zoom={zoomFor(start.current.radiusKm)}
              showMe={false}
              face={face}
              mode="pick"
              onDrag={() => { if (!live) { haptic('select'); setDragging(true); } }}
              onMoved={at => { if (live) return; setDragging(false); haptic('light'); setPicked(at); }}
              onPlace={i => { const p = shownPlaces[i]; if (p && !live) { haptic('select'); pickPlace(p, lang === 'bn' && p.nameBn ? p.nameBn : p.name); } }}
              onReady={() => syncRef.current()}
              label={t.loc_map_label}
            />
            <CentrePin shown={!live && (!!picked || dragging)} lifted={dragging} place={picked?.id} />
            <MapButton label={t.loc_recenter} onPress={() => { if (me) { setPicked(null); map.current?.recenter(me); } void find(true); }}>
              <LocateFixed size={22} color={c.textPrimary} strokeWidth={2.2} />
            </MapButton>
          </>
        ) : (
          <ScrollView contentContainerStyle={{ flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 32, paddingTop: insets.top + 64, gap: 12 }}>
            <Beacon Icon={MapPin} color={c.primary} />
            <Text style={{ color: c.textPrimary, fontSize: 20, fontWeight: '800', textAlign: 'center', marginTop: 18 }}>{t.loc_why_title}</Text>
            <Text style={{ color: c.textSecondary, textAlign: 'center', lineHeight: 21 }}>{t.loc_why_body}</Text>
            <Button title={t.loc_continue} onPress={acceptExplanation} style={{ alignSelf: 'stretch', marginTop: 8 }} />
          </ScrollView>
        )}
      </View>
      <MapTop title={t.loc_share_title} closeLabel={t.loc_close} onClose={onClose} />

      <MapPanel>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: 16, paddingBottom: Math.max(insets.bottom, 12) }}>
          {explained && onStartLive ? (
            <Segments
              value={tab}
              onChange={chooseTab}
              items={[{ key: 'place', label: t.loc_location }, { key: 'live', label: t.loc_live }]}
            />
          ) : null}
          {explained ? (
            // One thing at a time: each tab has its own details and exactly one main button.
            <Animated.View key={tab} entering={FadeIn.duration(180)} style={{ paddingHorizontal: 16, paddingTop: 12, gap: 16 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }} accessible accessibilityLiveRegion="polite">
                <IconTile size={44} round={14} color={c.primary}>
                  <HeadIcon size={22} color="#FFFFFF" strokeWidth={2.2} />
                </IconTile>
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={2} style={{ color: c.textPrimary, fontSize: 16.5, fontWeight: '700' }}>{live ? t.loc_share_live : where}</Text>
                  {live || near ? <Text style={{ color: c.textSecondary, fontSize: 13, marginTop: 1 }}>{!live ? near : me ? t.loc_live_note : t.loc_live_needs}</Text> : null}
                </View>
              </View>
              {me ? null : (
                <NoPosition
                  failure={failure}
                  onRetry={retry}
                />
              )}
              {live ? (
                <LivePlanPicker
                  plan={plan}
                  custom={custom}
                  onPlan={p => { setCustom(false); setPlan(p); setError(''); }}
                  onCustom={p => { setCustom(true); setPlan(p); setError(''); }}
                />
              ) : null}
              {error ? <Text accessibilityLiveRegion="polite" style={{ color: c.error, fontSize: 13 }}>{error}</Text> : null}
              {live ? (
                <Button title={t.loc_send_live.replace('{time}', formatClock(Date.now() + plan.ms, lang))} loading={busy} disabled={!me} onPress={startLive} />
              ) : (
                <Button title={me && !picked ? t.loc_send_current : t.loc_send_selected} onPress={sendOnce} disabled={!target || dragging} />
              )}
            </Animated.View>
          ) : null}
          {onRequest && !live ? (
            <Group style={{ marginHorizontal: 16, marginTop: 14 }}>
              <Row first icon={<UserRoundSearch size={18} color={c.primary} strokeWidth={2.2} />} iconBg={`${c.primary}1F`} title={t.loc_request} subtitle={t.loc_request_sub} onPress={() => { haptic('success'); onRequest(); onClose(); }} />
            </Group>
          ) : null}
          {explained && !live ? <PlaceSuggestions data={suggestions} loading={suggesting} selectedId={picked?.id ?? null} onPick={pickPlace} /> : null}
        </ScrollView>
      </MapPanel>
    </View>
  );
}

/** One quiet line about the phone's own position. The map and the places work without it. */
function NoPosition({ failure, onRetry }: { failure: LocateFailure | null; onRetry: () => void }) {
  const c = useColors();
  const t = useT();
  const retry = failure === 'denied' || failure === 'timeout';
  return (
    <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, borderRadius: 16, paddingLeft: 14, paddingRight: 6, backgroundColor: c.surface2 }}>
      {failure ? <MapPinOff size={18} color={c.textSecondary} strokeWidth={2.2} /> : <ActivityIndicator size="small" color={c.textSecondary} />}
      <Text style={{ flex: 1, fontSize: 13.5, color: c.textSecondary, paddingVertical: 8 }}>
        {!failure ? t.loc_finding : failure === 'off' ? t.loc_off_title : failure === 'timeout' ? t.loc_timeout_title : t.loc_denied_title}
      </Text>
      {failure ? (
        <Press
          onPress={retry ? onRetry : () => openLocationSettings(failure)}
          accessibilityRole="button"
          style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 10 }}
        >
          <Text style={{ fontSize: 14, fontWeight: '700', color: c.primary }}>{failure === 'denied' ? t.loc_allow : retry ? t.loc_retry : t.loc_open_settings}</Text>
        </Press>
      ) : null}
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

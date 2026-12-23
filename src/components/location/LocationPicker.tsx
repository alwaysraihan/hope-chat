import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { ChevronRight, LocateFixed, MapPin, MapPinOff, Radio, X } from 'lucide-react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { createMMKV } from 'react-native-mmkv';
import { useColors } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import { useT } from '../../hooks/useT';
import { Button } from '../../ui';
import { skipWhileClosed } from '../../ui/skipWhileClosed';
import { coordsText, formatClock, locationText, type LatLng } from '../../services/location/geo';
import { locate, openLocationSettings, type LocateFailure } from '../../services/location/locate';
import type { StartLiveResult } from '../../services/location/liveStore';
import { LIVE_PLANS, type LivePlan } from '../../services/v2/interactive';
import LeafletMap, { type MapHandle } from './MapView';
import { Pin } from './StaticMap';

/** The explanation before the first permission request has been read on this phone. */
let _kv: ReturnType<typeof createMMKV> | null = null;
const kv = () => (_kv ??= createMMKV({ id: 'hc-location' }));

type Props = {
  visible: boolean;
  onClose: () => void;
  onSendOnce: (text: string) => void;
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

function PickerBody({ onClose, onSendOnce, onStartLive }: Props) {
  const c = useColors();
  const t = useT();
  const { lang } = useLanguage();
  const insets = useSafeAreaInsets();
  const map = useRef<MapHandle>(null);
  const [explained, setExplained] = useState(() => kv().getBoolean('explained') === true);
  const [me, setMe] = useState<LatLng | null>(null);
  const [picked, setPicked] = useState<LatLng | null>(null);
  const [failure, setFailure] = useState<LocateFailure | null>(null);
  const [liveOpen, setLiveOpen] = useState(false);
  const [plan, setPlan] = useState<LivePlan['id']>('15m');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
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

  const acceptExplanation = () => {
    kv().set('explained', true);
    setExplained(true);
  };

  const sendOnce = () => {
    const at = picked ?? me;
    if (!at) return;
    onSendOnce(locationText(at));
    onClose();
  };

  const startLive = async () => {
    if (!me || !onStartLive || busy) return;
    setBusy(true);
    setError('');
    const r = await onStartLive(me, plan).catch(() => 'error' as const);
    if (!alive.current) return;
    setBusy(false);
    if (r === 'ok') onClose();
    else setError(r === 'already' ? t.loc_already : r === 'unavailable' ? t.loc_live_unavailable : r === 'insecure' ? t.loc_insecure : t.loc_live_failed);
  };

  const planLabel: Record<LivePlan['id'], string> = { '15m': t.loc_15m, '1h': t.loc_1h, '8h': t.loc_8h };
  const ms = LIVE_PLANS.find(p => p.id === plan)!.ms;

  const row = (icon: React.ReactNode, title: string, sub: string, onPress: () => void, disabled: boolean, chevron = false) => (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${sub}`}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingVertical: 12, opacity: disabled ? 0.5 : pressed ? 0.7 : 1 })}
    >
      <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center' }}>{icon}</View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: c.textPrimary, fontSize: 16, fontWeight: '600' }}>{title}</Text>
        <Text style={{ color: c.textSecondary, fontSize: 13, marginTop: 2 }}>{sub}</Text>
      </View>
      {chevron ? <ChevronRight size={18} color={c.textSecondary} /> : null}
    </Pressable>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingTop: insets.top + 4, paddingBottom: 6, paddingHorizontal: 8 }}>
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t.loc_close} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <X size={22} color={c.textPrimary} />
        </Pressable>
        <Text accessibilityRole="header" style={{ flex: 1, textAlign: 'center', marginRight: 44, fontSize: 17, fontWeight: '700', color: c.textPrimary }}>{t.loc_share_title}</Text>
      </View>

      <View style={{ flex: 1 }}>
        {me ? (
          <>
            <LeafletMap ref={map} initial={me} mode="pick" onMoved={setPicked} label={t.loc_map_label} />
            {picked ? <View pointerEvents="none" style={{ position: 'absolute', left: '50%', top: '50%', marginLeft: -14, marginTop: -34 }}><Pin /></View> : null}
            <Pressable
              onPress={() => { setPicked(null); map.current?.recenter(me); void find(true); }}
              accessibilityRole="button"
              accessibilityLabel={t.loc_recenter}
              style={{ position: 'absolute', right: 14, bottom: 26, width: 46, height: 46, borderRadius: 23, backgroundColor: c.cardBg, alignItems: 'center', justifyContent: 'center', elevation: 4, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 6, shadowOffset: { width: 0, height: 2 } }}
            >
              <LocateFixed size={22} color={c.primary} />
            </Pressable>
          </>
        ) : !explained ? (
          <ScrollView contentContainerStyle={{ flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 12 }}>
            <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center' }}>
              <MapPin size={32} color={c.primary} />
            </View>
            <Text style={{ color: c.textPrimary, fontSize: 18, fontWeight: '700', textAlign: 'center' }}>{t.loc_why_title}</Text>
            <Text style={{ color: c.textSecondary, textAlign: 'center', lineHeight: 21 }}>{t.loc_why_body}</Text>
            <Button title={t.loc_continue} onPress={acceptExplanation} style={{ alignSelf: 'stretch' }} />
          </ScrollView>
        ) : (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 12 }} accessibilityLiveRegion="polite">
            {failure ? (
              <>
                <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center' }}>
                  <MapPinOff size={32} color={c.primary} />
                </View>
                <Text style={{ color: c.textPrimary, fontSize: 18, fontWeight: '700', textAlign: 'center' }}>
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
                <ActivityIndicator color={c.primary} />
                <Text style={{ color: c.textSecondary }}>{t.loc_finding}</Text>
              </>
            )}
          </View>
        )}
      </View>

      {explained ? <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ paddingTop: 6, paddingBottom: Math.max(insets.bottom, 12) }}>
        {onStartLive ? (
          <>
            {row(<Radio size={22} color="#fff" />, t.loc_share_live, t.loc_live_note, () => setLiveOpen(o => !o), !me, true)}
            {liveOpen && me ? (
              <View style={{ paddingHorizontal: 20, paddingBottom: 12, gap: 10 }}>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {LIVE_PLANS.map(p => {
                    const on = plan === p.id;
                    return (
                      <Pressable
                        key={p.id}
                        onPress={() => setPlan(p.id)}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: on }}
                        style={{ flex: 1, minHeight: 44, borderRadius: 14, borderWidth: 1.5, borderColor: on ? c.primary : c.surface2, backgroundColor: on ? 'rgba(255,78,140,0.12)' : c.surface2, alignItems: 'center', justifyContent: 'center' }}
                      >
                        <Text style={{ color: on ? c.primary : c.textPrimary, fontWeight: '700', fontSize: 13 }}>{planLabel[p.id]}</Text>
                      </Pressable>
                    );
                  })}
                </View>
                <Button title={t.loc_send_live.replace('{time}', formatClock(Date.now() + ms, lang))} loading={busy} onPress={startLive} />
              </View>
            ) : null}
          </>
        ) : null}
        {error ? <Text accessibilityLiveRegion="polite" style={{ color: c.error, fontSize: 13, paddingHorizontal: 20, paddingBottom: 6 }}>{error}</Text> : null}
        {row(
          <MapPin size={22} color="#fff" />,
          picked ? t.loc_send_selected : t.loc_send_current,
          picked ? coordsText(picked) : me?.accuracy ? t.loc_accuracy.replace('{m}', String(Math.max(1, Math.round(me.accuracy)))) : me ? coordsText(me) : t.loc_finding,
          sendOnce,
          !(picked ?? me),
        )}
      </ScrollView> : null}
    </View>
  );
}

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Hand, MapPin } from 'lucide-react-native';
import { useColors } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import { useT } from '../../hooks/useT';
import { formatClock, openPosition, parseLocationText, type LatLng } from '../../services/location/geo';
import { usePlaceName } from '../../hooks/usePlaceName';
import { stopLive, useLiveShare } from '../../services/location/liveStore';
import { Dialog } from '../AppDialog';
import { Toast } from '../Toast';
import LocationViewer from './LocationViewer';
import StaticMap from './StaticMap';
import { useOpenMessageMenu } from '../message/Reaction';

const W = 250;
const H = 140;

type Common = { isOwn: boolean; onLongPress?: () => void };

function Card({ coords, title, lines, live, isOwn, onPress, onLongPress, onStop }: Common & {
  coords: LatLng | null; title: string; lines: string[]; live?: boolean; onPress: () => void; onStop?: () => void;
}) {
  const c = useColors();
  const t = useT();
  // The card takes the touch, so it opens the message menu itself (forward, unsend).
  const openMenu = useOpenMessageMenu();
  return (
    <View style={{ width: W, borderRadius: 18, overflow: 'hidden', backgroundColor: c.cardBg, alignSelf: isOwn ? 'flex-end' : 'flex-start', borderWidth: 1, borderColor: c.hairline }}>
      <Pressable onPress={onPress} onLongPress={onLongPress ?? openMenu ?? undefined} delayLongPress={350} disabled={!coords} accessibilityRole="button" accessibilityLabel={[title, ...lines, t.loc_tap_open].join('. ')}>
        {coords ? <StaticMap coords={coords} width={W} height={H} /> : null}
        <View style={{ paddingHorizontal: 12, paddingVertical: 10, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            {live ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#FF4E8C' }} /> : <MapPin size={15} color={c.textPrimary} />}
            <Text style={{ flex: 1, color: c.textPrimary, fontWeight: '700', fontSize: 14 }}>{title}</Text>
          </View>
          {lines.map(line => <Text key={line} style={{ color: c.textSecondary, fontSize: 12.5 }}>{line}</Text>)}
        </View>
      </Pressable>
      {onStop ? (
        <Pressable onPress={onStop} accessibilityRole="button" style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center', borderTopWidth: 1, borderTopColor: c.hairline }}>
          <Text style={{ color: c.error, fontWeight: '700' }}>{t.loc_stop}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** A one-time location. */
export function LocationBubble({ coords, label, ...common }: Common & { coords: LatLng | null; label?: string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const title = t.loc_location;
  const place = usePlaceName(coords, label);
  return (
    <>
      <Card {...common} coords={coords} title={title} lines={[place || (coords ? t.loc_pinned : t.loc_unavailable)]} onPress={() => setOpen(true)} />
      {coords && open ? <LocationViewer visible onClose={() => setOpen(false)} coords={coords} title={title} detail={place ?? undefined} name={place ?? undefined} /> : null}
    </>
  );
}

/** "Share your location?": the other person answers with a reply; the one who asked just sees that they did. */
export function LocationRequestBubble({ isOwn, name, onAnswer }: { isOwn: boolean; name: string; onAnswer?: () => void }) {
  const c = useColors();
  const t = useT();
  const openMenu = useOpenMessageMenu();
  const title = isOwn ? t.loc_request_sent : t.loc_request_from.replace('{name}', name);
  return (
    <View style={{ width: W, borderRadius: 18, overflow: 'hidden', backgroundColor: c.cardBg, alignSelf: isOwn ? 'flex-end' : 'flex-start', borderWidth: 1, borderColor: c.hairline }}>
      <Pressable
        onPress={onAnswer}
        onLongPress={openMenu ?? undefined}
        delayLongPress={350}
        accessibilityRole={onAnswer ? 'button' : 'text'}
        accessibilityLabel={onAnswer ? `${title}. ${t.loc_request_answer}` : `${title}. ${t.loc_request_waiting}`}
        style={{ padding: 14, gap: 12 }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,78,140,0.12)', alignItems: 'center', justifyContent: 'center' }}>
            <Hand size={20} color={c.primary} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ color: c.textPrimary, fontWeight: '700', fontSize: 14, lineHeight: 19 }}>{title}</Text>
            <Text style={{ color: c.textSecondary, fontSize: 12.5, lineHeight: 17 }}>{isOwn ? t.loc_request_waiting : t.loc_request_choice}</Text>
          </View>
        </View>
        {onAnswer ? (
          <View style={{ minHeight: 42, borderRadius: 21, backgroundColor: c.primary, flexDirection: 'row', gap: 7, alignItems: 'center', justifyContent: 'center' }}>
            <MapPin size={16} color="#fff" />
            <Text style={{ color: '#fff', fontWeight: '700', fontSize: 14 }}>{t.loc_request_answer}</Text>
          </View>
        ) : null}
      </Pressable>
    </View>
  );
}

/** A live share: follows position updates until it is stopped or runs out. */
export function LiveLocationBubble({ chatId, messageId, text, meta, ...common }: Common & {
  chatId: string; messageId: string; text: string; meta?: Record<string, unknown>;
}) {
  const t = useT();
  const { lang } = useLanguage();
  const [open, setOpen] = useState(false);
  const parsed = useMemo(() => parseLocationText(text), [text]);
  const live = useLiveShare(chatId, messageId, meta);
  const received = useRef<{ at: number; pos: LatLng } | null>(null);
  const next = useMemo(
    () => (parsed && live.update ? openPosition(live.update, parsed.key) : null),
    [parsed, live.update],
  );
  if (next && live.update) received.current = { at: live.update.at, pos: next };
  const coords: LatLng | null = live.own ?? received.current?.pos ?? (parsed ? { lat: parsed.lat, lng: parsed.lng } : null);

  // "Updated N min ago" moves on by itself.
  const [, setTick] = useState(0);
  useEffect(() => {
    if (live.ended) return;
    const timer = setInterval(() => setTick(n => n + 1), 30_000);
    return () => clearInterval(timer);
  }, [live.ended]);

  const title = live.ended ? t.loc_live_ended : t.loc_live;
  const lines: string[] = [];
  if (!live.ended && live.expiresAt) lines.push(t.loc_live_until.replace('{time}', formatClock(live.expiresAt, lang)));
  if (!live.ended && !live.unknown && common.isOwn && !live.sending) lines.push(t.loc_not_updating);
  if (!live.ended && common.isOwn && live.sending) lines.push(t.loc_live_note);
  if (!live.ended && !common.isOwn && received.current) {
    const min = Math.floor((Date.now() - received.current.at) / 60_000);
    lines.push(min < 1 ? t.loc_updated_now : t.loc_updated_min.replace('{n}', String(min)));
  }
  if (!coords) lines.push(t.loc_unavailable);

  const shareId = live.shareId;
  const stop = !live.ended && common.isOwn && shareId
    ? () => Dialog.alert(t.loc_stop_q, t.loc_stop_body, [
        { text: t.loc_stop, style: 'destructive', onPress: () => { void stopLive(chatId, shareId).then(ok => { if (!ok) Toast.error(t.loc_stop_failed); }); } },
        { text: t.loc_cancel, style: 'cancel' },
      ])
    : undefined;

  return (
    <>
      <Card {...common} coords={coords} title={title} lines={lines} live={!live.ended && !live.unknown} onPress={() => setOpen(true)} onStop={stop} />
      {coords && open ? (
        <LocationViewer visible onClose={() => setOpen(false)} coords={coords} title={title} detail={lines[0]} onStop={stop ? () => { setOpen(false); setTimeout(stop, 400); } : undefined} />
      ) : null}
    </>
  );
}

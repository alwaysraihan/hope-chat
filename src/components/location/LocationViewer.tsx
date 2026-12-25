import React, { useEffect, useRef } from 'react';
import { Modal, Text, View } from 'react-native';
import { LocateFixed, MapPin, Navigation } from 'lucide-react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '../../context/ThemeContext';
import { useT } from '../../hooks/useT';
import { Button } from '../../ui';
import { IconTile } from '../../ui/IconTile';
import { MapButton, MapPanel, MapTop } from './MapChrome';
import { type LatLng } from '../../services/location/geo';
import type { Face } from '../../services/location/mapHtml';
import LeafletMap, { type MapHandle } from './MapView';
import { openInMaps } from './openMaps';

type Props = { visible: boolean; onClose: () => void; coords: LatLng; title: string; detail?: string; name?: string; /** Moving now. */ live?: boolean; onStop?: () => void; /** Whose position it is. Absent for a place. */ face?: Face | null };

export default function LocationViewer(props: Props) {
  return (
    <Modal visible={props.visible} animationType="slide" onRequestClose={props.onClose} statusBarTranslucent navigationBarTranslucent>
      <SafeAreaProvider>{props.visible ? <ViewerBody {...props} /> : null}</SafeAreaProvider>
    </Modal>
  );
}

function ViewerBody({ onClose, coords, title, detail, name, live, onStop, face }: Props) {
  const c = useColors();
  const t = useT();
  const insets = useSafeAreaInsets();
  const map = useRef<MapHandle>(null);
  const latest = useRef(coords);
  latest.current = coords;
  useEffect(() => { map.current?.set(coords, true); }, [coords.lat, coords.lng, coords.accuracy]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <View style={{ flex: 1 }}>
        <LeafletMap ref={map} initial={coords} mode="view" live={live} face={face} label={t.loc_map_label} onReady={() => map.current?.set(latest.current, true)} />
        <MapButton label={t.loc_recenter} onPress={() => map.current?.recenter(coords)}>
          <LocateFixed size={22} color={c.primary} strokeWidth={2.2} />
        </MapButton>
      </View>
      <MapTop title={title} closeLabel={t.loc_close} onClose={onClose} />
      <MapPanel>
        <View style={{ paddingHorizontal: 16, paddingTop: 18, paddingBottom: Math.max(insets.bottom, 16), gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }} accessible>
            <IconTile size={44} round={14} color={live ? '#1FB37A' : '#0A84FF'} glow>
              {live ? <Navigation size={21} color="#FFFFFF" strokeWidth={2.2} /> : <MapPin size={22} color="#FFFFFF" strokeWidth={2.2} />}
            </IconTile>
            <View style={{ flex: 1 }}>
              <Text numberOfLines={2} style={{ color: c.textPrimary, fontSize: 16.5, fontWeight: '700' }}>{name ?? title}</Text>
              {detail && detail !== name ? <Text style={{ color: c.textSecondary, fontSize: 13, marginTop: 1 }}>{detail}</Text> : null}
            </View>
          </View>
          <Button title={t.loc_open_maps} onPress={() => openInMaps(coords, t.loc_open_maps, t.loc_cancel, name ?? t.loc_pinned)} />
          {onStop ? <Button title={t.loc_stop} variant="secondary" onPress={onStop} /> : null}
        </View>
      </MapPanel>
    </View>
  );
}

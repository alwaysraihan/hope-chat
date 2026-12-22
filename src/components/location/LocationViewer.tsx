import React, { useEffect, useRef } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { LocateFixed, X } from 'lucide-react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '../../context/ThemeContext';
import { useT } from '../../hooks/useT';
import { Button } from '../../ui';
import { coordsText, type LatLng } from '../../services/location/geo';
import LeafletMap, { type MapHandle } from './MapView';
import { openInMaps } from './openMaps';

type Props = { visible: boolean; onClose: () => void; coords: LatLng; title: string; detail?: string; onStop?: () => void };

export default function LocationViewer(props: Props) {
  return (
    <Modal visible={props.visible} animationType="slide" onRequestClose={props.onClose} statusBarTranslucent navigationBarTranslucent>
      <SafeAreaProvider>{props.visible ? <ViewerBody {...props} /> : null}</SafeAreaProvider>
    </Modal>
  );
}

function ViewerBody({ onClose, coords, title, detail, onStop }: Props) {
  const c = useColors();
  const t = useT();
  const insets = useSafeAreaInsets();
  const map = useRef<MapHandle>(null);
  const latest = useRef(coords);
  latest.current = coords;
  useEffect(() => { map.current?.set(coords, true); }, [coords.lat, coords.lng, coords.accuracy]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingTop: insets.top + 4, paddingBottom: 6, paddingHorizontal: 8 }}>
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t.loc_close} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <X size={22} color={c.textPrimary} />
        </Pressable>
        <Text numberOfLines={1} accessibilityRole="header" style={{ flex: 1, textAlign: 'center', marginRight: 44, fontSize: 17, fontWeight: '700', color: c.textPrimary }}>{title}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <LeafletMap ref={map} initial={coords} mode="view" label={t.loc_map_label} onReady={() => map.current?.set(latest.current, true)} />
        <Pressable
          onPress={() => map.current?.recenter(coords)}
          accessibilityRole="button"
          accessibilityLabel={t.loc_recenter}
          style={{ position: 'absolute', right: 14, bottom: 26, width: 46, height: 46, borderRadius: 23, backgroundColor: c.cardBg, alignItems: 'center', justifyContent: 'center', elevation: 4, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 6, shadowOffset: { width: 0, height: 2 } }}
        >
          <LocateFixed size={22} color={c.primary} />
        </Pressable>
      </View>
      <View style={{ paddingHorizontal: 20, paddingTop: 14, paddingBottom: Math.max(insets.bottom, 16), gap: 10 }}>
        {detail ? <Text style={{ color: c.textPrimary, fontSize: 15, fontWeight: '600' }}>{detail}</Text> : null}
        <Text selectable style={{ color: c.textSecondary, fontSize: 13 }}>{coordsText(coords)}</Text>
        <Button title={t.loc_open_maps} onPress={() => openInMaps(coords, t.loc_open_maps, t.loc_cancel)} />
        {onStop ? <Button title={t.loc_stop} variant="secondary" onPress={onStop} /> : null}
      </View>
    </View>
  );
}

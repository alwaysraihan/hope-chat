import { Linking, Platform } from 'react-native';
import { Dialog } from '../AppDialog';
import { appleMapsUrl, googleMapsUrl, type LatLng } from '../../services/location/geo';

export function openInMaps(c: LatLng, title: string, cancel: string, name: string) {
  const open = (url: string) => void Linking.openURL(url).catch(() => undefined);
  if (Platform.OS === 'android') {
    const at = `${c.lat.toFixed(5)},${c.lng.toFixed(5)}`;
    void Linking.openURL(`geo:${at}?q=${at}(${encodeURIComponent(name)})`).catch(() => open(googleMapsUrl(c)));
    return;
  }
  Dialog.alert(title, undefined, [
    { text: 'Apple Maps', onPress: () => open(appleMapsUrl(c, name)) },
    { text: 'Google Maps', onPress: () => open(googleMapsUrl(c)) },
    { text: cancel, style: 'cancel' },
  ]);
}

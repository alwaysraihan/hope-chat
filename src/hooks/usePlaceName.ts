import { useEffect, useState } from 'react';
import { cachedPlaceName, geocodeKey, reverseGeocode } from '../services/geocode';
import type { LatLng } from '../services/location/geo';

/** The place's name from this phone's own geocoder; null while looking or when there is none. */
export function usePlaceName(coords: LatLng | null, label?: string): string | null {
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
  return found?.key === key ? found.name : cachedPlaceName(coords.lat, coords.lng);
}

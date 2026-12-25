import React, { forwardRef, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';
import type { ShouldStartLoadRequest, WebViewMessageEvent } from 'react-native-webview/lib/WebViewTypes';
import { useAppTheme } from '../../context/ThemeContext';
import { useT } from '../../hooks/useT';
import { Button } from '../../ui';
import { parseMapMessage, type LatLng } from '../../services/location/geo';
import { ATTRIBUTION_URL, MAP_BASE_URL, isMapPage, mapHtml, type Face } from '../../services/location/mapHtml';

export type MapHandle = { set: (c: LatLng, follow?: boolean) => void; recenter: (c: LatLng, zoom?: number) => void; places: (list: LatLng[]) => void };

/** Leaflet map. `initial` is read once; later positions go through the ref. */
const LeafletMap = forwardRef<MapHandle, { initial: LatLng; mode: 'pick' | 'view'; onMoved?: (c: LatLng) => void; onReady?: () => void; label: string; /** False: `initial` is a place, not where the person is. */ showMe?: boolean; /** The finger started moving the map; `onMoved` follows when it stops. */ onDrag?: () => void; /** The pin sends out waves. */ live?: boolean; /** Read once: the person is the marker instead of a dot or a pin. */ face?: Face | null; /** Read once. */ zoom?: number; /** A place dot was tapped: its index in `places`. */ onPlace?: (index: number) => void }>(
  function LeafletMap({ initial, mode, onMoved, onReady, label, showMe = true, onDrag, live = false, face = null, zoom = 16, onPlace }, ref) {
    const { isDark, colors } = useAppTheme();
    const t = useT();
    const web = useRef<WebView<object>>(null);
    const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
    const [attempt, setAttempt] = useState(0);
    const first = useRef(initial);
    const firstShowsMe = useRef(showMe);
    const firstFace = useRef(face);
    const firstZoom = useRef(zoom);
    const source = useMemo(() => ({ html: mapHtml(first.current, mode, isDark, firstShowsMe.current, live, firstFace.current, firstZoom.current), baseUrl: MAP_BASE_URL }), [mode, isDark, live]);

    useImperativeHandle(ref, () => ({
      set: (c, follow) => web.current?.injectJavaScript(`window.hc&&window.hc.set(${Number(c.lat)},${Number(c.lng)},${Number(c.accuracy) || 0},${!!follow});true;`),
      recenter: (c, z = 16) => web.current?.injectJavaScript(`window.hc&&window.hc.recenter(${Number(c.lat)},${Number(c.lng)},${Number(z)});true;`),
      places: list => web.current?.injectJavaScript(`window.hc&&window.hc.places(${JSON.stringify(list.map(p => [Number(p.lat), Number(p.lng)]))});true;`),
    }), []);

    return (
      <View style={{ flex: 1 }} accessibilityLabel={label}>
        <WebView<object>
          key={attempt}
          ref={web}
          source={source}
          // '*' on purpose: a URL outside the whitelist is handed to the system to open. This way every navigation
          // reaches onShouldStartLoadWithRequest, which refuses all but the inline page.
          originWhitelist={['*']}
          allowFileAccess={false}
          allowFileAccessFromFileURLs={false}
          allowUniversalAccessFromFileURLs={false}
          javaScriptCanOpenWindowsAutomatically={false}
          domStorageEnabled={false}
          geolocationEnabled={false}
          mixedContentMode="never"
          allowsLinkPreview={false}
          applicationNameForUserAgent="HopeChat/1.0"
          sharedCookiesEnabled={false}
          thirdPartyCookiesEnabled={false}
          scrollEnabled={false}
          overScrollMode="never"
          setSupportMultipleWindows={false}
          style={{ flex: 1, backgroundColor: colors.surface2 }}
          onShouldStartLoadWithRequest={(req: ShouldStartLoadRequest) => {
            if (isMapPage(req.url)) return true;
            if (req.url === ATTRIBUTION_URL) void Linking.openURL(ATTRIBUTION_URL);
            return false;
          }}
          onError={() => setState('error')}
          onMessage={(e: WebViewMessageEvent) => {
            const m = parseMapMessage(e.nativeEvent.data);
            if (!m) return;
            if (m.type === 'ready') { setState('ready'); onReady?.(); }
            else if (m.type === 'error') setState('error');
            else if (m.type === 'drag') onDrag?.();
            else if (m.type === 'place') onPlace?.(m.index);
            else if (mode === 'pick') onMoved?.({ lat: m.lat, lng: m.lng });
          }}
        />
        {state !== 'ready' ? (
          <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24, backgroundColor: colors.surface2 }}>
            {state === 'loading' ? <ActivityIndicator color={colors.primary} /> : (
              <>
                <Text style={{ color: colors.textSecondary, textAlign: 'center' }}>{t.loc_map_error}</Text>
                <Button title={t.loc_retry} variant="secondary" size="md" onPress={() => { setState('loading'); setAttempt(a => a + 1); }} />
              </>
            )}
          </View>
        ) : null}
      </View>
    );
  },
);
export default LeafletMap;

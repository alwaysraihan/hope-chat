/** The Leaflet page shown in the WebView. Only numbers and constants go into it. */
import { MAP_ATTRIBUTION, MAP_TILE_URL, type LatLng } from './geo';

/**
 * Leaflet, exact version, checked against these hashes (the WebView refuses a file that does not match). These two
 * files and the map tiles are all the page may load. Preferred next step: vendor them as a bundled asset so no
 * script comes from the network (needs a dependency or asset pipeline change).
 */
export const LEAFLET_JS = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
export const LEAFLET_CSS = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
const CSS_SRI = 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=';
const JS_SRI = 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=';
const TILE_ORIGIN = MAP_TILE_URL.split('/').slice(0, 3).join('/');
/** 'unsafe-inline' is for the page's own script and style below; only numbers and constants go into them. */
const CSP = [
  "default-src 'none'",
  `script-src ${LEAFLET_JS} 'unsafe-inline'`,
  `style-src ${LEAFLET_CSS} 'unsafe-inline'`,
  `img-src ${TILE_ORIGIN} data:`,
  "connect-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

/** Tiles need a Referer, which an inline page only has with a base URL. */
export const MAP_BASE_URL = 'https://hopenity.com/';
/** The attribution link. It opens in the system browser; the map's WebView itself never navigates. */
export const ATTRIBUTION_URL = 'https://www.openstreetmap.org/copyright';

/** The WebView may show the inline page and nothing else. */
export const isMapPage = (url: string): boolean => url === 'about:blank' || url === MAP_BASE_URL;

/** How far the panel under the map reaches over it. The attribution is lifted by this much, so it stays readable. */
export const MAP_PANEL_OVERLAP = 24;

/** `pick`: my position as a dot, drag to move the centre pin. `view`: a pin that follows the shared position. */
export function mapHtml(center: LatLng, mode: 'pick' | 'view', dark: boolean, showMe = true, live = false): string {
  const lat = Number(center.lat);
  const lng = Number(center.lng);
  const acc = Number(center.accuracy) || 0;
  return `<!DOCTYPE html><html><head>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<meta http-equiv="Content-Security-Policy" content="${CSP}">
<link rel="stylesheet" href="${LEAFLET_CSS}" integrity="${CSS_SRI}" crossorigin="anonymous">
<style>
html,body,#map{height:100%;margin:0;background:${dark ? '#17171a' : '#eef0f3'}}
${dark ? '.leaflet-tile-pane{filter:invert(1) hue-rotate(180deg) brightness(.9) contrast(.9)}' : ''}
.me{width:16px;height:16px;border-radius:50%;background:#FF4E8C;border:3px solid #fff;box-shadow:0 1px 6px rgba(0,0,0,.4)}
.pin{width:28px;height:28px;border-radius:50% 50% 50% 0;background:#FF4E8C;border:3px solid #fff;box-sizing:border-box;transform:rotate(-45deg);box-shadow:0 2px 8px rgba(0,0,0,.35)}
.me,.live{position:relative}
.me:before,.live:before{content:'';position:absolute;border-radius:50%;background:#FF4E8C;opacity:0;animation:wave 2s ease-out 6}
.me:before{left:-3px;top:-3px;width:22px;height:22px;z-index:-1}
.live:before{left:0;top:14px;width:28px;height:28px}
@keyframes wave{0%{transform:scale(.8);opacity:.45}100%{transform:scale(3);opacity:0}}
@media (prefers-reduced-motion:reduce){.me:before,.live:before{animation:none}}
.leaflet-bottom{margin-bottom:${MAP_PANEL_OVERLAP}px}
.leaflet-control-attribution{background:none!important;margin:0 0 3px 10px!important;padding:0!important}
.leaflet-control-attribution a{color:${dark ? '#c9c9ce' : '#5b5f68'}!important;font:500 10px -apple-system,Roboto,sans-serif;text-decoration:none!important;text-shadow:0 0 2px ${dark ? '#000' : '#fff'},0 0 2px ${dark ? '#000' : '#fff'},0 0 3px ${dark ? '#000' : '#fff'}}
.pin:after{content:'';position:absolute;left:7px;top:7px;width:8px;height:8px;border-radius:50%;background:#fff}
</style></head><body><div id="map"></div>
<script src="${LEAFLET_JS}" integrity="${JS_SRI}" crossorigin="anonymous"></script>
<script>
(function(){
function post(m){window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(JSON.stringify(m))}
if(!window.L){post({type:'error'});return}
var pick=${mode === 'pick'};
var map=L.map('map',{zoomControl:false}).setView([${lat},${lng}],16);
map.attributionControl.setPrefix(false).setPosition('bottomleft');
L.tileLayer('${MAP_TILE_URL}',{maxZoom:19,attribution:'<a href="${ATTRIBUTION_URL}">${MAP_ATTRIBUTION}</a>'}).addTo(map);
var ring=L.circle([${lat},${lng}],{radius:${acc},color:'#FF4E8C',weight:1,opacity:.5,fillOpacity:.12,interactive:false}).addTo(map);
var mark=L.marker([${lat},${lng}],{interactive:false,keyboard:false,icon:L.divIcon(pick?{className:'',html:'<div class="me"></div>',iconSize:[22,22],iconAnchor:[11,11]}:{className:'',html:'<div${live ? ' class="live"' : ''}><div class="pin"></div></div>',iconSize:[28,28],iconAnchor:[14,34]})}).addTo(map);
${showMe ? '' : 'mark.setOpacity(0);'}
map.on('dragstart',function(){if(pick)post({type:'drag'})});
map.on('dragend',function(){var c=map.getCenter().wrap();post({type:'moved',lat:c.lat,lng:c.lng})});
window.hc={
set:function(a,o,r,follow){mark.setOpacity(1);mark.setLatLng([a,o]);ring.setLatLng([a,o]);ring.setRadius(r||0);if(follow)map.panTo([a,o],{animate:true,duration:.6})},
recenter:function(a,o){map.setView([a,o],16)}
};
post({type:'ready'});
})();
</script></body></html>`;
}

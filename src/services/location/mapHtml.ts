/** The Leaflet page shown in the WebView. Only numbers, constants and one checked photo address go into it. */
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
/** 'unsafe-inline' is for the page's own script and style below; see `photoUrl` for the one address they may hold. */
const csp = (photo: string | null) => [
  "default-src 'none'",
  `script-src ${LEAFLET_JS} 'unsafe-inline'`,
  `style-src ${LEAFLET_CSS} 'unsafe-inline'`,
  `img-src ${TILE_ORIGIN} data:${photo ? ` ${photo.split('?')[0]}` : ''}`,
  "connect-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

/** Whose position the marker shows. */
export type Face = { name: string; photo?: string | null };

/** A photo address made only of characters that cannot end an attribute, a string or a policy. Else null: the initial is shown. */
export const photoUrl = (url: unknown): string | null =>
  typeof url === 'string' && url.length < 1000 && /^https:\/\/[a-z0-9.-]+(?::\d+)?\/[\w.~\/%+@=&?-]*$/i.test(url) ? url : null;

/** The person's photo inside a pink pin; its tip is 56 px below the top edge. */
function faceHtml(face: Face, waves: boolean): string {
  const photo = photoUrl(face.photo);
  const initial = (face.name.trim().charAt(0).toUpperCase() || '?').charCodeAt(0);
  return `<div class="face${waves ? ' live' : ''}"><i></i><b>&#${initial};</b>${photo ? `<img alt="" src="${photo.replace(/&/g, '&amp;')}">` : ''}</div>`;
}

/** Tiles need a Referer, which an inline page only has with a base URL. */
export const MAP_BASE_URL = 'https://hopenity.com/';
/** The attribution link. It opens in the system browser; the map's WebView itself never navigates. */
export const ATTRIBUTION_URL = 'https://www.openstreetmap.org/copyright';

/** The WebView may show the inline page and nothing else. */
export const isMapPage = (url: string): boolean => url === 'about:blank' || url === MAP_BASE_URL;

/** How far the panel under the map reaches over it. The attribution is lifted by this much, so it stays readable. */
export const MAP_PANEL_OVERLAP = 24;

/** `pick`: my position as a dot, drag to move the centre pin. `view`: a pin that follows the shared position. */
export function mapHtml(center: LatLng, mode: 'pick' | 'view', dark: boolean, showMe = true, live = false, face: Face | null = null, zoom = 16): string {
  const lat = Number(center.lat);
  const lng = Number(center.lng);
  const acc = Number(center.accuracy) || 0;
  const icon = face
    ? `{className:'',html:'${faceHtml(face, live || mode === 'pick')}',iconSize:[48,56],iconAnchor:[24,56]}`
    : mode === 'pick'
      ? `{className:'',html:'<div class="me"></div>',iconSize:[22,22],iconAnchor:[11,11]}`
      : `{className:'',html:'<div${live ? ' class="live"' : ''}><div class="pin"></div></div>',iconSize:[28,28],iconAnchor:[14,34]}`;
  return `<!DOCTYPE html><html><head>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<meta http-equiv="Content-Security-Policy" content="${csp(face ? photoUrl(face.photo) : null)}">
<link rel="stylesheet" href="${LEAFLET_CSS}" integrity="${CSS_SRI}" crossorigin="anonymous">
<style>
html,body,#map{height:100%;margin:0;background:${dark ? '#17171a' : '#eef0f3'}}
${dark ? '.leaflet-tile-pane{filter:invert(1) hue-rotate(180deg) brightness(.9) contrast(.9)}' : ''}
.me{width:16px;height:16px;border-radius:50%;background:#FF4E8C;border:3px solid #fff;box-shadow:0 1px 6px rgba(0,0,0,.4)}
.spot{width:12px;height:12px;margin:9px;border-radius:50%;background:#FF4E8C;border:3px solid #fff;box-shadow:0 1px 5px rgba(0,0,0,.4)}
.pin{width:28px;height:28px;border-radius:50% 50% 50% 0;background:#FF4E8C;border:3px solid #fff;box-sizing:border-box;transform:rotate(-45deg);box-shadow:0 2px 8px rgba(0,0,0,.35)}
.me,.live{position:relative}
.me:before,.live:before{content:'';position:absolute;border-radius:50%;background:#FF4E8C;opacity:0;animation:wave 2s ease-out 6}
.me:before{left:-3px;top:-3px;width:22px;height:22px;z-index:-1}
.live:before{left:0;top:14px;width:28px;height:28px}
.face{width:48px;height:56px;transform-origin:50% 100%;animation:drop .5s cubic-bezier(.3,1.5,.5,1) both}
.face:before{left:10px!important;top:42px!important;z-index:-1}
.face i{position:absolute;left:0;top:0;width:48px;height:48px;border-radius:50% 50% 50% 4px;background:#FF4E8C;transform:rotate(-45deg);box-shadow:-2px 3px 8px rgba(0,0,0,.35)}
.face b{position:absolute;left:4px;top:4px;width:40px;height:40px;box-sizing:border-box;border:2px solid #fff;border-radius:50%;background:#FF4E8C;color:#fff;font:700 17px/36px -apple-system,Roboto,sans-serif;text-align:center}
.face img{position:absolute;left:6px;top:6px;width:36px;height:36px;border-radius:50%;object-fit:cover}
.face.hop{animation:hop .6s ease-out}
@keyframes drop{0%{transform:translateY(-46px);opacity:0}100%{transform:none;opacity:1}}
@keyframes hop{0%{transform:none}15%{transform:scale(1.12,.86)}45%{transform:translateY(-18px) scale(.96,1.06)}72%{transform:scale(1.07,.93)}100%{transform:none}}
@keyframes wave{0%{transform:scale(.8);opacity:.45}100%{transform:scale(3);opacity:0}}
@media (prefers-reduced-motion:reduce){.me:before,.live:before,.face,.face.hop{animation:none}}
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
var map=L.map('map',{zoomControl:false}).setView([${lat},${lng}],${Number(zoom) || 16});
map.attributionControl.setPrefix(false).setPosition('bottomleft');
L.tileLayer('${MAP_TILE_URL}',{maxZoom:19,attribution:'<a href="${ATTRIBUTION_URL}">${MAP_ATTRIBUTION}</a>'}).addTo(map);
var ring=L.circle([${lat},${lng}],{radius:${acc},color:'#FF4E8C',weight:1,opacity:.5,fillOpacity:.12,interactive:false}).addTo(map);
var mark=L.marker([${lat},${lng}],{interactive:${!!face},keyboard:false,icon:L.divIcon(${icon})}).addTo(map);
var img=document.querySelector('.face img');if(img)img.onerror=function(){img.remove()};if(img&&img.complete&&!img.naturalWidth)img.remove();
var face=document.querySelector('.face');
if(face)mark.on('click',function(){face.classList.remove('hop');void face.offsetWidth;face.classList.add('hop');if(!pick)map.panTo(mark.getLatLng(),{animate:true,duration:.4})});
${showMe ? '' : 'mark.setOpacity(0);'}
map.on('dragstart',function(){if(pick)post({type:'drag'})});
map.on('dragend',function(){var c=map.getCenter().wrap();post({type:'moved',lat:c.lat,lng:c.lng})});
var dots=[];
window.hc={
set:function(a,o,r,follow){mark.setOpacity(1);mark.setLatLng([a,o]);ring.setLatLng([a,o]);ring.setRadius(r||0);if(follow)map.panTo([a,o],{animate:true,duration:.6})},
recenter:function(a,o,z){map.setView([a,o],z||16)},
places:function(list){dots.forEach(function(d){d.remove()});dots=list.map(function(p,i){return L.marker(p,{keyboard:false,zIndexOffset:-500,icon:L.divIcon({className:'',html:'<div class="spot"></div>',iconSize:[36,36],iconAnchor:[18,18]})}).on('click',function(){post({type:'place',index:i})}).addTo(map)})}
};
post({type:'ready'});
})();
</script></body></html>`;
}

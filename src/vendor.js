import L from 'leaflet';
import Papa from 'papaparse';
import 'leaflet.markercluster';
import 'leaflet/dist/leaflet.css';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import 'leaflet.markercluster/dist/MarkerCluster.Default.css';
import markerIconRetinaUrl from '../asset/marker-icon-2x.png';
import markerIconUrl from '../asset/marker-icon.png';
import markerShadowUrl from '../asset/marker-shadow.png';

L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIconRetinaUrl,
  iconUrl: markerIconUrl,
  shadowUrl: markerShadowUrl,
});

window.L = L;
window.Papa = Papa;
window.MAPBIBLE_VENDOR_READY = Promise.resolve().then(() => {
  if (typeof L.markerClusterGroup !== 'function') {
    throw new Error('Leaflet.markercluster did not attach to the active Leaflet instance');
  }
});
await window.MAPBIBLE_VENDOR_READY;

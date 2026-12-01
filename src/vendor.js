import L from 'leaflet';
import Papa from 'papaparse';
import 'leaflet/dist/leaflet.css';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import 'leaflet.markercluster/dist/MarkerCluster.Default.css';

window.L = L;
window.Papa = Papa;
window.MAPBIBLE_VENDOR_READY = import('leaflet.markercluster').then(() => {
  if (typeof L.markerClusterGroup !== 'function') {
    throw new Error('Leaflet.markercluster did not attach to the active Leaflet instance');
  }
});
await window.MAPBIBLE_VENDOR_READY;

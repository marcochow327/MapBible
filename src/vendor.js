import L from 'leaflet';
import Papa from 'papaparse';
import ChatCsvWorker from './chat-csv-worker.js?worker&inline';
import 'leaflet.markercluster';
import 'leaflet/dist/leaflet.css';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import 'leaflet.markercluster/dist/MarkerCluster.Default.css';

L.Icon.Default.mergeOptions({
  imagePath: './asset/',
  iconRetinaUrl: 'marker-icon-2x.png',
  iconUrl: 'marker-icon.png',
  shadowUrl: 'marker-shadow.png',
});

window.L = L;
window.Papa = Papa;
window.parseChatCsv = async (csv, { trimHeaders = false } = {}) => {
  const worker = new ChatCsvWorker();
  try {
    return await new Promise((resolve, reject) => {
      worker.onmessage = event => resolve(event.data);
      worker.onerror = event => reject(event.error || new Error(event.message || 'CSV worker failed to load'));
      worker.onmessageerror = () => reject(new Error('Could not read CSV worker results'));
      worker.postMessage({ csv, trimHeaders });
    });
  } finally {
    worker.terminate();
  }
};
window.MAPBIBLE_VENDOR_READY = Promise.resolve().then(() => {
  if (typeof L.markerClusterGroup !== 'function') {
    throw new Error('Leaflet.markercluster did not attach to the active Leaflet instance');
  }
});
await window.MAPBIBLE_VENDOR_READY;
window.dispatchEvent(new Event('mapbible:vendor-ready'));

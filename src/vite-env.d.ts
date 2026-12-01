/// <reference types="vite/client" />

declare const L: typeof import('leaflet');

interface Window {
  MAPBIBLE_VENDOR_READY: Promise<void>;
  OFFLINE_BASEMAP_READY: Promise<void>;
  geoTimer?: ReturnType<typeof setInterval> | null;
  geoLayerGroup?: { clearLayers(): void } | null;
  forcesLayerGroup?: { clearLayers(): void } | null;
  clearJourney?: () => void;
  closeFamilyMode?: () => void;
}

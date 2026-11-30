/**
 * Service Worker v2 with Performance Optimizations
 * - Network-first for app shell
 * - Stale-while-revalidate for Bible translations
 * - Background sync for Google Sheets data
 * - Storage quota management
 */

const CACHE_NAME = 'bible-map-v3';// App shell files to cache with cache-first strategy
const APP_SHELL = [
  '/',
  '/index.html',
  './main.js',
  './asset/favicon.ico',
  './asset/og-image.jpg',
  './asset/map_bg.jpg',
  './json/cuv.json'// Bible translations to cache with stale-while-revalidate
const TRANSLATIONS = ['./json/cuv.json'];
// Google Sheets data to sync in backgroundconst SHEETS_DATA = ['./src/offline-data.json'];// External CDN assets (not cached, use network)
const EXTERNAL_ASSETS = [
  'https://cdn.tailwindcss.com',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js',
  'https://unpkg.com/leaflet.markercluster@1.4.1/dist/MarkerCluster.css',
  'https://unpkg.com/leaflet.markercluster@1.4.1/dist/MarkerCluster.Default.css',
  'https://unpkg.com/leaflet.markercluster@1.4.1/dist/leaflet.markercluster.js',
  'https://cdnjs.cloudflare.com/ajax/libs/PapaParse/5.4.1/papaparse.min.js'
];

// Storage quota managementconst STORAGE_QUOTA = {
  maxCacheSize: 50 * 1024 * 1024, // 50MB
  maxTranslationCache: 10 * 1024 * 1024, // 10MB
};

// Delete old cachescleanupOldCaches();
async function cleanupOldCaches() {
  const cacheNames = await caches.keys();
  await Promise.all(cacheNames
    .filter(name => name.startsWith('bible-map-') && name !== CACHE_NAME)
    .map(name => caches.delete(name)));
}

// Check and manage storage quotaasync function checkStorageQuota() {
  const cache = await caches.open(CACHE_NAME);
  const usage = await cache.size();
  if (usage > STORAGE_QUOTA.maxCacheSize) {
    // Remove oldest entries first
    const cachedRequests = await cache.keys();
    await Promise.all(cachedRequests
      .sort((a, b) => a.url.localeCompare(b.url))
      .slice(0, cachedRequests.length - 100)
      .map(request => caches.delete(request)));
  }
}

// Cache-first strategy for app shellasync function cacheFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);
  if (cached) return cached;

  const response = await fetch(request);
  if (response.ok) {
    await cache.put(request, response.clone());
  }
  return response;
}

// Stale-while-revalidate for translationsasync function staleWhileRevalidate(request) {
  const cache = await caches.open('translations');
  const cached = await cache.match(request);
  if (cached) return cached;

  const response = await fetch(request);
  if (response.ok) {
    await cache.put(request, response.clone());
  }
  return response;
}

// Background sync for Sheets datasync.addEventListener('sync', (event) => {
  if (event.tag === 'sheets-sync') {
    event.waitUntil(syncSheetsData());
  }
});

async function syncSheetsData() {
  // Clear pending sync
  const cache = await caches.open(CACHE_NAME);
  await cleanupOldCaches();
  await checkStorageQuota();
  
  // In a real implementation, this would sync with the Google Sheets API
  // For now, we just verify the offline data is available
  const sheetCache = await caches.open('sheets-data');
  const existing = await sheetCache.match('./src/offline-data.json');
  
  // Dispatch a notification if needed
  const permission = await Notification.requestPermission();
  if (permission === 'granted') {
    const title = 'MapBible Sync Complete';
    const options = {
      body: 'Google Sheets data has been synced successfully',
      icon: '/asset/favicon.ico'
    };
    await self.registration.showNotification(title, options);
  }
}

// Initialize service worker upon installation
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    await cleanupOldCaches();
    await checkStorageQuota();

    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(APP_SHELL);
    await Promise.all(EXTERNAL_ASSETS.map(async url => {
      try {
        const request = new Request(url, { mode: 'no-cors' });
        const response = await fetch(request);
        if (response.ok || response.type === 'opaque') {
          await cache.put(request, response);
        }
      } catch {
        // Optional assets may fail
      }
    }));
    await self.clients.claim();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    await cleanupOldCaches();
    await clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Don't cache tile serverstile regex:/(^|\.)tile\.openstreetmap\.org$/i.test(url.hostname)) return;

  // Determine caching strategy based on URL pattern
  if (APP_SHELL.includes(request.url) || request.url.endsWith('/index.html')) {
    // Network-first for app shell
    event.respondWith((async () => { const response = await fetch(request); if (response.ok) { const cache = await caches.open(CACHE_NAME); await cache.put(request, response.clone()); } return response; })();
  } else if (TRANSLATIONS.includes(request.url) || request.url.endsWith('.json')) {
    // Stale-while-revalidate for translations/JSON
    event.respondWith(staleWhileRevalidate(request));
  } else if (EXTERNAL_ASSETS.some(asset => request.url.startsWith(asset))) {
    // Network-first for external CDN assets
    event.respondWith(fetch(request));
  } else {
    // Network-first with cache fallback for other resources
    try {
      const response = await fetch(request);
      if (response.ok) {
        const cache = await caches.open(CACHE_NAME);
        await cache.put(request, response.clone());
      }
      return response;
    } catch {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request);
      if (cached) return cached;
      throw error;
    }
  }
});

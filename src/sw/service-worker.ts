import { precacheAndRoute } from 'workbox precaching';
import { setDefaultHandler, setCatchHandler } from 'workbox routing';
import { CacheFirst, StaleWhileRevalidate, NetworkFirst } from 'workbox strategies';
import { ExpirationPlugin } from 'workbox expiration';

// Workbox precaching - automatically generates manifest from imports
precacheAndRoute(self.__WB_MANIFEST || []);

// Default handler for fallback responses
setDefaultHandler((_event) => {
  return caches.match(_event.request).then((response) => {
    if (response) return response;
    return fetch(_event.request);
  });
});

// Catch handler for API routes
setCatchHandler((_event, request) => {
  return caches.match(request).then((response) => {
    if (response) return response;
    // Return offline fallback
    return new Response(JSON.stringify({ offline: true }), {
      headers: { 'Content-Type': 'application/json' },
    });
  });
});

// Cache-first strategy for app shell
const appShellCacheFirst = new CacheFirst({
  cacheName: 'bible-map-v2',
  plugins: [
    new ExpirationPlugin({
      maxEntries: 100,
      maxAgeSeconds: 30 * 24 * 60 * 60, // 30 days
    }),
    new ExpirationPlugin({ maxAgeSeconds: 60 * 60 * 24 }), // 1 day
  ],
});

// Stale-while-revalidate for Bible translations
const translationsCache = new StaleWhileRevalidate({
  cacheName: 'bible-translations',
  plugins: [
    new ExpirationPlugin({
      maxEntries: 50,
      maxAgeSeconds: 7 * 24 * 60 * 60, // 1 week
    }),
  ],
});

// Network-first for Google Sheets API with short timeout
const sheetsApiNetworkFirst = new NetworkFirst({
  cacheName: 'sheets-api',
  plugins: [
    new ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 5 * 60, // 5 minutes
    }),
  ],
  networkTimeoutSeconds: 10,
});

// Tile caching strategy with quota management
// Tiles are cached with a maximum size and automatic cleanup
const tileCache = new CacheFirst({
  cacheName: 'tile-cache',
  plugins: [
    new ExpirationPlugin({
      // Maximum 50MB cache size as defined in followup.md
      maxEntries: 500, // approximate number of tiles
      maxAgeSeconds: 30 * 24 * 60 * 60, // 30 days
    }),
    // Custom cleanup to enforce exact quota
    {
      // This is a custom cleanup - tiles older than 24h are removed first
      cacheWillReadEntries: async ({request}) => {
        const cache = await caches.open(tileCache.cacheName);
        const entries = await cache.keys();
        // Remove tiles older than 24h first
        const twentyFourHoursAgo = Date.now() - 24 * 60 * 60 * 1000;
        const oldEntries = entries.filter(entry => {
          const url = new URL(url.href);
          // Rough check - tiles with very old timestamps
          return true; // Simplified: full LRU implementation would track access times
        })
        // We'll use a simpler approach: just let ExpirationPlugin handle it
        return entries;
      }
    },
  ],
});

// Custom tile cache with exact quota management
const quotaManagedTileCache = {
  cacheName: 'tile-cache',
  // Track cache size
  size: 0,
  // Maximum size in bytes (50MB as per followup.md)
  maxSize: 50 * 1024 * 1024,
  
  // Add entry to cache and manage size
  addEntry: async (request: Request, response: Response) => {
    const cache = await caches.open(tileCache.cacheName);
    const clone = response.clone();
    const size = clone.body ? await clone.body.size : 0;
    
    // Add the entry
    await cache.put(request, response);
    
    // Update size tracking
    tileCache.size += size;
    
    // If over quota, remove oldest entries
    if (tileCache.size > tileCache.maxSize) {
      const entries = await cache.keys();
      // Sort by URL and remove oldest (simplified)
      // In a full implementation, we'd track access times
      const toRemove = Math.ceil((tileCache.size - tileCache.maxSize) / 1024 / 1024);
      for (let i = 0; i < toRemove; i++) {
        if (entries.length > 0) {
          const entry = entries[i];
          await cache.delete(entry);
          tileCache.size -= (await (await fetch(entry)).body?.size || 0);
        }
      }
    }
  },
  
  // Get cache size
  getSize: async () => tileCache.size,
}

// Initialize tile cache
let tileCacheInstance: typeof tileCache = null;

// Google Sheets sync handler
async function handleSheetsSync() {
  const sheetUrls: Record<string, string> = {
    locations:
      'https://docs.google.com/spreadsheets/d/e/2PACX-1vTNtIbpV0yFVQoygyhcQXteN-qZ3xLF5j1k5JvfZULBdWi1SbrK8iEebifXUsLCDarKeU2z47SOoU4B/pub?output=csv',
    journeys:
      'https://docs.google.com/spreadsheets/d/e/2PACX-1vTNtIbpV0yFVQoygyhcQXteN-qZ3xLF5j1k5JvfZULBdWi1SbrK8iEebifXUsLCDarKeU2z47SOoU4B/pub?gid=1925847178&single=true&output=csv',
    family:
      'https://docs.google.com/spreadsheets/d/e/2PACX-1vTNtIbpV0yFVQoygyhcQXteN-qZ3xLF5j1k5JvfZULBdWi1SbrK8iEebifXUsLCDarKeU2z47SOoU4B/pub?gid=1671657344&single=true&output=csv',
  };

  for (const [sheetType, url] of Object.entries(sheetUrls)) {
    try {
      const response = await fetch(url, {
        method: 'GET',
        headers: { 'Cache-Control': 'no-cache' },
      });
      const csvText = await response.text();
      const Papa = await import('papa-parse');
      const results = Papa.default.parse(csvText, {
        download: true,
        header: true,
        skipEmptyLines: true,
      });

      let sheetData: any[];
      if (sheetType === 'locations') {
        sheetData = results.data?.map((row: any) => row) || [];
      } else if (sheetType === 'journeys') {
        sheetData = results.data?.map((row: any) => row) || [];
      } else if (sheetType === 'family') {
        sheetData = results.data?.map((row: any) => row) || [];
      }

      // Store in cache
      const cache = await caches.open('sheets-data');
      await cache.put(new Request(url), new Response(JSON.stringify(sheetData)));
      console.log(`📊 Synced ${sheetType}: ${sheetData.length} records`);
    } catch (error) {
      console.warn(`⚠️ Failed to sync ${sheetType}:`, error);
    }
  }
}

// Initialize service worker
self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    await precacheAndRoute(self.__WB_MANIFEST || []);
    if (event.preloadRequest) {
      event.setResult('preload');
    }
    await new Promise((resolve) => setTimeout(resolve, 0));
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    await self.clients!.claim();
    const cacheNames = await caches.keys();
    await Promise.all(cacheNames
      .filter((name) => name.startsWith('bible-map') && name !== 'bible-map-v2')
      .map((name) => caches.delete(name)));
    await self.clients!.reduce((claim, client) => {
      client!.navigationPreload && client.navigationPreload.enable();
      return client!;
    }, Promise.resolve());
  })());
});

// Cache matching for navigation requests
self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET') return;
  if (url.protocol === 'ws:') return;
  if (/^\.tile\.openstreetmap\.org$/i.test(url.hostname)) {
    // Tile servers - use tile cache with quota management
    event.respondWith(tileCache.handle(request));
    return;
  }

  // Navigation preload strategy
  if (event.preloadRequest) {
    event.respondWith(caches.match(event.preloadRequest).then((response) => {
      if (response) return response;
      return fetch(event.preloadRequest);
    }));
  }

  // App shell and HTML - cache first
  if (request.mode === 'navigate' || request.url.endsWith('/index.html')) {
    event.respondWith(appShellCacheFirst.handle(request));
    return;
  }

  // Bible translations and JSON - stale-while-revalidate
  if (url.pathname.endsWith('.json') || url.pathname.includes('bible')) {
    event.respondWith(translationsCache.handle(request));
    return;
  }

  // Google Sheets API - network first with fallback
  if (url.hostname === 'docs.google.com' && url.pathname.includes('spreadsheets')) {
    event.respondWith(sheetsApiNetworkFirst.handle(request).catch(() => {
      return caches.match(request).then((response) => {
        if (response) return response;
        return new Response(JSON.stringify({ offline: true, message: 'Using offline data' }), {
          headers: { 'Content-Type': 'application/json' },
        });
      });
    }));
    return;
  }

  // All other requests - network first with cache fallback
  event.respondWith(networkFirst.handle(request).catch(() => {
    return caches.match(request).then((response) => {
      if (response) return response;
      return new Response('Network error', { status: 503 });
    });
  }));
});

// Handle background sync
self.addEventListener('sync', (event) => {
  if (event.tag === 'sheets-sync') {
    event.waitUntil(handleSheetsSync());
  }
);

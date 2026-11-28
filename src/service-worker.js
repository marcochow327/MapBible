const CACHE_NAME = 'bible-map-v43-v8';
const CACHE_PREFIX = 'bible-map-v43-';
const APP_SHELL = [
    '../',
    '../index.html',
    './utils.js',
    './main.js',
    './Geo.js',
    './bible.js',
    './family.js',
    './family_offline.js',
    './journey.js',
    './journey_offline.js',
    './locations_offline.js',
    '../asset/favicon.ico',
    '../asset/favicon.png',
    '../asset/og-image.jpg',
    '../asset/map_bg.jpg',
    '../json/cuv.json'
];
const EXTERNAL_ASSETS = [
    'https://cdn.tailwindcss.com',
    'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css',
    'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js',
    'https://unpkg.com/leaflet.markercluster@1.4.1/dist/MarkerCluster.css',
    'https://unpkg.com/leaflet.markercluster@1.4.1/dist/MarkerCluster.Default.css',
    'https://unpkg.com/leaflet.markercluster@1.4.1/dist/leaflet.markercluster.js',
    'https://cdnjs.cloudflare.com/ajax/libs/PapaParse/5.4.1/papaparse.min.js'
];

self.addEventListener('install', event => {
    event.waitUntil((async () => {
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
                // The local app shell remains installable if an optional CDN is unavailable.
            }
        }));
        await self.skipWaiting();
    })());
});

self.addEventListener('activate', event => {
    event.waitUntil((async () => {
        const cacheNames = await caches.keys();
        await Promise.all(cacheNames
            .filter(name => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
            .map(name => caches.delete(name)));
        await self.clients.claim();
    })());
});

self.addEventListener('fetch', event => {
    const request = event.request;
    if (request.method !== 'GET') return;

    const url = new URL(request.url);
    if (/(^|\.)tile\.openstreetmap\.org$/i.test(url.hostname)) return;

    event.respondWith((async () => {
        const cache = await caches.open(CACHE_NAME);
        try {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 6000);
            let response;
            try {
                response = await fetch(request, { signal: controller.signal });
            } finally {
                clearTimeout(timeoutId);
            }
            const cacheControl = response.headers.get('Cache-Control') || '';
            if ((response.ok || response.type === 'opaque') && !/\bno-store\b/i.test(cacheControl)) {
                await cache.put(request, response.clone()).catch(() => {});
            }
            return response;
        } catch (error) {
            const cached = await cache.match(request);
            if (cached) return cached;
            if (request.mode === 'navigate') {
                const appPage = await cache.match('../index.html');
                if (appPage) return appPage;
            }
            throw error;
        }
    })());
});

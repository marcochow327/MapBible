const CACHE_PREFIX = 'mapbible-';
const BUILD_ID = '__BUILD_ID__';
const APP_CACHE = `${CACHE_PREFIX}app-${BUILD_ID}`;
const DATA_CACHE = `${CACHE_PREFIX}data-${BUILD_ID}`;
const REFERENCE_CACHE = `${CACHE_PREFIX}data-v1`;
const PRE_CACHED_TRANSLATIONS = ['/json/cuv.json', '/json/kjv.json'];
const PRE_CACHED_REFERENCE_DATA = [
  '/data/locations.csv',
  '/data/journeys.csv',
  '/data/family.csv',
];
const PRE_CACHED_MAP_DATA = [
  '/data/natural-earth-50m-countries.geojson',
  '/data/natural-earth-10m-biblical-region.geojson',
];
const PRE_CACHED_DATA = [
  ...PRE_CACHED_TRANSLATIONS,
  ...PRE_CACHED_REFERENCE_DATA,
  ...PRE_CACHED_MAP_DATA,
];
const REQUIRED_ASSETS = ['/', '/index.html', ...PRE_CACHED_DATA];
const LEGACY_CACHES = [
  'bible-map-v2',
  'bible-map-v3',
  'bible-translations',
  'translations',
  'sheets-api',
  'sheets-data',
  'tile-cache',
];
const CDN_HOSTS = new Set([
  'cdn.tailwindcss.com',
  'unpkg.com',
  'cdnjs.cloudflare.com',
  'fonts.googleapis.com',
  'fonts.gstatic.com',
]);

async function fetchAndCache(cache, request) {
  const response = await fetch(request);
  if (response.ok || response.type === 'opaque') {
    await cache.put(request, response.clone());
  }
  return response;
}

function getPageAssets(html) {
  const localAssets = new Set(REQUIRED_ASSETS);
  const externalAssets = new Set();
  const references = html.matchAll(/\b(?:src|href)\s*=\s*["']([^"']+)["']/gi);

  for (const [, reference] of references) {
    const url = new URL(reference, self.location.origin);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') continue;

    if (url.origin === self.location.origin) {
      localAssets.add(`${url.pathname}${url.search}`);
    } else if (CDN_HOSTS.has(url.hostname)) {
      externalAssets.add(url.href);
    }
  }

  return { localAssets, externalAssets };
}

function getCssAssets(css, baseUrl) {
  const localAssets = new Set();
  const externalAssets = new Set();
  const references = css.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/gi);

  for (const [, reference] of references) {
    const url = new URL(reference.trim(), baseUrl);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') continue;

    if (url.origin === self.location.origin) {
      localAssets.add(`${url.pathname}${url.search}`);
    } else if (CDN_HOSTS.has(url.hostname)) {
      externalAssets.add(url.href);
    }
  }

  return { localAssets, externalAssets };
}

async function cacheOptionalExternalAsset(cache, asset, visited = new Set()) {
  if (visited.has(asset)) return;
  visited.add(asset);

  const url = new URL(asset);
  const isStylesheet = url.pathname.endsWith('.css')
    || url.hostname === 'fonts.googleapis.com';
  const request = new Request(asset, { mode: isStylesheet ? 'cors' : 'no-cors' });

  try {
    const response = await fetch(request);
    if (!response.ok && response.type !== 'opaque') {
      throw new Error(`HTTP ${response.status}`);
    }
    await cache.put(request, response.clone());

    if (isStylesheet && response.type !== 'opaque') {
      const { externalAssets } = getCssAssets(await response.text(), asset);
      await Promise.all(Array.from(externalAssets, (url) =>
        cacheOptionalExternalAsset(cache, url, visited)
      ));
    }
  } catch (error) {
    console.warn(`Optional offline asset could not be cached: ${asset}`, error);
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const appCache = await caches.open(APP_CACHE);
    const dataCache = await caches.open(DATA_CACHE);

    for (const asset of REQUIRED_ASSETS) {
      const cache = PRE_CACHED_DATA.includes(asset) ? dataCache : appCache;
      const response = await fetch(asset, { cache: 'reload' });
      if (!response.ok) {
        throw new Error(`Failed to precache ${asset}: ${response.status}`);
      }
      await cache.put(asset, response);
    }

    const page = await appCache.match('/index.html');
    const { localAssets, externalAssets } = getPageAssets(await page.text());
    localAssets.delete('/');
    localAssets.delete('/index.html');
    for (const dataAsset of PRE_CACHED_DATA) {
      localAssets.delete(dataAsset);
    }

    const pendingAssets = Array.from(localAssets);
    const cachedAssets = new Set();

    while (pendingAssets.length > 0) {
      const asset = pendingAssets.pop();
      if (cachedAssets.has(asset)) continue;
      cachedAssets.add(asset);

      const response = await fetch(asset, { cache: 'reload' });
      if (!response.ok) {
        throw new Error(`Failed to precache ${asset}: ${response.status}`);
      }
      await appCache.put(asset, response.clone());

      if (asset.endsWith('.css')) {
        const { localAssets: nestedLocalAssets, externalAssets: nestedExternalAssets } =
          getCssAssets(await response.text(), new URL(asset, self.location.origin));
        for (const nestedAsset of nestedLocalAssets) {
          if (!cachedAssets.has(nestedAsset)) pendingAssets.push(nestedAsset);
        }
        for (const nestedAsset of nestedExternalAssets) {
          externalAssets.add(nestedAsset);
        }
      }
    }

    await Promise.all(Array.from(externalAssets, (asset) =>
      cacheOptionalExternalAsset(appCache, asset)
    ));

    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const cacheNames = await caches.keys();
    const activeCaches = new Set([APP_CACHE, DATA_CACHE, REFERENCE_CACHE]);
    const staleCaches = cacheNames.filter((name) =>
      (name.startsWith(CACHE_PREFIX) && !activeCaches.has(name))
      || LEGACY_CACHES.includes(name)
    );
    await Promise.all(staleCaches.map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

async function networkFirst(event, cacheName) {
  const cache = await caches.open(cacheName);
  try {
    return await fetchAndCache(cache, event.request);
  } catch (error) {
    const cached = await cache.match(event.request, { ignoreVary: true })
      || await cache.match('/index.html', { ignoreVary: true });
    if (cached) return cached;
    throw error;
  }
}

function staleWhileRevalidate(event, cacheName) {
  const cachePromise = caches.open(cacheName);
  const cachedPromise = cachePromise.then((cache) =>
    cache.match(event.request, { ignoreVary: new URL(event.request.url).origin === self.location.origin })
  );
  const updatePromise = cachePromise.then((cache) => fetchAndCache(cache, event.request));

  event.waitUntil(updatePromise.catch((error) => {
    console.warn(`Could not refresh cached resource: ${event.request.url}`, error);
  }));

  return cachedPromise.then((cached) => cached || updatePromise);
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (/^(?:[a-z0-9-]+\.)?tile\.openstreetmap\.org$/i.test(url.hostname)) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(event, APP_CACHE));
    return;
  }

  const isLocalResource = url.origin === self.location.origin;
  const isSupportedCdn = CDN_HOSTS.has(url.hostname);
  if (!isLocalResource && !isSupportedCdn) return;

  const isTranslation = isLocalResource
    && url.pathname.startsWith('/json/')
    && url.pathname.endsWith('.json');
  const isPreCachedReferenceData = isLocalResource
    && PRE_CACHED_REFERENCE_DATA.includes(url.pathname);
  const isPreCachedMapData = isLocalResource
    && PRE_CACHED_MAP_DATA.includes(url.pathname);
  event.respondWith(staleWhileRevalidate(
    event,
    isTranslation || isPreCachedReferenceData || isPreCachedMapData ? DATA_CACHE : APP_CACHE
  ));
});

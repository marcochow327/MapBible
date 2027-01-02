const CACHE_PREFIX = 'mapbible-';
const BUILD_ID = '__BUILD_ID__';
const APP_CACHE = `${CACHE_PREFIX}app-${BUILD_ID}`;
const DATA_CACHE = `${CACHE_PREFIX}data-${BUILD_ID}`;
const REFERENCE_CACHE = `${CACHE_PREFIX}data-v1`;
const OFFLINE_CACHE = `${CACHE_PREFIX}offline-v1`;
const OFFLINE_SETTINGS_CACHE = `${CACHE_PREFIX}settings-v1`;
const BIBLE_VERSIONS_CACHE = `${CACHE_PREFIX}bible-versions-v1`;
const OFFLINE_SETTINGS_URL = '/__mapbible_offline_access__';
const OFFLINE_BUILD_MARKER_URL = '/__mapbible_offline_build__';
const SATELLITE_TILE_ORIGIN = 'https://gibs.earthdata.nasa.gov';
const SATELLITE_TILE_PATH_PREFIX = '/wmts/epsg3857/best/MODIS_Terra_CorrectedReflectance_TrueColor/';
const SATELLITE_TILE_URL_PREFIX = `${SATELLITE_TILE_ORIGIN}${SATELLITE_TILE_PATH_PREFIX}default/2026-11-20/GoogleMapsCompatible_Level9`;
const SATELLITE_BOUNDS = { west: -15, east: 65, south: 5, north: 52 };
const SATELLITE_MIN_ZOOM = 0;
const SATELLITE_MAX_ZOOM = 8;
const ZION_ASSET_CDN_BASE = 'https://cdn.jsdelivr.net/gh/marcochow327/MapBible@__ZION_ASSET_COMMIT__/public';
const OFFLINE_ASSET_FETCH_MAX_ATTEMPTS = 3;
const OFFLINE_CACHE_BASE_BUDGET = 40 * 1024 * 1024;
const CORE_INSTALL_DATA = ['/data/locations.csv'];
const PRE_CACHED_REFERENCE_DATA = [
  '/data/locations.csv',
  '/data/journeys.csv',
  '/data/family.csv',
  '/data/geo.csv',
  '/data/geo-coordinates.csv',
  '/data/bible.csv',
  '/data/faq.csv',
];
const PRE_CACHED_MAP_DATA = [
  '/data/natural-earth-50m-countries.geojson',
  '/data/natural-earth-10m-biblical-region.geojson',
  '/data/natural-earth-10m-biblical-details.geojson',
  '/data/natural-earth-50m-biblical-relief.webp',
  '/data/geo-feature-metadata.json',
];
const PRE_CACHED_FIGURE_ASSETS = [
  '/asset/zion3d/cards/bible-adventure-card-back.jpg',
  '/asset/zion3d/characters/aaron.glb',
  '/asset/zion3d/characters/abraham.glb',
  '/asset/zion3d/characters/adam.glb',
  '/asset/zion3d/characters/daniel.glb',
  '/asset/zion3d/characters/david.glb',
  '/asset/zion3d/characters/deborah.glb',
  '/asset/zion3d/characters/elijah.glb',
  '/asset/zion3d/characters/elisha.glb',
  '/asset/zion3d/characters/esther.glb',
  '/asset/zion3d/characters/eve.glb',
  '/asset/zion3d/characters/ezekiel.glb',
  '/asset/zion3d/characters/ezra.glb',
  '/asset/zion3d/characters/gideon.glb',
  '/asset/zion3d/characters/isaac.glb',
  '/asset/zion3d/characters/isaiah.glb',
  '/asset/zion3d/characters/jacob.glb',
  '/asset/zion3d/characters/jeremiah.glb',
  '/asset/zion3d/characters/job.glb',
  '/asset/zion3d/characters/john.glb',
  '/asset/zion3d/characters/john_baptist.glb',
  '/asset/zion3d/characters/jonah.glb',
  '/asset/zion3d/characters/joseph.glb',
  '/asset/zion3d/characters/joseph_carpenter.glb',
  '/asset/zion3d/characters/joshua.glb',
  '/asset/zion3d/characters/luke.glb',
  '/asset/zion3d/characters/mary.glb',
  '/asset/zion3d/characters/mary_magdalene.glb',
  '/asset/zion3d/characters/matthew.glb',
  '/asset/zion3d/characters/miriam.glb',
  '/asset/zion3d/characters/moses.glb',
  '/asset/zion3d/characters/nehemiah.glb',
  '/asset/zion3d/characters/noah.glb',
  '/asset/zion3d/characters/paul.glb',
  '/asset/zion3d/characters/peter.glb',
  '/asset/zion3d/characters/ruth.glb',
  '/asset/zion3d/characters/samson.glb',
  '/asset/zion3d/characters/samuel.glb',
  '/asset/zion3d/characters/sarah.glb',
  '/asset/zion3d/characters/solomon.glb',
  '/asset/zion3d/characters/timothy.glb',
  '/asset/zion3d/characters/villager_child.glb',
  '/asset/zion3d/characters/villager_elder.glb',
  '/asset/zion3d/characters/villager_man.glb',
  '/asset/zion3d/characters/villager_merchant.glb',
  '/asset/zion3d/characters/villager_woman.glb',
];
const PRE_CACHED_ZION3D_ASSETS = [
  '/asset/zion3d/textures/limestone_diff.jpg',
  '/asset/zion3d/textures/limestone_nor.jpg',
  '/asset/zion3d/textures/limestone_rough.jpg',
  '/asset/zion3d/textures/plaster_diff.jpg',
  '/asset/zion3d/textures/plaster_nor.jpg',
  '/asset/zion3d/textures/plaster_rough.jpg',
  '/asset/zion3d/textures/roof_diff.jpg',
  '/asset/zion3d/textures/roof_nor.jpg',
  '/asset/zion3d/textures/roof_rough.jpg',
  '/asset/zion3d/textures/terrain_diff.jpg',
  '/asset/zion3d/textures/terrain_nor.jpg',
  '/asset/zion3d/textures/terrain_rough.jpg',
  '/asset/zion3d/nature/cow.glb',
  '/asset/zion3d/nature/donkey.glb',
  '/asset/zion3d/nature/sheep.glb',
  '/asset/zion3d/nature/olive_tree.glb',
  '/asset/zion3d/nature/olive_tree_2.glb',
  '/asset/zion3d/nature/cypress_tree.glb',
  '/asset/zion3d/nature/palm_tree.glb',
];
const PRE_CACHED_OFFLINE_ASSETS = [
  '/json/cuv.json',
  '/json/kjv.json',
  ...PRE_CACHED_MAP_DATA,
  '/assets/maps/exodus_hd_map.jpg',
  '/assets/maps/exodus_hand_map.jpg',
  ...PRE_CACHED_FIGURE_ASSETS,
  ...PRE_CACHED_REFERENCE_DATA.filter(a => !CORE_INSTALL_DATA.includes(a)),
  ...PRE_CACHED_ZION3D_ASSETS,
];
const OFFLINE_ACCESS_ASSETS = [
  ...PRE_CACHED_OFFLINE_ASSETS,
  '/json/bbe.json',
  '/json/web.json',
];
const PRE_CACHED_DATA = [...CORE_INSTALL_DATA];

function getOfflineSatelliteTileUrls() {
  const tileX = (longitude, zoom) =>
    Math.floor(((longitude + 180) / 360) * (2 ** zoom));
  const tileY = (latitude, zoom) => {
    const radians = latitude * Math.PI / 180;
    return Math.floor(
      ((1 - Math.asinh(Math.tan(radians)) / Math.PI) / 2) * (2 ** zoom)
    );
  };
  const urls = [];

  for (let zoom = SATELLITE_MIN_ZOOM; zoom <= SATELLITE_MAX_ZOOM; zoom++) {
    const minX = tileX(SATELLITE_BOUNDS.west, zoom);
    const maxX = tileX(SATELLITE_BOUNDS.east, zoom);
    const minY = tileY(SATELLITE_BOUNDS.north, zoom);
    const maxY = tileY(SATELLITE_BOUNDS.south, zoom);
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        urls.push(`${SATELLITE_TILE_URL_PREFIX}/${zoom}/${y}/${x}.jpeg`);
      }
    }
  }

  return urls;
}

const REQUIRED_ASSETS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/asset/bible-chatbot-icon.png',
  '/asset/marker-icon.png',
  '/asset/marker-icon-2x.png',
  '/asset/marker-shadow.png',
  ...PRE_CACHED_DATA,
];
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
let offlineAccessEnabled = null;
let offlineAccessSettingPromise = null;
let offlineAccessOperation = Promise.resolve();
let offlineDownloadController = null;
let offlineAccessRequestId = 0;

async function loadOfflineAccessPreference() {
  if (offlineAccessEnabled !== null) return offlineAccessEnabled;
  if (!offlineAccessSettingPromise) {
    offlineAccessSettingPromise = (async () => {
      try {
        const cache = await caches.open(OFFLINE_SETTINGS_CACHE);
        const saved = await cache.match(OFFLINE_SETTINGS_URL);
        offlineAccessEnabled = saved ? (await saved.text()) !== 'false' : true;
      } catch (error) {
        console.warn('Could not read offline access preference; defaulting to enabled.', error);
        offlineAccessEnabled = true;
      }
      return offlineAccessEnabled;
    })();
  }
  return offlineAccessSettingPromise;
}

async function sendOfflineStatus(source, status, errorMessage, extra = {}) {
  if (!source || typeof source.postMessage !== 'function') return;
  source.postMessage({
    type: 'OFFLINE_ACCESS_STATUS',
    enabled: offlineAccessEnabled,
    status,
    error: errorMessage || null,
    ...extra,
  });
}

async function hasEnoughStorageQuota(minBytes = OFFLINE_CACHE_BASE_BUDGET) {
  try {
    if (!self.navigator?.storage?.estimate) return true;
    const { quota, usage } = await self.navigator.storage.estimate();
    if (typeof quota === 'number' && typeof usage === 'number') {
      return (quota - usage) >= minBytes;
    }
  } catch {
    return true;
  }
  return true;
}

async function fetchOfflineAsset(asset, signal) {
  let lastError;
  for (let attempt = 1; attempt <= OFFLINE_ASSET_FETCH_MAX_ATTEMPTS; attempt++) {
    try {
      const response = await fetch(asset, { mode: 'cors', signal });
      if (response.ok || response.status < 500 || attempt === OFFLINE_ASSET_FETCH_MAX_ATTEMPTS) {
        return response;
      }
      lastError = new Error(`HTTP ${response.status}`);
    } catch (error) {
      if (signal?.aborted) throw error;
      lastError = error;
    }

    if (attempt < OFFLINE_ASSET_FETCH_MAX_ATTEMPTS) {
      await new Promise(resolve => setTimeout(resolve, attempt * 250));
    }
  }

  throw new Error(
    `Failed to download offline asset ${asset}: ${lastError?.message || 'Unknown network error'}`,
    { cause: lastError }
  );
}

async function cacheOfflineAccessAssets(requestId, signal, source) {
  const cache = await caches.open(OFFLINE_CACHE);
  const marker = await cache.match(OFFLINE_BUILD_MARKER_URL);
  const satelliteTiles = getOfflineSatelliteTileUrls();
  const satelliteTileSet = new Set(satelliteTiles);
  const allOfflineAssets = [
    ...PRE_CACHED_OFFLINE_ASSETS,
    ...satelliteTiles
  ];
  const buildMatches = marker && (await marker.text()) === BUILD_ID;
  const cachedChecks = await Promise.all(allOfflineAssets.map(asset => cache.match(asset)));
  if (buildMatches && cachedChecks.every(Boolean)) return;

  const total = allOfflineAssets.length;
  const satelliteAssetStart = total - satelliteTiles.length;
  const missingSatelliteTiles = cachedChecks
    .slice(satelliteAssetStart)
    .filter(response => !response).length;
  const estimatedRequiredBytes = OFFLINE_CACHE_BASE_BUDGET + missingSatelliteTiles * 12000;
  const estimatedRequiredMb = Math.ceil(estimatedRequiredBytes / (1024 * 1024));
  if (!(await hasEnoughStorageQuota(estimatedRequiredBytes))) {
    throw new Error(`瀏覽器剩餘儲存空間不足（需約 ${estimatedRequiredMb} MB 以上，含聖經地區衛星圖磚）`);
  }

  let completed = 0;
  let nextIndex = 0;
  let downloadError = null;

  async function downloadAssets() {
    while (requestId === offlineAccessRequestId && offlineAccessEnabled && !downloadError) {
      const index = nextIndex++;
      if (index >= allOfflineAssets.length) return;
      const asset = allOfflineAssets[index];
      if (cachedChecks[index] && buildMatches) {
        completed++;
        continue;
      }
      const existing = cachedChecks[index] || await cache.match(asset);
      if (existing && (!marker || satelliteTileSet.has(asset))) {
        completed++;
        continue;
      }
      try {
        const response = await fetchOfflineAsset(asset, signal);
        if (!response.ok) {
          throw new Error(`Failed to cache offline asset ${asset}: ${response.status}`);
        }
        if (requestId !== offlineAccessRequestId || !offlineAccessEnabled) return;
        await cache.put(asset, response);
        completed++;
        if (completed === total || completed % 25 === 0) {
          await sendOfflineStatus(source, 'downloading', null, { completed, total });
        }
      } catch (error) {
        downloadError = error;
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(6, total) }, downloadAssets));
  if (downloadError) throw downloadError;
  if (requestId !== offlineAccessRequestId || !offlineAccessEnabled) return;

  const cachedRequests = await cache.keys();
  await Promise.all(cachedRequests.map(request => {
    const url = new URL(request.url);
    return url.origin === SATELLITE_TILE_ORIGIN
      && url.pathname.startsWith(SATELLITE_TILE_PATH_PREFIX)
      && !satelliteTileSet.has(request.url)
      ? cache.delete(request)
      : Promise.resolve(false);
  }));

  if (requestId === offlineAccessRequestId && offlineAccessEnabled) {
    await cache.put(OFFLINE_BUILD_MARKER_URL, new Response(BUILD_ID));
  }
}

async function removeOfflineAccessAssets() {
  const cacheNames = await caches.keys();
  const relevantCaches = cacheNames.filter(name =>
    name === OFFLINE_CACHE || name.startsWith(`${CACHE_PREFIX}data-`)
  );
  await Promise.all(relevantCaches.map(async name => {
    const cache = await caches.open(name);
    if (name === OFFLINE_CACHE) {
      const keys = await cache.keys();
      await Promise.all(keys.map(req => cache.delete(req)));
      return;
    }
    await Promise.all(OFFLINE_ACCESS_ASSETS.map(asset =>
      cache.delete(new URL(asset, self.location.origin).href)
    ));
  }));
}

async function setOfflineAccess(enabled, source) {
  const requestId = ++offlineAccessRequestId;
  offlineAccessEnabled = Boolean(enabled);
  offlineAccessSettingPromise = Promise.resolve(offlineAccessEnabled);
  const settings = await caches.open(OFFLINE_SETTINGS_CACHE);
  await settings.put(OFFLINE_SETTINGS_URL, new Response(String(offlineAccessEnabled)));
  if (requestId !== offlineAccessRequestId) return;

  if (!offlineAccessEnabled) {
    offlineDownloadController?.abort();
    offlineAccessOperation = offlineAccessOperation.catch(() => {})
      .then(removeOfflineAccessAssets);
    await offlineAccessOperation;
    await sendOfflineStatus(source, 'disabled');
    return;
  }

  offlineDownloadController?.abort();
  offlineDownloadController = new AbortController();
  const downloadController = offlineDownloadController;
  await sendOfflineStatus(source, 'downloading');
  try {
    offlineAccessOperation = offlineAccessOperation.catch(() => {})
      .then(() => cacheOfflineAccessAssets(requestId, downloadController.signal, source));
    await offlineAccessOperation;
    if (requestId === offlineAccessRequestId && offlineAccessEnabled) {
      await sendOfflineStatus(source, 'ready');
    }
  } catch (error) {
    if (requestId !== offlineAccessRequestId || !offlineAccessEnabled) return;
    console.error('Offline data download failed:', error);
    await sendOfflineStatus(source, 'failed', error instanceof Error ? error.message : String(error));
  } finally {
    if (offlineDownloadController === downloadController) offlineDownloadController = null;
  }
}

async function fetchZionAsset(request) {
  const url = new URL(request.url);
  const cdnUrl = `${ZION_ASSET_CDN_BASE}${url.pathname}${url.search}`;
  let cdnError;

  try {
    const response = await fetch(cdnUrl, { mode: 'cors', credentials: 'omit' });
    if (response.ok) return response;
    cdnError = new Error(`HTTP ${response.status}`);
  } catch (error) {
    cdnError = error;
  }

  console.warn(`Zion CDN request failed; trying same-origin asset: ${url.pathname}`, cdnError);
  return fetch(request);
}

async function fetchAndCache(cache, request, fetchResource = fetch) {
  const response = await fetchResource(request);
  if (response.ok || response.type === 'opaque') {
    try {
      await cache.put(request, response.clone());
    } catch (error) {
      console.warn(`Could not cache resource: ${request.url}`, error);
    }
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
    const activeCaches = new Set([
      APP_CACHE,
      DATA_CACHE,
      REFERENCE_CACHE,
      OFFLINE_CACHE,
      OFFLINE_SETTINGS_CACHE,
      BIBLE_VERSIONS_CACHE,
    ]);
    const staleCaches = cacheNames.filter((name) =>
      (name.startsWith(CACHE_PREFIX) && !activeCaches.has(name))
      || LEGACY_CACHES.includes(name)
    );
    await Promise.all(staleCaches.map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.data?.type !== 'SET_OFFLINE_ACCESS') return;
  event.waitUntil(setOfflineAccess(event.data.enabled, event.source));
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

function staleWhileRevalidate(event, cacheName, fetchResource = fetch) {
  const cachePromise = caches.open(cacheName);
  const ignoreVary = new URL(event.request.url).origin === self.location.origin;
  const cachedPromise = cachePromise.then((cache) =>
    cache.match(event.request, { ignoreVary })
  );
  const updatePromise = cachePromise.then(async (cache) => {
    try {
      return await fetchAndCache(cache, event.request, fetchResource);
    } catch (error) {
      const cached = await cache.match(event.request, { ignoreVary });
      if (cached) return cached;
      throw error;
    }
  });

  event.waitUntil(updatePromise.catch((error) => {
    console.warn(`Could not refresh cached resource: ${event.request.url}`, error);
  }));

  return cachedPromise.then((cached) => cached || updatePromise);
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin === self.location.origin && url.pathname.startsWith('/asset/audio/')
    && request.headers.has('range')) return;
  if (/^(?:[a-z0-9-]+\.)?tile\.openstreetmap\.org$/i.test(url.hostname)) return;

  const isSatelliteTile = url.origin === SATELLITE_TILE_ORIGIN
    && url.pathname.startsWith(SATELLITE_TILE_PATH_PREFIX);
  if (isSatelliteTile) {
    event.respondWith((async () => {
      const enabled = await loadOfflineAccessPreference();
      if (!enabled) return fetch(request);

      const offlineCache = await caches.open(OFFLINE_CACHE);
      const cached = await offlineCache.match(request, { ignoreVary: true });
      if (cached && self.navigator?.onLine === false) return cached;
      try {
        const response = await fetch(request);
        if (response.ok || response.type === 'opaque') {
          await offlineCache.put(request, response.clone());
          return response;
        }
        return cached || response;
      } catch (error) {
        if (cached) return cached;
        throw error;
      }
    })());
    return;
  }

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
  if (isTranslation) {
    event.respondWith((async () => {
      try {
        return await fetch(request);
      } catch (error) {
        if (!(await loadOfflineAccessPreference())) throw error;
        const offlineCache = await caches.open(OFFLINE_CACHE);
        const cached = await offlineCache.match(request, { ignoreVary: true });
        if (cached) return cached;
        throw error;
      }
    })());
    return;
  }
  const isZion3DModel = isLocalResource
    && (url.pathname.startsWith('/asset/zion3d/characters/')
      || url.pathname.startsWith('/asset/zion3d/props/')
      || url.pathname.startsWith('/asset/zion3d/nature/'))
    && url.pathname.endsWith('.glb');
  const isZion3DAsset = isLocalResource
    && url.pathname.startsWith('/asset/zion3d/');
  const isOfflineAccessAsset = isLocalResource
    && (OFFLINE_ACCESS_ASSETS.includes(url.pathname) || isZion3DModel);
  if (isOfflineAccessAsset) {
    event.respondWith((async () => {
      const enabled = await loadOfflineAccessPreference();
      if (!enabled) return isZion3DAsset ? fetchZionAsset(request) : fetch(request);

      const offlineCache = await caches.open(OFFLINE_CACHE);
      try {
        const response = isZion3DAsset ? await fetchZionAsset(request) : await fetch(request);
        if (response.ok) {
          try {
            await offlineCache.put(request, response.clone());
          } catch (error) {
            console.warn(`Could not cache offline resource: ${url.pathname}`, error);
          }
        }
        return response;
      } catch (error) {
        const cached = await offlineCache.match(request, { ignoreVary: true });
        if (cached) return cached;
        throw error;
      }
    })());
    return;
  }

  const isPreCachedReferenceData = isLocalResource
    && PRE_CACHED_REFERENCE_DATA.includes(url.pathname);
  event.respondWith(staleWhileRevalidate(
    event,
    isPreCachedReferenceData ? DATA_CACHE : APP_CACHE,
    isZion3DAsset ? fetchZionAsset : fetch
  ));
});

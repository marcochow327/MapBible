// 1. 全域變數定義區 (放在最上面)
let buildLocationsDataMap= [];
let map;
let marker;
let markerCluster;
let mapTypeLayers = {};
let selectedMapType = 'satellite';
let offlineBasemapUnavailable = false;
let mapTypeControlRoot = null;
let mapTypeControlOptions = [];
let mapStoryCharactersEnabled = false;
let layers = {}; // 解決 ReferenceError: layers is not defined
let offlineWorldCountriesLayer;
let offlineRegionalCountriesLayer;
let offlineRegionalDetailsLayer;
let offlineRegionalTerrainLayer;
let offlineRegionalTerrainUnavailable = false;
let offlineRegionalTerrainVisible = false;
let mode = 'default';
let allMarkers = []; // 存放所有 marker 對象，方便搜尋時 flyTo 和 openPopup
let bibleLocations = []; // 聖經地點數據，於同步完成後賦值
let unlockedFiguresLayer = null;
let unlockedFigureMarkers = new Map();
let searchTimeout = null;
let searchLogicAbortController = null;
let sidebarVerseRequestId = 0;
let bundledLocationsReady = false;
let liveLocationsReady = false;
const STARTUP_TIMEOUT_DELAY_MS = 15000;
const STARTUP_PROGRESS_STORAGE_KEY = 'mapbible-startup-step-timings-v1';
const STARTUP_PROGRESS_STEP_IDS = ['vendor', 'appMap', 'basemap', 'landing', 'ready'];
const STARTUP_PROGRESS_FALLBACK_ESTIMATE_MS = 1000;
const ZION_3D_PRELOAD_DELAY_MS = 4000;
const ZION_3D_PRELOAD_IDLE_TIMEOUT_MS = 8000;
const OFFLINE_ACCESS_STORAGE_KEY = 'mapbible-offline-access';
const OFFLINE_ACCESS_ASSETS = [
    '/json/cuv.json',
    '/json/kjv.json',
    '/data/natural-earth-50m-countries.geojson',
    '/data/natural-earth-10m-biblical-region.geojson',
    '/data/natural-earth-10m-biblical-details.geojson',
    '/data/natural-earth-50m-biblical-relief.webp'
];
let startupTimeoutTimer = null;
let startupProgressStepsCompleted = 0;
let startupProgressCurrentStepId = null;
let startupProgressCurrentStepStartedAt = 0;
let startupProgressStepEstimates = null;
let startupProgressStepTimings = {};
let startupProgressTimer = null;
let startupProgressDisplayedPercent = 0;
let startupFigurePreloadPromise = null;
let startupFigurePreloadScheduled = false;
let regionalBasemapLoad = null;
let regionalDetailsLoad = null;
let offlineBasemapLoad = null;
let offlineAccessIdleCallbackId = null;
let offlineAccessFallbackTimerId = null;
let offlineAccessPreferenceGeneration = 0;
let offlineAccessPreferenceSent = false;
let offlineAccessPreferenceLastSent = null;
let zion3DPreloadTimerId = null;
let zion3DPreloadScheduled = false;
let pageTourReadyScheduled = false;

// 定義每個模式的 UI 配置
const MODE_SETTINGS = {
    'default': { showSearch: true,  showTimeline: false, showMap: true,  bodyClass: '' },
    'journey': { showSearch: false, showTimeline: true,  showMap: true,  bodyClass: 'journey-active' },
    'geo':     { showSearch: false, showTimeline: true,  showMap: true,  bodyClass: 'geo-active' }, 
    'family':  { showSearch: true,  showTimeline: false, showMap: false, bodyClass: '' },
    'bio':     { showSearch: true,  showTimeline: false, showMap: false, bodyClass: 'bio-active' },
    'bible':   { showSearch: true,  showTimeline: false, showMap: false, bodyClass: 'bible-active' },
    'progress': { showSearch: false, showTimeline: false, showMap: false, bodyClass: 'progress-active' }
};

var location_CSV_URL = window.MAPBIBLE_REFERENCE_FEEDS.locations.url;
var Journey_CSV_URL = window.MAPBIBLE_REFERENCE_FEEDS.journeys.url;
var Family_CSV_URL = window.MAPBIBLE_REFERENCE_FEEDS.family.url;

const REFERENCE_DATA_CACHE = 'mapbible-data-v1';
const REFERENCE_FETCH_TIMEOUT_MS = 5000;
const activeReferenceDataLoads = new Map();
let referenceDataLoadId = 0;
let referenceDataLoadingStartedAt = 0;
let referenceDataLoadingTimer = null;

function renderReferenceDataLoadingIndicator() {
    const indicator = document.getElementById('referenceDataLoadingIndicator');
    if (!indicator) return;

    if (activeReferenceDataLoads.size === 0) {
        indicator.hidden = true;
        indicator.removeAttribute('aria-busy');
        return;
    }

    const labels = [...new Set(activeReferenceDataLoads.values())];
    const label = document.getElementById('referenceDataLoadingLabel');
    const elapsed = document.getElementById('referenceDataLoadingElapsed');
    if (label) label.textContent = `正在載入 ${labels.join('、')}…`;
    if (elapsed) {
        const seconds = Math.floor((Date.now() - referenceDataLoadingStartedAt) / 1000);
        elapsed.textContent = `已等候 ${seconds} 秒`;
    }
    indicator.hidden = false;
    indicator.setAttribute('aria-busy', 'true');
}

function beginReferenceDataLoading(label) {
    const id = ++referenceDataLoadId;
    activeReferenceDataLoads.set(id, String(label));
    if (activeReferenceDataLoads.size === 1) {
        referenceDataLoadingStartedAt = Date.now();
        renderReferenceDataLoadingIndicator();
        referenceDataLoadingTimer = window.setInterval(renderReferenceDataLoadingIndicator, 1000);
    } else {
        renderReferenceDataLoadingIndicator();
    }

    let active = true;
    return () => {
        if (!active) return;
        active = false;
        activeReferenceDataLoads.delete(id);
        if (activeReferenceDataLoads.size === 0 && referenceDataLoadingTimer !== null) {
            window.clearInterval(referenceDataLoadingTimer);
            referenceDataLoadingTimer = null;
        }
        renderReferenceDataLoadingIndicator();
    };
}

window.beginReferenceDataLoading = beginReferenceDataLoading;

async function openReferenceDataCache() {
    if (!('caches' in window)) return null;

    try {
        return await caches.open(REFERENCE_DATA_CACHE);
    } catch (error) {
        console.warn("無法開啟參照資料快取", error);
        return null;
    }
}

async function loadReferenceCsvText(url) {
    const cache = await openReferenceDataCache();
    let networkError;
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), REFERENCE_FETCH_TIMEOUT_MS);

    try {
        const response = await fetch(url, { cache: 'no-cache', signal: controller.signal });
        if (!response.ok) throw new Error(`Failed to load reference data (${response.status}): ${url}`);

        if (cache) {
            try {
                await cache.put(url, response.clone());
            } catch (error) {
                console.warn(`無法快取參照資料: ${url}`, error);
            }
        }

        return await response.text();
    } catch (error) {
        networkError = error;
    } finally {
        window.clearTimeout(timeoutId);
    }

    if (cache) {
        try {
            const cached = await cache.match(url, { ignoreVary: true });
            if (cached) {
                console.warn(`使用已快取的參照資料: ${url}`);
                return await cached.text();
            }
        } catch (error) {
            console.error(`無法讀取參照資料快取: ${url}`, error);
        }
    }

    const bundledFeed = Object.values(window.MAPBIBLE_REFERENCE_FEEDS)
        .find(feed => feed.url === url);
    if (bundledFeed) {
        try {
            const response = await fetch(bundledFeed.snapshotPath, { cache: 'no-cache' });
            if (!response.ok) {
                throw new Error(`Failed to load bundled reference data (${response.status}): ${bundledFeed.snapshotPath}`);
            }
            console.warn(`使用隨附的參照資料快照: ${bundledFeed.snapshotPath}`);
            return await response.text();
        } catch (error) {
            console.error(`無法載入隨附的參照資料快照: ${bundledFeed.snapshotPath}`, error);
            throw new Error(`Unable to load online or bundled reference data for ${url}`, { cause: error });
        }
    }

    throw networkError;
}

function parseReferenceCsv(csvText, options = {}) {
    return Papa.parse(csvText, {
        download: false,
        header: true,
        skipEmptyLines: true,
        ...options
    }).data;
}

const OFFLINE_COUNTRY_COLORS = [
    '#d8e6d3',
    '#f0e2b4',
    '#d9d2e8',
    '#f0d0bd',
    '#c9dfe5',
    '#e9d8c8',
    '#d7dfb3'
];

function getOfflineCountryStyle(feature) {
    const mapColor = Number(feature?.properties?.mapColor);
    const colorIndex = Number.isFinite(mapColor) ? Math.abs(mapColor) % OFFLINE_COUNTRY_COLORS.length : 0;

    return {
        color: '#89979a',
        weight: 0.7,
        opacity: 0.9,
        fillColor: OFFLINE_COUNTRY_COLORS[colorIndex],
        fillOpacity: 0.88
    };
}

function getOfflineRegionalCountryStyle(feature) {
    const style = getOfflineCountryStyle(feature);
    return {
        ...style,
        fillOpacity: offlineRegionalTerrainLayer
            && !offlineRegionalTerrainUnavailable
            && map?.hasLayer(offlineRegionalTerrainLayer)
            ? 0.18
            : style.fillOpacity
    };
}

function getOfflineMapDetailStyle(feature) {
    if (feature?.properties?.kind === 'lake') {
        return {
            color: '#6097a8',
            weight: 0.8,
            opacity: 0.9,
            fillColor: '#a9ced9',
            fillOpacity: 0.82
        };
    }

    return {
        color: '#397f9a',
        weight: 1.6,
        opacity: 0.92,
        lineCap: 'round',
        lineJoin: 'round'
    };
}

function createOfflinePlaceLabel(feature, latlng) {
    const iconElement = document.createElement('span');
    const dotElement = document.createElement('span');
    dotElement.className = 'offline-place-label__dot';
    const nameElement = document.createElement('span');
    nameElement.className = 'offline-place-label__text';
    nameElement.textContent = feature.properties.name;
    iconElement.appendChild(dotElement);
    iconElement.appendChild(nameElement);

    return L.marker(latlng, {
        pane: 'offlinePlaceLabelPane',
        interactive: false,
        icon: L.divIcon({
            className: 'offline-place-label-icon',
            html: iconElement,
            iconSize: null,
            iconAnchor: [0, 7]
        })
    });
}

function updateOfflineBasemapDetail() {
    if (!map || !offlineRegionalCountriesLayer || !MODE_SETTINGS[mode]?.showMap) return;

    const regionalZoom = map.getZoom() >= 4;
    const showTerrain = regionalZoom && map.getZoom() <= 9 && !offlineRegionalTerrainUnavailable;
    if (showTerrain && !map.hasLayer(offlineRegionalTerrainLayer)) {
        offlineRegionalTerrainLayer.addTo(map);
    } else if (!showTerrain && map.hasLayer(offlineRegionalTerrainLayer)) {
        map.removeLayer(offlineRegionalTerrainLayer);
    }

    const terrainVisible = map.hasLayer(offlineRegionalTerrainLayer);
    if (terrainVisible !== offlineRegionalTerrainVisible) {
        offlineRegionalTerrainVisible = terrainVisible;
        offlineRegionalCountriesLayer.setStyle(getOfflineRegionalCountryStyle);
    }

    if (regionalZoom) {
        if (offlineRegionalCountriesLayer.getLayers().length > 0 && !map.hasLayer(offlineRegionalCountriesLayer)) {
            offlineRegionalCountriesLayer.addTo(map);
        }
        if (offlineRegionalDetailsLayer.getLayers().length > 0 && !map.hasLayer(offlineRegionalDetailsLayer)) {
            offlineRegionalDetailsLayer.addTo(map);
        }
        loadRegionalBasemap();
        loadRegionalMapDetails();
    } else {
        if (map.hasLayer(offlineRegionalCountriesLayer)) map.removeLayer(offlineRegionalCountriesLayer);
        if (map.hasLayer(offlineRegionalDetailsLayer)) map.removeLayer(offlineRegionalDetailsLayer);
    }
}

async function fetchGeoJson(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Failed to load offline map data (${response.status}): ${url}`);
    return response.json();
}

async function loadRegionalBasemap() {
    if (regionalBasemapLoad) return regionalBasemapLoad;

    regionalBasemapLoad = fetchGeoJson('/data/natural-earth-10m-biblical-region.geojson')
        .then(data => {
            offlineRegionalCountriesLayer.addData(data);
            if (map.getZoom() >= 4) offlineRegionalCountriesLayer.addTo(map);
            performance.mark('mapbible:regional-basemap-ready');
        })
        .catch(error => {
            regionalBasemapLoad = null;
            console.warn('Detailed offline map could not be loaded:', error);
        });

    return regionalBasemapLoad;
}

async function loadRegionalMapDetails() {
    if (regionalDetailsLoad) return regionalDetailsLoad;

    regionalDetailsLoad = fetchGeoJson('/data/natural-earth-10m-biblical-details.geojson')
        .then(data => {
            offlineRegionalDetailsLayer.addData(data);
            if (map.getZoom() >= 4) offlineRegionalDetailsLayer.addTo(map);
            performance.mark('mapbible:regional-map-details-ready');
        })
        .catch(error => {
            regionalDetailsLoad = null;
            console.warn('Offline river and place details could not be loaded:', error);
        });

    return regionalDetailsLoad;
}

async function loadOfflineBasemap() {
    if (offlineBasemapLoad) return offlineBasemapLoad;
    offlineBasemapLoad = fetchGeoJson('/data/natural-earth-50m-countries.geojson')
        .then(data => {
            offlineWorldCountriesLayer.addData(data);
            offlineBasemapUnavailable = false;
            updateMapTypeControl();
            performance.mark('mapbible:global-basemap-ready');
        })
        .catch(error => {
            offlineBasemapLoad = null;
            offlineBasemapUnavailable = true;
            updateMapTypeControl();
            if (selectedMapType === 'terrain' && navigator.onLine !== false) {
                selectMapType('satellite');
            }
            console.warn('Global offline map could not be loaded:', error);
        });
    return offlineBasemapLoad;
}

function scheduleOfflineBasemapLoad() {
    if (offlineBasemapLoad) return;
    const run = () => {
        void loadOfflineBasemap();
    };
    if (typeof window.requestIdleCallback === 'function') {
        window.requestIdleCallback(run, { timeout: 1500 });
    } else {
        window.setTimeout(run, 400);
    }
}

function scheduleRegionalBasemapLoad() {
    if (!map || !MODE_SETTINGS[mode]?.showMap || map.getZoom() < 4 || regionalBasemapLoad) return;
    window.setTimeout(() => {
        if (map && MODE_SETTINGS[mode]?.showMap && map.getZoom() >= 4) {
            updateOfflineBasemapDetail();
        }
    }, 1200);
}

function isMapTypeAvailable(type) {
    if (type === 'terrain') return !offlineBasemapUnavailable;
    if (type === 'satellite') return true;
    return type === 'street' && navigator.onLine !== false;
}

function updateMapTypeControl() {
    if (!mapTypeControlRoot) return;

    const english = document.documentElement.lang === 'en';
    const labels = english
        ? {
            title: 'Map layers',
            terrain: 'Terrain map',
            street: 'Street map',
            satellite: 'Satellite map',
            storyCharacters: 'Story characters'
        }
        : {
            title: '地圖圖層',
            terrain: '地形地圖',
            street: '街道地圖',
            satellite: '衛星地圖',
            storyCharacters: '故事人物'
        };
    const toggle = mapTypeControlRoot.querySelector('.map-type-control__toggle');
    const panel = mapTypeControlRoot.querySelector('.map-type-control__panel');
    const storyCharactersToggle = mapTypeControlRoot.querySelector('.map-type-control__story-toggle');
    toggle.setAttribute('aria-label', labels.title);
    toggle.title = labels.title;
    panel.setAttribute('aria-label', labels.title);
    mapTypeControlRoot.querySelector('.map-type-control__heading').textContent = labels.title;

    for (const option of mapTypeControlOptions) {
        const available = isMapTypeAvailable(option.type);
        option.button.textContent = labels[option.type];
        option.button.disabled = !available;
        option.button.classList.toggle('is-unavailable', !available);
        option.button.setAttribute('aria-pressed', String(selectedMapType === option.type));
        option.button.title = available
            ? labels[option.type]
            : (english ? 'Unavailable' : '目前無法使用');
    }
    storyCharactersToggle.textContent = labels.storyCharacters;
    storyCharactersToggle.setAttribute('aria-pressed', String(mapStoryCharactersEnabled));
    storyCharactersToggle.title = labels.storyCharacters;
}

function getMapTypeLayer(type) {
    if (type !== 'satellite') return mapTypeLayers[type];
    return navigator.onLine === false
        ? mapTypeLayers.satelliteOffline
        : mapTypeLayers.satellite;
}

function selectMapType(type) {
    if (!map || !isMapTypeAvailable(type)) return;

    selectedMapType = type;
    for (const layer of Object.values(mapTypeLayers)) {
        if (map.hasLayer(layer)) map.removeLayer(layer);
    }
    if (type === 'terrain') {
        void loadOfflineBasemap();
    } else {
        getMapTypeLayer(type).addTo(map);
    }

    if (typeof map.invalidateSize === 'function') map.invalidateSize(false);
    updateOfflineBasemapDetail();
    updateMapTypeControl();
}

function handleMapConnectivityChange() {
    updateMapTypeControl();
    if (navigator.onLine === false) {
        if (selectedMapType === 'street') {
            selectMapType('satellite');
        } else if (selectedMapType === 'satellite') {
            selectMapType('satellite');
        }
        return;
    }
    if (selectedMapType === 'satellite') {
        selectMapType('satellite');
    }
    if (navigator.onLine !== false && offlineBasemapUnavailable && MODE_SETTINGS[mode]?.showMap) {
        void loadOfflineBasemap();
    }
}

function setMapStoryCharactersEnabled(enabled) {
    mapStoryCharactersEnabled = Boolean(enabled);
    updateMapTypeControl();
    renderUnlockedFiguresOnMap();
}

function createMapTypeControl() {
    const control = L.control({ position: 'bottomleft' });
    control.onAdd = () => {
        const root = L.DomUtil.create('div', 'map-type-control');
        const panel = L.DomUtil.create('div', 'map-type-control__panel', root);
        panel.hidden = true;
        panel.setAttribute('role', 'group');
        panel.innerHTML = '<span class="map-type-control__heading"></span>';

        mapTypeControlOptions = ['satellite', 'terrain', 'street'].map(type => {
            const button = L.DomUtil.create('button', 'map-type-control__option', panel);
            button.type = 'button';
            button.addEventListener('click', () => selectMapType(type));
            return { type, button };
        });

        const storyCharactersToggle = L.DomUtil.create(
            'button',
            'map-type-control__option map-type-control__story-toggle',
            panel
        );
        storyCharactersToggle.type = 'button';
        storyCharactersToggle.setAttribute('aria-pressed', 'false');
        storyCharactersToggle.addEventListener('click', () => {
            setMapStoryCharactersEnabled(!mapStoryCharactersEnabled);
        });

        const toggle = L.DomUtil.create('button', 'map-type-control__toggle', root);
        toggle.type = 'button';
        toggle.textContent = '🗺️';
        toggle.setAttribute('aria-expanded', 'false');
        toggle.setAttribute('aria-controls', 'mapTypeOptions');
        panel.id = 'mapTypeOptions';
        toggle.addEventListener('click', () => {
            panel.hidden = !panel.hidden;
            toggle.setAttribute('aria-expanded', String(!panel.hidden));
        });

        mapTypeControlRoot = root;
        L.DomEvent.disableClickPropagation(root);
        L.DomEvent.disableScrollPropagation(root);
        updateMapTypeControl();
        return root;
    };
    control.addTo(map);
}

function setMapLayersVisible(visible) {
    if (!map) return;

    if (!visible) {
        for (const layer of Object.values(mapTypeLayers)) {
            if (map.hasLayer(layer)) map.removeLayer(layer);
        }
        if (offlineRegionalTerrainLayer && map.hasLayer(offlineRegionalTerrainLayer)) {
            map.removeLayer(offlineRegionalTerrainLayer);
            offlineRegionalTerrainVisible = false;
        }
        if (offlineRegionalCountriesLayer && map.hasLayer(offlineRegionalCountriesLayer)) {
            map.removeLayer(offlineRegionalCountriesLayer);
        }
        if (offlineRegionalDetailsLayer && map.hasLayer(offlineRegionalDetailsLayer)) {
            map.removeLayer(offlineRegionalDetailsLayer);
        }
        return;
    }

    const selectedLayer = getMapTypeLayer(selectedMapType);
    for (const layer of Object.values(mapTypeLayers)) {
        if (layer === selectedLayer && !map.hasLayer(layer)) {
            layer.addTo(map);
        } else if (layer !== selectedLayer && map.hasLayer(layer)) {
            map.removeLayer(layer);
        }
    }
    if (typeof map.invalidateSize === 'function') map.invalidateSize(false);
    if (selectedMapType === 'terrain' || navigator.onLine === false) {
        void loadOfflineBasemap();
    } else {
        scheduleOfflineBasemapLoad();
    }
    updateOfflineBasemapDetail();
}

function getOfflineAccessEnabled() {
    try {
        const stored = localStorage.getItem(OFFLINE_ACCESS_STORAGE_KEY);
        if (stored === 'true') return true;
        if (stored === 'false') return false;
        return window.mapBibleSettings?.getRecommendedOfflineAccess?.() ?? true;
    } catch (error) {
        console.warn('Could not read offline access preference; keeping offline access enabled.', error);
        return true;
    }
}

function sendOfflineAccessPreference(enabled) {
    if (window.MAPBIBLE_OFFLINE_PREVIEW_REQUIRED || !('serviceWorker' in navigator)) return;

    navigator.serviceWorker.ready.then(registration => {
        const worker = navigator.serviceWorker.controller || registration.active;
        worker?.postMessage({ type: 'SET_OFFLINE_ACCESS', enabled });
    }).catch(error => {
        console.warn('Could not update offline access setting:', error);
    });
}

function cancelScheduledOfflineAccessPreference() {
    offlineAccessPreferenceGeneration++;
    if (offlineAccessIdleCallbackId !== null) {
        window.cancelIdleCallback?.(offlineAccessIdleCallbackId);
        offlineAccessIdleCallbackId = null;
    }
    if (offlineAccessFallbackTimerId !== null) {
        window.clearTimeout(offlineAccessFallbackTimerId);
        offlineAccessFallbackTimerId = null;
    }
}

function scheduleOfflineAccessPreference(enabled) {
    const preference = Boolean(enabled);
    if (offlineAccessPreferenceSent && offlineAccessPreferenceLastSent === preference) return;

    cancelScheduledOfflineAccessPreference();
    const scheduleGeneration = offlineAccessPreferenceGeneration;
    const sendPreference = () => {
        if (scheduleGeneration !== offlineAccessPreferenceGeneration) return;
        offlineAccessIdleCallbackId = null;
        offlineAccessFallbackTimerId = null;
        offlineAccessPreferenceSent = true;
        offlineAccessPreferenceLastSent = preference;
        sendOfflineAccessPreference(preference);
    };

    if (!preference) {
        sendPreference();
    } else if (typeof window.requestIdleCallback === 'function') {
        offlineAccessIdleCallbackId = window.requestIdleCallback(sendPreference, { timeout: 5000 });
    } else {
        offlineAccessFallbackTimerId = window.setTimeout(sendPreference, 3000);
    }
}

window.setOfflineAccess = function(enabled) {
    const checkbox = document.getElementById('offlineAccessCheckbox');
    if (checkbox) checkbox.checked = Boolean(enabled);

    try {
        localStorage.setItem(OFFLINE_ACCESS_STORAGE_KEY, String(Boolean(enabled)));
    } catch (error) {
        console.error('Could not save offline access setting:', error);
        if (checkbox) checkbox.checked = getOfflineAccessEnabled();
        return;
    }

    cancelScheduledOfflineAccessPreference();
    offlineAccessPreferenceSent = true;
    offlineAccessPreferenceLastSent = Boolean(enabled);
    const status = document.getElementById('offlineAccessStatus');
    if (status) status.textContent = enabled ? '準備離線資料…' : '已關閉離線下載';
    sendOfflineAccessPreference(Boolean(enabled));
};

function initializeOfflineAccessControl() {
    const checkbox = document.getElementById('offlineAccessCheckbox');
    if (!checkbox) return;

    if (window.MAPBIBLE_OFFLINE_PREVIEW_REQUIRED) {
        checkbox.disabled = true;
        checkbox.checked = false;
        const status = document.getElementById('offlineAccessStatus');
        if (status) status.textContent = '開發模式無法下載離線資料；請使用 npm run build 和 npm run preview 測試';
        return;
    }

    checkbox.checked = getOfflineAccessEnabled();
    checkbox.addEventListener('change', () => window.setOfflineAccess(checkbox.checked));
    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.addEventListener('message', event => {
            if (event.data?.type !== 'OFFLINE_ACCESS_STATUS') return;
            if (event.data.status === 'ready') {
                window.mapBibleZion3D?.sync?.();
            }
            const status = document.getElementById('offlineAccessStatus');
            if (!status) return;
            const completed = Number(event.data.completed);
            const total = Number(event.data.total);
            const downloadingLabel = Number.isFinite(completed) && Number.isFinite(total) && total > 0
                ? `正在下載離線資料（${completed}/${total}）…`
                : '正在下載離線資料…';
            const messages = {
                downloading: downloadingLabel,
                ready: '衛星及地形地圖、和合本、KJV 可離線使用',
                disabled: '已關閉並清除離線資料',
                failed: event.data.error || '下載失敗，請檢查網路或儲存空間'
            };
            status.textContent = messages[event.data.status] || '狀態未知';
            if (typeof refreshOfflineVersionIndicators === 'function') {
                refreshOfflineVersionIndicators();
            }
        });
    }

    const status = document.getElementById('offlineAccessStatus');
    if (status && !('serviceWorker' in navigator)) {
        status.textContent = '此瀏覽器不支援離線快取';
    } else if (status) {
        status.textContent = checkbox.checked ? '離線存取已啟用' : '離線存取已關閉';
    }
}

function initializeAcknowledgements() {
    const dialog = document.getElementById('acknowledgementsDialog');
    const openButton = document.getElementById('acknowledgementsBtn');
    const closeButton = document.getElementById('closeAcknowledgements');
    if (!dialog || !openButton || !closeButton) return;

    openButton.addEventListener('click', () => {
        document.getElementById('menuDropdown')?.classList.add('hidden');
        dialog.classList.remove('hidden');
        dialog.classList.add('flex');
        closeButton.focus();
    });
    const closeDialog = () => {
        dialog.classList.add('hidden');
        dialog.classList.remove('flex');
        openButton.focus();
    };
    closeButton.addEventListener('click', closeDialog);
    dialog.addEventListener('click', event => {
        if (event.target === dialog) closeDialog();
    });
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && !dialog.classList.contains('hidden')) closeDialog();
    });
}

async function syncLocationData(url) {
    const rows = parseReferenceCsv(await loadReferenceCsvText(url), {
        transformHeader: (header) => header.trim()
    });

    return mapLocationRows(rows);
}

function mapLocationRows(rows) {
    return rows.map(row => {
        const latitudeText = String(row.lat ?? '').trim();
        const longitudeText = String(row.lng ?? '').trim();
        const latitude = Number(latitudeText);
        const longitude = Number(longitudeText);
        if (!latitudeText || !longitudeText ||
            !Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
            !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
            throw new Error(
                `Invalid coordinates for location ${row.id} (${row.name}): lat=${latitudeText || '(blank)'}, lng=${longitudeText || '(blank)'}`
            );
        }

        return {
            id: parseInt(row.id),
            name: row.name,
            name_also: row.name_also || '',
            exclusions: row.exclusions || '',
            verse_confirm: row.verse_confirm || '',
            verse_exclusion: row.verse_exclusion || '',
            en: row.en,
            pos: [latitude, longitude],
            history: row.history,
            verse: { ref: row.verse_ref, text: row.verse_text }
        };
    });
}

async function loadLocalLocationSnapshot() {
    const feed = window.MAPBIBLE_REFERENCE_FEEDS.locations;
    const response = await fetch(feed.snapshotPath);
    if (!response.ok) {
        throw new Error(`Failed to load bundled location data (${response.status}): ${feed.snapshotPath}`);
    }

    const rows = parseReferenceCsv(await response.text(), {
        transformHeader: header => header.trim()
    });
    const locations = mapLocationRows(rows);
    if (locations.length === 0) {
        throw new Error(`Bundled location data is empty: ${feed.snapshotPath}`);
    }
    return locations;
}

async function syncJourneyData(url) {
    try {
        const data = parseReferenceCsv(await loadReferenceCsvText(url));
        if (data.length > 0) {
            if (typeof buildJourneyDataMap === 'function') {
                buildJourneyDataMap(data);
            } else {
                console.warn("⚠️ buildJourneyDataMap 函數未定義，無法建立分組地圖");
            }
        }
        return data;
    } catch (error) {
        console.error("Journey CSV 解析失敗", error);
        throw error;
    }
}

async function syncFamilyData(url) {
    let rows = parseReferenceCsv(await loadReferenceCsvText(url));
    window.familyDataRows = rows;
    const missingBiographies = rows.filter(row => !String(row.Biography || '').trim());
    if (missingBiographies.length && typeof window.mergeFamilyBiographyRows === 'function') {
        const familyFeed = window.MAPBIBLE_REFERENCE_FEEDS.family;
        try {
            const snapshotResponse = await fetch(familyFeed.snapshotPath, { cache: 'no-cache' });
            if (!snapshotResponse.ok) {
                throw new Error(`Failed to load Family snapshot (${snapshotResponse.status}).`);
            }
            const snapshotRows = parseReferenceCsv(await snapshotResponse.text());
            rows = window.mergeFamilyBiographyRows(rows, snapshotRows);
            const stillMissing = rows.filter(row => !String(row.Biography || '').trim()).length;
            if (stillMissing) {
                console.error(`Family feed and snapshot are missing Biography for ${stillMissing} people.`);
            } else {
                console.warn(`Filled Biography from the bundled Family snapshot for ${missingBiographies.length} people.`);
            }
        } catch (error) {
            console.error('Unable to load Biography from the bundled Family snapshot.', error);
        }
    }
    window.familyDataRows = rows;
    let processedData = rows;
    if (typeof buildFamilyDataMap === 'function') {
        processedData = buildFamilyDataMap(rows);
    } else {
        console.warn("⚠️ buildFamilyDataMap 函數未定義，無法處理離線資料");
    }
    window.bibleFamilyTree = processedData;
    bibleFamilyTree = processedData;
    return window.bibleFamilyTree;
}
// 2. 初始化地圖 (只執行一次)
function initApp(initialLandingMode) {    
    if (map) return; // 防止重複初始化

    const southWest = L.latLng(-30, -500); 
    const northEast = L.latLng(70, 500);
    const bounds = L.latLngBounds(southWest, northEast);
    const defaultLanding = initialLandingMode === 'default';

    map = L.map('map', {
        attributionControl: true,
        zoomControl: false,
        maxZoom: 19,
        preferCanvas: true
    }).setView(defaultLanding ? [31.7, 35.2] : [31.5, 35], defaultLanding ? 7 : 5);
    map.attributionControl.setPrefix(false);
    map.getContainer().style.backgroundColor = '#b8d3df';

    const offlineWorldPane = map.createPane('offlineWorldPane');
    offlineWorldPane.style.zIndex = '190';
    const offlineTerrainPane = map.createPane('offlineTerrainPane');
    offlineTerrainPane.style.zIndex = '191';
    const offlineRegionalPane = map.createPane('offlineRegionalPane');
    offlineRegionalPane.style.zIndex = '192';
    const offlineDetailPane = map.createPane('offlineDetailPane');
    offlineDetailPane.style.zIndex = '193';
    const offlinePlaceLabelPane = map.createPane('offlinePlaceLabelPane');
    offlinePlaceLabelPane.style.zIndex = '194';
    offlinePlaceLabelPane.style.pointerEvents = 'none';

    offlineWorldCountriesLayer = L.geoJSON(null, {
        pane: 'offlineWorldPane',
        renderer: L.canvas({ pane: 'offlineWorldPane' }),
        style: getOfflineCountryStyle,
        interactive: false
    }).addTo(map);
    offlineRegionalTerrainLayer = L.imageOverlay(
        '/data/natural-earth-50m-biblical-relief.webp',
        [[5, -15], [52, 65]],
        {
            pane: 'offlineTerrainPane',
            interactive: false,
            alt: 'Natural Earth shaded relief with relative-elevation colors'
        }
    );
    offlineRegionalTerrainLayer.on('load', () => performance.mark('mapbible:regional-terrain-ready'));
    offlineRegionalTerrainLayer.on('error', event => {
        console.warn('Offline terrain relief could not be loaded; keeping the base offline map.', event.error || event);
        offlineRegionalTerrainUnavailable = true;
        if (map.hasLayer(offlineRegionalTerrainLayer)) map.removeLayer(offlineRegionalTerrainLayer);
        offlineRegionalTerrainVisible = false;
        offlineRegionalCountriesLayer.setStyle(getOfflineCountryStyle);
    });
    offlineRegionalCountriesLayer = L.geoJSON(null, {
        pane: 'offlineRegionalPane',
        renderer: L.canvas({ pane: 'offlineRegionalPane' }),
        style: getOfflineRegionalCountryStyle,
        interactive: false
    });
    offlineRegionalDetailsLayer = L.geoJSON(null, {
        pane: 'offlineDetailPane',
        renderer: L.canvas({ pane: 'offlineDetailPane' }),
        style: getOfflineMapDetailStyle,
        pointToLayer: createOfflinePlaceLabel,
        onEachFeature: (feature, layer) => {
            if (feature.properties?.kind !== 'place' && feature.properties?.name) {
                layer.bindTooltip(feature.properties.name, {
                    sticky: true,
                    className: 'offline-map-feature-tooltip'
                });
            }
        }
    });

    const openStreetMapAttribution = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
    mapTypeLayers = {
        satellite: L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
            maxZoom: 19,
            maxNativeZoom: 17,
            attribution: 'Source: Esri, Vantor, Earthstar Geographics, and the GIS User Community'
        }),
        satelliteOffline: L.tileLayer('https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MODIS_Terra_CorrectedReflectance_TrueColor/default/2026-11-20/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpeg', {
            maxZoom: 19,
            maxNativeZoom: 8,
            minZoom: 0,
            bounds: [[5, -15], [52, 65]],
            noWrap: true,
            attribution: 'Imagery &copy; <a href="https://earthdata.nasa.gov/gibs">NASA GIBS</a> (MODIS Terra)'
        }),
        street: L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 19,
            attribution: openStreetMapAttribution
        })
    };
    for (const [type, layer] of Object.entries(mapTypeLayers)) {
        layer.on('tileerror', () => {
            const isSatelliteLayer = type === 'satellite' || type === 'satelliteOffline';
            const isSelectedLayer = selectedMapType === type
                || (selectedMapType === 'satellite' && isSatelliteLayer);
            if (navigator.onLine === false && isSelectedLayer && map.hasLayer(layer)) {
                selectMapType('terrain');
            }
        });
    }
    createMapTypeControl();
    window.addEventListener('online', handleMapConnectivityChange);
    window.addEventListener('offline', handleMapConnectivityChange);
    window.addEventListener('mapbible:settings-changed', updateMapTypeControl);
    window.OFFLINE_BASEMAP_READY = (selectedMapType === 'terrain' || navigator.onLine === false)
        && MODE_SETTINGS[initialLandingMode]?.showMap
        ? loadOfflineBasemap()
        : Promise.resolve();
    map.on('zoomend moveend', updateOfflineBasemapDetail);
    performance.mark('mapbible:map-created');

    map.setMaxBounds(bounds);
    map.options.minZoom = 3; //
	
    markerCluster = L.markerClusterGroup({
        maxClusterRadius: 30, // Markers will merge if they are within 50px of the cluster center
        disableClusteringAtZoom: 13,
        spiderfyOnMaxZoom: true,
        showCoverageOnHover: false
    });
    map.addLayer(markerCluster);

    renderData(); 
    addMapClickLogger();
}

// 3. 渲染資料 (可多次呼叫)
function renderData() {
    window.bibleLocations = bibleLocations;
    if (!markerCluster || !bibleLocations) return;

    // 清除舊標記
    markerCluster.clearLayers();
    allMarkers = [];

    bibleLocations.forEach(loc => {
        const marker = L.marker(loc.pos);
        const label = document.createElement('span');
        label.textContent = loc.name;
        marker.bindTooltip(label, { permanent: true, direction: 'bottom', className: 'main-loc-label', offset: [0, 10] });
        marker.on('click', (e) => {
            L.DomEvent.stopPropagation(e);
            showInfo(loc);
        });
        marker.locData = loc;
        allMarkers.push(marker);
        markerCluster.addLayer(marker);
    });

    renderUnlockedFiguresOnMap();
    
    // 重新初始化搜尋與選單邏輯
    if (typeof initSearchLogic === 'function') initSearchLogic();
    if (typeof initMenuListeners === 'function') initMenuListeners();
}

function renderUnlockedFiguresOnMap() {
    if (!map || typeof L === 'undefined') return;
    if (!unlockedFiguresLayer) {
        unlockedFiguresLayer = L.layerGroup();
    }
    unlockedFiguresLayer.clearLayers();
    unlockedFigureMarkers.clear();

    if (mode !== 'default' || !mapStoryCharactersEnabled) {
        if (map.hasLayer(unlockedFiguresLayer)) map.removeLayer(unlockedFiguresLayer);
        return;
    }

    const figures = typeof window.mapBibleProgress?.getBiblicalFigures === 'function'
        ? window.mapBibleProgress.getBiblicalFigures()
        : [];
    const unlocked = figures.filter(fig => fig.unlocked && Array.isArray(fig.mapPos));
    if (unlocked.length === 0) return;

    unlocked.forEach(figure => {
        const markerEl = document.createElement('div');
        markerEl.className = 'map-figure-marker';
        markerEl.textContent = figure.icon;

        const icon = L.divIcon({
            className: 'map-figure-marker-wrapper',
            html: markerEl.outerHTML,
            iconSize: [40, 40],
            iconAnchor: [20, 20]
        });

        const figMarker = L.marker(figure.mapPos, { icon, zIndexOffset: 450 });
        figMarker.bindTooltip(`${figure.name}（${figure.title}）`, {
            direction: 'top',
            offset: [0, -18],
            className: 'main-loc-label'
        });

        const popupRoot = document.createElement('div');
        popupRoot.className = 'map-figure-popup';

        const titleEl = document.createElement('h4');
        titleEl.textContent = `${figure.icon} ${figure.name} · ${figure.title}`;
        const placeEl = document.createElement('p');
        placeEl.className = 'map-figure-popup-place';
        placeEl.textContent = `📍 ${figure.mapPlace}`;
        const quoteEl = document.createElement('p');
        quoteEl.className = 'map-figure-popup-quote';
        quoteEl.textContent = `「${figure.quote}」`;

        const actions = document.createElement('div');
        actions.className = 'map-figure-popup-actions';

        const readBtn = document.createElement('button');
        readBtn.type = 'button';
        readBtn.textContent = `📖 ${figure.book} ${figure.chapter}章`;
        readBtn.addEventListener('click', () => {
            if (typeof window.jumpToBible === 'function') {
                window.jumpToBible(figure.book, figure.chapter, 1);
            }
        });

        const bioBtn = document.createElement('button');
        bioBtn.type = 'button';
        bioBtn.textContent = '📜 人物生平';
        bioBtn.addEventListener('click', () => {
            if (typeof window.openFigureBio === 'function') {
                window.openFigureBio(figure.bioPersonId || figure.bioName);
            }
        });

        const cityBtn = document.createElement('button');
        cityBtn.type = 'button';
        cityBtn.textContent = '🏰 回聖城';
        cityBtn.addEventListener('click', () => {
            if (typeof changeMode === 'function') {
                changeMode('progress');
            }
        });

        actions.append(readBtn, bioBtn, cityBtn);
        popupRoot.append(titleEl, placeEl, quoteEl, actions);
        figMarker.bindPopup(popupRoot, { maxWidth: 260 });

        unlockedFiguresLayer.addLayer(figMarker);
        unlockedFigureMarkers.set(figure.id, figMarker);
    });

    if (!map.hasLayer(unlockedFiguresLayer)) {
        map.addLayer(unlockedFiguresLayer);
    }
}

function initMarkers() {
    // 1. 初始化或清空
    if (markerCluster) {
        map.removeLayer(markerCluster);
    }
    
    // 初始化聚類（Cluster）
    markerCluster = L.markerClusterGroup({
        disableClusteringAtZoom: 13,
        spiderfyOnMaxZoom: true,
        showCoverageOnHover: false
    });

    allMarkers = [];

    if (typeof bibleLocations !== 'undefined') {
        bibleLocations.forEach(loc => {
            // --- 關鍵：不傳入 icon 參數，Leaflet 就會自動放回藍色 Logo ---
            const marker = L.marker(loc.pos);

            // --- 關鍵：使用 Tooltip 來放置地名 ---
            const label = document.createElement('span');
            label.textContent = loc.name;
            marker.bindTooltip(label, { 
                permanent: true, 
                direction: 'bottom', // 在圖標下方
                className: 'main-loc-label',
                // [水平, 垂直] 
                // 如果覺得標籤還是偏右，請確保水平位移是 0
                offset: [-100, 15], 
                opacity: 0.9
            });

            // 點擊事件
            marker.on('click', (e) => {
                L.DomEvent.stopPropagation(e);
                showInfo(loc);
            });

            // 存入數組供搜尋功能使用
            marker.locData = loc;
            allMarkers.push(marker);
            markerCluster.addLayer(marker);
        });
    }
    map.addLayer(markerCluster);
}

function searchLocation(name) {
    const targetMarker = allMarkers.find(m => m.locData.name === name || m.locData.en === name);
    if (targetMarker) {
        const pos = targetMarker.getLatLng();
        map.flyTo(pos, 15, { duration: 1.5 });
        
        // 如果要在 FlyTo 結束後打開資訊
        setTimeout(() => {
            showInfo(targetMarker.locData);
            // 注意：使用 Cluster 時，直接 openPopup 可能無效（因為點可能被聚合了）
            // zoomToVisible 會自動放大到該點出現並打開 Popup
            markerCluster.zoomToShowLayer(targetMarker, () => {
                targetMarker.openPopup(); 
            });
        }, 1600);
    }
}

window.openRandomBibleLocation = function() {
    changeMode('default');
    if (!map || !markerCluster || !Array.isArray(allMarkers) || allMarkers.length === 0) return null;

    map.stop();
    const targetMarker = allMarkers[Math.floor(Math.random() * allMarkers.length)];
    searchLocation(targetMarker.locData.name);
    return targetMarker.locData.name;
};

function hideAllExtraUI() {
    // 新增：離開詳細模式時恢復 clustering
    restoreClustering();
    
    // 隱藏旅程導航
    const journeyNav = document.getElementById('journeyNav');
    if (journeyNav) journeyNav.style.display = 'none';

    // 隱藏族譜容器
    const familyTree = document.getElementById('familyTreeContainer');
    if (familyTree) familyTree.style.display = 'none';
    const bioContainer = document.getElementById('bioModeContainer');
    if (bioContainer) {
        bioContainer.style.display = 'none';
        bioContainer.classList.remove('active');
    }
    const progressContainer = document.getElementById('readingProgressContainer');
    if (progressContainer) progressContainer.classList.remove('active');

    // 隱藏勢力範圍控制條 (如果有的話)
    const geoControls = document.getElementById('geoControls');
    if (geoControls) geoControls.style.display = 'none';
    
    // 如果有正在運行的旅程，停止它 (清空 Layer 與 Interval)
    if (typeof clearJourney === 'function') {clearJourney();}
	
	const bibleContainer = document.getElementById('bibleReaderContainer');
    if (bibleContainer) bibleContainer.classList.remove('active');

    // 隱藏家譜容器
    const familyContainer = document.getElementById('familyTreeContainer');
    if (familyContainer) {
        familyContainer.style.display = 'none';
        familyContainer.classList.remove('active');
    }
}

// --- 2. 模式配置器 ---
const modeConfigs = {
    'default': {
        setup: (options = {}) => {
            if (map && typeof map.invalidateSize === 'function') {
                map.invalidateSize();
            }
            if (markerCluster && map) { 
                if (!map.hasLayer(markerCluster)) map.addLayer(markerCluster);
            }
            if (typeof loadDefaultMarkers === 'function') loadDefaultMarkers();
            const runZoomOut = () => {
                if (!map) return;
                if (options.center && Number.isFinite(options.zoom)) {
                    if (options.instant) {
                        map.setView(options.center, options.zoom, { animate: false });
                    } else {
                        map.flyTo(options.center, options.zoom, { duration: 0.45 });
                    }
                } else if (!options.skipFlyTo
                    && (map.getZoom() !== 7 || !map.getCenter().equals([31.7, 35.2]))) {
                    map.flyTo([31.7, 35.2], 7, { duration: 0.45 });
                }
            };
            if (typeof requestAnimationFrame === 'function') {
                requestAnimationFrame(runZoomOut);
            } else {
                runZoomOut();
            }

            if (!window.enterZion3DFromMap) {
                window._zionTransitionCooldownUntil = 0;
                window._zionEntering3D = false;

                window.updateMapEnterZionButton = () => {
                    const enterBtn = document.getElementById('mapEnterZion3DBtn');
                    if (!enterBtn || !map) return;
                    enterBtn.hidden = mode !== 'default' || Boolean(window._zionEntering3D);
                };

                window.enterZion3DFromMap = () => {
                    if (window._zionEntering3D) return;
                    window._zionEntering3D = true;
                    window._zionTransitionCooldownUntil = Date.now() + 2000;
                    const enterBtn = document.getElementById('mapEnterZion3DBtn');
                    if (enterBtn) enterBtn.hidden = true;
                    if (map) {
                        map.flyTo([31.7767, 35.2345], 16, { duration: 0.42 });
                    }
                    window.setTimeout(() => {
                        window._zionEntering3D = false;
                        if (typeof window.changeMode === 'function') {
                            window.changeMode('progress');
                        }
                        if (window.mapBibleZion3D?.animateEnterFromTop) {
                            window.mapBibleZion3D.animateEnterFromTop();
                        } else {
                            window.loadZion3DScene?.().then(api => api?.animateEnterFromTop?.());
                        }
                    }, 360);
                };
            }

            if (map && !map._zionZoomListenerBound) {
                map._zionZoomListenerBound = true;
                map.on('zoomend moveend', () => window.updateMapEnterZionButton?.());
            }

            const enterBtn = document.getElementById('mapEnterZion3DBtn');
            if (enterBtn && !enterBtn.dataset.zionBound) {
                enterBtn.dataset.zionBound = '1';
                enterBtn.addEventListener('click', () => {
                    window.mapBibleAudio?.playSfx?.('click');
                    window.enterZion3DFromMap?.();
                });
            }

            window.setTimeout(renderUnlockedFiguresOnMap, 0);
            window.setTimeout(() => {
                if (map && typeof map.invalidateSize === 'function') map.invalidateSize(false);
                window.updateMapEnterZionButton?.();
            }, 60);
            window.setTimeout(() => window.updateMapEnterZionButton?.(), 260);
        }
    },
    'journey': {
        setup: (options) => {
            if (markerCluster && map) map.removeLayer(markerCluster);
            if (options && options.journeyId) {
                if (typeof startJourney === 'function') {
                    startJourney(options.journeyId, map, window.journeyLayers || []);
                }
            }
        }
    },
    'geo': {
        setup: () => {
            if (markerCluster && map) map.removeLayer(markerCluster);
            if (typeof initGeoMode === 'function') {
                initGeoMode();
            }
        }
    },
	'family': {
        setup: (options = {}) => {
            if (markerCluster && map) map.removeLayer(markerCluster);
            document.body.style.overflow = 'hidden';
            
            const familyContainer = document.getElementById('familyTreeContainer');
            if (familyContainer) {
                familyContainer.style.display = 'flex'; 
                familyContainer.classList.add('active');
            }

            const maxAttempts = 10; 
            let attempts = 0;

            const checkAndRender = () => {
                const data = window.bibleFamilyTree;

                if (data && data.length > 0) {                    
                    // ✅ 修正點 1：只刪除「載入中」那個標籤，不要清空整個 familyContainer
                    const loader = document.getElementById('family-loading-msg');
                    if (loader) loader.remove(); 

                    if (options.familyGenealogy === 'luke' && typeof renderTree === 'function') {
                        // ✅ 修正點 2：在執行 renderTree 之前，
                        // 確保你的啡色 Bar 是存在的（通常 initFamilyMode 會幫你建好）
                        renderTree();
                        if (typeof window.highlightFamilyNode === 'function' && bibleFamilyTree.length > 0) {
                            resetToAdam(bibleFamilyTree[0].personID);   // 預設從亞當開始
                        }
                        setTimeout(() => {
                            if (typeof initSearchLogic === 'function') initSearchLogic();
                        }, 600);
                        if (mode === 'family') offerPageTour('family');
                    } else if (typeof window.setFamilyGenealogy === 'function') {
                        window.setFamilyGenealogy('lifespan');
                    }
                } else if (attempts < maxAttempts) {
                    attempts++;
                    
                    // ✅ 修正點 3：使用 appendChild 插入載入訊息，而不是用 innerHTML 覆蓋
                    if (familyContainer && !document.getElementById('family-loading-msg')) {
                        const loadingDiv = document.createElement('div');
                        loadingDiv.id = 'family-loading-msg';
                        loadingDiv.innerHTML = '家譜載入中...';
                        loadingDiv.style.cssText = "position:absolute; top:50%; left:50%; transform:translate(-50%,-50%); color:black; z-index:9999;";
                        familyContainer.appendChild(loadingDiv);
                    }
                    
                    setTimeout(checkAndRender, 800); 
                } else {
                    const loader = document.getElementById('family-loading-msg');
                    if (loader) loader.innerHTML = '載入超時，請重新整理。';
                }
            };

            checkAndRender();
        }
    },
    'bio': {
        setup: () => {
            if (markerCluster && map) map.removeLayer(markerCluster);
            document.body.style.overflow = 'hidden';

            const bioContainer = document.getElementById('bioModeContainer');
            if (bioContainer) {
                bioContainer.style.display = 'flex';
                bioContainer.classList.add('active');
            }
            if (typeof window.initBioMode === 'function') {
                window.initBioMode(window.familyDataRows || []);
            }
        }
    },
	'bible' :{
		setup: (options = {}) => {
			// 1. 地圖清理
			if (markerCluster && map) map.removeLayer(markerCluster);
			
			// 2. 顯示容器
			const bibleContainer = document.getElementById('bibleReaderContainer');
			if (bibleContainer) {
				bibleContainer.classList.add('active');
			}
			window.syncBibleHighlightButtons?.();

			// 3. 更新 UI 文字與載入內容
			document.getElementById('btnSelectBook').innerText = `${bibleState.CNname} ▼`;
			document.getElementById('btnSelectChapter').innerText = `第 ${bibleState.currentChapter} 章 ▼`;
			
			if (!options?.skipBibleReload) {
				if (typeof refreshBibleReaderContent === 'function') {
					refreshBibleReaderContent();
				} else if (typeof loadBibleContent === 'function') {
					loadBibleContent();
				}
			}
		}
	},
    'progress': {
        setup: () => {
            const progressContainer = document.getElementById('readingProgressContainer');
            if (progressContainer) progressContainer.classList.add('active');
            if (typeof window.renderReadingProgress === 'function') window.renderReadingProgress();
            window.loadZion3DScene?.().then(api => {
                api?.ensure?.();
                api?.sync?.();
                if (mode === 'progress') offerPageTour('progress');
            }).catch(error => {
                console.warn('3D 聖城載入失敗：', error);
            });
            window.dispatchEvent(new CustomEvent('mapbible:progress-mode-opened'));
        }
	}
};

function offerPageTour(page) {
    if (!document.getElementById('startupLoader')?.classList.contains('hidden')) return;
    if (document.readyState === 'complete') {
        window.dispatchEvent(new CustomEvent('mapbible:page-tour-ready', { detail: page }));
        return;
    }
    if (pageTourReadyScheduled) return;

    pageTourReadyScheduled = true;
    window.addEventListener('load', () => {
        pageTourReadyScheduled = false;
        if (document.getElementById('startupLoader')?.classList.contains('hidden')) {
            window.dispatchEvent(new CustomEvent('mapbible:page-tour-ready', { detail: mode }));
        }
    }, { once: true });
}

/**
 * 核心切換函數
 */
function changeMode(newMode, btnEl, options = {}) {
    if (!map) return;

    // 綁定到 window，讓 inline onclick 觸發器能夠呼叫
    window.changeMode = changeMode;
    // 1. 全域清理 (不論去哪個模式都先執行)
    hideAllExtraUI(); 
    resetMapState();   // 抽取出的地圖重置邏輯
	clearSearchBar();
    
    // 2. 獲取模式配置，若無定義則使用 default
    const cfg = MODE_SETTINGS[newMode] || MODE_SETTINGS['default'];
    
    // 3. 處理地圖容器狀態 (Visibility / PointerEvents)
    const mapContainer = document.getElementById('map');
    if (mapContainer) {
        mapContainer.style.display = cfg.showMap ? 'block' : 'none';
        mapContainer.style.opacity = cfg.showMap ? '1' : '0';
        mapContainer.style.visibility = cfg.showMap ? 'visible' : 'hidden';
        mapContainer.style.pointerEvents = cfg.showMap ? 'auto' : 'none';
    }

    // 4. 統一處理 UI 組件的顯示/隱藏
    toggleElement('searchContainer', cfg.showSearch);
    toggleElement('historyTimeline', cfg.showTimeline);
    toggleElement('geoControls', newMode === 'geo');
    
    // 5. 處理經文模式 (優化版)
    const bibleContainer = document.getElementById('bibleReaderContainer');
    if (bibleContainer) {
        if (newMode === 'bible') {
            bibleContainer.classList.add('active'); // 使用 CSS 定義的 active 來展開
        } else {
            bibleContainer.classList.remove('active'); // 離開時隱藏
            // 如果從聖經模式切換到別的模式，確保關閉選單遮罩
            if (typeof closeBibleMode === 'function') closeBibleMode(); 
        }
    }

    // 6. 處理側邊欄與 Body Class
    handleSidebarReset(newMode);
    document.body.className = document.body.className.replace(/\b\S+-active\b/g, ''); // 清除所有 active class
    if (cfg.bodyClass) document.body.classList.add(cfg.bodyClass);

    // 7. 關閉下拉選單
    const menuDropdown = document.getElementById('menuDropdown');
    if (menuDropdown) menuDropdown.classList.add('hidden');

    if (newMode !== 'progress') {
        window.dispatchEvent(new CustomEvent('mapbible:progress-mode-closed'));
    }

    // 8. 執行模式特定初始化
    if (newMode === 'family' && typeof initFamilyMode === 'function') initFamilyMode();
    
    // 更新當前模式全域變數（在 setup 前先更新以供圖層判斷）
    mode = newMode;
    const modeButtonIds = {
        default: 'mapmode',
        journey: 'journeymode',
        geo: 'geomode',
        family: 'familymode',
        bio: 'biomode',
        bible: 'biblemode',
        progress: 'progressmode'
    };
    updateActiveUI(document.getElementById(modeButtonIds[newMode]) || btnEl);
    if (modeConfigs[newMode]) {
        modeConfigs[newMode].setup(options);
    } else {
        modeConfigs['default'].setup(options);
    }
    setMapLayersVisible(cfg.showMap);
    window.updateMapEnterZionButton?.();
    
	updateSearchPlaceholder();
	initSearchLogic();   // 重新初始化搜尋邏輯
    if (newMode !== 'progress') offerPageTour(newMode);
}

/**
 * 輔助函數：統一開關元素
 */
function toggleElement(idOrClass, isShow) {
    const el = idOrClass.startsWith('.') ? document.querySelector(idOrClass) : document.getElementById(idOrClass);
    if (!el) return;
    
    if (el.tagName === 'DIV' || idOrClass === 'searchContainer') { // 針對 searchContainer 通常是 class
        el.style.display = isShow ? 'block' : 'none';
    }
    el.classList.toggle('hidden', !isShow);
    el.classList.toggle('opacity-0', !isShow);
}

/**
 * 抽取出的地圖重置邏輯
 */
function resetMapState() {
    // 重置時間軸動畫
    const indicator = document.getElementById('timelineIndicator');
    const progress = document.getElementById('timelineProgress');
    [indicator, progress].forEach(el => {
        if (el) {
            el.style.transition = "none";
            el.style.left = "0%";
            if (el.id === 'timelineProgress') el.style.width = "0%";
        }
    });

    // 停止勢力計時器
    if (window.geoTimer) {
        clearInterval(window.geoTimer);
        window.geoTimer = null;
    }

    // 清理所有勢力圖層
    [window.geoLayerGroup, window.forcesLayerGroup].forEach(group => {
        if (group) group.clearLayers();
    });

    if (unlockedFiguresLayer && map) {
        unlockedFiguresLayer.clearLayers();
        if (map.hasLayer(unlockedFiguresLayer)) map.removeLayer(unlockedFiguresLayer);
    }

    // 清理旅程
    if (typeof clearJourney === 'function') clearJourney();
    
    // 關閉族譜
    if (typeof closeFamilyMode === 'function') closeFamilyMode();
}

/**
 * 側邊欄重置
 */
function handleSidebarReset(newMode) {
    const sidebar = document.getElementById('sidebar');
    if (!sidebar) return;

    sidebar.classList.remove('open');
    // 清除 Inline Styles
    sidebar.style.top = "";
    sidebar.style.height = "";
    sidebar.style.bottom = "";
    sidebar.style.borderRadius = "";

    // 旅程模式特定樣式 (這部分若能放入 CSS 會更好)
    if (newMode === 'journey') {
        if (window.innerWidth >= 768) {
            sidebar.style.top = "5rem";
            sidebar.style.height = "calc(100% - 5.2rem)";
        } else {
            sidebar.style.top = "auto";
            sidebar.style.height = "60vh";
        }
    }
}

function clearJourney() {
    // 停止動畫
    if (typeof cancelWalkerAnimation === 'function') cancelWalkerAnimation();
    if (window.animationFrame) {
        cancelAnimationFrame(window.animationFrame);
        window.animationFrame = null;
    }

    // 清理地圖圖層
    if (Array.isArray(window.journeyLayers)) {
        window.journeyLayers.forEach(layer => {
            if (map && map.hasLayer(layer)) map.removeLayer(layer);
        });
        window.journeyLayers = [];
    }

    // 清理小人
    document.querySelectorAll('.walking-person').forEach(el => el.remove());

    // 注意：這裡不需要手動操作 journeyNav.style.display 了！
    // 因為 changeMode 裡的 body.classList 會透過 CSS 自動搞定。
}

// ====================== 搜尋 UI 動態更新 ======================
function updateSearchPlaceholder() {
    const input = document.getElementById('searchInput');
    if (!input) return;

    if (mode === 'family') {
        input.placeholder = "搜尋人名...";
    } else if (mode === 'bio') {
        input.placeholder = "搜尋人物...";
    } else if (mode === 'bible') {
        input.placeholder = "搜尋經文...";
    } else {
        input.placeholder = "搜尋地點...";
    }
}

function handleSearchInputClick(mode, input, resultBox, refreshSearch, clearPendingSearch) {
    if (mode !== 'bible' && !input.value.trim()) return;

    if (resultBox.style.display === 'block') {
        clearPendingSearch();
        resultBox.style.display = 'none';
    } else {
        refreshSearch();
    }
}

function clearSearchBar() {
    closeBibleSearchResults();
    const input = document.getElementById('searchInput');
    const resultBox = document.getElementById('searchResult');
    
    if (input) input.value = '';
    if (resultBox) {
        resultBox.style.display = 'none';
        resultBox.innerHTML = '';
    }
}

// ====================== 加強診斷版 initSearchLogic ======================
function initSearchLogic() {
    if (searchLogicAbortController) searchLogicAbortController.abort();
    if (searchTimeout !== null) {
        clearTimeout(searchTimeout);
        searchTimeout = null;
    }
    searchLogicAbortController = new AbortController();
    const listenerOptions = { signal: searchLogicAbortController.signal };

    const input = document.getElementById('searchInput');
    const resultBox = document.getElementById('searchResult');
    const clearBtn = document.getElementById('clearSearch');

    if (!input || !resultBox || !clearBtn) {
        return;
    }

    const RECENT_KEY = mode === 'family' ? 'recentSearches_family' : 'recentSearches_map';
    let selectedIndex = -1;
    let bibleSearchTerm = '';
    let bibleSearchScope = '';

    // ====================== 顯示建議（無輸入時） ======================
    function showSuggestions() {
        selectedIndex = -1;
        resultBox.classList.remove('is-bible-search');
        resultBox.innerHTML = '';
        let html = '';

        if (mode === 'family') {
            html = renderFamilyRecommendations();
        } 
        else if (mode === 'default' || mode === 'journey' || mode === 'geo') {
            html = renderLocationRecommendations();
        } 
        else if (mode === 'bible') {
            html = renderBibleRecommendations();
        } else if (mode === 'bio') {
            html = renderBioRecommendations();
        }

        // 防止出現 undefined
        if (typeof html !== 'string' || html.trim() === '') {
            html = `<div class="p-6 text-center text-stone-500">暫無推薦項目</div>`;
        }

        resultBox.innerHTML = html;
        resultBox.style.display = 'block';

        // 綁定對應模式的點擊事件
        if (mode === 'default' || mode === 'journey' || mode === 'geo') {
            attachMapClickHandler();
        } else if (mode === 'family') {
            attachFamilyClickHandler();
        } else if (mode === 'bible') {
            attachBibleClickHandler();
        } else if (mode === 'bio') {
            attachBioClickHandler();
        }
    }

    // ====================== 各模式推薦函數（固定顯示 5 個） ======================

    function renderFamilyRecommendations() {
        let html = `<div class="px-4 py-2 text-xs text-stone-500 bg-stone-100 font-medium">推薦人物</div>`;

        const all = [];
        if (typeof bibleFamilyTree !== 'undefined' && Array.isArray(bibleFamilyTree)) {
            bibleFamilyTree.forEach(person => {
                // 🌟 修正：加入 id 欄位
                all.push({ name: person.name, id: person.personID, isMain: true });
                
                [...(person.olderSiblings || []), ...(person.youngerSiblings || [])].forEach(s => {
                    const n = typeof s === 'string' ? s : (s.name || '');
                    const id = typeof s === 'object' ? s.personID : null;
                    if (n) all.push({ name: n, id: id, isMain: false });
                });
            });
        }

        // 取前 5 個
        all.slice(0, 5).forEach(item => {
            html += `
                <div class="result-item recommend" data-id="${window.escapeHTML(item.id || '')}" data-name="${window.escapeHTML(item.name)}">
                    ${window.escapeHTML(item.name)}
                    ${item.isMain ? '<span class="text-[10px] text-amber-600 ml-2">主軸</span>' : '<span class="text-[10px] text-stone-500 ml-2">旁支</span>'}
                </div>`;
        });

        return html;
    }

    function renderLocationRecommendations() {
        let html = `<div class="px-4 py-2 text-xs text-stone-500 bg-stone-100 font-medium">推薦地點</div>`;

        if (typeof bibleLocations !== 'undefined' && Array.isArray(bibleLocations) && bibleLocations.length > 0) {
            const recs = bibleLocations.slice(0, 5);
            recs.forEach(loc => {
                html += `
                    <div class="result-item recommend" data-term="${window.escapeHTML(loc.name)}">
                        ${window.escapeHTML(loc.name)}
						${loc.en ? `<span class="text-xs text-stone-500 ml-2">(${window.escapeHTML(loc.en)})</span>` : ''}
                    </div>`;
            });
        } else {
            html += `<div class="p-4 text-center text-stone-400">載入地點中...</div>`;
        }

        return html;
    }

    function renderBibleRecommendations() {
        let html = `<div class="px-4 py-2 text-xs text-stone-500 bg-stone-100 font-medium">推薦經文</div>`;

        const popularVerses = [
            { book: "約翰福音", chapter: 3, verse: 16 },
            { book: "詩篇", chapter: 23, verse: 1 },
            { book: "馬太福音", chapter: 6, verse: 9 },
            { book: "羅馬書", chapter: 8, verse: 28 },
            { book: "腓立比書", chapter: 4, verse: 13 }
        ];

        popularVerses.forEach(v => {
            html += `
                <div class="result-item bible-verse" 
                     data-book="${v.book}" 
                     data-chapter="${v.chapter}" 
                     data-verse="${v.verse}">
                    <div class="font-bold text-amber-900">${v.book} ${v.chapter}:${v.verse}</div>
                    <div class="text-[10px] text-stone-500">推薦經文</div>
                </div>`;
        });

        return html;
    }

    function renderBioRecommendations(term = '') {
        const people = typeof window.filterBioPeople === 'function'
            ? window.filterBioPeople(window.familyDataRows || [], term)
            : [];
        if (!people.length) {
            return `<div class="p-5 text-center text-stone-500">${term ? '找不到相關人物' : '暫無人物資料'}</div>`;
        }

        const label = term ? '人物搜尋結果' : '推薦人物';
        return `<div class="px-4 py-2 text-xs text-stone-500 bg-stone-100 font-medium">${label}</div>` +
            people.slice(0, 15).map(person => `
                <div class="result-item" data-bio-person-id="${window.escapeHTML(person.PersonID)}">
                    <span>${window.escapeHTML(person.Name || person.en)}</span>
                    ${person.en ? `<span class="ml-2 text-xs text-stone-500">${window.escapeHTML(person.en)}</span>` : ''}
                </div>
            `).join('');
    }

    // ====================== 核心搜尋處理（已拆分） ======================
    function handleSearch(val) {
        if (!val) return;
        const term = val.trim().toLowerCase();
        if (mode !== 'bible') resultBox.classList.remove('is-bible-search');
        if (mode === 'family') {
            handleFamilySearch(term);
        } else if (mode === 'default' || mode === 'journey' || mode === 'geo') {
            handleMapSearch(term);
        } else if (mode === 'bible') {
            handleBibleSearch(term);
        } else if (mode === 'bio') {
            handleBioSearch(term);
        }
    }

    function handleBioSearch(term) {
        resultBox.innerHTML = renderBioRecommendations(term);
        resultBox.style.display = 'block';
        attachBioClickHandler();
    }

    // ====================== 各模式獨立搜尋函數 ======================
    function handleFamilySearch(term) {
        if (!bibleFamilyTree || !Array.isArray(bibleFamilyTree)) return;

        const allFamilyMembers = [];

        const visited = new Set();

        // 遞迴收集所有成員，確保包含子孫
        function collect(nodes) {
            nodes.forEach(person => {
                if (!person || visited.has(person)) return;
                visited.add(person);
                // 🌟 關鍵：對應 family.js 存入的名稱 personID
                const currentID = person.personID || person.PersonID; 

                if (person.name) {
                    allFamilyMembers.push({ 
                        name: person.name, 
                        id: currentID, 
                        isMain: true 
                    });
                }

                // 處理兄弟姊妹
                const sibs = [...(person.olderSiblings || []), ...(person.youngerSiblings || [])];
                sibs.forEach(sib => {
                    // 判斷 sib 是物件還是字串
                    const sName = typeof sib === 'object' ? sib.name : sib;
                    const sID = typeof sib === 'object' ? (sib.personID || sib.PersonID) : null;
                    if (sName) {
                        allFamilyMembers.push({ 
                            name: sName, 
                            id: sID, 
                            isMain: false 
                        });
                    }
                });

                if (person.children) collect(person.children);
            });
        }

        collect(bibleFamilyTree);

        const normalizeSearch = value => (
            typeof window.normalizeChineseSearchText === 'function'
                ? window.normalizeChineseSearchText(value)
                : String(value || '').trim().toLowerCase()
        );
        const normalizedTerm = normalizeSearch(term);
        const filtered = allFamilyMembers.filter(item =>
            normalizeSearch(item.name).includes(normalizedTerm)
        );

        // 🌟 生成 HTML：確保 data-id 有被填入
        resultBox.innerHTML = filtered.map(item => `
            <div class="result-item" 
                data-id="${window.escapeHTML(item.id || '')}" 
                data-name="${window.escapeHTML(item.name)}">
                <div class="flex justify-between items-center">
                    <span>${window.escapeHTML(item.name)}</span>
                    <span class="text-[10px] ${item.isMain ? 'text-amber-600' : 'text-stone-400'}">
                        ${item.isMain ? '主軸' : '旁支'}
                    </span>
                </div>
            </div>
        `).join('');

        resultBox.style.display = filtered.length > 0 ? 'block' : 'none';
        
        // 重新綁定點擊事件
        attachFamilyClickHandler();
    }

    function handleMapSearch(term) {
        console.log('🗺️ 地圖模式模糊搜尋');
        const normalizeSearch = value => (
            typeof window.normalizeChineseSearchText === 'function'
                ? window.normalizeChineseSearchText(value)
                : String(value || '').trim().toLowerCase()
        );
        const normalizedTerm = normalizeSearch(term);
        const filtered = allMarkers.filter(m => {
            const name = normalizeSearch(m.locData.name || '');
            const enName = (m.locData.en || '').toLowerCase();
            return name.includes(normalizedTerm) || enName.includes(normalizedTerm);
        });

        if (filtered.length === 0) {
            resultBox.innerHTML = `<div class="p-8 text-center text-stone-500">找不到相關地點</div>`;
        } else {
            let html = `<div class="px-4 py-2 text-xs text-stone-500 bg-stone-100 font-medium">搜尋結果</div>`;
            filtered.slice(0, 15).forEach(marker => {
                const loc = marker.locData;
                html += `
                    <div class="result-item recommend" data-term="${window.escapeHTML(loc.name)}">
                        ${window.escapeHTML(loc.name)}
                        ${loc.en ? `<span class="text-xs text-stone-500 ml-2">(${window.escapeHTML(loc.en)})</span>` : ''}
                    </div>`;
            });
            resultBox.innerHTML = html;
        }

        resultBox.style.display = 'block';
        attachMapClickHandler();
    }

    function handleBibleSearch(term) {
        resultBox.classList.add('is-bible-search');
        if (bibleSearchTerm !== term) bibleSearchScope = '';
        bibleSearchTerm = term;
        const books = searchBibleText(term);
        selectedIndex = -1;

        if (books.length === 0) {
            resultBox.innerHTML = `<div class="p-8 text-center text-stone-500">找不到相關經文</div>`;
        } else {
            const scopes = [
                { id: '', name: '全部書卷', books },
                { id: 'OT', name: '舊約', books: books.filter(book => getBookTestament(book.name) === 'OT') },
                { id: 'NT', name: '新約', books: books.filter(book => getBookTestament(book.name) === 'NT') },
                ...books.map(book => ({ id: book.id, name: book.name, books: [book] }))
            ];
            resultBox.innerHTML = `
                <div class="px-4 py-2 text-sm bg-stone-100">
                    <label for="bibleSearchBook">按書卷篩選</label>
                    <select id="bibleSearchBook" class="block w-full mt-1">
                        ${scopes.map(scope => {
                            const count = scope.books.reduce((total, book) => total + book.count, 0);
                            return `<option value="${window.escapeHTML(scope.id)}">${window.escapeHTML(scope.name)}（${count} 節）</option>`;
                        }).join('')}
                    </select>
                </div>
                <div class="bible-search-results"></div>`;
            const bookSelect = resultBox.querySelector('#bibleSearchBook');
            const resultsList = resultBox.querySelector('.bible-search-results');
            bookSelect.value = scopes.some(scope => scope.id === bibleSearchScope) ? bibleSearchScope : '';

            const renderResults = () => {
                selectedIndex = -1;
                bibleSearchScope = bookSelect.value;
                const scope = scopes.find(scope => scope.id === bibleSearchScope);
                const results = scope.books.flatMap(book => book.results);
                resultsList.innerHTML = results.length
                    ? results.slice(0, 10).map(result => renderBibleSearchHit(result)).join('')
                    : '<div class="p-8 text-center text-stone-500">找不到相關經文</div>';
                if (results.length > 10) {
                    const showAll = document.createElement('button');
                    showAll.type = 'button';
                    showAll.className = 'bible-search-show-all w-full text-center font-bold';
                    showAll.textContent = `顯示全部（${results.length} 節）`;
                    showAll.addEventListener('click', () => showFullBibleSearch(results, term, scope.name));
                    resultBox.appendChild(showAll);
                }
            };
            bookSelect.addEventListener('change', renderResults);
            renderResults();
        }

        resultBox.style.display = 'block';
        attachBibleClickHandler();
    }

    function renderBibleSearchHit(result, full = false) {
        const text = result.text;
        const hasMixedVersions = result.version.includes(' + ');
        const preview = full || hasMixedVersions || text.length <= 90 ? text : `${text.substring(0, 90)}...`;
        return `
            <button type="button" class="result-item bible-verse block w-full text-left ${full ? 'bible-search-full-hit border-b border-stone-200' : ''}"
                    data-book="${window.escapeHTML(result.book)}"
                    data-chapter="${result.chapter}"
                    data-verse="${result.verse}"
                    data-version="${window.escapeHTML(result.version)}">
                <span class="block font-bold text-amber-900">${window.escapeHTML(result.book)} ${result.chapter}:${result.verse}</span>
                <span class="block text-sm text-stone-700 ${full ? '' : hasMixedVersions ? 'line-clamp-5 whitespace-pre-line' : 'line-clamp-3'}">${window.escapeHTML(preview)}</span>
                <span class="block text-[10px] text-amber-600 mt-1">${window.escapeHTML(result.version.toUpperCase())}</span>
            </button>`;
    }

    function showFullBibleSearch(results, term, scopeName) {
        const panel = document.getElementById('bibleSearchFullResults');
        resultBox.style.display = 'none';
        panel.innerHTML = `
            <header class="flex items-center justify-between gap-4 p-4 bg-stone-100">
                <h2 tabindex="-1" class="font-bold text-amber-900">經文搜尋結果：${window.escapeHTML(term)} · ${window.escapeHTML(scopeName)}（${results.length} 節）</h2>
                <button type="button" class="bible-nav-btn whitespace-nowrap">返回經文</button>
            </header>
            <div class="bible-search-full-list"></div>`;
        panel.hidden = false;
        panel.scrollTop = 0;
        panel.querySelector('h2').focus();
        panel.querySelector('header button').addEventListener('click', () => {
            closeBibleSearchResults();
            input.focus();
        });
        const list = panel.querySelector('.bible-search-full-list');
        list.addEventListener('click', event => {
            const item = event.target.closest('.bible-verse');
            if (item) openBibleSearchHit(item);
        });

        let next = 0;
        const appendBatch = () => {
            if (!list.isConnected) return;
            const end = Math.min(next + 200, results.length);
            list.insertAdjacentHTML('beforeend', results.slice(next, end).map(result => renderBibleSearchHit(result, true)).join(''));
            next = end;
            if (next < results.length) requestAnimationFrame(appendBatch);
        };
        appendBatch();
    }

    // ====================== 點擊事件處理器 ======================
    function attachFamilyClickHandler() {
        resultBox.onclick = (e) => {
            const item = e.target.closest('.result-item');
            if (!item) return;

            const personID = item.dataset.id;
            const personName = item.dataset.name;

            if (!personID || personID === 'undefined') {
                console.error("❌ 嚴重錯誤：此搜尋結果沒有 ID，無法定位！");
                return;
            }

            input.value = personName;
            resultBox.style.display = 'none';

            // 🌟 核心修正：
            // 如果節點還沒渲染到畫面上（因為父層縮起來了），highlight 會失敗
            // 我們直接呼叫 highlightFamilyNode，但在 family.js 裡應確保它能處理隱藏節點
            if (typeof window.highlightFamilyNode === 'function') {
                window.highlightFamilyNode(personID);
            } else {
                console.error("❌ 找不到 highlightFamilyNode，請檢查 family.js 是否已掛載到 window");
            }
        };
    }

    function attachMapClickHandler() {
        const handleMapClick = (e) => {
            const item = e.target.closest('.result-item');
            if (!item || !item.dataset.term) return;

            const selectedName = item.dataset.term;
            const targetMarker = allMarkers.find(m => m.locData.name === selectedName);
            if (!targetMarker) return;

            const loc = targetMarker.locData;
            input.value = loc.name;

            map.flyTo(loc.pos, 13, { duration: 1.5 });

            setTimeout(() => {
                markerCluster.zoomToShowLayer(targetMarker, () => {
                    showInfo(loc);
                });
            }, 1600);

            resultBox.style.display = 'none';
        };

        resultBox.onclick = handleMapClick;
    }

    function attachBibleClickHandler() {
        resultBox.onclick = event => {
            const item = event.target.closest('.bible-verse');
            if (item) openBibleSearchHit(item);
        };
    }

    function openBibleSearchHit(item) {
        const book = item.dataset.book;
        const chapter = Number(item.dataset.chapter);
        const verse = Number(item.dataset.verse);
        if (!book || !Number.isInteger(chapter) || !Number.isInteger(verse)) {
            console.warn('⚠️ 經文資料不完整', { book, chapter, verse });
            return;
        }
        resultBox.style.display = 'none';
        window.jumpToBible(book, chapter, verse);
    }

    function attachBioClickHandler() {
        resultBox.onclick = event => {
            const item = event.target.closest('[data-bio-person-id]');
            if (!item || typeof window.selectBioPerson !== 'function') return;
            const person = (window.familyDataRows || []).find(
                row => row.PersonID === item.dataset.bioPersonId
            );
            if (!person) return;

            input.value = person.Name || person.en || '';
            resultBox.style.display = 'none';
            window.selectBioPerson(person.PersonID);
        };
    }

    // ====================== 聖經搜尋函數 ======================
    function searchBibleText(keyword) {
        const normalizeSearch = value => (
            typeof window.normalizeChineseSearchText === 'function'
                ? window.normalizeChineseSearchText(value)
                : String(value || '').trim().toLowerCase()
        );
        const referenceMatch = keyword.trim().match(/^(.+?)\s*(\d+)\s*[:：]\s*(\d+)$/);
        const bookOrder = Object.entries(BIBLE_ID_MAP);
        const referenceBookNormalized = referenceMatch ? normalizeSearch(referenceMatch[1]) : '';
        const reference = referenceMatch
            ? {
                id: bookOrder.find(([name]) => normalizeSearch(name) === referenceBookNormalized)?.[1].toLowerCase(),
                chapter: Number(referenceMatch[2]),
                verse: Number(referenceMatch[3])
            }
            : null;
        if (reference && (!reference.id || reference.chapter < 1 || reference.verse < 1)) return [];

        const terms = reference ? [] : normalizeSearch(keyword).split(/\s+/).filter(Boolean);
        const books = new Map();
        const bookNames = new Map(bookOrder.map(([name, id], index) => [id.toLowerCase(), { name, index }]));
        const versions = ['cuv', 'kjv', 'bbe', 'web'];
        const verses = new Map();
        for (const version of versions) {
            for (const bookData of bibleCache[version] || []) {
                const id = bookData.id.toLowerCase();
                for (let cIdx = 0; cIdx < bookData.chapters.length; cIdx++) {
                    const chapterVerses = bookData.chapters[cIdx];
                    for (let vIdx = 0; vIdx < chapterVerses.length; vIdx++) {
                    const key = `${id}:${cIdx}:${vIdx}`;
                    const translations = verses.get(key) || new Map();
                    const text = chapterVerses[vIdx];
                    translations.set(version, { text, searchableText: normalizeSearch(text), book: bookData.book });
                    verses.set(key, translations);
                    }
                }
            }
        }

        for (const [key, translations] of verses) {
            const [id, chapterIndex, verseIndex] = key.split(':');
            if (reference && (
                id !== reference.id ||
                Number(chapterIndex) + 1 !== reference.chapter ||
                Number(verseIndex) + 1 !== reference.verse
            )) continue;
            const matchingVersion = versions.find(version => {
                const translation = translations.get(version);
                return translation && terms.every(term => translation.searchableText.includes(term));
            });
            let resultText;
            let resultVersion;
            if (matchingVersion) {
                resultText = translations.get(matchingVersion).text;
                resultVersion = matchingVersion;
            } else if (terms.length > 1) {
                const contributingVersions = versions.filter(version => {
                    const translation = translations.get(version);
                    return translation && terms.some(term => translation.searchableText.includes(term));
                });
                const allTermsMatch = terms.every(term => versions.some(version =>
                    translations.get(version)?.searchableText.includes(term)
                ));
                if (!allTermsMatch || contributingVersions.length < 2) continue;
                resultText = contributingVersions.map(version =>
                    `${version.toUpperCase()}: ${translations.get(version).text}`
                ).join('\n');
                resultVersion = contributingVersions.join(' + ');
            } else {
                continue;
            }

            const canonical = bookNames.get(id);
            let book = books.get(id);
            if (!book) {
                book = {
                    id,
                    name: canonical?.name || translations.values().next().value?.book || id,
                    index: canonical?.index ?? Infinity,
                    results: []
                };
                books.set(id, book);
            }
            book.results.push({
                book: book.name,
                chapter: Number(chapterIndex) + 1,
                verse: Number(verseIndex) + 1,
                text: resultText,
                version: resultVersion
            });
        }

        return Array.from(books.values(), book => ({
            id: book.id,
            name: book.name,
            index: book.index,
            count: book.results.length,
            results: book.results.sort((a, b) => a.chapter - b.chapter || a.verse - b.verse)
        })).sort((a, b) => a.index - b.index);
    }

    // ====================== 事件綁定 ======================
    input.onfocus = () => {
        if (mode !== 'bible' && input.value.trim() === '') showSuggestions();
    };

    function refreshBibleSearch() {
        clearTimeout(searchTimeout);
        searchTimeout = null;
        const term = input.value.trim();
        if (term) handleSearch(term);
        else showSuggestions();
    }

    input.addEventListener('click', () => {
        handleSearchInputClick(
            mode,
            input,
            resultBox,
            refreshBibleSearch,
            () => {
                clearTimeout(searchTimeout);
                searchTimeout = null;
            }
        );
    }, listenerOptions);

    // 將原本的 input 監聽器替換成這個有防抖(Debounce)功能的版本
    input.addEventListener('input', () => {
        const val = input.value.trim();
        
        if (!val) {
            bibleSearchTerm = bibleSearchScope = '';
            showSuggestions();
            clearBtn.classList.add('hidden');
            if (searchTimeout) clearTimeout(searchTimeout);
            return;
        }
        
        clearBtn.classList.remove('hidden');

        // 清除上一次的計時器
        if (searchTimeout) clearTimeout(searchTimeout);
        
        // 設定 300 毫秒的延遲，如果使用者還在連續打字，計時器會一直被重置
        searchTimeout = setTimeout(() => {
            searchTimeout = null;
            handleSearch(val);
        }, 300);
    }, listenerOptions);

    input.addEventListener('keydown', (e) => {
        if (mode === 'bible' && resultBox.style.display !== 'block' && e.key === 'ArrowDown') {
            e.preventDefault();
            refreshBibleSearch();
            return;
        }
        if (mode === 'bible' && e.key === 'Escape') {
            clearTimeout(searchTimeout);
            searchTimeout = null;
            resultBox.style.display = 'none';
            selectedIndex = -1;
            return;
        }
        const items = resultBox.querySelectorAll('.result-item');
        if (items.length === 0) return;

        if (e.key === 'ArrowDown') {
            e.preventDefault();
            selectedIndex = Math.min(selectedIndex + 1, items.length - 1);
            updateHighlight(items);
        } 
        else if (e.key === 'ArrowUp') {
            e.preventDefault();
            selectedIndex = Math.max(selectedIndex - 1, 0);
            updateHighlight(items);
        } 
        else if (e.key === 'Enter') {
            e.preventDefault();

            let selectedItem = null;

            if (selectedIndex >= 0 && selectedIndex < items.length) {
                // 使用者已經用上下鍵選擇了，就優先用它
                selectedItem = items[selectedIndex];
            } else {
                // 沒有選擇 → 自動選「分數最高」的結果
                selectedItem = mode === 'bible' ? items[0] : findBestMatch(items);
            }

            if (!selectedItem) return;
            if (mode === 'bible') {
                if (resultBox.style.display === 'block') selectedItem.click();
                return;
            }

            // 取得要使用的值
            const term = selectedItem.dataset.name || 
                        selectedItem.dataset.term || 
                        selectedItem.dataset.book || 
                        selectedItem.textContent.trim();

            input.value = term;

            // 執行對應的搜尋 / 跳轉
            handleSearch(term);

            // 清空 highlight 狀態
            selectedIndex = -1;
            resultBox.style.display = 'none';
        } 
        else if (e.key === 'Escape') {
            resultBox.style.display = 'none';
            selectedIndex = -1;
        }
    }, listenerOptions);

    function updateHighlight(items) {
        Array.from(items).forEach((item, i) => {
            item.classList.toggle('highlighted', i === selectedIndex);
        });
        if (mode === 'bible') items[selectedIndex]?.scrollIntoView({ block: 'nearest' });
    }
	
	function findBestMatch(items) {
        if (items.length === 0) return null;

        const currentTerm = input.value.trim().toLowerCase();
        if (!currentTerm) return items[0];   // 沒有輸入就取第一筆

        let bestItem = null;
        let bestScore = -1;

        Array.from(items).forEach(item => {
            // 取得該項目的主要文字
            let text = '';
            if (item.dataset.name) text = item.dataset.name;
            else if (item.dataset.term) text = item.dataset.term;
            else if (item.dataset.book) text = `${item.dataset.book} ${item.dataset.chapter}:${item.dataset.verse}`;
            else text = item.textContent.trim();

            const score = getSimilarityScore(currentTerm, text.toLowerCase());

            if (score > bestScore) {
                bestScore = score;
                bestItem = item;
            }
        });

        return bestItem;
    }

    // 簡單有效的相似度分數計算（越高越匹配）
    function getSimilarityScore(query, target) {
        if (query === target) return 100;                    // 完全相同最高分
        if (target.includes(query)) return 80;               // 包含關鍵字

        // Levenshtein 距離簡化版 + 長度加權
        const maxLen = Math.max(query.length, target.length);
        let matches = 0;
        let q = query.split('');
        let t = target.split('');

        for (let i = 0; i < Math.min(q.length, t.length); i++) {
            if (q[i] === t[i]) matches++;
        }

        // 額外獎勵：開頭匹配、連續匹配
        let bonus = 0;
        if (target.startsWith(query)) bonus = 25;
        else if (target.includes(' ' + query)) bonus = 15;

        const score = (matches / maxLen) * 60 + bonus;
        return Math.min(99, Math.floor(score));
    }

    clearBtn.onclick = () => {
        input.value = '';
        bibleSearchTerm = bibleSearchScope = '';
        clearTimeout(searchTimeout);
        searchTimeout = null;
        resultBox.style.display = 'none';
        clearBtn.classList.add('hidden');
        input.focus();
    };

    // 點擊外面關閉建議
    document.addEventListener('click', (e) => {
        if (!input.contains(e.target) && !resultBox.contains(e.target)) {
            if (mode === 'bible') {
                clearTimeout(searchTimeout);
                searchTimeout = null;
            }
            resultBox.style.display = 'none';
        }
    }, listenerOptions);
}

function updateActiveUI(btnEl, keepOpen = false) {
    // 移除舊的高亮
    document.querySelectorAll('.menu-item').forEach(el => el.classList.remove('active-mode'));
    
    // 加入新的高亮
    if (btnEl) btnEl.classList.add('active-mode');

    // 控制外層容器
    const dropdown = document.getElementById('menuDropdown');
    if (!keepOpen) {
        dropdown.classList.add('hidden');
    } else {
        dropdown.classList.remove('hidden');
    }
}

function closeSidebar() { document.getElementById('sidebar').classList.remove('open'); }

function addInteractiveMarker(point) {
    // 1. 視覺上的小點 (原本的點)
    L.circleMarker(point.pos, {
        radius: 5,
        color: '#ff7800',
        fillOpacity: 1,
        interactive: false // 讓它不要擋住點擊事件
    }).addTo(map);

    // 2. 實際感應點擊的大圓 (透明範圍)
    var hitArea = L.circleMarker(point.pos, {
        radius: 15, // 這裡調大，滑鼠靠近 15px 內都能觸發
        stroke: false,
        fillColor: 'transparent',
        fillOpacity: 0,
        interactive: true
    }).addTo(map);

    hitArea.on('click', function() {
        showLocationDetails(point); // 觸發你原本的顯示邏輯
    });
}

var TOTAL_START = -4004; // 聖經歷史起點 (BC 4004) 
var TOTAL_END = 2026;     // 聖經歷史終點 (AD 2026)
var TOTAL_RANGE = TOTAL_END - TOTAL_START;

// 負責初始化旅程時的背景進度條 (橘色部分)
function updateTimeline(pathData, journeyName, currentYear) {
    const timelineEl = document.getElementById('historyTimeline');
    if (!pathData || pathData.length === 0) {
        timelineEl.classList.add('opacity-0');
        return;
    }

    timelineEl.classList.remove('opacity-0');
    const progress = document.getElementById('timelineProgress');

    // 全局時間基準
    const TOTAL_START = -4004;
    const TOTAL_END = 2026;
    const TOTAL_RANGE = TOTAL_END - TOTAL_START;

    const years = pathData.map(p => p.year).filter(y => y !== undefined);
    const startYear = Math.min(...years);
    const endYear = Math.max(...years);
    
    // 計算橘色區間條位置與寬度
    const leftPercent = ((startYear - TOTAL_START) / TOTAL_RANGE) * 100;
    const widthPercent = ((endYear - startYear) / TOTAL_RANGE) * 100;
    
    progress.style.left = leftPercent + "%";
    progress.style.width = Math.max(widthPercent, 0.5) + "%";

    // 初始化時同時更新箭頭與名字
    updateArrowPosition(currentYear, journeyName);
}

// 負責處理箭頭移動與文字（名字+年份）更新
function updateArrowPosition(currentYear, journeyName) {
    const indicator = document.getElementById('timelineIndicator');
    const label = document.getElementById('timeline-year');
    if (!indicator || !label || currentYear === undefined) return;

    const TOTAL_START = -4004;
    const TOTAL_END = 2026;
    const TOTAL_RANGE = TOTAL_END - TOTAL_START;
    const formatYear = (y) => y < 0 ? `BC ${Math.abs(y)}` : `AD ${y}`;

    // 1. 更新箭頭
    const arrowPosition = ((currentYear - TOTAL_START) / TOTAL_RANGE) * 100;
    indicator.style.left = arrowPosition + "%";

    // 2. 統一渲染字體 - 合併旅程名稱與年份顯示
    const currentYearFormatted = formatYear(currentYear);
    const displayName = journeyName || "";

    // 合併顯示：旅程名稱 | 年份（例如「伊甸園 - BC 4004」）
    label.innerHTML = `<span class="text-amber-500 font-bold uppercase tracking-wider text-sm md:text-base">${window.escapeHTML(displayName)}</span> <span class="text-white">|</span> <span class="text-white font-bold text-sm md:text-base">${currentYearFormatted}</span>`;
}

function showSidebar(content) {
    const sidebar = document.getElementById('sidebar');
    // ... 填充內容的邏輯 ...
    
    if (window.innerWidth < 768) {
        // 手機版：從底部升起
        sidebar.classList.remove('translate-y-full');
    } else {
        // 電腦版：從左側滑出
        sidebar.classList.remove('-translate-x-full');
    }
}

function showJourneyList() {
    mode = 'journey';
    updateActiveUI(document.getElementById('journeymode'), true);

    const dropdown = document.getElementById('menuDropdown');
    const mainList = document.getElementById('mainModeList');
    const subList = document.getElementById('journeySubList');
    const backBtn = document.getElementById('backToMain');
    const title = document.getElementById('menuTitle');

    mainList.classList.add('hidden');
    subList.classList.remove('hidden');
    backBtn.classList.remove('hidden');
    dropdown.classList.remove('hidden');

    title.innerHTML = '<span class="w-2 h-5 bg-emerald-600 rounded-full"></span> 選擇聖經旅程';

    subList.onclick = event => {
        const journeyItem = event.target.closest('[data-journey-id]');
        if (journeyItem && subList.contains(journeyItem)) {
            selectJourney(journeyItem.dataset.journeyId);
        }
    };

    offerPageTour('journey');

    // 如果已經有資料，就直接渲染（避免重複解析）
    if (subList.innerHTML.trim() !== '') return;

    let finalHtml = '';
    let lastCategory = '';

    // 使用 categoryOrder 確保順序完全依照 CSV 由上至下
    categoryOrder.forEach(cat => {
        // 1. 先產出該分類的標題
        finalHtml += `
            <div class="category-header bg-gray-100 p-2 font-bold text-sm text-gray-600 border-l-4 border-blue-500 my-2">
                ${window.escapeHTML(cat)}
            </div>
        `;

        // 2. 找出屬於這個分類的旅程並產出按鈕
        Object.keys(journeyDataMap).forEach(id => {
            const journey = journeyDataMap[id];
            if (journey.category === cat) {
                finalHtml += `
                    <div class="flex items-center p-3 hover:bg-blue-50 gap-4 w-full px-8 py-3.5 text-left hover:bg-emerald-50 transition-all group border-b border-stone-100/50" 
                         data-journey-id="${window.escapeHTML(id)}">
                        <span class="text-xl group-hover:scale-110 transition-transform duration-300 w-8 flex justify-center">${window.escapeHTML(journey.emoji)}</span>
                        <span class="font-medium text-stone-700 text-sm tracking-wide">${window.escapeHTML(journey.title)}</span>
                    </div>
                `;
            }
        });
    });

    if (finalHtml === '') {
        finalHtml = `<div class="p-8 text-center text-stone-400">尚無旅程資料</div>`;
    }

    subList.innerHTML = finalHtml;
}

function resetMenu() {
    const mainList = document.getElementById('mainModeList');
    const subList = document.getElementById('journeySubList');
    const backBtn = document.getElementById('backToMain');
    const title = document.getElementById('menuTitle');

    // 1. 顯示主選單
    mainList.classList.remove('hidden');
    
    // 2. 隱藏子選單與返回鍵
    subList.classList.add('hidden');
    backBtn.classList.add('hidden');
    
    // 3. 恢復標題
    title.innerText = "📖 聖經地理導航";
}

document.getElementById('backToMain').onclick = (e) => {
    e.stopPropagation();
    resetMenu(); // 調用封裝好的邏輯
};

// 全域變數，用來記錄目前被「抽出來」強制顯示的點
window.forcedVisibleMarker = null;

function enableIndividualMarkers(loc) {
    if (!markerCluster || !map || !loc) return;

    // 如果之前已經有一個被抽出來的點，先還原它
    restoreClustering();

    // 1. 在 markerCluster 裡尋找對應這個地點的 Marker 物件
    markerCluster.eachLayer(function(marker) {
        if (marker.getLatLng && marker.getLatLng().equals(L.latLng(loc.pos))) {
            window.forcedVisibleMarker = marker;
            
            // 2. 關鍵動作：從聚合圖層移除，直接加入地圖
            // 這樣它就不受任何 Clustering 規則限制，絕對會顯示
            markerCluster.removeLayer(marker);
            marker.addTo(map);
            
            // 如果你有自定義 Popup，可以順便開啟
            // marker.openPopup();
        }
    });
}

// 恢復正常的 clustering 行為
function restoreClustering() {
    if (window.forcedVisibleMarker && markerCluster) {
        // 將 Marker 從地圖移除，放回聚合圖層
        map.removeLayer(window.forcedVisibleMarker);
        markerCluster.addLayer(window.forcedVisibleMarker);
        window.forcedVisibleMarker = null;
    }
}

// 顯示地點資訊
function showInfo(loc, context = null) {
    if (!loc) return;
    const verseRequestId = ++sidebarVerseRequestId;

    // 1. 更新內容：地點名稱、英文、歷史背景
    document.getElementById('locName').innerText = loc.name;
    document.getElementById('locEn').innerText = loc.en || ""; 
    const ethnicNotice = document.getElementById('locEthnicNotice');
    if (ethnicNotice) {
        ethnicNotice.hidden = !context?.isEthnic;
    }
    document.getElementById('locHistory').innerText = loc.history;

    const verse = loc.verse || {};
    const clickedRef = typeof context?.clickedRef === 'string' ? context.clickedRef.trim() : '';
    const clickedVerseText = typeof context?.clickedVerseText === 'string' ? context.clickedVerseText.trim() : '';
    let verseText = clickedRef ? clickedVerseText : (typeof verse.text === 'string' ? verse.text.trim() : '');
    const verseRef = clickedRef || (typeof verse.ref === 'string' ? verse.ref.trim() : '');
    const needsCuvText = !verseText && Boolean(verseRef);

    if (needsCuvText) {
        verseText = getVerseTextFromCache(verseRef, 'cuv') || '';
    }
    
    // 2. 更新經文區塊
    const vBox = document.getElementById('verseBox');
    if (verseRef || verseText) {
        const formattedRef = verseRef.replace(/(\D)(\d)/, '$1 $2');
        vBox.style.display = "block";
        document.getElementById('locVerseText').innerText =
            verseText || (needsCuvText ? '正在載入和合本經文…' : '');
        document.getElementById('locVerseRef').innerText = formattedRef;
    } else { 
        vBox.style.display = "none"; 
    }

    const historyText = document.getElementById('historyText');
    const bibleVerse = document.getElementById('bibleVerse');
    const bibleRef = document.getElementById('bibleRef');

    if (historyText) historyText.textContent = loc.history || "";
    if (bibleVerse) {
        bibleVerse.textContent = verseText || (needsCuvText ? '正在載入和合本經文…' : "（暫無經文內容）");
    }
    if (bibleRef) bibleRef.textContent = verseRef || "";

    if (needsCuvText && !verseText) {
        loadCuvVerseText(verseRef).then(cuvText => {
            if (verseRequestId !== sidebarVerseRequestId) return;
            document.getElementById('locVerseText').innerText = cuvText;
            if (bibleVerse) bibleVerse.textContent = cuvText;
        }).catch(error => {
            if (verseRequestId !== sidebarVerseRequestId) return;
            console.error(`無法載入和合本經文：${verseRef}`, error);
            const message = '無法載入和合本經文';
            document.getElementById('locVerseText').innerText = message;
            if (bibleVerse) bibleVerse.textContent = message;
        });
    }
    
    // 3. 處理導覽按鈕 (journeyNav)
    const nav = document.getElementById('journeyNav');
    if (nav) {
        if (mode === 'journey') {
            nav.classList.remove('hidden');
            nav.style.display = 'flex';
        } else {
            nav.classList.add('hidden');
            nav.style.display = 'none';
        }
    }

    // 4. 開啟側邊欄
    const sidebar = document.getElementById('sidebar');
    if (sidebar) {
        sidebar.classList.add('open');
    }
    
    // 5. 地圖視覺平移與聚焦
    const isMobile = window.innerWidth < 768;
    if (isMobile) {
        // 如果是旅程模式，保持當前縮放；否則預設縮放至 10
        const targetZoom = (mode === 'journey') ? map.getZoom() : 10;
        
        // 將經緯度轉換為像素座標
        const targetPoint = map.project(loc.pos, targetZoom);
        
        // 修正偏移：手機端為了不讓 Popup 被側邊欄擋住，將中心點向下移動 25% 螢幕高度
        const offsetInPixels = window.innerHeight * 0.25;
        const offsetPoint = L.point(targetPoint.x, targetPoint.y + offsetInPixels);
        
        // 將計算後的像素點轉回經緯度並飛行
        const finalLatLng = map.unproject(offsetPoint, targetZoom);
        map.flyTo(finalLatLng, targetZoom, {
            animate: true,
            duration: 0.8,
            easeLinearity: 0.25
        });
    } else {
        // 桌機端直接平移至中心
        map.panTo(loc.pos);
    }
    
    // 執行聚焦動畫 (如果有定義)
    if (typeof focusLocation === 'function') {
        focusLocation(loc);
    }
    
    // 6. 【核心】同步更新時間軸上的白色箭頭位置
    // A. 先更新導航進度數字 (1 / 12)
    if (typeof updateNavUI === 'function') {
        updateNavUI();
    }

    // B. 更新時間軸箭頭與標題
    if (typeof window.updateArrowPosition === 'function' && loc.year !== undefined) {
        let currentTitle = "";
        
        // 從 getJourneyData 獲取正確的名字，避免 ReferenceError
        if (typeof currentJourneyId !== 'undefined' && typeof getJourneyData === 'function') {
            const pkg = getJourneyData(currentJourneyId);
            currentTitle = pkg ? pkg.title : "";
        }
        
        // 呼叫更新，確保傳入的是 currentTitle 而不是未定義的 journeyName
        window.updateArrowPosition(loc.year, currentTitle);
    }
    enableIndividualMarkers(loc);
}

// UI 輔助函數
function toggleMenu(show) {
    const dropdown = document.getElementById('menuDropdown');
    show ? dropdown.classList.remove('hidden') : dropdown.classList.add('hidden');
}

let forcesLayerGroup;
let forcePlaybackInterval = null;
let currentForceIndex = 0;
let currentStageIndex = 0;
let forceTimer = null;

function initForces() {
    forcesLayerGroup = L.layerGroup().addTo(map);
}

function toggleForcesMode(active) {
    if (active) {
        currentStageIndex = 0;
        runStage(currentStageIndex);
        forceTimer = setInterval(() => {
            currentStageIndex = (currentStageIndex + 1) % forcesTimeline.length;
            runStage(currentStageIndex);
        }, 5000);
    } else {
        clearInterval(forceTimer);
        forcesLayerGroup.clearLayers();
    }
}

function runStage(index) {
    const stage = forcesTimeline[index];
    forcesLayerGroup.clearLayers();

    stage.factions.forEach(faction => {
        const style = factionStyles[faction.type];
        const poly = L.polygon(faction.coordinates, style).addTo(forcesLayerGroup);
        
        // 增加標籤
        poly.bindTooltip(faction.name, {
            permanent: true,
            direction: "center",
            className: "bible-tile-label" // 可在 CSS 定義字體
        });
    });

    // 更新時間軸 UI
    updateTimelineUI(stage);
    
    // 平滑移動鏡頭
    map.flyToBounds(forcesLayerGroup.getBounds(), { padding: [40, 40] });
}

async function renderForceStage(index) {
    // 1. 清除舊圖層
    forcesLayerGroup.clearLayers();
    
    const stageData = forcesTimeline[index];
    
    // 2. 更新 UI (請確保 index.html 有對應的 DOM ID)
    if (document.getElementById('timeline-year')) {
        document.getElementById('timeline-year').innerText = stageData.approxYear;
        document.getElementById('timeline-title').innerText = stageData.title;
        document.getElementById('timeline-desc').innerText = stageData.description;
    }

    // 3. 建立並行載入任務
    const loadPromises = stageData.factions.map(async (faction) => {
        try {
            // 抓取 GeoJSON 檔案
            const response = await fetch(faction.geoJsonPath);
            if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
            const geojsonData = await response.json();

            // 取得對應樣式
            const style = factionColors[faction.type] || factionColors['enemy'];

            // 轉換為 Leaflet 圖層
            const geojsonLayer = L.geoJSON(geojsonData, {
                style: style,
                onEachFeature: (feature, layer) => {
                    // 將勢力名稱綁定為置中的 Tooltip
                    layer.bindTooltip(faction.name, {
                        permanent: true, 
                        direction: "center",
                        className: "bg-transparent border-0 text-white text-lg font-bold drop-shadow-md"
                    });
                }
            });
            
            return geojsonLayer;
        } catch (error) {
            console.error(`無法載入 ${faction.name} 的 GeoJSON:`, error);
            return null; // 載入失敗回傳 null，避免中斷其他勢力的渲染
        }
    });

    // 4. 等待所有檔案載入完成
    const layers = await Promise.all(loadPromises);
    
    // 5. 將成功的圖層加入地圖
    layers.forEach(layer => {
        if (layer) layer.addTo(forcesLayerGroup);
    });

    // 6. 地圖自動平滑縮放至涵蓋所有勢力的範圍
    if (forcesLayerGroup.getLayers().length > 0) {
        const bounds = forcesLayerGroup.getBounds();
        if (bounds.isValid()) {
            map.flyToBounds(bounds, { padding: [50, 50], duration: 1.5 });
        }
    }
}

/**
 * 切換至旅程模式的處理函式
 * 修改邏輯：移除強制關閉選單的指令，確保選單狀態在點擊時保持不變
 */

function startForcesAutoplay() {
    if (forcePlaybackInterval) clearInterval(forcePlaybackInterval);
    
    // 立即渲染第一步
    renderForceStage(currentForceIndex);
    
    // 設定 5 秒定時器
    forcePlaybackInterval = setInterval(() => {
        currentForceIndex++;
        if (currentForceIndex >= forcesTimeline.length) {
            currentForceIndex = 0; // 循環播放
        }
        renderForceStage(currentForceIndex);
    }, 5000); 
}

function initMenuListeners() {
    const menuItems = document.querySelectorAll('.journey-item');
    
    menuItems.forEach(item => {
        item.addEventListener('click', (e) => {
            // 阻止事件冒泡，防止觸發背景收合邏輯
            e.stopPropagation(); 
            
            const journeyId = item.dataset.journeyId;
            selectJourney(journeyId);
        });
    });
}

/** 更新選單內的選中狀態樣式 */
function updateMenuSelection(mode, id) {
    // 移除所有項目的選中樣式
    const allItems = document.querySelectorAll('.menu-item');
    allItems.forEach(el => {
        el.classList.remove('bg-bible-gold', 'text-white', 'font-bold');
        el.classList.add('hover:bg-gray-100');
    });

    // 為當前點擊的項目加上「聖經感」的選中樣式
    const activeItem = document.querySelector(`[data-${mode}-id="${id}"]`);
    if (activeItem) {
        activeItem.classList.remove('hover:bg-gray-100');
        activeItem.classList.add('bg-amber-700', 'text-white', 'font-bold'); 
    }
}

// ==================== 新增：點擊地圖顯示經緯度 ====================
function addMapClickLogger() {
    if (!map) return;

    map.on('click', function(e) {
        const lat = e.latlng.lat.toFixed(6);   // 保留6位小數
        const lng = e.latlng.lng.toFixed(6);
        
        console.log(`📍 點擊位置經緯度: lat: ${lat}, lng: ${lng}`);
    });
}

// ====================== 統一啟動入口 ======================
let isInitialized = false;

// --- 離線備援處理函數 ---

// --- 離線備援處理函數 (使用統一的 offline-data.json) ---
window.createLocalFamilyBackup = function() {
    if (typeof bibleFamilyTree !== 'undefined' && Array.isArray(bibleFamilyTree) && bibleFamilyTree.length > 0) {
        console.log("📦 家譜離線資料已載入 (透過 DataService)");
        if (typeof mode !== 'undefined' && mode === 'family' && typeof renderTree === 'function') {
            renderTree();
        }
    } else {
        console.log("ℹ️ 家譜離線資料未載入，將使用線上同步或離線備援。");
    }
}

function updateStartupProgress(value) {
    const progressBar = document.getElementById('startupProgressBar');
    const progressFill = document.getElementById('startupProgressFill');
    const progressLabel = document.getElementById('startupProgressLabel');
    const percent = Math.max(0, Math.min(100, Math.round(value)));
    startupProgressDisplayedPercent = percent;
    if (progressBar) progressBar.setAttribute('aria-valuenow', String(percent));
    if (progressFill) progressFill.style.width = `${percent}%`;
    if (progressLabel) progressLabel.textContent = `${percent}%`;
}

function updateStartupProgressOnePercentAtATime(value) {
    const targetPercent = Math.max(0, Math.min(99, Math.floor(value)));
    if (targetPercent <= startupProgressDisplayedPercent) return;
    updateStartupProgress(Math.min(targetPercent, startupProgressDisplayedPercent + 1));
}

function loadStartupProgressStepEstimates() {
    let savedTimings = {};
    try {
        const stored = localStorage.getItem(STARTUP_PROGRESS_STORAGE_KEY);
        if (stored) {
            const parsed = JSON.parse(stored);
            if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
                throw new Error('Stored startup step timings must be an object');
            }
            savedTimings = parsed;
        }
    } catch (error) {
        console.warn('Could not read startup step timings; using fallback estimates.', error);
    }

    startupProgressStepTimings = savedTimings;
    startupProgressStepEstimates = {};
    STARTUP_PROGRESS_STEP_IDS.forEach(stepId => {
        const averageMs = Number(savedTimings[stepId]?.averageMs);
        startupProgressStepEstimates[stepId] = Number.isFinite(averageMs) && averageMs > 0
            ? averageMs
            : STARTUP_PROGRESS_FALLBACK_ESTIMATE_MS;
    });
}

function updateStartupProgressFromTiming() {
    if (!startupProgressStepEstimates) return;

    const basemapStepIndex = STARTUP_PROGRESS_STEP_IDS.indexOf('basemap');
    let basemapElapsedMs = 0;
    if (startupProgressStepsCompleted > basemapStepIndex) {
        basemapElapsedMs = startupProgressStepTimings.basemap?.lastDurationMs || 0;
    } else if (startupProgressCurrentStepId === 'basemap') {
        basemapElapsedMs = Math.max(0, performance.now() - startupProgressCurrentStepStartedAt);
    }

    const basemapEstimateMs = startupProgressStepEstimates.basemap;
    updateStartupProgressOnePercentAtATime(Math.min(99, basemapElapsedMs / basemapEstimateMs * 100));
}

function beginStartupProgressStep(stepId) {
    if (!startupProgressStepEstimates) loadStartupProgressStepEstimates();
    const expectedStepId = STARTUP_PROGRESS_STEP_IDS[startupProgressStepsCompleted];
    if (stepId !== expectedStepId || startupProgressCurrentStepId) {
        throw new Error(`Unexpected startup progress step: ${stepId}`);
    }

    startupProgressCurrentStepId = stepId;
    startupProgressCurrentStepStartedAt = performance.now();
    if (stepId === 'basemap' && startupProgressTimer === null) {
        const intervalMs = Math.max(10, Math.min(50, Math.round(startupProgressStepEstimates.basemap / 100)));
        startupProgressTimer = window.setInterval(updateStartupProgressFromTiming, intervalMs);
    }
}

function saveStartupProgressStepTimings() {
    const updatedTimings = {};
    STARTUP_PROGRESS_STEP_IDS.forEach(stepId => {
        const previousAverage = Number(startupProgressStepTimings[stepId]?.averageMs);
        const durationMs = startupProgressStepTimings[stepId].lastDurationMs;
        updatedTimings[stepId] = {
            averageMs: Number.isFinite(previousAverage) && previousAverage > 0
                ? previousAverage * 0.75 + durationMs * 0.25
                : durationMs,
            lastDurationMs: durationMs
        };
    });

    try {
        localStorage.setItem(STARTUP_PROGRESS_STORAGE_KEY, JSON.stringify(updatedTimings));
        startupProgressStepTimings = updatedTimings;
    } catch (error) {
        console.warn('Could not save startup step timings.', error);
    }
}

function completeStartupProgressStep(stepId) {
    if (startupProgressStepsCompleted >= STARTUP_PROGRESS_STEP_IDS.length) return;
    if (startupProgressCurrentStepId !== stepId) {
        throw new Error(`Cannot complete inactive startup progress step: ${stepId}`);
    }

    const durationMs = Math.max(1, performance.now() - startupProgressCurrentStepStartedAt);
    const previousTiming = startupProgressStepTimings[stepId] || {};
    startupProgressStepTimings[stepId] = { ...previousTiming, lastDurationMs: durationMs };
    startupProgressStepsCompleted += 1;
    startupProgressCurrentStepId = null;

    if (startupProgressStepsCompleted === STARTUP_PROGRESS_STEP_IDS.length) {
        if (startupProgressTimer !== null) {
            window.clearInterval(startupProgressTimer);
            startupProgressTimer = null;
        }
        saveStartupProgressStepTimings();
        updateStartupProgress(100);
        return;
    }

    updateStartupProgressFromTiming();
}

function clearStartupTimeout() {
    if (startupTimeoutTimer === null) return;
    window.clearTimeout(startupTimeoutTimer);
    startupTimeoutTimer = null;
}

function preloadStartupFigureModels(onProgress) {
    if (startupFigurePreloadPromise) return startupFigurePreloadPromise;
    const progress = window.mapBibleProgress;
    if (typeof progress?.preloadFigureModels !== 'function') {
        return Promise.reject(new Error('角色模型預載功能尚未就緒'));
    }

    startupFigurePreloadPromise = progress.preloadFigureModels(onProgress).catch(error => {
        startupFigurePreloadPromise = null;
        throw error;
    });
    return startupFigurePreloadPromise;
}

function scheduleStartupFigurePreload() {
    if (startupFigurePreloadScheduled || startupFigurePreloadPromise ||
        typeof window.requestIdleCallback !== 'function') return;
    startupFigurePreloadScheduled = true;
    window.requestIdleCallback(() => {
        startupFigurePreloadScheduled = false;
        void preloadStartupFigureModels()
            .then(() => window.mapBibleProgress?.preloadRemainingFigureModels?.())
            .catch(error => {
                console.error('Background character model preload failed; models will load on demand.', error);
            });
    }, { timeout: 8000 });
}

function scheduleZion3DPreload() {
    if (zion3DPreloadScheduled || mode !== 'default') return;
    zion3DPreloadScheduled = true;
    zion3DPreloadTimerId = window.setTimeout(() => {
        zion3DPreloadTimerId = null;
        const preload = () => {
            if (mode !== 'default') {
                zion3DPreloadScheduled = false;
                return;
            }
            if (document.visibilityState === 'hidden') {
                zion3DPreloadScheduled = false;
                const resumeWhenVisible = () => {
                    if (document.visibilityState !== 'visible') return;
                    document.removeEventListener('visibilitychange', resumeWhenVisible);
                    if (mode === 'default') scheduleZion3DPreload();
                };
                document.addEventListener('visibilitychange', resumeWhenVisible);
                return;
            }
            if (typeof window.loadZion3DScene !== 'function') {
                zion3DPreloadScheduled = false;
                console.warn('背景預載聖城 3D 略過：載入器尚未就緒。');
                return;
            }
            window.loadZion3DScene().then(() => {
                if (mode !== 'progress') {
                    window.dispatchEvent(new CustomEvent('mapbible:progress-mode-closed'));
                }
            }).catch(error => {
                console.warn('背景預載聖城 3D 失敗，進入時將重新載入。', error);
            });
        };
        if (mode !== 'default') {
            zion3DPreloadScheduled = false;
            return;
        }
        if (typeof window.requestIdleCallback === 'function') {
            window.requestIdleCallback(preload, { timeout: ZION_3D_PRELOAD_IDLE_TIMEOUT_MS });
        } else {
            preload();
        }
    }, ZION_3D_PRELOAD_DELAY_MS);
}

function hideStartupLoader() {
    const loader = document.getElementById('startupLoader');
    completeStartupProgressStep('ready');
    if (loader) loader.classList.add('hidden');
    if (startupFigurePreloadPromise) {
        void startupFigurePreloadPromise
            .then(() => window.mapBibleProgress?.preloadRemainingFigureModels?.())
            .catch(error => {
                console.error('Background character model preload failed; models will load on demand.', error);
            });
    } else {
        scheduleStartupFigurePreload();
    }
    if (!performance.getEntriesByName('mapbible:app-ready').length) {
        performance.mark('mapbible:app-ready');
        offerPageTour(mode);
    }
    scheduleRegionalBasemapLoad();
    scheduleOfflineAccessPreference(getOfflineAccessEnabled());
    if (mode === 'default') scheduleZion3DPreload();
    clearStartupTimeout();
}

function showStartupError(errorMessage = '地圖載入失敗，請檢查網路連線後重新載入。') {
    const loader = document.getElementById('startupLoader');
    const spinner = document.getElementById('startupSpinner');
    const message = document.getElementById('startupMessage');
    const retryButton = document.getElementById('startupRetry');
    if (!loader || !message) return;

    clearStartupTimeout();
    if (startupProgressTimer !== null) {
        window.clearInterval(startupProgressTimer);
        startupProgressTimer = null;
    }
    loader.setAttribute('role', 'alert');
    spinner?.classList.add('hidden');
    message.textContent = errorMessage;
    retryButton?.classList.remove('hidden');
    if (retryButton) {
        retryButton.onclick = () => {
            window.location.reload();
        };
    }
}

function handleStartupTimeout() {
    startupTimeoutTimer = null;
    const loader = document.getElementById('startupLoader');
    if (!loader || loader.classList.contains('hidden')) {
        return;
    }

    const message = document.getElementById('startupMessage');
    const retryButton = document.getElementById('startupRetry');
    if (message) message.textContent = '載入時間較長，仍在嘗試載入。您可以繼續等候，或手動重新載入。';
    retryButton?.classList.remove('hidden');
    if (retryButton) retryButton.onclick = () => window.location.reload();
}

startupTimeoutTimer = window.setTimeout(handleStartupTimeout, STARTUP_TIMEOUT_DELAY_MS);

function waitForMapBibleProgressReady() {
    if (window.mapBibleProgress) return Promise.resolve(window.mapBibleProgress);

    return new Promise((resolve, reject) => {
        const handleReady = () => {
            if (!window.mapBibleProgress) {
                reject(new Error('Reading progress readiness event fired without its API'));
                return;
            }
            resolve(window.mapBibleProgress);
        };
        window.addEventListener('mapbible:reading-progress-ready', handleReady, { once: true });
        if (window.mapBibleProgress) {
            window.removeEventListener('mapbible:reading-progress-ready', handleReady);
            handleReady();
        }
    });
}

// ====================== 載入初始化（支援本機測試 Online CSV） ======================
async function initializeMapBibleApp() {
    if (isInitialized) return;
    isInitialized = true;

    try {
        beginStartupProgressStep('vendor');
        if (!window.MAPBIBLE_VENDOR_READY) {
            throw new Error('Leaflet vendor readiness promise is missing');
        }
        await window.MAPBIBLE_VENDOR_READY;
        if (typeof window.L?.markerClusterGroup !== 'function') {
            throw new Error('Leaflet.markercluster is not available');
        }
        await waitForMapBibleProgressReady();
        completeStartupProgressStep('vendor');

        const initialLandingMode = window.mapBibleSettings?.getInitialLandingMode?.() || 'default';
        beginStartupProgressStep('appMap');
        initializeOfflineAccessControl();
        initializeAcknowledgements();

        // 1. 基礎 UI/地圖初始化
        if (typeof initApp === 'function') initApp(initialLandingMode);
        completeStartupProgressStep('appMap');
        beginStartupProgressStep('basemap');
        completeStartupProgressStep('basemap');

        beginStartupProgressStep('landing');
        const menuBtn = document.getElementById('menuBtn');
        const menuDropdown = document.getElementById('menuDropdown');
        if (menuBtn && menuDropdown) {
            menuBtn.onclick = event => {
                event.stopPropagation();
                if (menuDropdown.classList.contains('hidden')) resetMenu();
                menuDropdown.classList.toggle('hidden');
            };
            menuDropdown.onclick = event => event.stopPropagation();
            document.addEventListener('click', () => menuDropdown.classList.add('hidden'));
            if (map) map.on('mousedown', () => menuDropdown.classList.add('hidden'));
        }
        const closeButton = document.getElementById('closeBtn');
        if (closeButton) {
            closeButton.onclick = event => {
                event.stopPropagation();
                closeSidebar();
            };
        }
        const settingsBtn = document.getElementById('settingsmode');
        if (settingsBtn) {
            settingsBtn.onclick = () => {
                menuDropdown?.classList.add('hidden');
                window.mapBibleSettings?.openSettingsModal?.();
            };
        }
        if (initialLandingMode === 'journey') {
            changeMode('default');
            if (typeof showJourneyList === 'function') showJourneyList();
        } else {
            changeMode(initialLandingMode);
        }
        completeStartupProgressStep('landing');
        const startupMsg = document.getElementById('startupMessage');
        beginStartupProgressStep('ready');
        if (initialLandingMode === 'progress') {
            if (startupMsg) startupMsg.textContent = '正在載入角色模型與貼圖，請稍候…';
            try {
                await preloadStartupFigureModels((loaded, total) => {
                    if (startupMsg) startupMsg.textContent = `正在載入角色模型與貼圖（${loaded}/${total}）…`;
                    updateStartupProgress(Math.max(startupProgressDisplayedPercent, 27 + loaded / total * 72));
                });
            } catch (figurePreloadError) {
                console.error('角色模型或貼圖預載失敗：', figurePreloadError);
                showStartupError('角色模型或貼圖載入失敗，請檢查網路連線後按重新載入。');
                return;
            }
            if (startupMsg) startupMsg.textContent = '3D 聖城載入中，請稍候…';
            try {
                if (typeof window.loadZion3DScene !== 'function') {
                    throw new Error('3D 聖城載入器尚未就緒');
                }
                await window.loadZion3DScene();
                const sceneEl = document.getElementById('progressVillageScene');
                if (!sceneEl?.classList.contains('is-3d-ready')) {
                    throw new Error('3D 聖城尚未完成首幀繪製');
                }
                if (typeof window.requestAnimationFrame === 'function') {
                    await new Promise(resolve => window.requestAnimationFrame(() => resolve()));
                }
            } catch (zionError) {
                console.error('3D 聖城初始載入失敗：', zionError);
                showStartupError('3D 聖城載入失敗，請按重新載入。');
                return;
            }
            hideStartupLoader();
        } else if (initialLandingMode !== 'default') {
            hideStartupLoader();
        }

        // --- 【關鍵：離線優先】 ---
        // 在發起請求前，先載入本地資料，這樣使用者不用等 1-2 秒的 API 延遲
        createLocalFamilyBackup();
        if (typeof createLocalJourneyBackup === 'function') createLocalJourneyBackup();
        loadLocalLocationSnapshot().then(locations => {
            bundledLocationsReady = true;
            if (!liveLocationsReady) {
                bibleLocations = locations;
                renderData();
                hideStartupLoader();
            }
        }).catch(error => {
            console.error('Unable to load bundled location snapshot; waiting for online data.', error);
        });
        // -------------------------

        const isLocalFile = window.location.protocol === 'file:';
        const isLocalhost = window.location.hostname === 'localhost' || 
                           window.location.hostname === '127.0.0.1';

        if (!isLocalFile || isLocalhost) {
            console.log("🌐 發起並行同步請求...");

            const tasks = [
                {
                    id: 'Locations',
                    promise: syncLocationData(location_CSV_URL).then(latestData => {
                        if (latestData?.length > 0) {
                            bibleLocations = latestData;
                            renderData();
                            liveLocationsReady = true;
                            return latestData.length;
                        }
                        throw new Error("地點資料為空");
                    })
                },
                {
                    id: 'Journey',
                    promise: syncJourneyData(Journey_CSV_URL).then(data => data.length)
                },
                {
                    id: 'Family',
                    promise: syncFamilyData(Family_CSV_URL).then(() => {
                        if (mode === 'family' && typeof renderTree === 'function') renderTree();
                        return bibleFamilyTree.length || 0;
                    })
                }
            ];

            tasks[0].promise.then(
                hideStartupLoader,
                error => {
                    console.error('❌ 地點資料載入失敗:', error);
                    if (!bundledLocationsReady) showStartupError();
                }
            );

            tasks.forEach(({ id, promise }) => {
                promise.then(
                    () => console.log(`✅ ${id} 同步成功！`),
                    error => {
                        console.warn(`❌ ${id} 同步失敗，維持使用離線版本。`, error);
                    }
                );
            });

        } else {
            console.log("📁 純本地模式：直接使用已載入的備援資料");
            hideStartupLoader();
        }

    } catch (error) {
        console.error("❌ 初始化嚴重錯誤:", error);
        showStartupError();
    }

}

function startMapBibleApp() {
    if (window.MAPBIBLE_VENDOR_READY) {
        void initializeMapBibleApp();
        return;
    }

    window.addEventListener('mapbible:vendor-ready', initializeMapBibleApp, { once: true });
    window.addEventListener('load', () => {
        if (!isInitialized) void initializeMapBibleApp();
    }, { once: true });
}

startMapBibleApp();

window.jumpToBible = function(book, chapter, verse) {
    const bookName = getFullBookName(book);
    const bookInfo = BIBLE_BOOKS.find(item => item.name === bookName);
    const chapterNumber = Number(chapter);
    const verseNumber = verse == null ? 1 : Number(verse);
    if (!bookInfo
        || !Number.isInteger(chapterNumber)
        || chapterNumber < 1
        || chapterNumber > bookInfo.chapters
        || !Number.isInteger(verseNumber)
        || verseNumber < 1) {
        throw new Error(`Invalid Bible reference: ${book} ${chapter}:${verse}`);
    }

    bibleState.currentBook = getBookId(bookName);
    bibleState.CNname = bookName;
    bibleState.currentChapter = chapterNumber;
    bibleState.currentVerse = verseNumber;
    bibleState.level = 3;
    isFirstTimeBible = false;
    syncBibleTestamentForBook(bookName);
    setBibleViewMode('scripture', { reloadScripture: false });
    changeMode('bible');
};

// 跨模組橋樑：從家譜啟動旅程
window.startPersonJourney = function(jID) {
    if (!jID) return;

    console.log(`🔗 從家譜啟動旅程: ${jID}`);

    // 1. 切換到地圖模式
    if (typeof changeMode === 'function') {
        changeMode('journey');
    }

    // 2. 延遲執行，確保地圖容器已顯示且 map 實例已就緒
    setTimeout(() => {
        // 直接調用 journey.js 裡的 startJourney
        // 注意：這裡傳入全域的 map 變數
        if (typeof startJourney === 'function') {
            startJourney(jID, map, window.journeyLayers, 0);
        }
    }, 500); 
};

window.focusBiblicalFigureOnMap = function(figureId) {
    if (!figureId || typeof changeMode !== 'function') return;
    changeMode('default', null, { skipFlyTo: true });
    renderUnlockedFiguresOnMap();
    const marker = unlockedFigureMarkers.get(figureId);
    if (marker && map) {
        map.flyTo(marker.getLatLng(), 8, { duration: 0.9 });
        window.setTimeout(() => marker.openPopup(), 450);
    }
};

window.focusLocationByName = function(placeName) {
    if (!placeName || typeof changeMode !== 'function') return;
    changeMode('default', null, { skipFlyTo: true });
    const target = allMarkers.find(m => m?.locData?.name === placeName) ||
        allMarkers.find(m => m?.locData?.name?.includes(placeName));
    if (target && map) {
        map.flyTo(target.getLatLng(), 8, { duration: 0.9 });
        if (typeof showInfo === 'function') showInfo(target.locData);
    }
};

window.openFigureBio = function(personName) {
    if (typeof changeMode !== 'function') return;
    changeMode('bio');
    window.setTimeout(() => {
        const rows = Array.isArray(window.familyDataRows) ? window.familyDataRows : [];
        const match = rows.find(row => row?.PersonID === personName) || rows.find(row => {
            const cn = String(row?.['人物'] || row?.Name || '').trim();
            return cn === personName;
        }) || rows.find(row => {
            const cn = String(row?.['人物'] || row?.Name || '').trim();
            return cn.includes(personName);
        });
        if (match && match.PersonID && typeof window.selectBioPerson === 'function') {
            window.selectBioPerson(match.PersonID);
        }
    }, 80);
};

window.addEventListener('mapbible:reading-progress-saved', () => {
    if (mode === 'default') renderUnlockedFiguresOnMap();
});
window.addEventListener('mapbible:reading-progress-rendered', () => {
    if (mode === 'default') renderUnlockedFiguresOnMap();
});
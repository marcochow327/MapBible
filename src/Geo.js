// Geo geometry is reconstructed from the published CSV and bundled snapshot.

window.geoTimer = null;
let currentGeoIndex = 0;
let isGeoPlaying = true;
let forcesTimeline = [];
let geoTimelinePromise = null;
const geoStageLayers = new Map();
const GEO_DESKTOP_INITIAL_CENTER = [31.5, 35];
const GEO_DESKTOP_INITIAL_ZOOM = 7;
const GEO_MOBILE_INITIAL_CENTER = [32.5, 35];
const GEO_MOBILE_INITIAL_ZOOM = 6;

function setGeoInitialMapView() {
    if (!map) return;
    const isMobileViewport = window.matchMedia?.('(max-width: 767px)').matches || false;
    const center = isMobileViewport ? GEO_MOBILE_INITIAL_CENTER : GEO_DESKTOP_INITIAL_CENTER;
    const zoom = isMobileViewport ? GEO_MOBILE_INITIAL_ZOOM : GEO_DESKTOP_INITIAL_ZOOM;
    map.setView(center, zoom, { animate: false });
}

const factionStyles = {
    israel: { color: '#3B82F6', fillColor: '#93C5FD', fillOpacity: 0.6, weight: 3 },
    enemy:  { color: '#EF4444', fillColor: '#FCA5A5', fillOpacity: 0.4, weight: 2 },
    enemy2: { color: '#F59E0B', fillColor: '#FDE68A', fillOpacity: 0.4, weight: 2 },
    enemy3: { color: '#10B981', fillColor: '#A7F3D0', fillOpacity: 0.4, weight: 2 },
    enemy4: { color: '#8B5CF6', fillColor: '#C4B5FD', fillOpacity: 0.4, weight: 2 },
    enemy5: { color: '#EC4899', fillColor: '#FBCFE8', fillOpacity: 0.4, weight: 2 },
    enemy6: { color: '#06B6D4', fillColor: '#A5F3FC', fillOpacity: 0.4, weight: 2 },
    enemy7: { color: '#78350F', fillColor: '#D97706', fillOpacity: 0.3, weight: 2 },
    enemy8: { color: '#4B5563', fillColor: '#9CA3AF', fillOpacity: 0.4, weight: 2 },
    enemy9: { color: '#6366F1', fillColor: '#818CF8', fillOpacity: 0.4, weight: 2 },
    enemy10:{ color: '#ADFF2F', fillColor: '#EAFFB7', fillOpacity: 0.4, weight: 2 }
};

function geoJsonCoordinatesToLatLngs(geometry) {
    const lineToLatLngs = line =>
        line.map(([longitude, latitude]) => [latitude, longitude]);

    if (geometry.type === 'Polygon') {
        return geometry.coordinates.map(lineToLatLngs);
    }
    if (geometry.type === 'MultiPolygon') {
        return geometry.coordinates.map(polygon => polygon.map(lineToLatLngs));
    }
    if (geometry.type === 'LineString') {
        return lineToLatLngs(geometry.coordinates);
    }
    if (geometry.type === 'MultiLineString') {
        return geometry.coordinates.map(lineToLatLngs);
    }
    return null;
}

function createGeoStages(collection) {
    if (collection?.type !== 'FeatureCollection' || !Array.isArray(collection.features)) {
        throw new Error('Geo timeline must be a GeoJSON FeatureCollection.');
    }

    const stagesById = new Map();
    const featureIds = new Set();

    collection.features.forEach(feature => {
        const properties = feature?.properties;
        const geometry = feature?.geometry;
        if (
            feature?.type !== 'Feature' ||
            !properties ||
            typeof properties.periodId !== 'string' ||
            !Number.isInteger(properties.periodOrder) ||
            typeof properties.period !== 'string' ||
            !Number.isFinite(properties.startYear) ||
            !Number.isFinite(properties.endYear) ||
            properties.endYear < properties.startYear ||
            typeof properties.name !== 'string' ||
            !['Polygon', 'MultiPolygon', 'LineString', 'MultiLineString'].includes(geometry?.type) ||
            !Array.isArray(geometry.coordinates)
        ) {
            throw new Error('Geo timeline contains an invalid feature or period.');
        }
        if (feature.id === undefined || featureIds.has(feature.id)) {
            throw new Error('Geo timeline feature IDs must be present and unique.');
        }
        featureIds.add(feature.id);

        let stage = stagesById.get(properties.periodId);
        if (!stage) {
            stage = {
                periodId: properties.periodId,
                periodOrder: properties.periodOrder,
                period: properties.period,
                startYear: properties.startYear,
                endYear: properties.endYear,
                features: [],
                factions: [],
            };
            stagesById.set(properties.periodId, stage);
        } else if (
            stage.periodOrder !== properties.periodOrder ||
            stage.period !== properties.period ||
            stage.startYear !== properties.startYear ||
            stage.endYear !== properties.endYear
        ) {
            throw new Error(`Geo timeline period metadata is inconsistent: ${properties.periodId}`);
        }

        stage.features.push(feature);
        stage.factions.push({
            ...properties,
            coordinates: geoJsonCoordinatesToLatLngs(geometry),
            coords: geoJsonCoordinatesToLatLngs(geometry),
        });
    });

    const stages = [...stagesById.values()].sort((left, right) => left.periodOrder - right.periodOrder);
    if (stages.length === 0) throw new Error('Geo timeline contains no periods.');
    return stages;
}

function loadGeoTimeline() {
    if (!geoTimelinePromise) {
        const geoFeed = window.MAPBIBLE_REFERENCE_FEEDS?.geo;
        const coordinateFeed = window.MAPBIBLE_REFERENCE_FEEDS?.geoCoordinates;
        if (
            !geoFeed?.url ||
            !coordinateFeed?.url ||
            typeof loadReferenceCsvText !== 'function' ||
            typeof parseReferenceCsv !== 'function' ||
            typeof window.MapBibleGeoCoordinateData?.buildGeoJSONFromCsv !== 'function'
        ) {
            throw new Error('Geo sheet reference feed is not configured.');
        }

        const finishGeoLoading = window.beginReferenceDataLoading?.('Geo') || (() => {});
        const finishCoordinatesLoading = window.beginReferenceDataLoading?.('GeoCoordinates') || (() => {});
        geoTimelinePromise = Promise.all([
            fetch('/data/geo-feature-metadata.json')
                .then(response => {
                    if (!response.ok) {
                        throw new Error(`Geo feature metadata request failed: HTTP ${response.status}`);
                    }
                    return response.json();
                }),
            loadReferenceCsvText(geoFeed.url).then(csv => parseReferenceCsv(csv)),
            loadReferenceCsvText(coordinateFeed.url).then(csv => parseReferenceCsv(csv)),
        ])
            .then(([metadata, rows, coordinateRows]) => {
                const collection = window.MapBibleGeoCoordinateData.buildGeoJSONFromCsv(
                    metadata,
                    rows,
                    coordinateRows
                );
                return createGeoStages(collection);
            })
            .then(stages => {
                forcesTimeline = stages;
                console.log('✅ Geo 同步成功！');
                console.log('✅ GeoCoordinates 同步成功！');
                return stages;
            })
            .catch(error => {
                geoTimelinePromise = null;
                throw error;
            })
            .finally(() => {
                finishGeoLoading();
                finishCoordinatesLoading();
            });
    }
    return geoTimelinePromise;
}

function initGeoMode() {
    currentGeoIndex = 0;
    isGeoPlaying = true;
    updatePlayPauseUI();

    loadGeoTimeline()
        .then(() => {
            setGeoInitialMapView();
            renderGeoStage(currentGeoIndex);
            startGeoTimer();
        })
        .catch(error => {
            console.error('Unable to initialize Geo mode:', error);
            const yearLabel = document.getElementById('timeline-year');
            if (yearLabel) yearLabel.textContent = '地理時間軸載入失敗';
        });
}

function startGeoTimer() {
    if (window.geoTimer) clearInterval(window.geoTimer);
    if (!forcesTimeline.length) return;

    window.geoTimer = setInterval(() => {
        if (isGeoPlaying) {
            currentGeoIndex = (currentGeoIndex + 1) % forcesTimeline.length;
            renderGeoStage(currentGeoIndex);
        }
    }, 5000);
}

function toggleGeoPlay() {
    if (!forcesTimeline.length) return;
    isGeoPlaying = !isGeoPlaying;
    updatePlayPauseUI();
    if (isGeoPlaying) startGeoTimer();
}

function prevGeoStage() {
    if (!forcesTimeline.length) return;
    isGeoPlaying = false;
    updatePlayPauseUI();
    currentGeoIndex = (currentGeoIndex - 1 + forcesTimeline.length) % forcesTimeline.length;
    renderGeoStage(currentGeoIndex);
}

function nextGeoStage() {
    if (!forcesTimeline.length) return;
    isGeoPlaying = false;
    updatePlayPauseUI();
    currentGeoIndex = (currentGeoIndex + 1) % forcesTimeline.length;
    renderGeoStage(currentGeoIndex);
}

function updatePlayPauseUI() {
    const playIcon = document.getElementById('playIcon');
    const pauseIcon = document.getElementById('pauseIcon');
    const progress = document.getElementById('timelineProgress');

    if (playIcon && pauseIcon) {
        playIcon.classList.toggle('hidden', isGeoPlaying);
        pauseIcon.classList.toggle('hidden', !isGeoPlaying);
    }
    if (progress) {
        progress.style.transition = isGeoPlaying ? 'width 5s linear' : 'width 0.3s ease';
    }
}

function formatYear(year) {
    return year < 0 ? `BC ${Math.abs(year)}` : `AD ${year}`;
}

function parseGeoDescriptionFields(description) {
    const text = String(description ?? '').trim();
    if (!text) return [];

    const matches = [...text.matchAll(/(首都|年代|簡介|简介|經文|经文)\s*[:：]\s*/g)];
    if (matches.length === 0) return [{ label: '簡介', value: text }];

    return matches.map((match, index) => {
        const start = match.index + match[0].length;
        const end = matches[index + 1]?.index ?? text.length;
        const label = match[1] === '简介' ? '簡介' : match[1] === '经文' ? '經文' : match[1];
        const value = text.slice(start, end).trim().replace(/[\s，、;；。.!?！？]+$/u, '');
        return { label, value };
    }).filter(field => field.value);
}

function escapeGeoHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g, character => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
    })[character]);
}

function linkifyGeoPopupValue(value) {
    const text = String(value ?? '');
    const urlPattern = /https?:\/\/[^\s<>"']+/giu;
    let html = '';
    let lastIndex = 0;

    for (const match of text.matchAll(urlPattern)) {
        const rawUrl = match[0];
        const url = rawUrl.replace(/[),.!?，。；;）】]+$/u, '');
        if (!url) continue;

        html += escapeGeoHTML(text.slice(lastIndex, match.index));
        html += `<a class="geo-feature-popup-link" href="${escapeGeoHTML(url)}" target="_blank" rel="noopener noreferrer">${escapeGeoHTML(url)}</a>`;
        html += escapeGeoHTML(rawUrl.slice(url.length));
        lastIndex = match.index + rawUrl.length;
    }

    return html + escapeGeoHTML(text.slice(lastIndex));
}

function findGeoPopupLocation(name) {
    const normalizedName = String(name ?? '').trim().toLowerCase();
    if (!normalizedName) return null;

    const locations = Array.isArray(window.bibleLocations) ? window.bibleLocations : [];
    return locations.find(location => {
        const aliases = String(location.name_also ?? '').split(/[,，、\/／\s()（）]+/u);
        return [location.name, location.en, ...aliases].some(candidate =>
            String(candidate ?? '').trim().toLowerCase() === normalizedName
        );
    }) || null;
}

const GEO_CAPITAL_STOPWORDS = new Set([
    '無固定首都', '首都', '城邦', '五城', '一帶', '行宮', '營地'
]);

function linkifyGeoCapitalValue(value) {
    const text = String(value ?? '');
    const locations = Array.isArray(window.bibleLocations) ? window.bibleLocations : [];
    if (!text || locations.length === 0) return escapeGeoHTML(text);

    const candidates = [];
    const seen = new Set();
    locations.forEach(location => {
        const canonicalName = String(location?.name ?? '').trim();
        if (!canonicalName) return;
        const aliases = [
            canonicalName,
            location.en,
            ...String(location.name_also ?? '').split(/[,，、/／\s()（）]+/u),
        ];
        aliases.forEach(rawAlias => {
            const alias = String(rawAlias ?? '').trim();
            if (!alias || GEO_CAPITAL_STOPWORDS.has(alias)) return;
            const isLatin = /^[A-Za-z]/.test(alias);
            if (isLatin ? alias.length < 3 : Array.from(alias).length < 2) return;
            const key = `${alias.toLowerCase()}\u0000${canonicalName}`;
            if (seen.has(key)) return;
            seen.add(key);
            candidates.push({ alias, canonicalName, isLatin });
        });
    });
    if (candidates.length === 0) return escapeGeoHTML(text);

    candidates.sort((a, b) => b.alias.length - a.alias.length);
    const matches = [];
    candidates.forEach(candidate => {
        const escaped = candidate.alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const regex = candidate.isLatin
            ? new RegExp(`(?<![\\p{L}\\p{N}_])${escaped}(?![\\p{L}\\p{N}_])`, 'giu')
            : new RegExp(escaped, 'giu');
        let m;
        while ((m = regex.exec(text)) !== null) {
            const start = m.index;
            const end = start + m[0].length;
            if (!matches.some(existing => start < existing.end && end > existing.start)) {
                matches.push({ start, end, text: m[0], canonicalName: candidate.canonicalName });
            }
            if (m[0].length === 0) regex.lastIndex++;
        }
    });
    if (matches.length === 0) return escapeGeoHTML(text);

    matches.sort((a, b) => a.start - b.start);
    let html = '';
    let cursor = 0;
    matches.forEach(m => {
        html += escapeGeoHTML(text.slice(cursor, m.start));
        html += `<a class="geo-feature-popup-link" href="#" data-geo-location-name="${escapeGeoHTML(m.canonicalName)}">${escapeGeoHTML(m.text)}</a>`;
        cursor = m.end;
    });
    return html + escapeGeoHTML(text.slice(cursor));
}

function geoPopupFieldValueHTML(field) {
    if (/https?:\/\//i.test(field.value)) return linkifyGeoPopupValue(field.value);

    let href = '';
    if (field.label === '首都') {
        const location = findGeoPopupLocation(field.value);
        if (location) {
            return `<a class="geo-feature-popup-link" href="#" data-geo-location-name="${escapeGeoHTML(location.name)}">${escapeGeoHTML(field.value)}</a>`;
        }
        return linkifyGeoCapitalValue(field.value);
    } else if (field.label === '經文') {
        href = `https://www.biblegateway.com/passage/?search=${encodeURIComponent(field.value)}&version=CUVMPT`;
    }

    if (!href) return linkifyGeoPopupValue(field.value);
    return `<a class="geo-feature-popup-link" href="${escapeGeoHTML(href)}" target="_blank" rel="noopener noreferrer">${escapeGeoHTML(field.value)}</a>`;
}

function createGeoFeaturePopup(feature) {
    const fields = parseGeoDescriptionFields(feature?.properties?.Description);
    if (fields.length === 0) return null;

    const rows = fields.map(field => `
        <div class="geo-feature-popup-row">
            <dt>${escapeGeoHTML(field.label)}</dt>
            <dd>${geoPopupFieldValueHTML(field)}</dd>
        </div>
    `).join('');

    return `
        <section class="geo-feature-popup">
            <h3>${escapeGeoHTML(feature.properties.name)}</h3>
            <dl>${rows}</dl>
        </section>
    `;
}

function yearToTimelineValue(year) {
    return year < 0 ? year + 1 : year;
}

function getGeoStageLayer(stage) {
    if (!geoStageLayers.has(stage.periodId)) {
        const layer = L.geoJSON({
            type: 'FeatureCollection',
            features: stage.features,
        }, {
            style: feature => factionStyles[feature.properties.type] || factionStyles.enemy,
            onEachFeature: (feature, featureLayer) => {
                const label = escapeGeoHTML(feature.properties.name);
                featureLayer.bindTooltip(`<div class="font-bold">${label}</div>`, {
                    permanent: true,
                    direction: 'center',
                    className: 'geo-label',
                });
                const popup = createGeoFeaturePopup(feature);
                if (popup) {
                    featureLayer.bindPopup(popup, {
                        className: 'geo-feature-popup-container',
                        maxWidth: 320,
                        maxHeight: 280,
                        autoPanPaddingTopLeft: [80, 100],
                        autoPanPaddingBottomRight: [40, 145],
                    });
                    featureLayer.on('popupopen', event => {
                        const locationLinks = event.popup.getElement()
                            ?.querySelectorAll('[data-geo-location-name]');
                        if (!locationLinks?.length || typeof window.focusLocationByName !== 'function') return;
                        locationLinks.forEach(locationLink => {
                            locationLink.addEventListener('click', clickEvent => {
                                clickEvent.preventDefault();
                                clickEvent.stopPropagation();
                                window.focusLocationByName(locationLink.dataset.geoLocationName);
                            }, { once: true });
                        });
                    });
                }
            },
        });
        geoStageLayers.set(stage.periodId, layer);
    }
    return geoStageLayers.get(stage.periodId);
}

function renderGeoStage(index) {
    const stage = forcesTimeline[index];
    if (!stage) return;

    const historicalStart = yearToTimelineValue(-4004);
    const historicalEnd = yearToTimelineValue(2026);
    const calculatePercent = year =>
        ((yearToTimelineValue(year) - historicalStart) / (historicalEnd - historicalStart)) * 100;
    const startPercent = calculatePercent(stage.startYear);
    const endPercent = calculatePercent(stage.endYear);
    const durationPercent = Math.max(endPercent - startPercent, 0.5);

    const progress = document.getElementById('timelineProgress');
    const indicator = document.getElementById('timelineIndicator');

    if (progress) {
        progress.style.transition = 'all 0.8s cubic-bezier(0.4, 0, 0.2, 1)';
        progress.style.left = `${startPercent}%`;
        progress.style.width = `${durationPercent}%`;
    }

    if (indicator) {
        indicator.style.transition = 'none';
        indicator.style.left = `${startPercent}%`;
        void indicator.offsetWidth;
        indicator.style.transition = isGeoPlaying ? 'left 5000ms linear' : 'none';
        indicator.style.left = `${isGeoPlaying ? endPercent : startPercent}%`;
    }

    const yearLabel = document.getElementById('timeline-year');
    if (yearLabel) {
        const yearRange = `${formatYear(stage.startYear)} – ${formatYear(stage.endYear)}`;
        yearLabel.innerHTML = `
            <div class="flex items-center space-x-2 whitespace-nowrap text-sm sm:text-base">
                <span class="text-amber-500 font-bold">${stage.period.replace(/[&<>"']/g, character => ({
                    '&': '&amp;',
                    '<': '&lt;',
                    '>': '&gt;',
                    '"': '&quot;',
                    "'": '&#39;',
                })[character])}</span>
                <span class="text-white">|</span>
                <span class="text-white font-bold">${yearRange}</span>
            </div>
        `;
    }

    if (!window.geoLayerGroup) {
        window.geoLayerGroup = L.featureGroup().addTo(map);
    }
    window.geoLayerGroup.clearLayers();
    const stageLayer = getGeoStageLayer(stage);
    window.geoLayerGroup.addLayer(stageLayer);
}

// Geo timeline data is kept in public/data/geo-timeline.geojson.

window.geoTimer = null;
let currentGeoIndex = 0;
let isGeoPlaying = true;
let forcesTimeline = [];
let geoTimelinePromise = null;
const geoStageLayers = new Map();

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

function mergeGeoSheetRows(collection, rows) {
    const populatedRows = rows.filter(row =>
        Object.values(row).some(value => String(value ?? '').trim() !== '')
    );
    const sheetMetadataFields = ['Name', 'nation', 'type', 'featureId'];

    if (
        populatedRows.length === 0 ||
        populatedRows.every(row =>
            sheetMetadataFields.every(field => String(row[field] ?? '').trim() === '')
        )
    ) {
        console.warn('Geo sheet has no boundary metadata yet; using the GeoJSON labels and period data.');
        return collection;
    }

    const requiredFields = ['id', 'StartYear', 'EndYear', 'Name', 'nation', 'type', 'featureId'];
    const sourceFeatures = new Map(collection.features.map(feature => [String(feature.id), feature]));
    const seenFeatureIds = new Set();
    const stages = new Map();
    const features = [];

    for (const [index, row] of populatedRows.entries()) {
        const missingFields = requiredFields.filter(field => String(row[field] ?? '').trim() === '');
        if (missingFields.length > 0) {
            throw new Error(`Geo sheet row ${index + 2} is missing: ${missingFields.join(', ')}`);
        }

        const id = Number(row.id);
        const startYear = Number(row.StartYear);
        const endYear = Number(row.EndYear);
        const name = String(row.Name).trim();
        const nation = String(row.nation).trim();
        const type = String(row.type).trim().toLowerCase();
        const featureId = String(row.featureId).trim();

        if (!Number.isInteger(id) || id < 1) {
            throw new Error(`Geo sheet row ${index + 2} has an invalid section id.`);
        }
        if (
            !Number.isInteger(startYear) ||
            !Number.isInteger(endYear) ||
            startYear === 0 ||
            endYear === 0 ||
            endYear < startYear
        ) {
            throw new Error(`Geo sheet row ${index + 2} has an invalid year range.`);
        }
        if (!['israel', 'enemy'].includes(type)) {
            throw new Error(`Geo sheet row ${index + 2} type must be "israel" or "enemy".`);
        }

        const stage = stages.get(id);
        if (stage && (
            stage.startYear !== startYear ||
            stage.endYear !== endYear ||
            stage.name !== name
        )) {
            throw new Error(`Geo sheet section ${id} has inconsistent period metadata.`);
        }
        if (!stage) {
            stages.set(id, { startYear, endYear, name });
        }

        const sourceFeature = sourceFeatures.get(featureId);
        if (!sourceFeature) {
            throw new Error(`Geo sheet row ${index + 2} references unknown featureId "${featureId}".`);
        }
        if (seenFeatureIds.has(featureId)) {
            throw new Error(`Geo sheet featureId "${featureId}" is listed more than once.`);
        }
        seenFeatureIds.add(featureId);

        features.push({
            ...sourceFeature,
            properties: {
                ...sourceFeature.properties,
                periodId: String(id),
                periodOrder: id - 1,
                period: name,
                startYear,
                endYear,
                name: nation,
                type,
            },
        });
    }

    return {
        ...collection,
        features,
    };
}

function loadGeoTimeline() {
    if (!geoTimelinePromise) {
        const geoFeed = window.MAPBIBLE_REFERENCE_FEEDS?.geo;
        if (!geoFeed?.url || typeof loadReferenceCsvText !== 'function' || typeof parseReferenceCsv !== 'function') {
            throw new Error('Geo sheet reference feed is not configured.');
        }

        geoTimelinePromise = Promise.all([
            fetch('/data/geo-timeline.geojson')
                .then(response => {
                    if (!response.ok) {
                        throw new Error(`Geo timeline request failed: HTTP ${response.status}`);
                    }
                    return response.json();
                }),
            loadReferenceCsvText(geoFeed.url).then(csv => parseReferenceCsv(csv)),
        ])
            .then(([collection, rows]) => createGeoStages(mergeGeoSheetRows(collection, rows)))
            .then(stages => {
                forcesTimeline = stages;
                return stages;
            })
            .catch(error => {
                geoTimelinePromise = null;
                throw error;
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
            renderGeoStage(currentGeoIndex, true);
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
    renderGeoStage(currentGeoIndex, true);
}

function nextGeoStage() {
    if (!forcesTimeline.length) return;
    isGeoPlaying = false;
    updatePlayPauseUI();
    currentGeoIndex = (currentGeoIndex + 1) % forcesTimeline.length;
    renderGeoStage(currentGeoIndex, true);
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
                const label = String(feature.properties.name).replace(/[&<>"']/g, character => ({
                    '&': '&amp;',
                    '<': '&lt;',
                    '>': '&gt;',
                    '"': '&quot;',
                    "'": '&#39;',
                })[character]);
                featureLayer.bindTooltip(`<div class="font-bold">${label}</div>`, {
                    permanent: true,
                    direction: 'center',
                    className: 'geo-label',
                });
            },
        });
        geoStageLayers.set(stage.periodId, layer);
    }
    return geoStageLayers.get(stage.periodId);
}

function renderGeoStage(index, shouldFitBounds = false) {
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

    if (shouldFitBounds && stageLayer.getLayers().length > 0) {
        const bounds = stageLayer.getBounds();
        if (bounds.isValid()) {
            map.flyToBounds(bounds, {
                padding: [40, 40],
                duration: 0.6,
                easeLinearity: 0.1,
                animate: true,
            });
        }
    }
}

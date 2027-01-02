import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import Papa from 'papaparse';
import test from 'node:test';
import { buildGeoJSONFromCsv } from '../scripts/geo-csv.js';

const geoMetadata = JSON.parse(await readFile(
    new URL('../public/data/geo-feature-metadata.json', import.meta.url),
    'utf8'
));
const geoSnapshot = Papa.parse(await readFile(new URL('../public/data/geo.csv', import.meta.url), 'utf8'), {
    header: true,
    skipEmptyLines: true,
});
const geoCoordinatesSnapshot = Papa.parse(
    await readFile(new URL('../public/data/geo-coordinates.csv', import.meta.url), 'utf8'),
    { header: true, skipEmptyLines: true }
);
const geoTimeline = buildGeoJSONFromCsv(geoMetadata, geoSnapshot.data, geoCoordinatesSnapshot.data);
const offlineMapDetailsSource = await readFile(
    new URL('../public/data/natural-earth-10m-biblical-details.geojson', import.meta.url),
    'utf8'
);
const offlineMapDetails = JSON.parse(offlineMapDetailsSource);
const offlineTerrainImage = await readFile(
    new URL('../public/data/natural-earth-50m-biblical-relief.webp', import.meta.url)
);
const geoRuntimeSource = await readFile(new URL('../src/Geo.js', import.meta.url), 'utf8');
const geoRuntime = { window: { matchMedia: () => ({ matches: false }) }, console: { warn() {} } };
vm.runInNewContext(
    `${geoRuntimeSource}
globalThis.testCreateGeoStages = createGeoStages;
globalThis.testParseGeoDescriptionFields = parseGeoDescriptionFields;
globalThis.testCreateGeoFeaturePopup = createGeoFeaturePopup;`,
    geoRuntime
);
vm.runInNewContext(
    'globalThis.testSetGeoInitialMapView = setGeoInitialMapView;',
    geoRuntime
);

const countPositions = coordinates =>
    typeof coordinates[0] === 'number'
        ? 1
        : coordinates.reduce((total, child) => total + countPositions(child), 0);

function forEachPosition(coordinates, callback) {
    if (typeof coordinates[0] === 'number') {
        callback(coordinates);
        return;
    }

    coordinates.forEach(child => forEachPosition(child, callback));
}

const stringsIn = value => {
    if (typeof value === 'string') return [value];
    if (Array.isArray(value)) return value.flatMap(stringsIn);
    if (value && typeof value === 'object') return Object.values(value).flatMap(stringsIn);
    return [];
};

test('offline biblical-region details contain compact, named water and city features', () => {
    assert.equal(offlineMapDetails.type, 'FeatureCollection');
    assert.ok(Buffer.byteLength(offlineMapDetailsSource) < 600 * 1024);

    const featuresByKind = new Map();
    for (const feature of offlineMapDetails.features) {
        const { kind, name, rank } = feature.properties;
        assert.ok(['river', 'lake', 'place'].includes(kind));
        assert.ok(typeof name === 'string' && name.trim().length > 0);
        assert.ok(Number.isFinite(rank));
        assert.ok(feature.geometry);

        const allowedGeometryTypes = {
            river: ['LineString', 'MultiLineString'],
            lake: ['Polygon', 'MultiPolygon'],
            place: ['Point'],
        };
        assert.ok(allowedGeometryTypes[kind].includes(feature.geometry.type));
        if (!featuresByKind.has(kind)) featuresByKind.set(kind, []);
        featuresByKind.get(kind).push(feature);

        forEachPosition(feature.geometry.coordinates, coordinate => {
            assert.equal(coordinate.length, 2);
            assert.ok(Number.isFinite(coordinate[0]) && coordinate[0] >= -180 && coordinate[0] <= 180);
            assert.ok(Number.isFinite(coordinate[1]) && coordinate[1] >= -90 && coordinate[1] <= 90);
        });
    }

    for (const kind of ['river', 'lake', 'place']) {
        assert.ok(featuresByKind.get(kind)?.length > 0, `offline map details should include ${kind} features`);
    }
    const riverNames = new Set(featuresByKind.get('river').map(feature => feature.properties.name));
    for (const riverName of ['Jordan', 'Tigris', 'Euphrates', 'Nile']) {
        assert.ok(riverNames.has(riverName), `offline map details should include the ${riverName} river`);
    }
});

test('offline biblical-region relief is a compact WebP image', () => {
    assert.equal(offlineTerrainImage.toString('ascii', 0, 4), 'RIFF');
    assert.equal(offlineTerrainImage.toString('ascii', 8, 12), 'WEBP');
    assert.ok(offlineTerrainImage.byteLength < 3 * 1024 * 1024);
});

test('Geo timeline is a valid, consistently grouped GeoJSON FeatureCollection', () => {
    assert.equal(geoTimeline.type, 'FeatureCollection');
    assert.ok(Array.isArray(geoTimeline.features) && geoTimeline.features.length > 0);

    const featureIds = new Set();
    const periods = new Map();

    for (const feature of geoTimeline.features) {
        assert.equal(feature.type, 'Feature');
        assert.ok(feature.id && !featureIds.has(feature.id), `Feature ID must be unique: ${feature.id}`);
        featureIds.add(feature.id);

        const properties = feature.properties;
        assert.ok(properties.periodId);
        assert.ok(properties.period);
        assert.ok(Number.isInteger(properties.periodOrder));
        assert.ok(Number.isFinite(properties.startYear));
        assert.ok(Number.isFinite(properties.endYear));
        assert.ok(properties.endYear >= properties.startYear);
        assert.ok(properties.name);
        assert.ok(properties.source);
        assert.ok(properties.confidence);

        const periodMetadata = [
            properties.periodOrder,
            properties.period,
            properties.startYear,
            properties.endYear,
        ];
        if (periods.has(properties.periodId)) {
            assert.deepEqual(periods.get(properties.periodId), periodMetadata);
        } else {
            periods.set(properties.periodId, periodMetadata);
        }

        assert.ok(['Polygon', 'MultiPolygon', 'LineString', 'MultiLineString'].includes(feature.geometry.type));
        const isPolygon = ['Polygon', 'MultiPolygon'].includes(feature.geometry.type);
        const sequences = feature.geometry.type === 'LineString'
            ? [feature.geometry.coordinates]
            : feature.geometry.type === 'MultiPolygon'
                ? feature.geometry.coordinates.flat()
                : feature.geometry.coordinates;
        assert.ok(sequences.length > 0);

        for (const sequence of sequences) {
            assert.ok(sequence.length >= (isPolygon ? 4 : 2));
            if (isPolygon) {
                assert.deepEqual(sequence[0], sequence[sequence.length - 1], 'GeoJSON polygon rings must be closed');
            }
            for (const coordinate of sequence) {
                assert.equal(coordinate.length, 2);
                const [longitude, latitude] = coordinate;
                assert.ok(Number.isFinite(longitude) && longitude >= -180 && longitude <= 180);
                assert.ok(Number.isFinite(latitude) && latitude >= -90 && latitude <= 90);
            }
        }
    }

    const periodOrders = [...periods.values()].map(([order]) => order);
    assert.equal(new Set(periodOrders).size, periodOrders.length);
});

test('Geo enters at the device-specific Israel reference view without fitting period boundaries', () => {
    const calls = [];
    geoRuntime.map = {
        setView: (...args) => calls.push(['setView', ...args]),
        flyToBounds: (...args) => calls.push(['flyToBounds', ...args]),
    };

    geoRuntime.testSetGeoInitialMapView();

    assert.equal(calls.length, 1);
    assert.equal(calls[0][0], 'setView');
    assert.deepEqual(Array.from(calls[0][1]), [31.5, 35]);
    assert.equal(calls[0][2], 7);
    assert.equal(calls[0][3].animate, false);

    geoRuntime.window.matchMedia = query => ({
        matches: query === '(max-width: 767px)',
    });
    geoRuntime.testSetGeoInitialMapView();
    assert.equal(calls.length, 2);
    assert.deepEqual(Array.from(calls[1][1]), [32.5, 35]);
    assert.equal(calls[1][2], 6);
    assert.equal(calls[1][3].animate, false);
    assert.doesNotMatch(geoRuntimeSource, /flyToBounds/);
});

test('AWMC periods keep dataset attribution and boundary dates explicit', () => {
    const minimumSourceVertices = new Map([
        ['awmc-persian-extent', 600],
        ['awmc-alexander-extent', 600],
        ['awmc-hasmonean-extent', 20],
        ['awmc-roman-60-bce', 900],
        ['awmc-herod-extent', 20],
        ['awmc-roman-117-ce', 1400],
        ['awmc-roman-200-provinces', 5000],
        ['awmc-roman-200-extent', 2500],
        ['ohm-arzawa-conquest', 156],
        ['period-04-faction-02', 35],
        ['ohm-neo-assyrian-858-744', 80],
        ['ohm-neo-assyrian-743-739', 100],
        ['ohm-egypt-province-6-70', 270],
        ['ohm-syria-province-6-70', 224],
    ]);
    const awmcFeatures = geoTimeline.features.filter(feature =>
        feature.properties.source?.startsWith('Ancient World Mapping Center (AWMC), ')
    );

    assert.equal(awmcFeatures.length, 8);
    for (const feature of awmcFeatures) {
        assert.match(feature.properties.sourceUrl, /^https:\/\/github\.com\/AWMC\/geodata\/blob\//);
        assert.ok(feature.properties.sourceUrl.includes(feature.properties.sourceCommit));
        assert.equal(feature.properties.license, 'ODbL-1.0');
        assert.ok(feature.properties.sourceReferences.some(reference => reference.includes('Barrington Atlas')));
        assert.ok(feature.properties.confidence);
        assert.ok(feature.properties.dateBasis);
        assert.match(feature.properties.period, /[\u4e00-\u9fff]/);
        assert.doesNotMatch(feature.properties.period, /\?/);
        assert.doesNotMatch(feature.properties.name, /\?/);
    }
    assert.equal(
        geoTimeline.features.find(feature => feature.id === 'awmc-roman-200-provinces').geometry.type,
        'MultiLineString'
    );
    const roman200Extent = geoTimeline.features.find(feature => feature.id === 'awmc-roman-200-extent');
    assert.equal(roman200Extent.geometry.type, 'MultiPolygon');
    for (const [featureId, minimumVertices] of minimumSourceVertices) {
        const feature = geoTimeline.features.find(item => item.id === featureId);
        assert.ok(feature, `Expected preserved boundary feature ${featureId}`);
        assert.ok(
            countPositions(feature.geometry.coordinates) >= minimumVertices,
            `${featureId} must retain at least ${minimumVertices} source vertices`
        );
    }
});

test('OHM boundaries retain source dates, references, and valid geometry', () => {
    const ohmFeatures = geoTimeline.features.filter(feature =>
        feature.properties.source?.startsWith('OpenHistoricalMap relation #')
    );

    assert.equal(ohmFeatures.length, 6);
    for (const feature of geoTimeline.features) {
        for (const value of stringsIn(feature.properties)) {
            assert.doesNotMatch(value, /[\u003F\uFFFD]/);
        }
    }

    for (const feature of ohmFeatures) {
        assert.match(feature.properties.sourceUrl, /^https:\/\/www\.openhistoricalmap\.org\/relation\/\d+$/);
        assert.match(feature.properties.license, /^CC0/);
        assert.ok(Number.isInteger(feature.properties.sourceVersion));
        assert.ok(Number.isFinite(Date.parse(feature.properties.sourceTimestamp)));
        assert.ok(feature.properties.dateBasis);
        assert.ok(countPositions(feature.geometry.coordinates) >= 35);
    }

    const assyrianStages = ohmFeatures.filter(feature =>
        feature.id.startsWith('ohm-neo-assyrian-')
    );
    assert.equal(assyrianStages.length, 2);
    assert.ok(assyrianStages.every(feature =>
        feature.properties.sourceReferences.some(reference => reference.includes('van de Mieroop'))
    ));
    assert.ok(ohmFeatures.find(feature => feature.id === 'ohm-arzawa-conquest')
        .properties.sourceReferences.some(reference => reference.includes('van de Mieroop')));
});

test('Geo CSV snapshot maps each GeoJSON feature into an ordered section', () => {
    assert.deepEqual(geoSnapshot.errors, []);
    assert.deepEqual(geoSnapshot.meta.fields, [
        'id',
        'StartYear',
        'EndYear',
        'Name',
        'nation',
        'type',
        'featureId',
        'Description',
        'Reference',
    ]);
    assert.equal(geoSnapshot.data.length, geoTimeline.features.length);
    assert.equal(new Set(geoSnapshot.data.map(row => row.featureId)).size, geoTimeline.features.length);
    assert.deepEqual(
        [...new Set(geoSnapshot.data.map(row => row.id))].map(Number).sort((left, right) => left - right),
        Array.from({ length: 34 }, (_, index) => index + 1)
    );
    const stripPeriodYears = (label) => String(label || '').replace(/[（(][^）)]*[）)]\s*$/, '').trim();
    for (const feature of geoTimeline.features) {
        const row = geoSnapshot.data.find(item => item.featureId === String(feature.id));
        assert.ok(row, `Geo snapshot is missing feature ${feature.id}`);
        assert.equal(row.id, String(feature.properties.periodOrder + 1));
        assert.equal(Number(row.StartYear), feature.properties.startYear);
        assert.equal(Number(row.EndYear), feature.properties.endYear);
        assert.equal(stripPeriodYears(row.Name), stripPeriodYears(feature.properties.period));
        assert.equal(row.nation, feature.properties.name);
        assert.equal(row.type, feature.properties.type === 'israel' ? 'israel' : 'enemy');
        assert.ok(row.Reference.trim(), `Geo snapshot has no source reference for ${feature.id}`);
        assert.ok(row.Reference.includes(feature.properties.source));
    }
});

test('published GeoCoordinates snapshot reconstructs every feature geometry', () => {
    assert.deepEqual(geoCoordinatesSnapshot.errors, []);
    assert.deepEqual(geoCoordinatesSnapshot.meta.fields, [
        'featureId',
        'geometryType',
        'partIndex',
        'ringIndex',
        'pointIndex',
        'x',
        'y',
    ]);
    assert.ok(geoCoordinatesSnapshot.data.length > 0);
    const rebuilt = buildGeoJSONFromCsv(geoMetadata, geoSnapshot.data, geoCoordinatesSnapshot.data);
    assert.equal(rebuilt.features.length, geoTimeline.features.length);
    for (const [index, feature] of rebuilt.features.entries()) {
        const source = geoTimeline.features[index];
        assert.deepEqual(feature.geometry, source.geometry);
        assert.equal(feature.id, source.id);
        assert.equal(feature.properties.source, source.properties.source);
        assert.equal(feature.properties.name, geoSnapshot.data.find(row => row.featureId === feature.id).nation);
    }
});

test('Geo timeline loads both published CSV feeds with feature metadata', async () => {
    const requests = [];
    const feedRequests = [];
    const successLogs = [];
    const loadingStarts = [];
    const activeLoads = new Set();
    const window = {
        MAPBIBLE_REFERENCE_FEEDS: {
            geo: { url: 'https://example.test/geo.csv' },
            geoCoordinates: { url: 'https://example.test/geo-coordinates.csv' },
        },
        MapBibleGeoCoordinateData: { buildGeoJSONFromCsv },
        beginReferenceDataLoading: label => {
            loadingStarts.push(label);
            activeLoads.add(label);
            return () => activeLoads.delete(label);
        },
    };
    const sandbox = {
        window,
        console: { log: message => successLogs.push(message), warn() {}, error() {} },
        fetch: async url => {
            requests.push(url);
            return { ok: true, json: async () => geoMetadata };
        },
        loadReferenceCsvText: async url => {
            feedRequests.push(url);
            return url;
        },
        parseReferenceCsv: url => url.endsWith('geo.csv')
            ? geoSnapshot.data
            : geoCoordinatesSnapshot.data,
    };
    vm.runInNewContext(
        `${geoRuntimeSource}\nglobalThis.testLoadGeoTimeline = loadGeoTimeline;`,
        sandbox
    );

    const stages = await sandbox.testLoadGeoTimeline();
    await sandbox.testLoadGeoTimeline();
    assert.deepEqual(requests, ['/data/geo-feature-metadata.json']);
    assert.deepEqual(feedRequests, [
        'https://example.test/geo.csv',
        'https://example.test/geo-coordinates.csv',
    ]);
    assert.equal(stages.length, new Set(geoSnapshot.data.map(row => row.id)).size);
    assert.equal(
        stages.reduce((count, stage) => count + stage.features.length, 0),
        geoSnapshot.data.length
    );
    assert.deepEqual(successLogs, [
        '✅ Geo 同步成功！',
        '✅ GeoCoordinates 同步成功！',
    ]);
    assert.deepEqual(loadingStarts, ['Geo', 'GeoCoordinates']);
    assert.equal(activeLoads.size, 0);
});

test('GeoCoordinates import rejects missing, duplicate, and unclosed points', () => {
    assert.throws(
        () => buildGeoJSONFromCsv(geoMetadata, geoSnapshot.data, geoCoordinatesSnapshot.data.slice(1)),
        /indexes must start at zero and be contiguous/
    );

    const duplicatePoint = [...geoCoordinatesSnapshot.data, { ...geoCoordinatesSnapshot.data[0] }];
    assert.throws(
        () => buildGeoJSONFromCsv(geoMetadata, geoSnapshot.data, duplicatePoint),
        /repeats point/
    );

    const openRing = geoCoordinatesSnapshot.data.map(row => ({ ...row }));
    const firstFeatureId = String(geoTimeline.features[0].id);
    const firstRing = openRing.filter(row =>
        row.featureId === firstFeatureId && row.geometryType === 'Polygon' && row.ringIndex === '0'
    );
    const finalPoint = firstRing[firstRing.length - 1];
    finalPoint.y = String(Number(finalPoint.y) + 0.01);
    assert.throws(
        () => buildGeoJSONFromCsv(geoMetadata, geoSnapshot.data, openRing),
        /polygon rings must be closed/
    );
});

test('Geo sheet rows override section labels and faction styles by feature ID', () => {
    const sourceRows = geoSnapshot.data
        .filter(row => row.id === geoSnapshot.data[0].id)
        .slice(0, 2);
    const featureIds = new Set(sourceRows.map(row => row.featureId));
    const metadata = {
        ...geoMetadata,
        features: geoMetadata.features.filter(feature => featureIds.has(feature.id)),
    };
    const rows = sourceRows.map((row, index) => ({
        ...row,
        Name: '測試時期',
        nation: index === 0 ? '以色列' : '敵方城邦',
        type: index === 0 ? 'israel' : 'enemy',
    }));
    const coordinateRows = geoCoordinatesSnapshot.data.filter(row => featureIds.has(row.featureId));
    const merged = buildGeoJSONFromCsv(metadata, rows, coordinateRows);
    const stages = geoRuntime.testCreateGeoStages(merged);

    assert.equal(stages.length, 1);
    assert.equal(stages[0].periodId, geoSnapshot.data[0].id);
    assert.equal(stages[0].period, '測試時期');
    assert.deepEqual(
        Array.from(stages[0].features, feature => [feature.properties.name, feature.properties.type]),
        [['以色列', 'israel'], ['敵方城邦', 'enemy']]
    );
});

test('Geo descriptions populate linked popup fields only when available', () => {
    const feature = geoTimeline.features[0];
    geoRuntime.window.bibleLocations = [];
    const popup = geoRuntime.testCreateGeoFeaturePopup(feature);

    assert.ok(feature.properties.Description);
    assert.match(popup, /首都/);
    assert.match(popup, /年代/);
    assert.match(popup, /簡介/);
    assert.match(popup, /經文/);
    assert.doesNotMatch(popup, /data-geo-location-name/);
    assert.match(popup, /biblegateway\.com\/passage/);
    assert.match(popup, /rel="noopener noreferrer"/);
    assert.equal(geoRuntime.testCreateGeoFeaturePopup({ properties: { Description: '  ' } }), null);

    const capitalFeature = {
        properties: {
            name: '測試時期',
            Description: '首都：耶路撒冷。經文：詩篇 122:1。',
        },
    };
    geoRuntime.window.bibleLocations = [{
        name: 'Jerusalem',
        name_also: '耶路撒冷/耶路撒冷城',
        en: 'Jerusalem',
    }];
    const linkedCapitalPopup = geoRuntime.testCreateGeoFeaturePopup(capitalFeature);
    assert.match(linkedCapitalPopup, /data-geo-location-name="Jerusalem"/);
    assert.doesNotMatch(linkedCapitalPopup, /google\.com\/maps\/search/);

    geoRuntime.window.bibleLocations = [];
    const plainCapitalPopup = geoRuntime.testCreateGeoFeaturePopup(capitalFeature);
    assert.match(plainCapitalPopup, /<dd>耶路撒冷<\/dd>/);
    assert.doesNotMatch(plainCapitalPopup, /data-geo-location-name/);

    const escapedPopup = geoRuntime.testCreateGeoFeaturePopup({
        properties: {
            name: '<img src=x onerror=alert(1)>',
            Description: '簡介：<script>alert(1)</script>',
        },
    });
    assert.match(escapedPopup, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
    assert.doesNotMatch(escapedPopup, /<script>/);

    const parsedFields = geoRuntime.testParseGeoDescriptionFields(
        '首都：耶路撒冷。年代：主前 1000 年。簡介：測試。經文：列王紀上 3:1。'
    );
    assert.deepEqual(
        Array.from(parsedFields, field => [field.label, field.value]),
        [
            ['首都', '耶路撒冷'],
            ['年代', '主前 1000 年'],
            ['簡介', '測試'],
            ['經文', '列王紀上 3:1'],
        ]
    );
});

test('Geo rows can build features from their sheet source when sidecar metadata is absent', () => {
    const row = geoSnapshot.data.find(item => !geoMetadata.features.some(feature => feature.id === item.featureId));
    assert.ok(row);

    const featureIds = new Set([row.featureId]);
    const coordinateRows = geoCoordinatesSnapshot.data.filter(item => featureIds.has(item.featureId));
    const collection = buildGeoJSONFromCsv(
        { type: 'FeatureCollection', name: geoMetadata.name, features: [] },
        [row],
        coordinateRows
    );

    assert.equal(collection.features.length, 1);
    assert.equal(collection.features[0].id, row.featureId);
    assert.ok(row.Reference.includes(collection.features[0].properties.source));
    assert.ok(collection.features[0].properties.confidence);
});

test('Geo sheet rows reject invalid boundary metadata and feature IDs', () => {
    assert.throws(
        () => buildGeoJSONFromCsv(geoMetadata, [{
            id: '1',
            StartYear: '-2091',
            EndYear: '-1805',
            Name: '測試時期',
            nation: '以色列',
            type: 'other',
            featureId: geoTimeline.features[0].id,
        }], geoCoordinatesSnapshot.data),
        /type must be "israel" or "enemy"/
    );
    assert.throws(
        () => buildGeoJSONFromCsv(geoMetadata, [{
            id: '1',
            StartYear: '-2091',
            EndYear: '-1805',
            Name: '測試時期',
            nation: '以色列',
            type: 'israel',
            featureId: 'missing-feature',
        }], geoCoordinatesSnapshot.data),
        /unknown featureId/
    );
});

test('legacy hand-drawn GeoJSON boundaries are marked for phase-out', () => {
    const legacyFeatures = geoTimeline.features.filter(feature =>
        feature.properties.source === 'Existing hand-drawn MapBible outline; original source not documented'
    );

    assert.equal(legacyFeatures.length, 29);
    assert.ok(legacyFeatures.every(feature => feature.properties.replacementStatus === 'phase-out'));
});


test('Geo compound capital descriptions link multiple matching locations', () => {
    geoRuntime.window.bibleLocations = [
        { name: '希伯崙', name_also: '', en: 'Hebron' },
        { name: '耶路撒冷', name_also: '撒冷', en: 'Jerusalem' },
        { name: '推羅', name_also: '', en: 'Tyre' },
        { name: '西頓', name_also: '', en: 'Sidon' }
    ];
    const compoundPopup = geoRuntime.testCreateGeoFeaturePopup({
        properties: {
            name: '士師時期',
            Description: '首都：希伯崙（後耶路撒冷）。簡介：推羅、西頓。'
        }
    });
    assert.match(compoundPopup, /data-geo-location-name="希伯崙"/);
    assert.match(compoundPopup, /data-geo-location-name="耶路撒冷"/);

    const multiPopup = geoRuntime.testCreateGeoFeaturePopup({
        properties: {
            name: '腓尼基',
            Description: '首都：推羅、西頓。'
        }
    });
    assert.match(multiPopup, /data-geo-location-name="推羅"/);
    assert.match(multiPopup, /data-geo-location-name="西頓"/);
});

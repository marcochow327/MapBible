import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import Papa from 'papaparse';
import test from 'node:test';

const geoTimelineUrl = new URL('../public/data/geo-timeline.geojson', import.meta.url);
const geoTimeline = JSON.parse(await readFile(geoTimelineUrl, 'utf8'));
const offlineMapDetailsSource = await readFile(
    new URL('../public/data/natural-earth-10m-biblical-details.geojson', import.meta.url),
    'utf8'
);
const offlineMapDetails = JSON.parse(offlineMapDetailsSource);
const offlineTerrainImage = await readFile(
    new URL('../public/data/natural-earth-50m-biblical-relief.webp', import.meta.url)
);
const geoSnapshot = Papa.parse(await readFile(new URL('../public/data/geo.csv', import.meta.url), 'utf8'), {
    header: true,
    skipEmptyLines: true,
});
const geoRuntimeSource = await readFile(new URL('../src/Geo.js', import.meta.url), 'utf8');
const geoRuntime = { window: {}, console: { warn() {} } };
vm.runInNewContext(
    `${geoRuntimeSource}\nglobalThis.testMergeGeoSheetRows = mergeGeoSheetRows; globalThis.testCreateGeoStages = createGeoStages;`,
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

test('AWMC periods keep dataset attribution and boundary dates explicit', () => {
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
    assert.ok(countPositions(roman200Extent.geometry.coordinates) >= 13000);
});

test('OHM boundaries retain source dates, references, and high-resolution geometry', () => {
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
        assert.ok(countPositions(feature.geometry.coordinates) >= 800);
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
    ]);
    assert.equal(geoSnapshot.data.length, geoTimeline.features.length);
    assert.equal(new Set(geoSnapshot.data.map(row => row.featureId)).size, geoTimeline.features.length);
    assert.deepEqual(
        [...new Set(geoSnapshot.data.map(row => row.id))],
        Array.from({ length: 18 }, (_, index) => String(index + 1))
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
    }
});

test('Geo sheet rows override section labels and faction styles by feature ID', () => {
    const [firstFeature, secondFeature] = geoTimeline.features;
    const rows = [
        {
            id: '1',
            StartYear: '-2091',
            EndYear: '-1805',
            Name: '測試時期',
            nation: '以色列',
            type: 'israel',
            featureId: firstFeature.id,
        },
        {
            id: '1',
            StartYear: '-2091',
            EndYear: '-1805',
            Name: '測試時期',
            nation: '敵方城邦',
            type: 'enemy',
            featureId: secondFeature.id,
        },
    ];
    const merged = geoRuntime.testMergeGeoSheetRows(geoTimeline, rows);
    const stages = geoRuntime.testCreateGeoStages(merged);

    assert.equal(stages.length, 1);
    assert.equal(stages[0].periodId, '1');
    assert.equal(stages[0].period, '測試時期');
    assert.deepEqual(
        Array.from(stages[0].features, feature => [feature.properties.name, feature.properties.type]),
        [['以色列', 'israel'], ['敵方城邦', 'enemy']]
    );
});

test('Geo sheet draft rows fall back to GeoJSON while invalid boundary mappings fail explicitly', () => {
    const draftRows = [
        { id: '1', StartYear: '-2091', EndYear: '-1805', Name: '', nation: '', type: '' },
        { id: '2', StartYear: '', EndYear: '', Name: '', nation: '', type: '' },
    ];
    assert.equal(geoRuntime.testMergeGeoSheetRows(geoTimeline, draftRows), geoTimeline);

    assert.throws(
        () => geoRuntime.testMergeGeoSheetRows(geoTimeline, [{
            id: '1',
            StartYear: '-2091',
            EndYear: '-1805',
            Name: '測試時期',
            nation: '以色列',
            type: 'other',
            featureId: geoTimeline.features[0].id,
        }]),
        /type must be "israel" or "enemy"/
    );
    assert.throws(
        () => geoRuntime.testMergeGeoSheetRows(geoTimeline, [{
            id: '1',
            StartYear: '-2091',
            EndYear: '-1805',
            Name: '測試時期',
            nation: '以色列',
            type: 'israel',
            featureId: 'missing-feature',
        }]),
        /unknown featureId/
    );
});

test('legacy hand-drawn GeoJSON boundaries are marked for phase-out', () => {
    const legacyFeatures = geoTimeline.features.filter(feature =>
        feature.properties.source === 'Existing hand-drawn MapBible outline; original source not documented'
    );

    assert.equal(legacyFeatures.length, 32);
    assert.ok(legacyFeatures.every(feature => feature.properties.replacementStatus === 'phase-out'));
});

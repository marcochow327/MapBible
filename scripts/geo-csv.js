import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import '../src/geo-coordinate-data.js';
import Papa from 'papaparse';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataDirectory = path.join(projectRoot, 'public', 'data');
const scratchDirectory = path.join(projectRoot, 'scratch');
export const GEO_COORDINATE_FIELDS = [
    'featureId',
    'geometryType',
    'partIndex',
    'ringIndex',
    'pointIndex',
    'x',
    'y',
];
const GEO_METADATA_FIELDS = ['id', 'StartYear', 'EndYear', 'Name', 'nation', 'type', 'featureId'];
const buildGeoJSONFromCsv = globalThis.MapBibleGeoCoordinateData.buildGeoJSONFromCsv;

async function readCsv(filePath, name, expectedFields) {
    const csv = await readFile(filePath, 'utf8');
    const parsed = Papa.parse(csv, { header: true, skipEmptyLines: 'greedy' });
    if (parsed.errors.length > 0) {
        throw new Error(`Invalid ${name} CSV: ${parsed.errors[0].message}`);
    }
    const headers = parsed.meta.fields ?? [];
    const missing = expectedFields.filter(field => !headers.includes(field));
    if (missing.length > 0) {
        throw new Error(`Invalid ${name} CSV; missing headers: ${missing.join(', ')}`);
    }
    if (parsed.data.length === 0) throw new Error(`${name} CSV contains no records.`);
    return parsed.data;
}

async function run() {
    const mode = process.argv[2];
    const coordinateCsvPath = path.join(dataDirectory, 'geo-coordinates.csv');

    if (mode === 'export') {
        const csv = await readFile(coordinateCsvPath, 'utf8');
        const outputPath = path.join(scratchDirectory, 'geo-coordinates.csv');
        await mkdir(scratchDirectory, { recursive: true });
        await writeFile(outputPath, csv, 'utf8');
        console.log(`Copied the GeoCoordinates snapshot to ${path.relative(projectRoot, outputPath)}.`);
        return;
    }

    if (mode === 'import') {
        const [metadata, metadataRows, coordinateRows] = await Promise.all([
            readFile(path.join(dataDirectory, 'geo-feature-metadata.json'), 'utf8').then(JSON.parse),
            readCsv(path.join(dataDirectory, 'geo.csv'), 'Geo metadata', GEO_METADATA_FIELDS),
            readCsv(coordinateCsvPath, 'GeoCoordinates', GEO_COORDINATE_FIELDS),
        ]);
        const collection = buildGeoJSONFromCsv(metadata, metadataRows, coordinateRows);
        const outputPath = path.join(dataDirectory, 'geo-timeline.generated.geojson');
        await writeFile(outputPath, `${JSON.stringify(collection)}\n`, 'utf8');
        console.log(`Created ${path.relative(projectRoot, outputPath)} from CSV and feature metadata.`);
        return;
    }

    throw new Error('Usage: node scripts/geo-csv.js <export|import>');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    await run();
}

export { buildGeoJSONFromCsv };

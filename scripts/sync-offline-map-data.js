import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { optimizeFeatureCollection } from './optimize-geo-data.js';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outputDirectory = path.join(projectRoot, 'public', 'data');
const biblicalRegionBounds = [-15, 5, 65, 52];
const datasets = [
  {
    name: 'natural-earth-50m-countries',
    url: 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson',
    output: 'natural-earth-50m-countries.geojson',
    tolerance: 0.025,
    decimals: 3,
  },
  {
    name: 'natural-earth-10m-biblical-region',
    url: 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_0_countries.geojson',
    output: 'natural-earth-10m-biblical-region.geojson',
    bounds: biblicalRegionBounds,
    tolerance: 0.006,
    decimals: 4,
  },
];

function featureIntersectsBounds(feature, bounds) {
  const [west, south, east, north] = bounds;
  const extent = [Infinity, Infinity, -Infinity, -Infinity];

  function visitCoordinates(coordinates) {
    if (typeof coordinates[0] === 'number') {
      extent[0] = Math.min(extent[0], coordinates[0]);
      extent[1] = Math.min(extent[1], coordinates[1]);
      extent[2] = Math.max(extent[2], coordinates[0]);
      extent[3] = Math.max(extent[3], coordinates[1]);
      return;
    }

    for (const child of coordinates) visitCoordinates(child);
  }

  visitCoordinates(feature.geometry.coordinates);
  return extent[0] <= east && extent[2] >= west && extent[1] <= north && extent[3] >= south;
}

async function downloadDataset({ name, url, output, bounds, tolerance = 0, decimals = 4 }) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to download ${name}: HTTP ${response.status}`);
  }

  const source = await response.json();
  const features = source.features
    .filter(feature => !bounds || featureIntersectsBounds(feature, bounds))
    .map(feature => ({
      type: 'Feature',
      properties: {
        name: feature.properties.ADMIN || feature.properties.NAME,
        isoA3: feature.properties.ADM0_A3,
        mapColor: feature.properties.MAPCOLOR7,
      },
      geometry: feature.geometry,
    }));
  const optimized = optimizeFeatureCollection({
    type: 'FeatureCollection',
    name,
    features,
  }, { tolerance, decimals });
  const outputData = JSON.stringify(optimized);
  const outputPath = path.join(outputDirectory, output);

  await writeFile(outputPath, outputData);
  console.log(`${output}: ${features.length} countries, ${Buffer.byteLength(outputData)} bytes`);
}

await mkdir(outputDirectory, { recursive: true });
for (const dataset of datasets) {
  await downloadDataset(dataset);
}

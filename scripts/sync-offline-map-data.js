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
  {
    name: 'natural-earth-10m-biblical-details',
    output: 'natural-earth-10m-biblical-details.geojson',
    bounds: biblicalRegionBounds,
    tolerance: 0.006,
    decimals: 4,
    sources: [
      {
        kind: 'river',
        url: 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_rivers_lake_centerlines.geojson',
        include: properties => Number(properties.min_zoom) <= 5 && Boolean(properties.name || properties.name_en),
        getProperties: properties => ({
          kind: 'river',
          name: properties.name || properties.name_en,
          rank: Number(properties.min_zoom),
        }),
      },
      {
        kind: 'lake',
        url: 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_lakes.geojson',
        include: properties => Number(properties.scalerank) <= 5 && Boolean(properties.name || properties.name_en),
        getProperties: properties => ({
          kind: 'lake',
          name: properties.name || properties.name_en,
          rank: Number(properties.scalerank),
        }),
      },
      {
        kind: 'place',
        url: 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_populated_places_simple.geojson',
        include: properties => Number(properties.scalerank) <= 3 && Boolean(properties.name),
        getProperties: properties => ({
          kind: 'place',
          name: properties.name,
          rank: Number(properties.scalerank),
        }),
      },
    ],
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

async function downloadDataset({ name, url, output, bounds, tolerance = 0, decimals = 4, sources }) {
  let features;

  if (sources) {
    features = [];
    for (const sourceDefinition of sources) {
      const response = await fetch(sourceDefinition.url);
      if (!response.ok) {
        throw new Error(`Failed to download ${name} ${sourceDefinition.kind} data: HTTP ${response.status}`);
      }

      const source = await response.json();
      features.push(...source.features
        .filter(feature =>
          (!bounds || featureIntersectsBounds(feature, bounds))
          && sourceDefinition.include(feature.properties)
        )
        .map(feature => ({
          type: 'Feature',
          properties: sourceDefinition.getProperties(feature.properties),
          geometry: feature.geometry,
        })));
    }
  } else {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Failed to download ${name}: HTTP ${response.status}`);
    }

    const source = await response.json();
    features = source.features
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
  }

  const optimized = optimizeFeatureCollection({
    type: 'FeatureCollection',
    name,
    features,
  }, { tolerance, decimals });
  const outputData = JSON.stringify(optimized);
  const outputPath = path.join(outputDirectory, output);

  await writeFile(outputPath, outputData);
  const counts = {};
  for (const feature of features) {
    const kind = feature.properties.kind || 'country';
    counts[kind] = (counts[kind] || 0) + 1;
  }
  const summary = Object.entries(counts).map(([kind, count]) => `${count} ${kind}${count === 1 ? '' : 's'}`).join(', ');
  console.log(`${output}: ${summary}, ${Buffer.byteLength(outputData)} bytes`);
}

await mkdir(outputDirectory, { recursive: true });
const requestedDatasetName = process.argv[2];
const selectedDatasets = requestedDatasetName
  ? datasets.filter(dataset => dataset.name === requestedDatasetName)
  : datasets;
if (requestedDatasetName && selectedDatasets.length === 0) {
  throw new Error(`Unknown offline map dataset: ${requestedDatasetName}`);
}
for (const dataset of selectedDatasets) {
  await downloadDataset(dataset);
}

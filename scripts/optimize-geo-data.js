import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = path.join(projectRoot, 'public', 'data');

function perpendicularDistanceSq(point, start, end) {
  const dx = end[0] - start[0];
  const dy = end[1] - start[1];
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) {
    const px = point[0] - start[0];
    const py = point[1] - start[1];
    return px * px + py * py;
  }
  let t = ((point[0] - start[0]) * dx + (point[1] - start[1]) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const projX = start[0] + t * dx;
  const projY = start[1] + t * dy;
  const rx = point[0] - projX;
  const ry = point[1] - projY;
  return rx * rx + ry * ry;
}

function simplifyDouglasPeucker(points, toleranceSq) {
  if (points.length <= 2) return points;
  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];

  while (stack.length > 0) {
    const [first, last] = stack.pop();
    let maxDistSq = 0;
    let maxIndex = -1;
    for (let i = first + 1; i < last; i++) {
      const distSq = perpendicularDistanceSq(points[i], points[first], points[last]);
      if (distSq > maxDistSq) {
        maxDistSq = distSq;
        maxIndex = i;
      }
    }
    if (maxIndex !== -1 && maxDistSq > toleranceSq) {
      keep[maxIndex] = 1;
      if (maxIndex - first > 1) stack.push([first, maxIndex]);
      if (last - maxIndex > 1) stack.push([maxIndex, last]);
    }
  }

  const out = [];
  for (let i = 0; i < points.length; i++) {
    if (keep[i]) out.push(points[i]);
  }
  return out;
}

function roundCoord(coord, decimals) {
  const factor = 10 ** decimals;
  return [
    Math.round(coord[0] * factor) / factor,
    Math.round(coord[1] * factor) / factor,
  ];
}

function simplifyRing(ring, tolerance, decimals) {
  if (!Array.isArray(ring) || ring.length < 4) return ring;
  let simplified = tolerance > 0
    ? simplifyDouglasPeucker(ring, tolerance * tolerance)
    : ring;
  if (simplified.length < 4) {
    simplified = ring.slice(0, Math.min(ring.length, 4));
  }
  const rounded = simplified.map(pt => roundCoord(pt, decimals));
  if (
    rounded.length > 0
    && (rounded[0][0] !== rounded[rounded.length - 1][0]
      || rounded[0][1] !== rounded[rounded.length - 1][1])
  ) {
    rounded[rounded.length - 1] = [...rounded[0]];
  }
  return rounded;
}

function transformGeometry(geometry, tolerance, decimals) {
  if (!geometry || !geometry.coordinates) return geometry;
  if (geometry.type === 'Polygon') {
    return {
      ...geometry,
      coordinates: geometry.coordinates.map(ring => simplifyRing(ring, tolerance, decimals)),
    };
  }
  if (geometry.type === 'MultiPolygon') {
    return {
      ...geometry,
      coordinates: geometry.coordinates.map(poly =>
        poly.map(ring => simplifyRing(ring, tolerance, decimals))
      ),
    };
  }
  if (geometry.type === 'LineString') {
    return {
      ...geometry,
      coordinates: geometry.coordinates.map(pt => roundCoord(pt, decimals)),
    };
  }
  if (geometry.type === 'MultiLineString') {
    return {
      ...geometry,
      coordinates: geometry.coordinates.map(line =>
        line.map(pt => roundCoord(pt, decimals))
      ),
    };
  }
  return geometry;
}

export function optimizeFeatureCollection(collection, { tolerance = 0, decimals = 4 } = {}) {
  return {
    ...collection,
    features: (collection.features || []).map(feature => ({
      ...feature,
      geometry: transformGeometry(feature.geometry, tolerance, decimals),
    })),
  };
}

async function run() {
  const targets = [
    { file: 'natural-earth-50m-countries.geojson', tolerance: 0.025, decimals: 3 },
    { file: 'natural-earth-10m-biblical-region.geojson', tolerance: 0.006, decimals: 4 },
    { file: 'geo-timeline.geojson', tolerance: 0, decimals: 4 },
  ];

  for (const { file, tolerance, decimals } of targets) {
    const filePath = path.join(dataDir, file);
    const raw = await readFile(filePath, 'utf8');
    const parsed = JSON.parse(raw);
    const optimized = optimizeFeatureCollection(parsed, { tolerance, decimals });
    const serialized = JSON.stringify(optimized);
    await writeFile(filePath, serialized);
    const beforeMB = (Buffer.byteLength(raw) / 1048576).toFixed(2);
    const afterMB = (Buffer.byteLength(serialized) / 1048576).toFixed(2);
    console.log(`${file}: ${beforeMB} MB -> ${afterMB} MB`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await run();
}

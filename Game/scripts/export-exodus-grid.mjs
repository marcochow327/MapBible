import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HEIGHT, WIDTH, terrainAt } from '../src/exodus/mapData.ts';

const gameRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const scratchDirectory = path.join(gameRoot, 'scratch');
mkdirSync(scratchDirectory, { recursive: true });
const water = Array.from({ length: HEIGHT }, (_, y) =>
    Array.from({ length: WIDTH }, (_, x) => (terrainAt({ x, y }) === 'water' ? 1 : 0))
);
writeFileSync(path.join(scratchDirectory, 'exodus-water-mask.json'), JSON.stringify({ width: WIDTH, height: HEIGHT, water }));
console.log(`Exported ${WIDTH}x${HEIGHT} water mask to Game/scratch/exodus-water-mask.json`);

import { mkdirSync, writeFileSync } from 'node:fs';
import { HEIGHT, WIDTH, terrainAt } from '../src/exodus/mapData.ts';

mkdirSync('scratch', { recursive: true });
const water = Array.from({ length: HEIGHT }, (_, y) =>
    Array.from({ length: WIDTH }, (_, x) => (terrainAt({ x, y }) === 'water' ? 1 : 0))
);
writeFileSync('scratch/exodus-water-mask.json', JSON.stringify({ width: WIDTH, height: HEIGHT, water }));
console.log(`Exported ${WIDTH}x${HEIGHT} water mask to scratch/exodus-water-mask.json`);

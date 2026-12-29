export type Point = { x: number; y: number };
import type { StageMap } from './scriptLoader.ts';
export type Terrain =
  | 'water'
  | 'river'
  | 'grass'
  | 'sand'
  | 'rock'
  | 'mountain'
  | 'outcrop'
  | 'road'
  | 'town'
  | 'oasis'
  | 'seabed';

// 戰場擴大至 72×48：原 48×32 設計區置中，四周加外圍地形，畀玩家更多滑動空間
export const WIDTH = 72;
export const HEIGHT = 48;
export const TILE = 32;
export const OX = 12; // 設計區偏移
export const OY = 8;
const at = (x: number, y: number) => ({ x: x + OX, y: y + OY });
export const START = at(8, 7);
export const SHORE = at(20, 12);
export const FAR_SHORE = at(29, 13);
export const CORRIDOR_WIDTH = 8;
export const WEST_SHORE_TILES = [at(20, 12), at(20, 13)];
export const EAST_SHORE_TILES = [at(29, 12), at(29, 13)];
export const MARAH = at(29, 15);
export const SIN = at(34, 22);
export const SINAI = at(39, 26);
export const MAX_TURNS = 40;
export const key = ({ x, y }: Point) => y * WIDTH + x;
export const point = (index: number): Point => ({ x: index % WIDTH, y: Math.floor(index / WIDTH) });
export const same = (a: Point, b: Point) => a.x === b.x && a.y === b.y;
export const distance = (a: Point, b: Point) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const inside = ({ x, y }: Point) =>
  Number.isInteger(x) && Number.isInteger(y) && x >= 0 && x < WIDTH && y >= 0 && y < HEIGHT;
export const neighbors = ({ x, y }: Point) =>
  [
    { x: x + 1, y },
    { x, y: y + 1 },
    { x: x - 1, y },
    { x, y: y - 1 },
  ].filter(inside);
export const atShore = ({ x, y }: Point, map?: StageMap) => {
  const shore = map?.anchors.shore_west ?? SHORE;
  return x === shore.x && (y === shore.y || y === shore.y + 1);
};
export const atFarShore = ({ x, y }: Point, map?: StageMap) => {
  const shore = map?.anchors.shore_east ?? FAR_SHORE;
  return x === shore.x && (y === shore.y - 1 || y === shore.y);
};
export const atSinai = (p: Point, map?: StageMap) => distance(p, map?.anchors.sinai ?? SINAI) <= 2;
export const atGoal = (p: Point, map?: StageMap) =>
  distance(p, map?.anchors.goal ?? map?.anchors.sinai ?? SINAI) <= 2;
export const inCorridor = ({ x, y }: Point, map?: StageMap) => {
  const west = map?.anchors.shore_west ?? SHORE;
  const east = map?.anchors.shore_east ?? FAR_SHORE;
  return x > west.x && x < east.x && (y === west.y || y === west.y + 1);
};
export const waterWall = ({ x, y }: Point, map?: StageMap) => {
  const west = map?.anchors.shore_west ?? SHORE;
  const east = map?.anchors.shore_east ?? FAR_SHORE;
  return x > west.x && x < east.x && (y === west.y - 1 || y === west.y + 2);
};

export const landmarks = [
  { ...at(5, 3), name: '尼羅河三角洲' },
  { ...START, name: '蘭塞' },
  { ...at(18, 10), name: '以倘' },
  { ...at(24, 9), name: '紅海' },
  { ...MARAH, name: '瑪拉' },
  { ...SIN, name: '訊曠野' },
  { ...at(41, 25), name: '西奈山' },
];

export const terrainInfo: Record<
  Terrain,
  { name: string; colors: [string, string, string]; cost: number; affinity: number }
> = {
  water: { name: '深海', colors: ['#193e50', '#255467', '#346276'], cost: Infinity, affinity: 0 },
  river: { name: '河流', colors: ['#305660', '#426f78', '#54848a'], cost: Infinity, affinity: 0 },
  grass: { name: '草原', colors: ['#515e36', '#657343', '#79844e'], cost: 1, affinity: 110 },
  sand: { name: '沙漠', colors: ['#aa784e', '#bd8d5c', '#cea272'], cost: 2, affinity: 90 },
  rock: { name: '曠野', colors: ['#98684b', '#ad7856', '#be8c63'], cost: 2, affinity: 90 },
  mountain: {
    name: '高山',
    colors: ['#6d5142', '#8c6954', '#b79576'],
    cost: Infinity,
    affinity: 0,
  },
  outcrop: { name: '岩丘', colors: ['#6e5544', '#8a6a52', '#a8846a'], cost: Infinity, affinity: 0 },
  road: { name: '道路', colors: ['#a98456', '#bb9866', '#d8bc86'], cost: 1, affinity: 100 },
  town: { name: '城鎮', colors: ['#776e48', '#a59163', '#d4bc8f'], cost: 1, affinity: 110 },
  oasis: { name: '綠洲', colors: ['#556842', '#748451', '#8a9a5d'], cost: 1, affinity: 110 },
  seabed: { name: '乾海床', colors: ['#805b42', '#9c7050', '#b28965'], cost: 1, affinity: 100 },
};

function trail(waypoints: Point[]) {
  const tiles = new Set<number>();
  for (let i = 1; i < waypoints.length; i++) {
    const a = { ...waypoints[i - 1] };
    const b = waypoints[i];
    tiles.add(key(a));
    while (!same(a, b)) {
      if (a.x !== b.x) a.x += Math.sign(b.x - a.x);
      else a.y += Math.sign(b.y - a.y);
      tiles.add(key(a));
    }
  }
  return tiles;
}

export function hashTile(x: number, y: number) {
  let h = (x * 374761393 + y * 668265263) ^ 0x5bd1e995;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Keep rules tests in Game/tests/turnbased-game.test.js stable
const PROTECTED: Point[] = [
  at(10, 7),
  at(11, 7),
  at(15, 12),
  at(16, 12),
  at(17, 12),
  at(10, 5),
  at(11, 5),
  at(28, 15),
  at(29, 15),
  at(33, 19),
  at(10, 10),
  at(8, 7),
  at(11, 11),
  at(9, 8),
  at(15, 15),
  at(16, 15),
  at(21, 12),
  at(19, 12),
  at(24, 12),
  at(28, 13),
  at(30, 16),
  at(28, 12),
  at(30, 12),
  at(40, 27),
];

export const pathTiles = trail([
  START,
  at(12, 8),
  at(16, 10),
  at(18, 12),
  SHORE,
  at(28, 13),
  MARAH,
  at(31, 18),
  SIN,
  at(37, 24),
  SINAI,
]);

const base = Array.from({ length: WIDTH * HEIGHT }, (_, index): Terrain => {
  const p = point(index);
  const x = p.x - OX;
  const y = p.y - OY;
  if (x < 0 || x >= 48 || y < 0 || y >= 32) {
    // 外圍擴展區：北面海、西南草原、東南曠野岩丘
    if (y < 2 || (x > 52 && y > 18)) return 'water';
    if (x < 0 && y < 22) return hashTile(p.x, p.y) < 0.08 ? 'outcrop' : 'grass';
    if (hashTile(p.x, p.y) < 0.09) return 'outcrop';
    return x > 30 ? 'rock' : 'sand';
  }
  const coast = Math.floor(1.9 + Math.sin(x * 0.29) * 1.2 + Math.cos(x * 0.11) * 1.1);
  const gulfWest =
    y <= 14 ? 21 + (y < 8 ? Math.floor((8 - y) / 3) : 0) : 21 + Math.floor((y - 14) * 0.67);
  const gulfEast = y < 9 ? gulfWest + 1 : y <= 14 ? 28 : 28 + Math.floor((y - 14) * 0.68);
  if (
    y <= coast ||
    (x >= gulfWest && x <= gulfEast) ||
    (y > 19 && x >= 47 - Math.floor((y - 19) * 0.33))
  )
    return 'water';
  if (same(p, START)) return 'town';
  if (same(p, MARAH) || (x === 33 && y === 19)) return 'oasis';
  if (pathTiles.has(index) || atShore(p) || atFarShore(p) || atSinai(p)) return 'road';
  if (x < 11 - Math.max(0, y - 7)) return 'grass';
  const ridge = 40 + Math.sin(y * 0.8) * 2;
  if (y >= 17 && y <= 29 && x > 36 && Math.abs(x - ridge) <= 2.5) return 'mountain';
  return x > 28 && (x + y + Math.floor(Math.sin(y * 0.5) * 5)) % 11 < 6 ? 'rock' : 'sand';
});

const isProtectedForOutcrop = (p: Point) => {
  if (p.y >= SHORE.y - 1 && p.y <= SHORE.y + 2 && p.x >= SHORE.x && p.x <= FAR_SHORE.x) return true;
  if (
    distance(p, START) <= 2 ||
    distance(p, MARAH) <= 2 ||
    distance(p, SIN) <= 2 ||
    distance(p, at(33, 19)) <= 2 ||
    atSinai(p)
  )
    return true;
  if (atShore(p) || atFarShore(p)) return true;
  if (PROTECTED.some((pt) => distance(p, pt) <= 1)) return true;
  if (pathTiles.has(key(p))) return true;
  for (const n of neighbors(p)) {
    if (pathTiles.has(key(n)) || atShore(n) || atFarShore(n)) return true;
  }
  return false;
};

const outcropSeeds = new Set<number>();
for (let y = 0; y < HEIGHT; y++) {
  for (let x = OX + 12; x < OX + 48; x++) {
    const p = { x, y };
    const idx = key(p);
    if (
      (base[idx] === 'sand' || base[idx] === 'rock') &&
      !isProtectedForOutcrop(p) &&
      hashTile(x, y) < 0.11
    ) {
      base[idx] = 'outcrop';
      if (hashTile(x, y) < 0.05) outcropSeeds.add(idx);
    }
  }
}
for (const seedIdx of outcropSeeds) {
  for (const n of neighbors(point(seedIdx))) {
    const idx = key(n);
    if (
      n.x >= OX + 12 &&
      (base[idx] === 'sand' || base[idx] === 'rock') &&
      !isProtectedForOutcrop(n)
    ) {
      base[idx] = 'outcrop';
    }
  }
}

export function terrainAt(p: Point, split = false, map?: StageMap): Terrain {
  if (!inside(p)) return 'water';
  const mapTerrain = map?.tiles[key(p)];
  if (mapTerrain) return split && inCorridor(p, map) ? 'seabed' : mapTerrain;
  return split && inCorridor(p, map) ? 'seabed' : base[key(p)];
}

export type Point = { x: number; y: number };
export type Terrain = 'water' | 'river' | 'grass' | 'sand' | 'rock' | 'mountain' | 'outcrop' | 'road' | 'town' | 'oasis' | 'seabed';

export const WIDTH = 48;
export const HEIGHT = 32;
export const TILE = 32;
export const START = { x: 8, y: 7 };
export const SHORE = { x: 20, y: 12 };
export const FAR_SHORE = { x: 29, y: 13 };
export const CORRIDOR_WIDTH = 8;
export const WEST_SHORE_TILES = [{ x: 20, y: 12 }, { x: 20, y: 13 }];
export const EAST_SHORE_TILES = [{ x: 29, y: 12 }, { x: 29, y: 13 }];
export const MARAH = { x: 29, y: 15 };
export const SIN = { x: 34, y: 22 };
export const SINAI = { x: 39, y: 26 };
export const MAX_TURNS = 40;
export const key = ({ x, y }: Point) => y * WIDTH + x;
export const point = (index: number): Point => ({ x: index % WIDTH, y: Math.floor(index / WIDTH) });
export const same = (a: Point, b: Point) => a.x === b.x && a.y === b.y;
export const distance = (a: Point, b: Point) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const inside = ({ x, y }: Point) => Number.isInteger(x) && Number.isInteger(y) && x >= 0 && x < WIDTH && y >= 0 && y < HEIGHT;
export const neighbors = ({ x, y }: Point) => [
    { x: x + 1, y }, { x, y: y + 1 }, { x: x - 1, y }, { x, y: y - 1 }
].filter(inside);
export const atShore = ({ x, y }: Point) => x === SHORE.x && (y === SHORE.y || y === SHORE.y + 1);
export const atFarShore = ({ x, y }: Point) => x === FAR_SHORE.x && (y === FAR_SHORE.y - 1 || y === FAR_SHORE.y);
export const atSinai = (p: Point) => distance(p, SINAI) <= 2;
export const inCorridor = ({ x, y }: Point) => x >= SHORE.x + 1 && x < SHORE.x + 1 + CORRIDOR_WIDTH && (y === 12 || y === 13);
export const waterWall = ({ x, y }: Point) => x >= SHORE.x + 1 && x < SHORE.x + 1 + CORRIDOR_WIDTH && (y === 11 || y === 14);

export const landmarks = [
    { x: 5, y: 3, name: '尼羅河三角洲' }, { ...START, name: '蘭塞' },
    { x: 18, y: 10, name: '以倘' }, { x: 24, y: 9, name: '紅海' },
    { ...MARAH, name: '瑪拉' }, { ...SIN, name: '訊曠野' }, { x: 41, y: 25, name: '西奈山' }
];

export const terrainInfo: Record<Terrain, { name: string; colors: [string, string, string]; cost: number; affinity: number }> = {
    water: { name: '深海', colors: ['#193e50', '#255467', '#346276'], cost: Infinity, affinity: 0 },
    river: { name: '河流', colors: ['#305660', '#426f78', '#54848a'], cost: Infinity, affinity: 0 },
    grass: { name: '草原', colors: ['#515e36', '#657343', '#79844e'], cost: 1, affinity: 110 },
    sand: { name: '沙漠', colors: ['#aa784e', '#bd8d5c', '#cea272'], cost: 2, affinity: 90 },
    rock: { name: '曠野', colors: ['#98684b', '#ad7856', '#be8c63'], cost: 2, affinity: 90 },
    mountain: { name: '高山', colors: ['#6d5142', '#8c6954', '#b79576'], cost: Infinity, affinity: 0 },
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

// Keep rules tests in tests/turnbased-game.test.js stable
const PROTECTED: Point[] = [
    { x: 10, y: 7 }, { x: 11, y: 7 }, { x: 15, y: 12 }, { x: 16, y: 12 }, { x: 17, y: 12 },
    { x: 10, y: 5 }, { x: 11, y: 5 }, { x: 28, y: 15 }, { x: 29, y: 15 }, { x: 33, y: 19 },
    { x: 10, y: 10 }, { x: 8, y: 7 }, { x: 11, y: 11 }, { x: 9, y: 8 }, { x: 15, y: 15 },
    { x: 16, y: 15 }, { x: 21, y: 12 }, { x: 19, y: 12 }, { x: 24, y: 12 }, { x: 28, y: 13 },
    { x: 30, y: 16 }, { x: 28, y: 12 }, { x: 30, y: 12 }, { x: 40, y: 27 }
];

export const pathTiles = trail([
    START, { x: 12, y: 8 }, { x: 16, y: 10 }, { x: 18, y: 12 }, SHORE,
    { x: 28, y: 13 }, MARAH, { x: 31, y: 18 }, SIN, { x: 37, y: 24 }, SINAI
]);

const base = Array.from({ length: WIDTH * HEIGHT }, (_, index): Terrain => {
    const p = point(index);
    const { x, y } = p;
    const coast = Math.floor(1.9 + Math.sin(x * 0.29) * 1.2 + Math.cos(x * 0.11) * 1.1);
    const gulfWest = y <= 14 ? 21 + (y < 8 ? Math.floor((8 - y) / 3) : 0) : 21 + Math.floor((y - 14) * .67);
    const gulfEast = y < 9 ? gulfWest + 1 : (y <= 14 ? 28 : 28 + Math.floor((y - 14) * .68));
    if (y <= coast || (x >= gulfWest && x <= gulfEast) || (y > 19 && x >= 47 - Math.floor((y - 19) * .33))) return 'water';
    if (same(p, START)) return 'town';
    if (same(p, MARAH) || (x === 33 && y === 19)) return 'oasis';
    if (pathTiles.has(index) || atShore(p) || atFarShore(p) || atSinai(p)) return 'road';
    if (x < 11 - Math.max(0, y - 7)) return 'grass';
    const ridge = 40 + Math.sin(y * .8) * 2;
    if (y >= 17 && y <= 29 && x > 36 && Math.abs(x - ridge) <= 2.5) return 'mountain';
    return x > 28 && (x + y + Math.floor(Math.sin(y * .5) * 5)) % 11 < 6 ? 'rock' : 'sand';
});

const isProtectedForOutcrop = (p: Point) => {
    if (p.y >= 11 && p.y <= 14 && p.x >= 20 && p.x <= 29) return true;
    if (distance(p, START) <= 2 || distance(p, MARAH) <= 2 || distance(p, SIN) <= 2 ||
        distance(p, { x: 33, y: 19 }) <= 2 || atSinai(p)) return true;
    if (atShore(p) || atFarShore(p)) return true;
    if (PROTECTED.some(pt => distance(p, pt) <= 1)) return true;
    if (pathTiles.has(key(p))) return true;
    for (const n of neighbors(p)) {
        if (pathTiles.has(key(n)) || atShore(n) || atFarShore(n)) return true;
    }
    return false;
};

const outcropSeeds = new Set<number>();
for (let y = 0; y < HEIGHT; y++) {
    for (let x = 12; x < WIDTH; x++) {
        const p = { x, y };
        const idx = key(p);
        if ((base[idx] === 'sand' || base[idx] === 'rock') && !isProtectedForOutcrop(p) && hashTile(x, y) < 0.11) {
            base[idx] = 'outcrop';
            if (hashTile(x, y) < 0.05) outcropSeeds.add(idx);
        }
    }
}
for (const seedIdx of outcropSeeds) {
    for (const n of neighbors(point(seedIdx))) {
        const idx = key(n);
        if (n.x >= 12 && (base[idx] === 'sand' || base[idx] === 'rock') && !isProtectedForOutcrop(n)) {
            base[idx] = 'outcrop';
        }
    }
}

export function terrainAt(p: Point, split = false): Terrain {
    if (!inside(p)) return 'water';
    return split && inCorridor(p) ? 'seabed' : base[key(p)];
}

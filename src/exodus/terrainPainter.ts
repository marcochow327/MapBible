import { HEIGHT, WIDTH, inCorridor, point, terrainAt } from './mapData.ts';

export const painterTypes = {
    nile_delta: { label: '尼羅河三角洲', color: '#4b8d54' },
    desert: { label: '沙漠', color: '#dc9862' },
    road: { label: '道路', color: '#e6ca84' },
    deep_water: { label: '深水', color: '#317eb6' },
    mountain: { label: '高山', color: '#957077' },
    oasis: { label: '綠洲', color: '#60bd9c' },
    parted_sea: { label: '分海海床', color: '#dd7c47' }
};
export type PaintTerrain = keyof typeof painterTypes;
export const isPaintTerrain = (value: string): value is PaintTerrain =>
    Object.prototype.hasOwnProperty.call(painterTypes, value);

function originalType(index: number): PaintTerrain {
    const p = point(index);
    if (inCorridor(p)) return 'parted_sea';
    switch (terrainAt(p)) {
        case 'water': case 'river': return 'deep_water';
        case 'grass': return 'nile_delta';
        case 'road': case 'town': return 'road';
        case 'mountain': case 'outcrop': return 'mountain';
        case 'oasis': return 'oasis';
        default: return 'desert';
    }
}

export function exportTerrain(edits: ReadonlyMap<number, PaintTerrain>) {
    const tiles = Array.from({ length: HEIGHT }, (_, y) => Array.from({ length: WIDTH }, (_, x) => {
        const index = y * WIDTH + x;
        return { terrainType: edits.get(index) ?? originalType(index) };
    }));
    return JSON.stringify({ width: WIDTH, height: HEIGHT, tiles }, null, 2);
}

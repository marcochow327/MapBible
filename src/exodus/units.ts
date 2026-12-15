import { START, type Point, type Terrain, terrainInfo } from './mapData.ts';
import type { StageDefinition, UnitDefinition } from './scriptLoader.ts';

export type Role = 'moses' | 'aaron' | 'miriam' | 'civilian' | 'egyptian-foot' | 'chariot';
export type Unit = Point & {
  id: string;
  name: string;
  role: Role;
  maxHp?: number;
  maxSp?: number;
  hp: number;
  sp: number;
  morale: number;
  moved: boolean;
  waited: boolean;
  defending: boolean;
  actionUsed: boolean;
  attacked?: boolean;
};
export const MAX_MORALE = 100;
export const classes: Record<
  Role,
  {
    title: string;
    hp: number;
    sp: number;
    movement: number;
    attack: number;
    palette: [string, string, string];
  }
> = {
  moses: {
    sp: 100,
    title: '先知',
    hp: 100,
    movement: 5,
    attack: 30,
    palette: ['#273f58', '#547da1', '#dec27d'],
  },
  aaron: {
    sp: 80,
    title: '祭司',
    hp: 90,
    movement: 4,
    attack: 28,
    palette: ['#625642', '#9d835c', '#e1c98d'],
  },
  miriam: {
    sp: 80,
    title: '先知',
    hp: 90,
    movement: 4,
    attack: 26,
    palette: ['#633e49', '#a76465', '#e3c18a'],
  },
  civilian: {
    sp: 40,
    title: '以色列民',
    hp: 80,
    movement: 4,
    attack: 18,
    palette: ['#343c55', '#658aa2', '#d1a678'],
  },
  'egyptian-foot': {
    sp: 0,
    title: '埃及步兵',
    hp: 90,
    movement: 4,
    attack: 14,
    palette: ['#512e2c', '#a14c3a', '#d5a967'],
  },
  chariot: {
    sp: 0,
    title: '埃及戰車',
    hp: 110,
    movement: 6,
    attack: 20,
    palette: ['#4a2928', '#a34c3a', '#d6ab6e'],
  },
};

export const isEnemy = (unit: Unit) => unit.role === 'egyptian-foot' || unit.role === 'chariot';
export function makeUnit(id: string, name: string, role: Role, p: Point): Unit {
  return {
    ...p,
    id,
    name,
    role,
    maxHp: classes[role].hp,
    maxSp: classes[role].sp,
    hp: classes[role].hp,
    sp: classes[role].sp,
    morale: MAX_MORALE,
    moved: false,
    waited: false,
    defending: false,
    actionUsed: false,
  };
}
export function makeAllies(roster?: UnitDefinition[], definition?: StageDefinition) {
  const entries = roster ?? [
    { id: 'moses', name: '摩西', role: 'moses' as Role, position: START },
    { id: 'aaron', name: '亞倫', role: 'aaron' as Role, position: { x: START.x - 1, y: START.y } },
    {
      id: 'miriam',
      name: '米利暗',
      role: 'miriam' as Role,
      position: { x: START.x + 1, y: START.y },
    },
    {
      id: 'people-1',
      name: '以色列百姓一',
      role: 'civilian' as Role,
      position: { x: START.x - 1, y: START.y + 1 },
    },
    {
      id: 'people-2',
      name: '以色列百姓二',
      role: 'civilian' as Role,
      position: { x: START.x, y: START.y + 1 },
    },
    {
      id: 'people-3',
      name: '以色列百姓三',
      role: 'civilian' as Role,
      position: { x: START.x + 1, y: START.y + 1 },
    },
  ];
  return entries.map((entry) => {
    const unit = makeUnit(entry.id, entry.name, entry.role, entry.position);
    const stats = { ...definition?.stats[entry.role], ...entry.stats };
    if (stats.hp !== undefined) unit.maxHp = unit.hp = stats.hp;
    if (stats.sp !== undefined) unit.maxSp = unit.sp = stats.sp;
    return unit;
  });
}
export function unitStats(definition: StageDefinition | undefined, role: Role) {
  return { ...classes[role], ...definition?.stats[role] };
}
export function movementCost(unit: Unit, terrain: Terrain) {
  return unit.role === 'chariot' &&
    (terrain === 'rock' || terrain === 'sand' || terrain === 'seabed')
    ? 3
    : terrainInfo[terrain].cost;
}
export function affinity(unit: Unit, terrain: Terrain) {
  if (isEnemy(unit) && terrain === 'road') return 120;
  if (unit.role === 'chariot' && movementCost(unit, terrain) === 3) return 75;
  return terrainInfo[terrain].affinity;
}
export function restore(unit: Unit, hp: number, morale: number) {
  unit.hp = Math.min(unit.maxHp ?? classes[unit.role].hp, unit.hp + hp);
  unit.morale = Math.min(MAX_MORALE, unit.morale + morale);
}

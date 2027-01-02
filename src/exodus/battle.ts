import {
  createDefaultStageDefinition,
  parseStageTrigger,
  type StageDefinition,
  type StageTrigger,
} from './scriptLoader.ts';
import {
  START,
  FAR_SHORE,
  MARAH,
  SIN,
  SINAI,
  SHORE,
  WIDTH,
  HEIGHT,
  atShore,
  atGoal,
  distance,
  inCorridor,
  inside,
  key,
  neighbors,
  point,
  same,
  terrainAt,
} from './mapData.ts';
import type { Point } from './mapData.ts';
import type { EventId } from './events.ts';
import {
  affinity,
  isEnemy,
  makeAllies,
  makeUnit,
  movementCost,
  restore,
  unitStats,
  type Role,
  type Unit,
} from './units.ts';

export type Skill = 'split' | 'fire' | 'close' | 'encourage';
export type Battle = ReturnType<typeof createBattle>;
export const SKILL_SP_COST = { split: 30, fire: 25, close: 30, encourage: 10 } as const;
export const ROLE_SKILL_SP_COST = 15;
export type Paths = Map<number, { cost: number; previous: number }>;
export const SUPPLY_MAX = 12;
const EXODUS_STAR_TURN_LIMIT = 25;
const CONTACT_DAMAGE: Record<'egyptian-foot' | 'chariot', number> = {
  'egyptian-foot': 12,
  chariot: 18,
};
export type RoleSkill = 'aaron-prayer' | 'miriam-song';
export const EXODUS_STAR_MISSIONS = [
  {
    id: 'people-health',
    title: '百姓安然',
    description: '三隊百姓全部存活，且結束時各隊體力至少 70%。',
  },
  {
    id: 'defeat-egyptians',
    title: '全殲追兵',
    description: '讓 12 名埃及士兵全部出現並擊退／淹沒。',
  },
  {
    id: 'turn-limit',
    title: '迅速抵達',
    description: `在第 ${EXODUS_STAR_TURN_LIMIT} 回合或之前完成戰役。`,
  },
] as const;
const statsFor = (state: Battle, role: Role) => unitStats(state.definition, role);
const rulesFor = (state: Battle) => state.definition.rules;
const mapFor = (state: Battle) => state.definition.map;
export type SpBalanceMode = 'classic' | 'relaxed';

export function getEffectiveSpCost(baseCost: number, mode: SpBalanceMode = 'classic'): number {
  if (mode === 'relaxed') return Math.max(5, Math.round(baseCost * 0.8));
  return baseCost;
}

export const skillSpCost = (state: Battle, skill: Skill, spMode: SpBalanceMode = 'classic') =>
  getEffectiveSpCost(
    {
      split: rulesFor(state).skillSpSplit,
      fire: rulesFor(state).skillSpFire,
      close: rulesFor(state).skillSpClose,
      encourage: rulesFor(state).skillSpEncourage,
    }[skill],
    spMode
  );

export function computeBattleRank(state: Battle): 'S' | 'A' | 'B' | 'C' {
  const earned = getExodusStarResults(state).filter((s) => s.earned).length;
  if (earned >= 3 && state.turn <= 20) return 'S';
  if (earned >= 2) return 'A';
  if (earned >= 1) return 'B';
  return 'C';
}
export type StarResult = {
  id: string;
  title: string;
  description: string;
  earned: boolean;
};

export function createBattle(definition: StageDefinition = createDefaultStageDefinition()) {
  const initialEvent =
    Object.entries(definition.events).find(([, event]) => event.trigger === 'turn:1')?.[0] ?? null;
  const seen = new Set<EventId>(['intro']);
  if (initialEvent) seen.add(initialEvent);
  return {
    definition,
    turn: 1,
    phase: 'player' as 'player' | 'enemy',
    supplies: definition.rules.supplyMax,
    split: false,
    seaClosed: false,
    drowned: 0,
    fireTurns: 0,
    skillUsed: false,
    manna: false,
    hastened: 0,
    outcome: null as 'won' | 'lost' | null,
    event: initialEvent as EventId | null,
    seen,
    eventFlags: {} as Record<string, string>,
    lastEventTurn: 0,
    units: makeAllies(definition.units, definition),
    enemies: [] as Unit[],
    spawned: 0,
    selected: 'moses',
    opponent: '',
    focusId: '',
    autoWaitPending: '',
    enemyQueue: [] as string[],
    enemyIndex: 0,
    enemyAttackCounts: {} as Record<string, number>,
    status: `由${definition.map.meta.start_name || '蘭塞'}出發，護送百姓前往${definition.map.meta.goal_name || '西奈山腳'}。`,
    motion: null as { id: string; path: Point[] } | null,
    attackFx: null as { id: string; from: Point; to: Point; seq: number } | null,
    attackSeq: 0,
    visualFx: null as { kind: 'fire' | 'water' | 'holy'; target: Point; seq: number } | null,
    visualFxSeq: 0,
  };
}

function emitVisualFx(state: Battle, kind: 'fire' | 'water' | 'holy', target: Point) {
  state.visualFx = { kind, target: { ...target }, seq: ++state.visualFxSeq };
}

function seaFxTarget(state: Battle): Point {
  const west = mapFor(state).anchors.shore_west ?? SHORE;
  const east = mapFor(state).anchors.shore_east ?? FAR_SHORE;
  return { x: Math.round((west.x + east.x) / 2), y: Math.round((west.y + east.y) / 2) };
}

export const fireAt = (state: Battle, p: Point) => state.fireTurns > 0 && atShore(p, mapFor(state));
const active = (state: Battle) => !state.outcome && !state.event && state.phase === 'player';
export const allUnits = (state: Battle) =>
  [...state.units, ...state.enemies].filter((unit) => unit.hp > 0);
export const arrived = (state: Battle) =>
  state.units.filter((unit) => unit.hp > 0 && atGoal(unit, mapFor(state))).length;
export function getZionMissionObjectiveProgress(state: Battle) {
  return {
    seaSplit: state.split || state.seaClosed,
    arrivedUnits: arrived(state),
    completed: state.outcome === 'won',
    failed: state.outcome === 'lost',
  };
}

export function getExodusStarResults(state: Battle): StarResult[] {
  const civilians = state.units.filter((unit) => unit.role === 'civilian');
  const definitionMissions = state.definition.objectives.length
    ? state.definition.objectives
    : EXODUS_STAR_MISSIONS;
  const conditions: Record<string, boolean> = {
    'people-health':
      civilians.length === 3 &&
      civilians.every(
        (unit) =>
          unit.hp > 0 &&
          unit.hp >= (statsFor(state, 'civilian').hp * rulesFor(state).starCiviliansHpPct) / 100
      ),
    'defeat-egyptians':
      state.spawned >= rulesFor(state).enemyTotalCount && state.enemies.length === 0,
    'turn-limit': state.turn <= rulesFor(state).starSpeedMaxTurn,
    people_health:
      civilians.length === 3 &&
      civilians.every(
        (unit) =>
          unit.hp > 0 &&
          unit.hp >= (statsFor(state, 'civilian').hp * rulesFor(state).starCiviliansHpPct) / 100
      ),
    defeat_egyptians:
      state.spawned >= rulesFor(state).enemyTotalCount && state.enemies.length === 0,
    turn_limit: state.turn <= rulesFor(state).starSpeedMaxTurn,
    win: state.outcome === 'won',
  };
  return definitionMissions.map((mission) => ({
    ...mission,
    description: 'description' in mission ? mission.description : mission.text,
    earned:
      state.outcome === 'won' &&
      Boolean(conditions['trigger' in mission ? mission.trigger : mission.id]),
  }));
}

export function budget(state: Battle, unit: Unit) {
  const rules = rulesFor(state);
  return Math.max(
    1,
    statsFor(state, unit.role).movement +
      (state.manna && !isEnemy(unit) ? rules.mannaMoveBonus : 0) +
      (!isEnemy(unit) ? state.hastened : 0) -
      (unit.morale < 40 ? 1 : 0) -
      (state.supplies === 0 && !isEnemy(unit) ? 1 : 0)
  );
}

export function findPaths(state: Battle, unit: Unit, limit: number): Paths {
  const origin = key(unit);
  const paths: Paths = new Map([[origin, { cost: 0, previous: origin }]]);
  // 同勢力可穿行，只被敵對單位阻擋
  const occupied = new Set(
    allUnits(state)
      .filter((other) => other !== unit && isEnemy(other) !== isEnemy(unit))
      .map(key)
  );
  const buckets: number[][] = [[origin]];
  for (let cost = 0; cost <= limit && cost < buckets.length; cost++) {
    for (const index of buckets[cost] ?? []) {
      if (paths.get(index)?.cost !== cost) continue;
      for (const p of neighbors(point(index))) {
        const next = key(p);
        if (occupied.has(next) || (isEnemy(unit) && fireAt(state, p))) continue;
        const total = cost + movementCost(unit, terrainAt(p, state.split, mapFor(state)));
        if (total > limit || total >= (paths.get(next)?.cost ?? Infinity)) continue;
        paths.set(next, { cost: total, previous: index });
        (buckets[total] ??= []).push(next);
      }
    }
  }
  return paths;
}

function route(paths: Paths, target: number) {
  const points = [point(target)];
  let previous = paths.get(target)?.previous;
  while (previous !== undefined && previous !== target) {
    target = previous;
    points.push(point(target));
    previous = paths.get(target)?.previous;
  }
  return points.reverse();
}

export function movementSupplyCost(state: Battle, unit: Unit, paths: Paths, target: number) {
  let remaining = target;
  let supplyCost = 0;
  let previous = paths.get(remaining)?.previous;
  while (previous !== undefined && previous !== remaining) {
    supplyCost += Math.max(
      0,
      movementCost(unit, terrainAt(point(remaining), state.split, mapFor(state))) - 1
    );
    remaining = previous;
    previous = paths.get(remaining)?.previous;
  }
  return supplyCost;
}

export function movementRange(state: Battle, unit?: Unit): Paths {
  if (!unit || !active(state) || unit.moved || unit.waited || unit.attacked || isEnemy(unit))
    return new Map();
  return findPaths(state, unit, budget(state, unit));
}

export function attackRange(state: Battle, unit?: Unit) {
  const tiles = new Set<number>();
  if (!unit || !active(state) || isEnemy(unit) || unit.waited || unit.actionUsed) return tiles;
  for (const enemy of state.enemies) {
    if (enemy.hp <= 0) continue;
    const dx = Math.abs(enemy.x - unit.x);
    const dy = Math.abs(enemy.y - unit.y);
    const inRange = unit.role === 'civilian' ? dx + dy === 1 : Math.max(dx, dy) === 1;
    if (inRange) tiles.add(key(enemy));
  }
  return tiles;
}

export function attack(state: Battle, id: string, targetId: string) {
  const unit = state.units.find((candidate) => candidate.id === id);
  const target = state.enemies.find((candidate) => candidate.id === targetId && candidate.hp > 0);
  if (!unit || !target || state.selected !== id || !attackRange(state, unit).has(key(target))) {
    state.status = '無法攻擊：請選擇有效範圍內的埃及軍。';
    return false;
  }
  const damage = Math.max(
    1,
    Math.round(
      (statsFor(state, unit.role).attack *
        affinity(target, terrainAt(target, state.split, mapFor(state)))) /
        100
    )
  );
  target.hp = Math.max(0, target.hp - damage);
  state.attackFx = {
    id: unit.id,
    from: { x: unit.x, y: unit.y },
    to: { x: target.x, y: target.y },
    seq: ++state.attackSeq,
  };
  unit.actionUsed = true;
  unit.attacked = true;
  if (target.hp === 0) {
    state.enemies = state.enemies.filter((enemy) => enemy !== target);
    state.opponent = '';
    state.status = `${unit.name}擊退${target.name}。`;
  } else {
    state.opponent = target.id;
    state.status = `${unit.name}攻擊${target.name}，造成 ${damage} 點傷害。`;
  }
  return true;
}

export function canUseRoleSkill(
  state: Battle,
  id: string,
  spMode: SpBalanceMode = 'classic'
): boolean {
  const unit = state.units.find((candidate) => candidate.id === id);
  if (!unit || !active(state) || unit.waited || unit.actionUsed) return false;
  if (unit.sp < getEffectiveSpCost(rulesFor(state).roleSkillSp, spMode)) return false;
  if (unit.role === 'aaron') {
    return state.units.some(
      (ally) =>
        Math.abs(ally.x - unit.x) <= 1 &&
        Math.abs(ally.y - unit.y) <= 1 &&
        (ally.hp < statsFor(state, ally.role).hp || ally.morale < 100)
    );
  }
  if (unit.role === 'miriam') {
    return state.units.some(
      (ally) =>
        Math.abs(ally.x - unit.x) <= 1 && Math.abs(ally.y - unit.y) <= 1 && ally.morale < 100
    );
  }
  return false;
}

export function useRoleSkill(
  state: Battle,
  id: string,
  spMode: SpBalanceMode = 'classic'
): RoleSkill | null {
  if (!canUseRoleSkill(state, id, spMode)) return null;
  const unit = state.units.find((candidate) => candidate.id === id)!;
  unit.sp -= getEffectiveSpCost(rulesFor(state).roleSkillSp, spMode);
  if (unit.role === 'aaron') {
    state.units
      .filter((ally) => Math.abs(ally.x - unit.x) <= 1 && Math.abs(ally.y - unit.y) <= 1)
      .forEach((ally) => restore(ally, 24, 16));
    unit.actionUsed = true;
    emitVisualFx(state, 'holy', unit);
    state.status = '亞倫施行祭司祝禱，九宮格內的友軍恢復體力與士氣。';
    return 'aaron-prayer';
  }
  state.units
    .filter((ally) => Math.abs(ally.x - unit.x) <= 1 && Math.abs(ally.y - unit.y) <= 1)
    .forEach((ally) => {
      ally.morale = Math.min(100, ally.morale + 25);
    });
  unit.actionUsed = true;
  emitVisualFx(state, 'holy', unit);
  state.status = '米利暗以先知之歌鼓舞九宮格內的友軍。';
  return 'miriam-song';
}

function canStrike(state: Battle, from: Point, to: Point) {
  return distance(from, to) === 1 && !fireAt(state, from) && !fireAt(state, to);
}

export function dangerRange(state: Battle) {
  const tiles = new Set<number>();
  for (const enemy of state.enemies) {
    for (const index of findPaths(state, enemy, budget(state, enemy)).keys()) {
      const from = point(index);
      for (const target of neighbors(from)) {
        if (
          canStrike(state, from, target) &&
          Number.isFinite(movementCost(enemy, terrainAt(target, state.split, mapFor(state))))
        )
          tiles.add(key(target));
      }
    }
  }
  return tiles;
}

function trigger(state: Battle, event: EventId) {
  const automaticConsequences = state.definition.events[event]?.automaticConsequences;
  if (automaticConsequences) applyEventConsequences(state, automaticConsequences);
  state.seen.add(event);
  state.event = event;
  state.lastEventTurn = state.turn;
}

function triggerSignal(state: Battle, signal: string) {
  const configured = Object.entries(state.definition.events).find(
    ([id, event]) => event.trigger === signal && !state.seen.has(id)
  );
  if (configured) trigger(state, configured[0]);
}

function triggerFollowUp(state: Battle, event: EventId) {
  if (state.event || state.outcome || state.phase !== 'player') return;
  const next = Object.entries(state.definition.events).find(
    ([id, definition]) => definition.trigger === `after:${event}` && !state.seen.has(id)
  );
  if (next) trigger(state, next[0]);
}

function conditionMatches(state: Battle, trigger: Extract<StageTrigger, { type: 'condition' }>) {
  const { condition, parameters } = trigger;
  if (state.turn < Number(parameters.min_turn ?? 1)) return false;
  if (condition === 'enemy_near') {
    if (state.split !== Boolean(parameters.require_split ?? false)) return false;
    const radius = Number(parameters.radius ?? 8);
    const civilians = state.units.filter((unit) => unit.role === 'civilian');
    return state.enemies.some(
      (enemy) => enemy.hp > 0 && civilians.some((civilian) => distance(enemy, civilian) <= radius)
    );
  }
  if (condition === 'low_supply') return state.supplies <= Number(parameters.max_supplies ?? 3);
  if (condition === 'civilian_morale_low') {
    const threshold = Number(parameters.morale_below ?? 75);
    return state.units.some((unit) => unit.role === 'civilian' && unit.morale < threshold);
  }
  return state.seaClosed;
}

// 突發事件卡：條件觸發、抉擇後果；不連續兩回合觸發，同一張只出現一次。
function maybeTriggerIncident(state: Battle) {
  if (
    state.outcome ||
    state.event ||
    state.turn - state.lastEventTurn < rulesFor(state).eventCooldownTurns
  )
    return;
  const byTurn = Object.entries(state.definition.events).find(
    ([id, event]) => event.trigger === `turn:${state.turn}` && !state.seen.has(id)
  );
  if (byTurn) return trigger(state, byTurn[0]);
  const conditionEvent = Object.entries(state.definition.events)
    .filter(([id]) => !state.seen.has(id))
    .find(([, event]) => {
      const parsed = parseStageTrigger(event.trigger);
      return parsed.type === 'condition' && conditionMatches(state, parsed);
    });
  if (conditionEvent) return trigger(state, conditionEvent[0]);
}

function anchorPosition(
  state: Battle,
  anchor: Extract<StageTrigger, { type: 'anchor' }>['anchor']
) {
  const defaults = {
    start: START,
    shore_west: SHORE,
    shore_east: FAR_SHORE,
    marah: MARAH,
    sin: SIN,
    sinai: SINAI,
    goal: SINAI,
  };
  return mapFor(state).anchors[anchor] ?? defaults[anchor];
}

function movementTriggerMatches(state: Battle, triggerText: string, path: Point[]) {
  const parsed = parseStageTrigger(triggerText);
  if (parsed.type === 'tile')
    return path.some((point) => point.x === parsed.x && point.y === parsed.y);
  if (parsed.type === 'anchor') {
    const anchor = anchorPosition(state, parsed.anchor);
    return path.some((point) => same(point, anchor));
  }
  if (parsed.type === 'near') {
    const anchor = anchorPosition(state, parsed.anchor);
    return path.some((point) => distance(point, anchor) <= parsed.radius);
  }
  return false;
}

export function move(state: Battle, id: string, destination: Point) {
  const unit = state.units.find((candidate) => candidate.id === id);
  const paths = movementRange(state, unit);
  if (
    !unit ||
    !inside(destination) ||
    distance(unit, destination) === 0 ||
    !paths.has(key(destination)) ||
    allUnits(state).some((other) => other !== unit && same(other, destination))
  ) {
    state.status = '無法移動：請選擇藍色範圍內的空格（可穿過同伴，但不可停在同伴身上）。';
    return false;
  }
  const destinationKey = key(destination);
  const movementPath = route(paths, destinationKey);
  const terrainSupply = movementSupplyCost(state, unit, paths, destinationKey);
  state.supplies = Math.max(0, state.supplies - terrainSupply);
  state.motion = { id, path: movementPath };
  state.autoWaitPending = id;
  unit.x = destination.x;
  unit.y = destination.y;
  unit.moved = true;
  state.status = `${unit.name}已移動。`;
  if (!state.event) {
    const tileEvent = Object.entries(state.definition.events)
      .filter(([id]) => !state.seen.has(id))
      .find(([, event]) => movementTriggerMatches(state, event.trigger, movementPath));
    if (tileEvent) trigger(state, tileEvent[0]);
  }
  if (arrived(state) === state.units.length) {
    state.outcome = 'won';
    state.status = `摩西與百姓平安抵達${mapFor(state).meta.goal_name || '西奈山腳'}！`;
  }
  return true;
}

export function canUse(state: Battle, skill: Skill, spMode: SpBalanceMode = 'classic') {
  if (
    !active(state) ||
    state.skillUsed ||
    state.selected !== 'moses' ||
    state.units[0].waited ||
    state.units[0].actionUsed ||
    state.units[0].sp < skillSpCost(state, skill, spMode)
  )
    return false;
  const moses = state.units[0];
  const seaCrossing = mapFor(state).meta.sea_crossing?.toLowerCase() !== 'false';
  if (skill === 'split')
    return seaCrossing && !state.split && !state.seaClosed && atShore(moses, mapFor(state));
  if (skill === 'fire')
    return (
      seaCrossing &&
      state.split &&
      !state.seaClosed &&
      state.fireTurns === 0 &&
      !state.enemies.some((enemy) => atShore(enemy, mapFor(state)))
    );
  if (skill === 'close')
    return (
      seaCrossing &&
      state.split &&
      !state.seaClosed &&
      same(moses, mapFor(state).anchors.shore_east ?? FAR_SHORE) &&
      state.units.every((unit) => unit === moses || unit.x >= rulesFor(state).seaCloseMinX)
    );
  return state.units.some((unit) => distance(unit, moses) <= 3 && unit.morale < 100);
}

export function hasAvailableAction(state: Battle, unit: Unit) {
  if (!active(state) || unit.hp <= 0 || unit.waited) return false;
  if (attackRange(state, unit).size > 0) return true;
  if (unit.actionUsed) return false;
  if (unit.id === 'moses' && state.selected === unit.id) {
    return (['split', 'fire', 'close', 'encourage'] as const).some((skill) => canUse(state, skill));
  }
  return canUseRoleSkill(state, unit.id);
}

export function useSkill(state: Battle, skill: Skill, spMode: SpBalanceMode = 'classic') {
  if (!canUse(state, skill, spMode)) return false;
  state.units[0].sp -= skillSpCost(state, skill, spMode);
  state.skillUsed = true;
  state.units[0].actionUsed = true;
  if (skill === 'split') {
    state.split = true;
    emitVisualFx(state, 'water', seaFxTarget(state));
    state.status = '乾地顯現，百姓可以渡海。';
    triggerSignal(state, 'skill:split');
  } else if (skill === 'fire') {
    state.fireTurns = rulesFor(state).fireDurationTurns;
    emitVisualFx(state, 'fire', state.units[0]);
    state.status = '火柱阻敵：西岸入口在接下來兩次敵軍階段不受埃及追兵侵擾。';
  } else if (skill === 'close') {
    closeSea(state);
  } else {
    state.units
      .filter((unit) => distance(unit, state.units[0]) <= 3)
      .forEach((unit) => restore(unit, 0, 30));
    emitVisualFx(state, 'holy', state.units[0]);
    state.status = '摩西安撫了附近的百姓。';
  }
  return true;
}

function closeSea(state: Battle) {
  emitVisualFx(state, 'water', seaFxTarget(state));
  state.units[0].actionUsed = true;
  state.skillUsed = true;
  state.drowned = state.enemies.filter((unit) => inCorridor(unit, mapFor(state))).length;
  state.enemies = state.enemies.filter((unit) => !inCorridor(unit, mapFor(state)));
  state.split = false;
  state.seaClosed = true;
  state.fireTurns = 0;
  state.status = `摩西合起紅海，${state.drowned} 名仍在海床上的埃及士兵被海水淹沒。`;
  triggerSignal(state, 'skill:close');
}

export function wait(state: Battle, id: string, defend = true, spMode: SpBalanceMode = 'classic') {
  const unit = state.units.find((candidate) => candidate.id === id);
  const defendCost = getEffectiveSpCost(rulesFor(state).defendSpCost, spMode);
  if (!unit || !active(state) || unit.waited) return false;
  if (defend && unit.sp < defendCost) {
    state.status = `${unit.name}靈力不足，無法防禦（需要 SP ${defendCost}）。`;
    return false;
  }
  if (state.autoWaitPending === id) state.autoWaitPending = '';
  unit.waited = true;
  unit.defending = defend;
  unit.sp = defend ? unit.sp - defendCost : Math.min(statsFor(state, unit.role).sp, unit.sp + 5);
  state.status = defend
    ? `${unit.name}防禦，受到的傷害降低 ${Math.round((1 - rulesFor(state).defendDamageFactor) * 100)}%，靈力消耗 ${defendCost}。`
    : `${unit.name}待命，靈力恢復 5。`;
  if (state.units.every((ally) => ally.hp <= 0 || ally.waited)) beginEnemyPhase(state);
  return true;
}

export function endPlayerTurn(state: Battle) {
  if (!active(state)) return false;
  state.autoWaitPending = '';
  for (const unit of state.units) {
    if (unit.hp <= 0) continue;
    unit.waited = true;
    unit.defending = true;
  }
  state.status = '我軍全體待命防守，敵軍階段開始。';
  beginEnemyPhase(state);
  return true;
}

export function beginEnemyPhase(state: Battle) {
  if (!active(state)) return;
  state.phase = 'enemy';
  state.focusId = '';
  state.opponent = '';
  state.enemyIndex = 0;
  state.enemyAttackCounts = {};
  if (
    state.turn >= rulesFor(state).enemySpawnStartTurn &&
    state.turn <= rulesFor(state).enemySpawnEndTurn &&
    (state.turn - rulesFor(state).enemySpawnStartTurn) % 2 === 0 &&
    state.spawned < rulesFor(state).enemyTotalCount
  ) {
    const role =
      Math.floor(state.spawned / rulesFor(state).enemyCohortSize) % 2 === 0
        ? 'egyptian-foot'
        : 'chariot';
    const occupied = new Set(allUnits(state).map(key));
    const start = mapFor(state).anchors.start ?? START;
    const spawnPoints = Array.from({ length: 10 * 10 }, (_, index) => ({
      x: start.x - 5 + (index % 10),
      y: start.y - 5 + Math.floor(index / 10),
    })).filter(
      (p) =>
        inside(p) &&
        distance(p, start) <= 5 &&
        !occupied.has(key(p)) &&
        Number.isFinite(
          movementCost(makeUnit('preview', '', role, p), terrainAt(p, false, mapFor(state)))
        )
    );
    spawnPoints.sort((a, b) => distance(a, start) - distance(b, start) || a.y - b.y || a.x - b.x);
    for (const p of spawnPoints.slice(0, rulesFor(state).enemyCohortSize)) {
      const number = ++state.spawned;
      const isChariot = role === 'chariot';
      const name = isChariot ? `法老戰車兵・${number}` : `埃及步兵・${number}`;
      const enemy = makeUnit(`${role}-${number}`, name, role, p);
      enemy.maxHp = enemy.hp = statsFor(state, role).hp;
      enemy.maxSp = enemy.sp = statsFor(state, role).sp;
      state.enemies.push(enemy);
    }
    state.status = '法老的步兵與戰車從蘭塞出發了！';
  } else {
    state.status = '敵軍階段：法老的戰車正在行動。';
  }
  state.enemyQueue = state.enemies.map((enemy) => enemy.id);
}

function applyEventConsequences(state: Battle, consequence: string) {
  const civilians = state.units.filter((unit) => unit.role === 'civilian');
  const all = state.units;
  for (const action of consequence
    .split(';')
    .map((part) => part.trim())
    .filter(Boolean)) {
    const [rawKey, rawValue] = action.split(':', 2);
    const amount = Number(rawValue);
    if (!rawKey || !Number.isFinite(amount))
      throw new Error(`Invalid event consequence "${action}"`);
    const key = rawKey.trim();
    if (key === 'enemy_advance') {
      if (amount > 0) beginEnemyPhase(state);
    } else if (key === 'move') state.hastened = Math.max(state.hastened, amount);
    else if (key === 'aaron_wait' && amount > 0) {
      const aaron = state.units.find((unit) => unit.role === 'aaron');
      if (aaron) {
        aaron.waited = true;
        aaron.actionUsed = true;
      }
    } else if (key === 'supply' || key === 'supplies')
      state.supplies = Math.max(0, Math.min(rulesFor(state).supplyMax, state.supplies + amount));
    else if (key === 'morale')
      all.forEach((unit) => {
        unit.morale = Math.max(0, Math.min(100, unit.morale + amount));
      });
    else if (key === 'civilian_morale')
      civilians.forEach((unit) => {
        unit.morale = Math.max(0, Math.min(100, unit.morale + amount));
      });
    else if (key === 'hp') all.forEach((unit) => restore(unit, amount, 0));
    else if (key === 'civilian_hp') civilians.forEach((unit) => restore(unit, amount, 0));
    else if (key === 'manna') state.manna = amount > 0;
    else throw new Error(`Unknown event consequence "${key}"`);
  }
}

export function respond(state: Battle, choice: string = 'continue') {
  const event = state.event;
  if (!event) return;
  state.event = null;
  state.eventFlags[event] = choice;
  const consequence = state.definition.events[event]?.consequences[choice];
  if (consequence) {
    applyEventConsequences(state, consequence);
    state.status = state.definition.events[event].title;
    triggerFollowUp(state, event);
    return;
  }
  const civilians = state.units.filter((unit) => unit.role === 'civilian');
  const morale = (units: Unit[], delta: number) =>
    units.forEach((unit) => {
      unit.morale = Math.min(100, Math.max(0, unit.morale + delta));
    });
  switch (`${event}:${choice}`) {
    case 'fatigue:rest':
      state.units.forEach((unit) => restore(unit, 10, 35));
      beginEnemyPhase(state);
      state.status = '百姓停下休息，追兵仍在前進。';
      break;
    case 'fatigue:continue':
      morale(civilians, -rulesFor(state).fatigueMoralePenalty);
      state.hastened = rulesFor(state).fatigueMoveBonus;
      state.status = `百姓驚呼追兵逼近；摩西催促眾人加快腳步，本回合移動力增加 ${rulesFor(state).fatigueMoveBonus}。`;
      break;
    case 'panic:comfort':
      morale(state.units, 20);
      state.supplies = Math.max(0, state.supplies - 1);
      state.status = '摩西說：「不要懼怕，只管站住！」百姓安靜下來。';
      break;
    case 'panic:hasten':
      morale(civilians, -15);
      state.hastened = 1;
      state.status = '摩西催促眾人趕路，本回合移動力增加 1。';
      break;
    case 'panic:pray': {
      morale(state.units, 10);
      const aaron = state.units.find((unit) => unit.role === 'aaron');
      if (aaron) {
        aaron.waited = true;
        aaron.actionUsed = true;
      }
      state.status = '亞倫為百姓代禱，眾人的心得安慰。';
      break;
    }
    case 'thirst:ration':
      state.supplies = Math.min(rulesFor(state).supplyMax, state.supplies + 2);
      morale(state.units, -10);
      state.status = '糧水嚴格配給，隊伍勉強維持。';
      break;
    case 'thirst:search':
      state.supplies = Math.min(rulesFor(state).supplyMax, state.supplies + 4);
      morale(civilians, -5);
      state.status = '尋水的人帶回了水，百姓鬆一口氣。';
      break;
    case 'thirst:endure':
      morale(state.units, -5);
      state.hastened = 1;
      state.status = '眾人忍耐趕路，本回合移動力增加 1。';
      break;
    case 'lost-child:search-child':
      state.supplies = Math.max(0, state.supplies - 1);
      morale(state.units, 15);
      state.status = '孩子找到了！母親抱著孩子，眾人歡喜。';
      break;
    case 'lost-child:press-on':
      state.supplies = Math.min(rulesFor(state).supplyMax, state.supplies + 1);
      morale(state.units, -10);
      state.status = '隊伍繼續前進，母親的哭聲留在身後。';
      break;
    case 'spring:drink':
      state.units.forEach((unit) => restore(unit, 15, 20));
      state.status = '眾人在清泉旁暢飲休息，恢復體力。';
      break;
    case 'spring:fill':
      state.supplies = rulesFor(state).supplyMax;
      morale(state.units, -5);
      state.status = '水袋全部裝滿，隊伍繼續上路。';
      break;
  }
  triggerFollowUp(state, event);
}

function pursue(state: Battle, enemy: Unit, attacks: Record<string, number>) {
  const paths = findPaths(state, enemy, WIDTH * HEIGHT * 3);
  const limit = budget(state, enemy);
  let goal = key(enemy);
  let best = Infinity;
  for (const ally of state.units) {
    for (const p of neighbors(ally)) {
      const cost = paths.get(key(p))?.cost;
      if (cost === undefined || !canStrike(state, p, ally)) continue;
      if (cost < best) {
        best = cost;
        goal = key(p);
      }
    }
  }
  if (best === Infinity) {
    const distToAlly = new Map<number, number>();
    const queue: Point[] = [];
    for (const ally of state.units) {
      if (ally.hp <= 0) continue;
      const idx = key(ally);
      distToAlly.set(idx, 0);
      queue.push(ally);
    }
    while (queue.length > 0) {
      const cur = queue.shift()!;
      const curDist = distToAlly.get(key(cur)) ?? 0;
      for (const next of neighbors(cur)) {
        const idx = key(next);
        if (distToAlly.has(idx)) continue;
        if (!Number.isFinite(movementCost(enemy, terrainAt(next, state.split, mapFor(state)))))
          continue;
        distToAlly.set(idx, curDist + 1);
        queue.push(next);
      }
    }
    for (const [index, step] of paths) {
      if (step.cost > limit) continue;
      const d = distToAlly.get(index);
      if (d === undefined) continue;
      const score = d * 10 + step.cost;
      if (score < best) {
        best = score;
        goal = index;
      }
    }
  }
  const journey = route(paths, goal).filter((p) => (paths.get(key(p))?.cost ?? Infinity) <= limit);
  // 不可停在同伴身上：由終點向前找第一個空格
  const occupiedNow = new Set(
    allUnits(state)
      .filter((other) => other !== enemy)
      .map(key)
  );
  let stop = journey[journey.length - 1];
  for (let i = journey.length - 1; i > 0; i--) {
    if (!occupiedNow.has(key(journey[i]))) {
      stop = journey[i];
      journey.length = i + 1;
      break;
    }
    if (i === 1) {
      stop = journey[0];
      journey.length = 1;
    }
  }
  if (stop && distance(stop, enemy) !== 0) {
    state.motion = { id: enemy.id, path: journey };
    Object.assign(enemy, stop);
  }
  const target = state.units
    .filter((unit) => canStrike(state, enemy, unit))
    .sort(
      (a, b) =>
        (attacks[a.id] ?? 0) - (attacks[b.id] ?? 0) || distance(enemy, a) - distance(enemy, b)
    )[0];
  if (!target) return;
  const contactDamage =
    enemy.role === 'chariot' ? CONTACT_DAMAGE.chariot : CONTACT_DAMAGE['egyptian-foot'];
  target.hp = Math.max(
    0,
    target.hp -
      Math.round(
        ((contactDamage * 100) / affinity(target, terrainAt(target, state.split, mapFor(state)))) *
          (target.defending ? rulesFor(state).defendDamageFactor : 1)
      )
  );
  state.attackFx = {
    id: enemy.id,
    from: { x: enemy.x, y: enemy.y },
    to: { x: target.x, y: target.y },
    seq: ++state.attackSeq,
  };
  target.morale = Math.max(0, target.morale - 18);
  attacks[target.id] = (attacks[target.id] ?? 0) + 1;
  state.opponent = enemy.id;
  state.selected = target.id;
  state.status = `${enemy.name}追上${target.name}！`;
  if (target.hp === 0) {
    state.outcome = 'lost';
    state.status = `${target.name}倒下，護送任務失敗。`;
  }
}

function finishEnemyPhase(state: Battle) {
  state.focusId = '';
  state.opponent = '';
  if (state.turn >= rulesFor(state).maxTurns) {
    state.outcome = 'lost';
    state.status = `第 ${rulesFor(state).maxTurns} 回合已結束，未能抵達${mapFor(state).meta.goal_name || '西奈山腳'}。`;
    return;
  }
  state.fireTurns = Math.max(0, state.fireTurns - 1);
  state.hastened = 0;
  state.turn++;
  state.phase = 'player';
  state.skillUsed = false;
  state.status = '我軍階段：繼續護送百姓。';
  state.supplies = Math.max(0, state.supplies - rulesFor(state).supplyTurnCost);
  const oasisResupply = state.units.some(
    (unit) => unit.hp > 0 && terrainAt(unit, state.split, mapFor(state)) === 'oasis'
  );
  if (oasisResupply) {
    state.supplies = Math.min(
      rulesFor(state).supplyMax,
      state.supplies + rulesFor(state).oasisSupplyBonus
    );
  }
  for (const unit of allUnits(state)) {
    unit.moved = false;
    unit.waited = false;
    unit.defending = false;
    unit.actionUsed = false;
    unit.attacked = false;
    if (!isEnemy(unit)) unit.sp = Math.min(statsFor(state, unit.role).sp, unit.sp + 12);
    const terrain = terrainAt(unit, state.split, mapFor(state));
    if (terrain === 'town' || terrain === 'oasis') restore(unit, 12, 20);
    if (!state.supplies && !isEnemy(unit)) {
      unit.morale = Math.max(0, unit.morale - rulesFor(state).starvationMoraleLoss);
      if (unit.morale === 0) {
        unit.hp = Math.max(0, unit.hp - rulesFor(state).starvationHpLoss);
        if (unit.hp === 0) {
          state.outcome = 'lost';
          state.status = `${unit.name}因糧水耗盡而倒下，護送任務失敗。`;
        }
      }
    }
  }
  if (!state.supplies && !state.outcome)
    state.status = '糧水耗盡！士氣下降、移動力降低；請前往瑪拉或綠洲補給。';
  maybeTriggerIncident(state);
}

export function advanceEnemyPhase(state: Battle) {
  if (state.phase !== 'enemy' || state.outcome || state.motion) return false;
  while (state.enemyIndex < state.enemyQueue.length) {
    const id = state.enemyQueue[state.enemyIndex++];
    const enemy = state.enemies.find((unit) => unit.id === id && unit.hp > 0);
    if (!enemy) continue;
    state.focusId = enemy.id;
    state.opponent = '';
    pursue(state, enemy, state.enemyAttackCounts);
    return true;
  }
  finishEnemyPhase(state);
  return false;
}

export function resolveEnemyPhase(state: Battle) {
  if (state.phase !== 'enemy' || state.outcome) return;
  while (state.phase === 'enemy' && !state.outcome) {
    state.motion = null;
    advanceEnemyPhase(state);
  }
}

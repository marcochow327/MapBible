import {
    START, SHORE, FAR_SHORE, MARAH, SIN, MAX_TURNS, WIDTH, HEIGHT, atShore, atSinai,
    distance, inCorridor, inside, key, neighbors, point, same, terrainAt
} from './mapData.ts';
import type { Point } from './mapData.ts';
import type { EventId } from './events.ts';
import { affinity, classes, isEnemy, makeAllies, makeUnit, movementCost, restore, type Unit } from './units.ts';

export type Skill = 'split' | 'fire' | 'close' | 'encourage';
export type Battle = ReturnType<typeof createBattle>;
export type Paths = Map<number, { cost: number; previous: number }>;
export const SUPPLY_MAX = 12;
const SUPPLY_PER_TURN = 2;
const OASIS_RESUPPLY = 6;
const STARVATION_MORALE_LOSS = 15;
const STARVATION_DAMAGE = 8;
const COHORT_SIZE = 3;
const ENEMY_COUNT = 12;
const CIVILIAN_STAR_MIN_HP = 0.7;
const EXODUS_STAR_TURN_LIMIT = 25;
const CONTACT_DAMAGE: Record<'egyptian-foot' | 'chariot', number> = { 'egyptian-foot': 12, chariot: 18 };
export type RoleSkill = 'aaron-prayer' | 'miriam-song';
export const EXODUS_STAR_MISSIONS = [
    { id: 'people-health', title: '百姓安然', description: '三隊百姓全部存活，且結束時各隊體力至少 70%。' },
    { id: 'defeat-egyptians', title: '全殲追兵', description: '讓 12 名埃及士兵全部出現並擊退／淹沒。' },
    { id: 'turn-limit', title: '迅速抵達', description: `在第 ${EXODUS_STAR_TURN_LIMIT} 回合或之前完成戰役。` }
] as const;
export type StarResult = { id: typeof EXODUS_STAR_MISSIONS[number]['id']; title: string; description: string; earned: boolean };

export function createBattle() {
    return {
        turn: 1, phase: 'player' as 'player' | 'enemy', supplies: SUPPLY_MAX,
        split: false, seaClosed: false, drowned: 0, fireTurns: 0, skillUsed: false, manna: false, hastened: false,
        outcome: null as 'won' | 'lost' | null,
        event: 'intro' as EventId | null, seen: new Set<EventId>(['intro']),
        units: makeAllies(), enemies: [] as Unit[], spawned: 0,
        selected: 'moses', opponent: '', focusId: '', autoWaitPending: '',
        enemyQueue: [] as string[], enemyIndex: 0, enemyAttackCounts: {} as Record<string, number>,
        status: '由蘭塞出發，護送百姓前往以倘。',
        motion: null as { id: string; path: Point[] } | null
    };
}

export const fireAt = (state: Battle, p: Point) => state.fireTurns > 0 && atShore(p);
const active = (state: Battle) => !state.outcome && !state.event && state.phase === 'player';
export const allUnits = (state: Battle) => [...state.units, ...state.enemies].filter(unit => unit.hp > 0);
export const arrived = (state: Battle) => state.units.filter(unit => unit.hp > 0 && atSinai(unit)).length;
export function getZionMissionObjectiveProgress(state: Battle) {
    return { seaSplit: state.split || state.seaClosed, arrivedUnits: arrived(state), completed: state.outcome === 'won', failed: state.outcome === 'lost' };
}

export function getExodusStarResults(state: Battle): StarResult[] {
    const civilians = state.units.filter(unit => unit.role === 'civilian');
    const conditions = [
        civilians.length === 3 && civilians.every(unit => unit.hp > 0 &&
            unit.hp >= classes.civilian.hp * CIVILIAN_STAR_MIN_HP),
        state.spawned >= ENEMY_COUNT && state.enemies.length === 0,
        state.turn <= EXODUS_STAR_TURN_LIMIT
    ];
    return EXODUS_STAR_MISSIONS.map((mission, index) => ({
        ...mission,
        earned: state.outcome === 'won' && conditions[index]
    }));
}

export function budget(state: Battle, unit: Unit) {
    return Math.max(1, classes[unit.role].movement
        + (state.manna && !isEnemy(unit) ? 1 : 0)
        + (state.hastened && !isEnemy(unit) ? 1 : 0)
        - (unit.morale < 40 ? 1 : 0)
        - (state.supplies === 0 && !isEnemy(unit) ? 1 : 0));
}

export function findPaths(state: Battle, unit: Unit, limit: number): Paths {
    const origin = key(unit);
    const paths: Paths = new Map([[origin, { cost: 0, previous: origin }]]);
    const occupied = new Set(allUnits(state).filter(other => other !== unit).map(key));
    const buckets: number[][] = [[origin]];
    for (let cost = 0; cost <= limit && cost < buckets.length; cost++) {
        for (const index of buckets[cost] ?? []) {
            if (paths.get(index)?.cost !== cost) continue;
            for (const p of neighbors(point(index))) {
                const next = key(p);
                if (occupied.has(next) || (isEnemy(unit) && fireAt(state, p))) continue;
                const total = cost + movementCost(unit, terrainAt(p, state.split));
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
        supplyCost += Math.max(0, movementCost(unit, terrainAt(point(remaining), state.split)) - 1);
        remaining = previous;
        previous = paths.get(remaining)?.previous;
    }
    return supplyCost;
}

export function movementRange(state: Battle, unit?: Unit): Paths {
    if (!unit || !active(state) || unit.moved || unit.waited || isEnemy(unit)) return new Map();
    return findPaths(state, unit, budget(state, unit));
}

export function attackRange(state: Battle, unit?: Unit) {
    const tiles = new Set<number>();
    if (!unit || !active(state) || isEnemy(unit) || !unit.moved || unit.waited || unit.actionUsed) return tiles;
    for (const enemy of state.enemies) {
        if (enemy.hp <= 0) continue;
        const dx = Math.abs(enemy.x - unit.x);
        const dy = Math.abs(enemy.y - unit.y);
        const inRange = unit.role === 'civilian'
            ? dx + dy === 1
            : Math.max(dx, dy) === 1;
        if (inRange) tiles.add(key(enemy));
    }
    return tiles;
}

export function attack(state: Battle, id: string, targetId: string) {
    const unit = state.units.find(candidate => candidate.id === id);
    const target = state.enemies.find(candidate => candidate.id === targetId && candidate.hp > 0);
    if (!unit || !target || state.selected !== id || !attackRange(state, unit).has(key(target))) {
        state.status = '無法攻擊：請選擇有效範圍內的埃及軍。';
        return false;
    }
    const damage = Math.max(1, Math.round(classes[unit.role].attack *
        affinity(target, terrainAt(target, state.split)) / 100));
    target.hp = Math.max(0, target.hp - damage);
    unit.actionUsed = true;
    if (target.hp === 0) {
        state.enemies = state.enemies.filter(enemy => enemy !== target);
        state.opponent = '';
        state.status = `${unit.name}擊退${target.name}。`;
    } else {
        state.opponent = target.id;
        state.status = `${unit.name}攻擊${target.name}，造成 ${damage} 點傷害。`;
    }
    return true;
}

export function canUseRoleSkill(state: Battle, id: string): boolean {
    const unit = state.units.find(candidate => candidate.id === id);
    if (!unit || !active(state) || unit.waited || unit.actionUsed) return false;
    if (unit.role === 'aaron') {
        return state.units.some(ally => Math.abs(ally.x - unit.x) <= 1 && Math.abs(ally.y - unit.y) <= 1 &&
            (ally.hp < classes[ally.role].hp || ally.morale < 100));
    }
    if (unit.role === 'miriam') {
        return state.units.some(ally => Math.abs(ally.x - unit.x) <= 1 &&
            Math.abs(ally.y - unit.y) <= 1 && ally.morale < 100);
    }
    return false;
}

export function useRoleSkill(state: Battle, id: string): RoleSkill | null {
    if (!canUseRoleSkill(state, id)) return null;
    const unit = state.units.find(candidate => candidate.id === id)!;
    if (unit.role === 'aaron') {
        state.units.filter(ally => Math.abs(ally.x - unit.x) <= 1 && Math.abs(ally.y - unit.y) <= 1)
            .forEach(ally => restore(ally, 24, 16));
        unit.actionUsed = true;
        state.status = '亞倫施行祭司祝禱，九宮格內的友軍恢復體力與士氣。';
        return 'aaron-prayer';
    }
    state.units.filter(ally => Math.abs(ally.x - unit.x) <= 1 && Math.abs(ally.y - unit.y) <= 1)
        .forEach(ally => { ally.morale = Math.min(100, ally.morale + 25); });
    unit.actionUsed = true;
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
                if (canStrike(state, from, target) &&
                    Number.isFinite(movementCost(enemy, terrainAt(target, state.split)))) tiles.add(key(target));
            }
        }
    }
    return tiles;
}

function trigger(state: Battle, event: EventId) {
    state.seen.add(event);
    state.event = event;
}

export function move(state: Battle, id: string, destination: Point) {
    const unit = state.units.find(candidate => candidate.id === id);
    const paths = movementRange(state, unit);
    if (!unit || !inside(destination) || distance(unit, destination) === 0 || !paths.has(key(destination))) {
        state.status = '無法移動：請選擇藍色範圍內的空格。';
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
    if (!state.seen.has('marah') && state.motion.path.some(p => distance(p, MARAH) === 0)) {
        state.units.forEach(ally => restore(ally, 35, 30));
        state.supplies = SUPPLY_MAX;
        trigger(state, 'marah');
    }
    if (!state.seen.has('manna') && state.motion.path.some(p => distance(p, SIN) === 0)) {
        state.units.forEach(ally => restore(ally, 10, 20));
        state.supplies = SUPPLY_MAX;
        state.manna = true;
        trigger(state, 'manna');
    }
    if (state.split && !state.seaClosed && same(state.units[0], FAR_SHORE) &&
        state.units.slice(1).every(ally => ally.x > FAR_SHORE.x)) closeSea(state);
    if (arrived(state) === state.units.length) {
        state.outcome = 'won';
        state.status = '摩西與百姓平安抵達西奈山腳！';
    }
    return true;
}

export function canUse(state: Battle, skill: Skill) {
    if (!active(state) || state.skillUsed || state.selected !== 'moses' ||
        state.units[0].waited || state.units[0].actionUsed) return false;
    const moses = state.units[0];
    if (skill === 'split') return !state.split && !state.seaClosed && atShore(moses);
    if (skill === 'fire') return state.split && atShore(moses) && state.fireTurns === 0 &&
        !state.enemies.some(atShore);
    if (skill === 'close') return state.split && !state.seaClosed && same(moses, FAR_SHORE) &&
        state.units.every(unit => unit === moses || unit.x > FAR_SHORE.x);
    return state.units.some(unit => distance(unit, moses) <= 3 && unit.morale < 100);
}

export function hasAvailableAction(state: Battle, unit: Unit) {
    if (!active(state) || unit.hp <= 0 || unit.waited) return false;
    if (attackRange(state, unit).size > 0) return true;
    if (unit.actionUsed) return false;
    if (unit.id === 'moses' && state.selected === unit.id) {
        return (['split', 'fire', 'close', 'encourage'] as const).some(skill => canUse(state, skill));
    }
    return canUseRoleSkill(state, unit.id);
}

export function useSkill(state: Battle, skill: Skill) {
    if (!canUse(state, skill)) return false;
    state.skillUsed = true;
    state.units[0].actionUsed = true;
    if (skill === 'split') {
        state.split = true;
        state.status = '乾地顯現，百姓可以渡海。';
        trigger(state, 'sea');
    } else if (skill === 'fire') {
        state.fireTurns = 2;
        state.status = '火柱阻敵：西岸入口在接下來兩次敵軍階段不受埃及追兵侵擾。';
    } else if (skill === 'close') {
        closeSea(state);
    } else {
        state.units.filter(unit => distance(unit, state.units[0]) <= 3).forEach(unit => restore(unit, 0, 30));
        state.status = '摩西安撫了附近的百姓。';
    }
    return true;
}

function closeSea(state: Battle) {
    state.units[0].actionUsed = true;
    state.skillUsed = true;
    state.drowned = state.enemies.filter(unit => inCorridor(unit)).length;
    state.enemies = state.enemies.filter(unit => !inCorridor(unit));
    state.split = false;
    state.seaClosed = true;
    state.fireTurns = 0;
    state.status = `摩西合起紅海，${state.drowned} 名仍在海床上的埃及士兵被海水淹沒。`;
    trigger(state, 'sea-close');
}

export function wait(state: Battle, id: string) {
    const unit = state.units.find(candidate => candidate.id === id);
    if (!unit || !active(state) || unit.waited) return false;
    if (state.autoWaitPending === id) state.autoWaitPending = '';
    unit.waited = true;
    unit.defending = true;
    state.status = `${unit.name}待命防守，受到的傷害降低 40%。`;
    if (state.units.every(ally => ally.hp <= 0 || ally.waited)) beginEnemyPhase(state);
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
    if (state.turn >= 4 && state.turn <= 10 && (state.turn - 4) % 2 === 0 && state.spawned < ENEMY_COUNT) {
        const role = Math.floor(state.spawned / COHORT_SIZE) % 2 === 0 ? 'egyptian-foot' : 'chariot';
        const occupied = new Set(allUnits(state).map(key));
        const spawnPoints = Array.from({ length: 10 * 10 }, (_, index) => ({
            x: START.x - 5 + index % 10, y: START.y - 5 + Math.floor(index / 10)
        })).filter(p => inside(p) && distance(p, START) <= 5 && !occupied.has(key(p)) &&
            Number.isFinite(movementCost(makeUnit('preview', '', role, p), terrainAt(p))));
        spawnPoints.sort((a, b) => distance(a, START) - distance(b, START) || a.y - b.y || a.x - b.x);
        for (const p of spawnPoints.slice(0, COHORT_SIZE)) {
            const number = ++state.spawned;
            const isChariot = role === 'chariot';
            const name = isChariot ? `法老戰車兵・${number}` : `埃及步兵・${number}`;
            state.enemies.push(makeUnit(`${role}-${number}`, name, role, p));
        }
        state.status = '法老的步兵與戰車從蘭塞出發了！';
    } else {
        state.status = '敵軍階段：法老的戰車正在行動。';
    }
    state.enemyQueue = state.enemies.map(enemy => enemy.id);
}

export function respond(state: Battle, choice: 'continue' | 'rest' = 'continue') {
    const event = state.event;
    if (!event) return;
    state.event = null;
    if (event !== 'fatigue') return;
    if (choice === 'rest') {
        state.units.forEach(unit => restore(unit, 10, 35));
        beginEnemyPhase(state);
        state.status = '百姓停下休息，追兵仍在前進。';
    } else {
        state.units.filter(unit => unit.role === 'civilian').forEach(unit => { unit.morale = Math.max(0, unit.morale - 15); });
        state.hastened = true;
        state.status = '百姓驚呼追兵逼近；摩西催促眾人加快腳步，本回合移動力增加 1。';
    }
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
        const rendezvous = { x: SHORE.x - 1, y: SHORE.y };
        for (const [index, step] of paths) {
            if (step.cost > limit) continue;
            const score = distance(point(index), rendezvous) * 10 + step.cost;
            if (score < best) {
                best = score;
                goal = index;
            }
        }
    }
    const journey = route(paths, goal).filter(p => (paths.get(key(p))?.cost ?? Infinity) <= limit);
    const stop = journey[journey.length - 1];
    if (stop && distance(stop, enemy) !== 0) {
        state.motion = { id: enemy.id, path: journey };
        Object.assign(enemy, stop);
    }
    const target = state.units.filter(unit => canStrike(state, enemy, unit))
        .sort((a, b) => (attacks[a.id] ?? 0) - (attacks[b.id] ?? 0) ||
            distance(enemy, a) - distance(enemy, b))[0];
    if (!target) return;
    const contactDamage = enemy.role === 'chariot' ? CONTACT_DAMAGE.chariot : CONTACT_DAMAGE['egyptian-foot'];
    target.hp = Math.max(0, target.hp - Math.round(contactDamage *
        100 / affinity(target, terrainAt(target, state.split)) * (target.defending ? .6 : 1)));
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
    if (state.turn >= MAX_TURNS) {
        state.outcome = 'lost';
        state.status = '第 40 回合已結束，未能抵達西奈山腳。';
        return;
    }
    state.fireTurns = Math.max(0, state.fireTurns - 1);
    state.hastened = false;
    state.turn++;
    state.phase = 'player';
    state.skillUsed = false;
    state.status = '我軍階段：繼續護送百姓。';
    state.supplies = Math.max(0, state.supplies - SUPPLY_PER_TURN);
    const oasisResupply = state.units.some(unit =>
        unit.hp > 0 && terrainAt(unit, state.split) === 'oasis'
    );
    if (oasisResupply) {
        state.supplies = Math.min(SUPPLY_MAX, state.supplies + OASIS_RESUPPLY);
    }
    for (const unit of allUnits(state)) {
        unit.moved = false;
        unit.waited = false;
        unit.defending = false;
        unit.actionUsed = false;
        const terrain = terrainAt(unit, state.split);
        if (terrain === 'town' || terrain === 'oasis') restore(unit, 12, 20);
        if (!state.supplies && !isEnemy(unit)) {
            unit.morale = Math.max(0, unit.morale - STARVATION_MORALE_LOSS);
            if (unit.morale === 0) {
                unit.hp = Math.max(0, unit.hp - STARVATION_DAMAGE);
                if (unit.hp === 0) {
                    state.outcome = 'lost';
                    state.status = `${unit.name}因糧水耗盡而倒下，護送任務失敗。`;
                }
            }
        }
    }
    if (!state.supplies && !state.outcome) state.status = '糧水耗盡！士氣下降、移動力降低；請前往瑪拉或綠洲補給。';
    if (state.turn === 3 && !state.seen.has('fatigue')) trigger(state, 'fatigue');
}

export function advanceEnemyPhase(state: Battle) {
    if (state.phase !== 'enemy' || state.outcome || state.motion) return false;
    while (state.enemyIndex < state.enemyQueue.length) {
        const id = state.enemyQueue[state.enemyIndex++];
        const enemy = state.enemies.find(unit => unit.id === id && unit.hp > 0);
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

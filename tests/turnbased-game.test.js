import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
    advanceEnemyPhase, attack, attackRange, beginEnemyPhase, budget, canUse, createBattle,
    dangerRange, endPlayerTurn, findPaths, getExodusStarResults, hasAvailableAction, move, movementRange,
    movementSupplyCost, resolveEnemyPhase, respond, SUPPLY_MAX, useRoleSkill, useSkill, wait
} from '../src/exodus/battle.ts';
import {
    CORRIDOR_WIDTH, EAST_SHORE_TILES, FAR_SHORE, HEIGHT, MARAH, MAX_TURNS, SHORE, SINAI, START, WIDTH,
    atSinai,
    key, neighbors, terrainAt, terrainInfo
} from '../src/exodus/mapData.ts';
import { affinity, isEnemy, makeUnit, movementCost } from '../src/exodus/units.ts';
import { exportTerrain } from '../src/exodus/terrainPainter.ts';
import { parseMapCsv, parseScriptCsv } from '../src/exodus/scriptLoader.ts';

function ready() {
    const battle = createBattle();
    respond(battle);
    return battle;
}

function end(battle) {
    if (battle.event) respond(battle, 'continue');
    beginEnemyPhase(battle);
    resolveEnemyPhase(battle);
    if (battle.event && battle.event !== 'fatigue') respond(battle, 'comfort');
}

test('campaign snapshots drive the opening, event choices, objectives, and complete map', async () => {
    const scriptCsv = await readFile(new URL('../public/data/script.csv', import.meta.url), 'utf8');
    const mapCsv = await readFile(new URL('../public/data/map.csv', import.meta.url), 'utf8');
    assert.equal(/\?{2,}/.test(scriptCsv), false);
    assert.equal(/\?{2,}/.test(mapCsv), false);
    const definition = parseScriptCsv(scriptCsv);
    definition.map = parseMapCsv(mapCsv);

    assert.equal(definition.rules.maxTurns, 40);
    assert.equal(definition.units.length, 6);
    assert.equal(Object.values(definition.events).filter(event => event.trigger === 'opening').length, 3);
    assert.equal(definition.events.fatigue.choices.length, 2);
    assert.equal(definition.events.panic.consequences['panic:c'], 'morale:10;aaron_wait:1');
    assert.equal(definition.objectives.length, 3);
    assert.equal(Object.keys(definition.map.tiles).length, 72 * 48);
    assert.equal(definition.map.anchors.shore_west.x, 32);
    assert.equal(definition.map.meta.background_asset, '/assets/maps/exodus_hand_map.jpg');
    assert.deepEqual(definition.map.landmarks.map(landmark => landmark.name), [
        '尼羅河三角洲', '蘭塞', '以倘', '紅海', '瑪拉', '訊曠野', '西奈山'
    ]);

    const battle = createBattle(definition);
    assert.equal(battle.event, 'intro');
    respond(battle);
    assert.equal(battle.event, null);
    battle.units.forEach(unit => { unit.morale = 50; });
    battle.event = 'panic';
    respond(battle, 'panic:c');
    const aaron = battle.units.find(unit => unit.role === 'aaron');
    assert.equal(aaron.morale, 60);
    assert.equal(aaron.waited, true);
    assert.equal(aaron.actionUsed, true);
});

test('map sheet rejects unsafe background asset URLs', async () => {
    const mapCsv = await readFile(new URL('../public/data/map.csv', import.meta.url), 'utf8');
    assert.throws(
        () => parseMapCsv(mapCsv.replace('/assets/maps/exodus_hand_map.jpg', 'javascript:alert(1)')),
        /background_asset/
    );
});

test('sheet-defined tile dialogue triggers when a unit crosses its coordinate', () => {
    const battle = ready();
    battle.definition.events['test-tile'] = {
        ...battle.definition.events.sea,
        id: 'test-tile',
        trigger: 'tile:22,15',
    };
    assert.equal(move(battle, 'moses', { x: 22, y: 15 }), true);
    assert.equal(battle.event, 'test-tile');
});

test('terrain painter exports a row-major grid without changing the live terrain or miracle', () => {
    const edit = { x: 52, y: 35 };
    const crossing = { x: 40, y: 21 };
    const before = terrainAt(edit);
    const { width, height, tiles } = JSON.parse(exportTerrain(new Map([[key(edit), 'oasis']])));
    assert.equal(width, 72);
    assert.equal(height, 48);
    assert.equal(tiles.length, height);
    assert.ok(tiles.every(row => row.length === width));
    assert.deepEqual(tiles[edit.y][edit.x], { terrainType: 'oasis' });
    assert.deepEqual(tiles[crossing.y][crossing.x], { terrainType: 'parted_sea' });
    assert.equal(terrainAt(edit), before);
    assert.equal(terrainAt(crossing), 'water');
    assert.equal(terrainAt(crossing, true), 'seabed');
    assert.equal(CORRIDOR_WIDTH, 8);
});

test('stage one starts with Moses, Aaron, Miriam and three separate Israelite units', () => {
    const battle = createBattle();
    assert.deepEqual(battle.units.map(unit => unit.role),
        ['moses', 'aaron', 'miriam', 'civilian', 'civilian', 'civilian']);
    assert.equal(new Set(battle.units.map(key)).size, 6);
    assert.equal(atSinai({ x: SINAI.x + 2, y: SINAI.y }), true);
});

test('Exodus stars require the three escort-health, full-enemy, and turn-limit goals on victory', () => {
    const battle = createBattle();
    battle.outcome = 'won';
    battle.turn = 25;
    battle.spawned = 12;
    battle.enemies.length = 0;
    battle.units.filter(unit => unit.role === 'civilian').forEach(unit => { unit.hp = 56; });
    assert.deepEqual(getExodusStarResults(battle).map(star => star.earned), [true, true, true]);

    battle.units.find(unit => unit.role === 'civilian').hp = 55;
    battle.spawned = 11;
    battle.turn = 26;
    assert.deepEqual(getExodusStarResults(battle).map(star => star.earned), [false, false, false]);

    battle.units.filter(unit => unit.role === 'civilian').forEach(unit => { unit.hp = 56; });
    battle.spawned = 12;
    battle.turn = 25;
    battle.enemies.push(makeUnit('remaining-enemy', '追兵', 'egyptian-foot', { x: 13, y: 9 }));
    assert.equal(getExodusStarResults(battle)[1].earned, false);

    battle.enemies.length = 0;
    battle.outcome = 'lost';
    assert.deepEqual(getExodusStarResults(battle).map(star => star.earned), [false, false, false]);
});

test('weighted movement passes through allies but not enemies, impassable or out-of-bounds tiles', () => {
    const battle = ready();
    const [moses, front] = battle.units;
    assert.equal(movementRange(battle, moses).get(key({ x: 22, y: 15 }))?.cost, 2);
    assert.equal(move(battle, moses.id, front), false);
    assert.equal(move(battle, moses.id, { x: WIDTH, y: HEIGHT }), false);
    assert.equal(move(battle, moses.id, { x: 12, y: 8 }), false);
    assert.equal(move(battle, moses.id, { x: 22, y: 15 }), true);
    assert.equal(battle.autoWaitPending, moses.id);
    assert.equal(hasAvailableAction(battle, moses), false);
    battle.enemies.push(makeUnit('adjacent-enemy', '相鄰敵兵', 'egyptian-foot', { x: 23, y: 15 }));
    assert.equal(hasAvailableAction(battle, moses), true);
    assert.equal(move(battle, moses.id, { x: 23, y: 15 }), false);

    const chariot = makeUnit('chariot', '戰車', 'chariot', { x: 27, y: 20 });
    const foot = makeUnit('foot', '步兵', 'egyptian-foot', { x: 28, y: 20 });
    battle.enemies.push(chariot);
    assert.equal(isEnemy(foot), true);
    assert.equal(findPaths(battle, chariot, 6).get(key({ x: 29, y: 20 }))?.cost, 6);
    assert.equal(movementCost(chariot, 'road'), 1);
    assert.equal(movementCost(foot, 'sand'), 2);
});

test('rough terrain spends supplies, while a dry route slows movement and causes starvation defeat before turn 40', () => {
    const rough = ready();
    const moses = rough.units[0];
    rough.units.slice(1).forEach((unit, index) => Object.assign(unit, { x: 59, y: 34 + index }));
    Object.assign(moses, { x: 22, y: 13 });
    const paths = movementRange(rough, moses);
    const sandTile = { x: 23, y: 13 };
    assert.equal(terrainAt(sandTile), 'sand');
    assert.equal(movementSupplyCost(rough, moses, paths, key(sandTile)), 1);
    const suppliesBefore = rough.supplies;
    assert.equal(move(rough, moses.id, sandTile), true);
    assert.equal(rough.supplies, suppliesBefore - 1);

    const dry = ready();
    dry.turn = 11;
    dry.supplies = 0;
    dry.enemies = [];
    const civilian = dry.units.find(unit => unit.role === 'civilian');
    const fullSupplyBudget = budget({ ...dry, supplies: SUPPLY_MAX }, civilian);
    end(dry);
    assert.equal(civilian.morale, 85);
    assert.equal(budget(dry, civilian), fullSupplyBudget - 1);
    while (!dry.outcome && dry.turn < MAX_TURNS) end(dry);
    assert.equal(dry.outcome, 'lost');
    assert.match(dry.status, /糧水耗盡/);
    assert.ok(dry.turn < MAX_TURNS, 'a team left without resupply should fail before the turn cap');
});

test('Mara and an occupied oasis restore supplies before starvation penalties apply', () => {
    const mara = ready();
    const moses = mara.units[0];
    mara.supplies = 1;
    mara.units.slice(1).forEach((unit, index) => Object.assign(unit, { x: 59, y: 34 + index }));
    Object.assign(moses, { x: 40, y: 23 });
    assert.equal(move(mara, moses.id, { x: 41, y: 23 }), true);
    assert.equal(mara.supplies, SUPPLY_MAX);
    assert.equal(mara.event, 'marah');

    const oasis = ready();
    oasis.turn = 11;
    oasis.supplies = 2;
    oasis.enemies = [];
    Object.assign(oasis.units[0], { x: 45, y: 27, morale: 100 });
    end(oasis);
    assert.equal(oasis.supplies, 6);
    assert.equal(oasis.units[0].morale, 100);
});

test('civilians attack in a cross, special characters attack diagonally, and every ally can wait', () => {
    const battle = ready();
    const [moses, aaron, miriam, civilian] = battle.units;
    Object.assign(aaron, { x: 22, y: 18, moved: true });
    Object.assign(civilian, { x: 20, y: 15, moved: true });
    const diagonal = makeUnit('diagonal', '斜角敵兵', 'egyptian-foot', { x: 23, y: 19 });
    const civilianDiagonal = makeUnit('civilian-diagonal', '斜角敵兵二', 'egyptian-foot', { x: 21, y: 16 });
    battle.enemies.push(diagonal, civilianDiagonal);
    battle.selected = aaron.id;
    assert.equal(attackRange(battle, aaron).has(key(diagonal)), true);
    assert.equal(attackRange(battle, civilian).has(key(civilianDiagonal)), false);
    assert.equal(attack(battle, aaron.id, diagonal.id), true);
    assert.ok(diagonal.hp < 90);
    assert.equal(attack(battle, aaron.id, civilianDiagonal.id), false);

    const support = ready();
    const [supportMoses, supportAaron, supportMiriam] = support.units;
    supportAaron.hp = 50;
    support.selected = supportAaron.id;
    assert.equal(hasAvailableAction(support, supportAaron), true);
    assert.equal(useRoleSkill(support, supportAaron.id), 'aaron-prayer');
    assert.equal(supportAaron.hp, 74);
    assert.equal(supportAaron.actionUsed, true);

    supportMiriam.morale = 60;
    support.selected = supportMiriam.id;
    assert.equal(useRoleSkill(support, supportMiriam.id), 'miriam-song');
    assert.equal(supportMiriam.morale, 85);
    for (const unit of support.units) assert.equal(wait(support, unit.id), true);
    assert.equal(support.phase, 'enemy');
    assert.ok(support.units.every(unit => unit.waited && unit.defending));
    assert.equal(wait(support, supportMoses.id), false);
});

test('ending the player turn puts every living ally on defense', () => {
    const battle = ready();
    battle.units[2].hp = 0;
    assert.equal(endPlayerTurn(battle), true);
    assert.equal(battle.phase, 'enemy');
    assert.ok(battle.units.filter(unit => unit.hp > 0).every(unit => unit.waited && unit.defending));
    assert.equal(battle.units[2].waited, false);
    assert.equal(endPlayerTurn(battle), false);
});

test('enemy phase advances one focused unit at a time and waits for its movement', () => {
    const battle = ready();
    battle.units.forEach(unit => { unit.hp = 5000; });
    battle.turn = 4;
    beginEnemyPhase(battle);
    assert.equal(battle.enemyQueue.length, 3);
    const first = battle.enemyQueue[0];
    const second = battle.enemyQueue[1];

    assert.equal(advanceEnemyPhase(battle), true);
    assert.equal(battle.focusId, first);
    assert.equal(battle.enemyIndex, 1);
    if (!battle.motion) battle.motion = { id: first, path: [{ ...battle.enemies[0] }, { ...battle.enemies[0] }] };
    assert.equal(advanceEnemyPhase(battle), false);
    assert.equal(battle.focusId, first);

    battle.motion = null;
    assert.equal(advanceEnemyPhase(battle), true);
    assert.equal(battle.focusId, second);
    assert.equal(battle.enemyIndex, 2);
    resolveEnemyPhase(battle);
    assert.equal(battle.phase, 'player');
});

test('waiting reduces enemy contact damage by forty percent', () => {
    const battle = ready();
    const moses = battle.units[0];
    battle.units.slice(1).forEach((unit, index) => Object.assign(unit, { hp: 0, x: 30 + index, y: 25 }));
    Object.assign(moses, { x: 27, y: 23 });
    moses.defending = true;
    battle.enemies.push(makeUnit('adjacent-foot', '近身步兵', 'egyptian-foot', { x: 28, y: 23 }));
    beginEnemyPhase(battle);
    const expectedDamage = Math.round(12 * 100 / affinity(moses, terrainAt(moses, battle.split)) * .6);

    resolveEnemyPhase(battle);
    assert.equal(moses.hp, 100 - expectedDamage);
});

test('Moses opens an eight-tile crossing and fire blocks pursuers for two enemy phases', () => {
    const battle = ready();
    const [moses] = battle.units;
    assert.equal(useSkill(battle, 'split'), false);
    Object.assign(moses, SHORE);
    const firstSeabed = { x: 33, y: 20 };
    assert.equal(movementRange(battle, moses).has(key(firstSeabed)), false);
    assert.equal(useSkill(battle, 'split'), true);
    assert.equal(battle.event, 'sea');
    respond(battle);
    assert.equal(movementRange(battle, moses).has(key(firstSeabed)), true);
    assert.deepEqual([19, 20, 21, 22].map(y => terrainAt({ x: 35, y }, battle.split)), ['water', 'seabed', 'seabed', 'water']);
    assert.equal(useSkill(battle, 'fire'), false);

    end(battle);
    const enemy = makeUnit('chariot', '戰車', 'chariot', { x: 31, y: 20 });
    battle.enemies.push(enemy);
    assert.equal(useSkill(battle, 'fire'), true);
    assert.equal(dangerRange(battle).has(key(SHORE)), false);
    assert.equal(findPaths(battle, enemy, 6).has(key(firstSeabed)), false);
    end(battle);
    assert.equal(battle.fireTurns, 1);
    assert.equal(moses.hp, 100);
    respond(battle);
    end(battle);
    assert.equal(battle.fireTurns, 0);
});

test('the Red Sea closes only from the far shore after the whole party crosses, drowning soldiers on the seabed', () => {
    const battle = ready();
    const moses = battle.units[0];
    Object.assign(moses, SHORE);
    assert.equal(useSkill(battle, 'split'), true);
    respond(battle);
    Object.assign(moses, FAR_SHORE);
    end(battle);
    assert.equal(canUse(battle, 'close'), false);

    battle.units.slice(1).forEach((unit, index) => Object.assign(unit, { x: 42 + index, y: 23 }));
    battle.enemies.push(
        makeUnit('foot-sea', '埃及步兵', 'egyptian-foot', { x: 36, y: 20 }),
        makeUnit('chariot-sea', '埃及戰車', 'chariot', { x: 40, y: 21 }),
        makeUnit('foot-land', '岸上步兵', 'egyptian-foot', { x: 42, y: 24 })
    );
    assert.equal(canUse(battle, 'close'), true);
    assert.equal(useSkill(battle, 'close'), true);
    assert.equal(battle.event, 'sea-close');
    assert.equal(battle.drowned, 2);
    assert.deepEqual(battle.enemies.map(unit => unit.id), ['foot-land']);
    assert.equal(battle.split, false);
    assert.equal(battle.seaClosed, true);
    assert.equal(terrainAt({ x: 36, y: 20 }, battle.split), 'water');
    assert.equal(useSkill(battle, 'split'), false);
    assert.ok(EAST_SHORE_TILES.every(tile => tile.x === FAR_SHORE.x));
});

test('the Red Sea closes automatically when Moses waits at the marked east-bank tile for the last escort', () => {
    const battle = ready();
    const moses = battle.units[0];
    battle.split = true;
    Object.assign(moses, FAR_SHORE);
    battle.units.slice(1, 5).forEach((unit, index) => Object.assign(unit, { x: 43 + index, y: 23 }));
    Object.assign(battle.units[5], { x: 40, y: 20 });
    battle.enemies.push(makeUnit('sea-foot', '海床步兵', 'egyptian-foot', { x: 36, y: 20 }));

    assert.equal(move(battle, battle.units[5].id, { x: 42, y: 20 }), true);
    assert.equal(battle.event, 'sea-close');
    assert.equal(battle.seaClosed, true);
    assert.equal(battle.drowned, 1);
    assert.equal(battle.enemies.length, 0);
});

test('fatigue choice either commits the turn or lowers civilian morale; Moses can rally nearby units', () => {
    const battle = ready();
    end(battle);
    end(battle);
    assert.equal(battle.event, 'fatigue');
    const rest = structuredClone(battle);
    const person = rest.units.find(unit => unit.role === 'civilian');
    person.morale = 40;
    respond(rest, 'rest');
    assert.equal(rest.phase, 'enemy');
    assert.equal(person.morale, 75);
    resolveEnemyPhase(rest);
    assert.equal(rest.turn, 4);

    respond(battle, 'continue');
    assert.equal(battle.phase, 'player');
    assert.equal(battle.units.find(unit => unit.role === 'civilian').morale, 85);
    assert.equal(budget(battle, battle.units.find(unit => unit.role === 'civilian')), 5);
    assert.equal(useSkill(battle, 'encourage'), true);
    assert.equal(battle.units.find(unit => unit.role === 'civilian').morale, 100);
});

test('Egypt sends twelve reinforcements in mixed foot-soldier and chariot cohorts after turn three', () => {
    const battle = ready();
    battle.units.forEach(unit => { unit.hp = 5000; });
    battle.turn = 4;
    for (let phase = 0; phase < 7; phase++) {
        battle.units.forEach(unit => { unit.hp = 5000; unit.morale = 100; });
        end(battle);
    }
    assert.equal(battle.spawned, 12);
    assert.equal(battle.enemies.length, 12);
    assert.equal(battle.enemies.filter(unit => unit.role === 'egyptian-foot').length, 6);
    assert.equal(battle.enemies.filter(unit => unit.role === 'chariot').length, 6);
    assert.equal(battle.enemies.every(unit => isEnemy(unit)), true);
});

test('a fallen escort unit or the end of turn 40 ends the mission', () => {
    const battle = ready();
    const [moses] = battle.units;
    moses.hp = 1;
    battle.enemies.push(makeUnit('chariot', '戰車', 'chariot', { x: START.x, y: START.y + 1 }));
    end(battle);
    assert.equal(battle.outcome, 'lost');
    assert.equal(moses.hp, 0);

    const timed = ready();
    timed.turn = MAX_TURNS;
    end(timed);
    assert.equal(timed.turn, MAX_TURNS);
    assert.equal(timed.outcome, 'lost');
    assert.match(timed.status, /第 40 回合/);
});

test('wilderness outcrops block movement but keep the route to Sinai connected', () => {
    let outcrops = 0;
    for (let y = 0; y < HEIGHT; y++) {
        for (let x = 0; x < WIDTH; x++) {
            if (terrainAt({ x, y }) === 'outcrop') outcrops++;
        }
    }
    assert.ok(outcrops >= 40, `expected at least 40 outcrops, got ${outcrops}`);
    assert.equal(movementCost(makeUnit('t', 't', 'civilian', START), 'outcrop'), Infinity);

    const visited = new Set([key(START)]);
    const queue = [START];
    while (queue.length > 0) {
        const current = queue.shift();
        for (const next of neighbors(current)) {
            const idx = key(next);
            if (visited.has(idx)) continue;
            if (!Number.isFinite(terrainInfo[terrainAt(next, true)].cost)) continue;
            visited.add(idx);
            queue.push(next);
        }
    }
    assert.ok(visited.has(key(MARAH)), 'route from START to MARAH should remain connected');
    assert.ok(visited.has(key(SINAI)), 'route from START to SINAI should remain connected');
});


import { project, unproject, TILT } from '../src/exodus/projection.ts';
test('2.5D projection round-trips and compresses y only', () => {
    for (const [wx, wy] of [[0, 0], [640, 384], [1536, 1024], [123, 987]]) {
        const proj = project(wx, wy, TILT);
        assert.equal(proj.x, wx);
        const back = unproject(proj.x, proj.y, TILT);
        assert.ok(Math.abs(back.x - wx) < 1e-9 && Math.abs(back.y - wy) < 1e-9);
    }
    assert.equal(project(0, 100, 1).y, 100); // 俯視模式等價現行畫面
});

test('incident cards trigger by condition and choices apply consequences', () => {
    const battle = ready();
    battle.turn = 6; battle.lastEventTurn = 0; battle.supplies = 3;
    battle.enemies.push(makeUnit('egyptian-foot-99', '埃及步兵', 'egyptian-foot',
        { x: battle.units[3].x + 3, y: battle.units[3].y }));
    beginEnemyPhase(battle); resolveEnemyPhase(battle);
    assert.equal(battle.event, 'panic');
    battle.units[3].morale = 50;
    const moraleBefore = battle.units[3].morale;
    respond(battle, 'comfort');
    assert.equal(battle.event, null);
    assert.equal(battle.eventFlags.panic, 'comfort');
    assert.ok(battle.units[3].morale > moraleBefore);
    // 不連續兩回合觸發
    battle.supplies = 2;
    beginEnemyPhase(battle); resolveEnemyPhase(battle);
    assert.notEqual(battle.event, 'thirst');
});

test('skills cost SP and waiting restores it', () => {
    const battle = ready();
    const moses = battle.units[0];
    Object.assign(moses, SHORE);
    assert.equal(moses.sp, 100);
    assert.equal(useSkill(battle, 'split'), true);
    assert.equal(moses.sp, 70);
    respond(battle);
    const poor = ready();
    poor.units[0].sp = 5;
    Object.assign(poor.units[0], SHORE);
    assert.equal(useSkill(poor, 'split'), false);
    assert.equal(wait(poor, poor.units[0].id, true), false); // SP 不足不可防禦
    wait(poor, poor.units[0].id, false);
    assert.equal(poor.units[0].sp, 10);
    const guard = ready();
    wait(guard, guard.units[0].id, true);
    assert.equal(guard.units[0].sp, 90);
    assert.equal(guard.units[0].defending, true);
});

test('enemies never stack on the same tile', () => {
    const battle = ready();
    battle.turn = 4;
    for (let phase = 0; phase < 8; phase++) {
        battle.units.forEach(unit => { unit.hp = 5000; unit.morale = 100; });
        end(battle);
        const positions = battle.enemies.map(key);
        assert.equal(new Set(positions).size, positions.length);
    }
});

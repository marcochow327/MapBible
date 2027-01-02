import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
    advanceEnemyPhase,
    attack,
    attackRange,
    beginEnemyPhase,
    budget,
    canUse,
    createBattle,
    dangerRange,
    endPlayerTurn,
    findPaths,
    getExodusStarResults,
    hasAvailableAction,
    move,
    movementRange,
    movementSupplyCost,
    resolveEnemyPhase,
    respond,
    SUPPLY_MAX,
    useRoleSkill,
    useSkill,
    wait,
} from '../src/exodus/battle.ts';
import { CORRIDOR_WIDTH, EAST_SHORE_TILES, FAR_SHORE, HEIGHT, MARAH, MAX_TURNS, SHORE, SINAI, START, WIDTH, atGoal, atSinai, key, neighbors, terrainAt, terrainInfo } from '../src/exodus/mapData.ts';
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
    assert.throws(() => parseScriptCsv(scriptCsv, 'exodus_2'), /No rows found/);
    assert.throws(() => parseScriptCsv(scriptCsv.replace('condition:low_supply;min_turn=4;max_supplies=3', 'condition:low_supply;min_turn=4;unknown=3')), /Unsupported trigger parameter/);
    assert.throws(() => parseScriptCsv(scriptCsv.replace('condition:low_supply;min_turn=4;max_supplies=3', 'condition:low_supply;min_turn=4')), /Missing trigger parameters/);
    definition.map = parseMapCsv(mapCsv);

    assert.equal(definition.rules.maxTurns, 40);
    assert.equal(definition.rules.eventCooldownTurns, 2);
    assert.equal(definition.units.length, 6);
    assert.equal(Object.values(definition.events).filter(event => event.trigger === 'opening').length, 3);
    assert.equal(definition.events.fatigue.choices.length, 2);
    assert.equal(definition.events.panic.trigger, 'condition:enemy_near;min_turn=5;radius=8;require_split=false');
    assert.equal(definition.events.bitter_water.trigger, 'after:after_close_1');
    assert.equal(definition.events.bitter_water.consequences['bitter_water:a'], 'supply:1');
    assert.equal(definition.events.marah.trigger, 'after:bitter_water');
    assert.equal(definition.events.marah.automaticConsequences, 'hp:25;morale:20;supplies:12');
    assert.equal(definition.events.panic.consequences['panic:c'], 'morale:10;aaron_wait:1');
    assert.equal(definition.objectives.length, 3);
    assert.equal(Object.keys(definition.map.tiles).length, 72 * 48);
    assert.equal(definition.map.anchors.shore_west.x, 32);
    assert.deepEqual(definition.map.anchors.goal, definition.map.anchors.sinai);
    assert.equal(definition.map.meta.background_asset, '/assets/maps/exodus_hand_map.jpg');
    assert.deepEqual(
        definition.map.landmarks.map(landmark => landmark.name),
        ['尼羅河三角洲', '蘭塞', '以倘', '紅海', '瑪拉', '訊曠野', '西奈山']
    );

    const battle = createBattle(definition);
    assert.equal(battle.event, 'intro');
    respond(battle);
    assert.equal(battle.event, null);
    battle.units.forEach(unit => {
        unit.morale = 50;
    });
    battle.event = 'panic';
    respond(battle, 'panic:c');
    const aaron = battle.units.find(unit => unit.role === 'aaron');
    assert.equal(aaron.morale, 60);
    assert.equal(aaron.waited, true);
    assert.equal(aaron.actionUsed, true);
});

test('Sinai journey uses the Jordan east-bank goal and sheet-defined story events', async () => {
    const scriptCsv = await readFile(new URL('../public/data/script.csv', import.meta.url), 'utf8');
    const mapCsv = await readFile(new URL('../public/data/map.csv', import.meta.url), 'utf8');
    const definition = parseScriptCsv(scriptCsv, 'exodus_long');
    definition.map = parseMapCsv(mapCsv, 'exodus_long');

    assert.equal(definition.rules.battleName, '出埃及記');
    assert.equal(definition.rules.enemyTotalCount, 0);
    assert.deepEqual(definition.map.anchors.start, { x: 51, y: 34 });
    assert.deepEqual(definition.map.anchors.goal, { x: 63, y: 42 });
    assert.equal(definition.map.meta.goal_name, '摩押平原（約但河東）');
    assert.equal(definition.map.meta.sea_crossing.toLowerCase(), 'false');
    assert.equal(definition.map.meta.background_asset, '/assets/maps/exodus_hand_map.jpg');
    assert.equal(definition.events.golden_calf.trigger, 'tile:53,36');
    assert.equal(definition.events.rock_water.trigger, 'tile:58,40');
    assert.equal(definition.events.bronze_serpent.trigger, 'after:rock_water');
    assert.equal(definition.events.moab_plains.trigger, 'near:goal;radius=2');
    assert.deepEqual(definition.objectives.map(objective => objective.trigger), [
        'people_health',
        'turn_limit',
        'win',
    ]);
    assert.equal(atGoal(definition.map.anchors.goal, definition.map), true);
    assert.equal(atGoal(definition.map.anchors.sinai, definition.map), false);

    const battle = createBattle(definition);
    assert.ok(findPaths(battle, battle.units[0], 200).has(key(definition.map.anchors.goal)));
    respond(battle);
    battle.units[0].x = definition.map.anchors.shore_west.x;
    battle.units[0].y = definition.map.anchors.shore_west.y;
    assert.equal(canUse(battle, 'split'), false);
});

test('Marah story events follow Red Sea closure and use Script-defined effects', async () => {
    const scriptCsv = await readFile(new URL('../public/data/script.csv', import.meta.url), 'utf8');
    const mapCsv = await readFile(new URL('../public/data/map.csv', import.meta.url), 'utf8');
    const definition = parseScriptCsv(scriptCsv);
    definition.map = parseMapCsv(mapCsv);
    definition.events.thirst.trigger = 'condition:low_supply;min_turn=4;max_supplies=4';

    const conditionBattle = createBattle(definition);
    respond(conditionBattle);
    conditionBattle.turn = 3;
    conditionBattle.lastEventTurn = 0;
    conditionBattle.supplies = 6;
    conditionBattle.enemies = [];
    beginEnemyPhase(conditionBattle);
    resolveEnemyPhase(conditionBattle);
    assert.equal(conditionBattle.turn, 4);
    assert.equal(conditionBattle.supplies, 4);
    assert.equal(conditionBattle.event, 'thirst');

    const marahBattle = createBattle(definition);
    respond(marahBattle);
    marahBattle.split = true;
    marahBattle.supplies = 1;
    marahBattle.units.slice(1).forEach((unit, index) => Object.assign(unit, { x: 43 + index, y: 23 }));
    Object.assign(marahBattle.units[0], { ...definition.map.anchors.shore_east, hp: 50, morale: 50 });
    assert.equal(useSkill(marahBattle, 'close'), true);
    assert.equal(marahBattle.event, 'sea-close');
    respond(marahBattle);
    assert.equal(marahBattle.event, 'after_close_1');
    respond(marahBattle);
    assert.equal(marahBattle.event, 'bitter_water');
    respond(marahBattle, 'bitter_water:a');
    assert.equal(marahBattle.event, 'marah');
    assert.equal(marahBattle.supplies, definition.rules.supplyMax);
    assert.equal(marahBattle.units[0].hp, 75);
    assert.equal(marahBattle.units[0].morale, 70);
});

test('map sheet rejects unsafe background asset URLs', async () => {
    const mapCsv = await readFile(new URL('../public/data/map.csv', import.meta.url), 'utf8');
    assert.throws(() => parseMapCsv(mapCsv.replace('/assets/maps/exodus_hand_map.jpg', 'javascript:alert(1)')), /background_asset/);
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
    assert.deepEqual(
        battle.units.map(unit => unit.role),
        ['moses', 'aaron', 'miriam', 'civilian', 'civilian', 'civilian']
    );
    assert.equal(new Set(battle.units.map(key)).size, 6);
    assert.equal(atSinai({ x: SINAI.x + 2, y: SINAI.y }), true);
});

test('Exodus stars require the three escort-health, full-enemy, and turn-limit goals on victory', () => {
    const battle = createBattle();
    battle.outcome = 'won';
    battle.turn = 25;
    battle.spawned = 12;
    battle.enemies.length = 0;
    battle.units
        .filter(unit => unit.role === 'civilian')
        .forEach(unit => {
            unit.hp = 56;
        });
    assert.deepEqual(
        getExodusStarResults(battle).map(star => star.earned),
        [true, true, true]
    );

    battle.units.find(unit => unit.role === 'civilian').hp = 55;
    battle.spawned = 11;
    battle.turn = 26;
    assert.deepEqual(
        getExodusStarResults(battle).map(star => star.earned),
        [false, false, false]
    );

    battle.units
        .filter(unit => unit.role === 'civilian')
        .forEach(unit => {
            unit.hp = 56;
        });
    battle.spawned = 12;
    battle.turn = 25;
    battle.enemies.push(makeUnit('remaining-enemy', '追兵', 'egyptian-foot', { x: 13, y: 9 }));
    assert.equal(getExodusStarResults(battle)[1].earned, false);

    battle.enemies.length = 0;
    battle.outcome = 'lost';
    assert.deepEqual(
        getExodusStarResults(battle).map(star => star.earned),
        [false, false, false]
    );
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
    const civilianDiagonal = makeUnit('civilian-diagonal', '斜角敵兵二', 'egyptian-foot', {
        x: 21,
        y: 16,
    });
    battle.enemies.push(diagonal, civilianDiagonal);
    battle.selected = aaron.id;
    assert.equal(attackRange(battle, aaron).has(key(diagonal)), true);
    assert.equal(attackRange(battle, civilian).has(key(civilianDiagonal)), false);
    assert.equal(attack(battle, aaron.id, diagonal.id), true);
    assert.ok(diagonal.hp < 90);
    assert.deepEqual(battle.attackFx.to, { x: diagonal.x, y: diagonal.y });
    assert.equal(attack(battle, aaron.id, civilianDiagonal.id), false);

    const support = ready();
    const [supportMoses, supportAaron, supportMiriam] = support.units;
    supportAaron.hp = 50;
    support.selected = supportAaron.id;
    assert.equal(hasAvailableAction(support, supportAaron), true);
    assert.equal(useRoleSkill(support, supportAaron.id), 'aaron-prayer');
    assert.equal(support.visualFx.kind, 'holy');
    assert.equal(supportAaron.hp, 74);
    assert.equal(supportAaron.actionUsed, true);

    supportMiriam.morale = 60;
    support.selected = supportMiriam.id;
    assert.equal(useRoleSkill(support, supportMiriam.id), 'miriam-song');
    assert.equal(support.visualFx.kind, 'holy');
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
    battle.units.forEach(unit => {
        unit.hp = 5000;
    });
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
    const expectedDamage = Math.round(((12 * 100) / affinity(moses, terrainAt(moses, battle.split))) * 0.6);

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
    assert.equal(battle.visualFx.kind, 'water');
    assert.equal(battle.event, 'sea');
    respond(battle);
    assert.equal(movementRange(battle, moses).has(key(firstSeabed)), true);
    assert.deepEqual(
        [19, 20, 21, 22].map(y => terrainAt({ x: 35, y }, battle.split)),
        ['water', 'seabed', 'seabed', 'water']
    );
    assert.equal(useSkill(battle, 'fire'), false);

    end(battle);
    const enemy = makeUnit('chariot', '戰車', 'chariot', { x: 31, y: 20 });
    battle.enemies.push(enemy);
    assert.equal(useSkill(battle, 'fire'), true);
    assert.equal(battle.visualFx.kind, 'fire');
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
    assert.equal(battle.visualFx.kind, 'water');
    assert.equal(battle.event, 'sea-close');
    assert.equal(battle.drowned, 2);
    assert.deepEqual(
        battle.enemies.map(unit => unit.id),
        ['foot-land']
    );
    assert.equal(battle.split, false);
    assert.equal(battle.seaClosed, true);
    assert.equal(terrainAt({ x: 36, y: 20 }, battle.split), 'water');
    assert.equal(useSkill(battle, 'split'), false);
    assert.ok(EAST_SHORE_TILES.every(tile => tile.x === FAR_SHORE.x));
});

test('walking Moses onto the far-shore cell leaves Red Sea closure to the player skill', () => {
    const battle = ready();
    const moses = battle.units[0];
    battle.split = true;
    battle.units.slice(1).forEach((unit, index) => Object.assign(unit, { x: 43 + index, y: 23 }));
    Object.assign(moses, { x: FAR_SHORE.x + 1, y: FAR_SHORE.y });
    battle.enemies.push(makeUnit('sea-foot', '海床步兵', 'egyptian-foot', { x: 36, y: 20 }));

    assert.equal(move(battle, moses.id, FAR_SHORE), true);
    assert.equal(battle.split, true);
    assert.equal(battle.seaClosed, false);
    assert.equal(battle.enemies.length, 1);
    assert.equal(canUse(battle, 'close'), true);

    assert.equal(useSkill(battle, 'close'), true);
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
    assert.equal(
        budget(
            battle,
            battle.units.find(unit => unit.role === 'civilian')
        ),
        5
    );
    assert.equal(useSkill(battle, 'encourage'), true);
    assert.equal(battle.visualFx.kind, 'holy');
    assert.equal(battle.units.find(unit => unit.role === 'civilian').morale, 100);
});

test('Egypt sends twelve reinforcements in mixed foot-soldier and chariot cohorts after turn three', () => {
    const battle = ready();
    battle.units.forEach(unit => {
        unit.hp = 5000;
    });
    battle.turn = 4;
    for (let phase = 0; phase < 7; phase++) {
        battle.units.forEach(unit => {
            unit.hp = 5000;
            unit.morale = 100;
        });
        end(battle);
    }
    assert.equal(battle.spawned, 12);
    assert.equal(battle.enemies.length, 12);
    assert.equal(battle.enemies.filter(unit => unit.role === 'egyptian-foot').length, 6);
    assert.equal(battle.enemies.filter(unit => unit.role === 'chariot').length, 6);
    assert.equal(
        battle.enemies.every(unit => isEnemy(unit)),
        true
    );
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
    for (const [wx, wy] of [
        [0, 0],
        [640, 384],
        [1536, 1024],
        [123, 987],
    ]) {
        const proj = project(wx, wy, TILT);
        assert.equal(proj.x, wx);
        const back = unproject(proj.x, proj.y, TILT);
        assert.ok(Math.abs(back.x - wx) < 1e-9 && Math.abs(back.y - wy) < 1e-9);
    }
    assert.equal(project(0, 100, 1).y, 100); // 俯視模式等價現行畫面
});

test('incident cards trigger by condition and choices apply consequences', () => {
    const battle = ready();
    battle.turn = 6;
    battle.lastEventTurn = 0;
    battle.supplies = 3;
    battle.enemies.push(
        makeUnit('egyptian-foot-99', '埃及步兵', 'egyptian-foot', {
            x: battle.units[3].x + 3,
            y: battle.units[3].y,
        })
    );
    beginEnemyPhase(battle);
    resolveEnemyPhase(battle);
    assert.equal(battle.event, 'panic');
    battle.units[3].morale = 50;
    const moraleBefore = battle.units[3].morale;
    respond(battle, 'comfort');
    assert.equal(battle.event, null);
    assert.equal(battle.eventFlags.panic, 'comfort');
    assert.ok(battle.units[3].morale > moraleBefore);
    // 不連續兩回合觸發
    battle.supplies = 2;
    beginEnemyPhase(battle);
    resolveEnemyPhase(battle);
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
        battle.units.forEach(unit => {
            unit.hp = 5000;
            unit.morale = 100;
        });
        end(battle);
        const positions = battle.enemies.map(key);
        assert.equal(new Set(positions).size, positions.length);
    }
});

test('Stage 1 campaignMeta: save/resume round-trip, incompatible version reset, difficulty & tutorial flags', async () => {
    const {
        DIFFICULTY_OPTIONS,
        SAVE_SCHEMA_VERSION,
        SAVE_STORAGE_KEY,
        clearCampaignSave,
        deserializeBattle,
        isTutorialDone,
        loadCampaignSave,
        loadDifficulty,
        markTutorialDone,
        resetTutorialDone,
        saveCampaignState,
        saveDifficulty,
        serializeBattle,
    } = await import('../src/exodus/campaignMeta.ts');

    const store = new Map();
    const mockStorage = {
        getItem: (k) => store.get(k) ?? null,
        setItem: (k, v) => { store.set(k, String(v)); },
        removeItem: (k) => { store.delete(k); },
    };

    const battle = ready();
    battle.turn = 4;
    battle.units[0].x = 25;
    assert.equal(saveCampaignState('exodus_1', battle, 'story', serializeBattle(battle), mockStorage), true);

    const loaded = loadCampaignSave('exodus_1', mockStorage);
    assert.equal(loaded.status, 'ok');
    if (loaded.status === 'ok') {
        assert.equal(loaded.payload.version, SAVE_SCHEMA_VERSION);
        assert.equal(loaded.payload.difficulty, 'story');
        const restored = deserializeBattle(loaded.payload.state, battle.definition);
        assert.equal(restored.turn, 4);
        assert.equal(restored.units[0].x, 25);
        assert.equal(restored.seen instanceof Set, true);
    }

    // Incompatible version safely resets
    mockStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify({ version: 999, battleId: 'exodus_1' }));
    const bad = loadCampaignSave('exodus_1', mockStorage);
    assert.equal(bad.status, 'incompatible');
    assert.equal(mockStorage.getItem(SAVE_STORAGE_KEY), null);

    // Difficulty defaults to standard and preserves 1.0x balance
    assert.equal(loadDifficulty(mockStorage), 'standard');
    saveDifficulty('story', mockStorage);
    assert.equal(loadDifficulty(mockStorage), 'story');
    assert.equal(DIFFICULTY_OPTIONS.story.softFail, true);
    assert.equal(DIFFICULTY_OPTIONS.story.enemyDamageMultiplier, 1.0);
    assert.equal(DIFFICULTY_OPTIONS.standard.enemyHpMultiplier, 1.0);

    // Tutorial flag
    assert.equal(isTutorialDone(mockStorage), false);
    markTutorialDone(mockStorage);
    assert.equal(isTutorialDone(mockStorage), true);
    resetTutorialDone(mockStorage);
    assert.equal(isTutorialDone(mockStorage), false);

    clearCampaignSave('exodus_1', mockStorage);
});

test('Stage 2 foilTiers & OpenFX atlas: S/A/B/normal grades and 6 compact sprite sheets', async () => {
    const { getFoilGrade } = await import('../src/exodus/foilTiers.ts');
    assert.equal(getFoilGrade('moses'), 'S');
    assert.equal(getFoilGrade('jesus'), 'S');
    assert.equal(getFoilGrade('aaron'), 'A');
    assert.equal(getFoilGrade('miriam'), 'A');
    assert.equal(getFoilGrade('caleb'), 'B');
    assert.equal(getFoilGrade('civilian'), 'normal');
    assert.equal(getFoilGrade('egyptian-foot'), 'normal');

    const fs = await import('node:fs');
    const path = await import('node:path');
    const atlas = JSON.parse(fs.readFileSync(path.resolve('public/assets/openfx/atlas.json'), 'utf8'));
    assert.equal(atlas.source, 'selimagirel/OpenFX (MIT)');
    const expected = ['fire-pillar', 'water-splash', 'blessing-light', 'slash-impact', 'heal-prayer', 'level-rally'];
    let totalBytes = 0;
    for (const id of expected) {
        const meta = atlas.effects[id];
        assert.ok(meta, `Missing OpenFX effect ${id}`);
        const p = path.resolve('public/assets/openfx', meta.file);
        assert.ok(fs.existsSync(p), `Missing OpenFX sheet ${meta.file}`);
        totalBytes += fs.statSync(p).size;
    }
    assert.ok(totalBytes < 40 * 1024, `OpenFX sheets should stay compact (<40KB), got ${totalBytes}`);
});


test('Item 2 Story Mode: 0.72 water wall, pixelStyle A-E, optional SP/ranking toggles, pixelfx retained, sharp labels', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const hdMapSrc = fs.readFileSync(path.resolve('src/exodus/hdMap.ts'), 'utf8');
    assert.match(hdMapSrc, /TILE \* 0\.72/);
    assert.doesNotMatch(hdMapSrc, /TILE \* 1\.15/);

    const { DEFAULT_PIXEL_STYLE, PIXEL_STYLE_ORDER, PIXEL_STYLES } = await import('../src/exodus/pixelStyle.ts');
    assert.equal(DEFAULT_PIXEL_STYLE, 'A');
    assert.deepEqual(PIXEL_STYLE_ORDER, ['A', 'B', 'C', 'D', 'E']);
    for (const id of PIXEL_STYLE_ORDER) {
        assert.ok(PIXEL_STYLES[id]?.label);
    }

    const { loadSpBalanceMode, loadShowRanking, loadPixelStyle } = await import('../src/exodus/campaignMeta.ts');
    assert.equal(loadPixelStyle(null), 'A');
    assert.equal(loadSpBalanceMode(null), 'classic');
    assert.equal(loadShowRanking(null), false);

    assert.ok(fs.existsSync(path.resolve('src/exodus/pixelfx.ts')));
    assert.ok(fs.existsSync(path.resolve('src/exodus/pixelfx/src/fx/fire/flame-pillar.js')));
    assert.ok(fs.existsSync(path.resolve('src/exodus/pixelfx/src/fx/holy/blessing.js')));
    assert.ok(fs.existsSync(path.resolve('src/exodus/pixelfx/src/fx/impacts/hit-spark.js')));
    assert.ok(fs.existsSync(path.resolve('src/exodus/pixelfx/src/fx/water/splash.js')));

    const canvasSrc = fs.readFileSync(path.resolve('src/exodus/GameCanvas.tsx'), 'utf8');
    assert.match(canvasSrc, /ctx\.filter = 'none';\s*const usedRects/);
});

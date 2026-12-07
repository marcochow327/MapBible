import test from 'node:test';
import assert from 'node:assert/strict';
import {
    createZionBattleState,
    endZionBattleTurn,
    getZionBattleTerrain,
    getZionMissionObjectiveProgress,
    moveZionBattleUnit,
    splitZionBattleSea,
    ZION_BATTLE_MAX_TURNS
} from '../src/zion-turnbased-game.js';

test('Exodus battle opens a traversable sea corridor only after Moses splits the sea', () => {
    const state = createZionBattleState();
    assert.equal(getZionBattleTerrain(8, 4, state.seaSplit), 'sea');
    assert.equal(splitZionBattleSea(state).ok, true);
    assert.equal(getZionBattleTerrain(8, 4, state.seaSplit), 'crossing');
    assert.equal(getZionBattleTerrain(9, 3, state.seaSplit), 'flame');
    assert.equal(moveZionBattleUnit(state, 'moses', 7, 4).ok, false);

    endZionBattleTurn(state);
    assert.equal(moveZionBattleUnit(state, 'israelites-two', 8, 4).ok, true);
});

test('mission objectives track sea passage, Sinai arrivals, and the final outcome', () => {
    const state = createZionBattleState();
    assert.deepEqual(getZionMissionObjectiveProgress(state), {
        seaSplit: false,
        arrivedUnits: 0,
        completed: false,
        failed: false
    });

    splitZionBattleSea(state);
    state.units[0].x = 13;
    state.units[0].y = 6;
    assert.deepEqual(getZionMissionObjectiveProgress(state), {
        seaSplit: true,
        arrivedUnits: 1,
        completed: false,
        failed: false
    });

    state.outcome = 'won';
    assert.equal(getZionMissionObjectiveProgress(state).completed, true);
});

test('battle units can only move to an unoccupied adjacent walkable cell once per turn', () => {
    const state = createZionBattleState();
    assert.equal(moveZionBattleUnit(state, 'moses', 6, 2).ok, false);
    assert.equal(moveZionBattleUnit(state, 'moses', 6, 3).ok, true);
    assert.equal(moveZionBattleUnit(state, 'moses', 7, 4).ok, false);
    assert.equal(moveZionBattleUnit(state, 'israelites-one', 3, 4).ok, true);
});

test('all three units can finish in separate Sinai foothill cells', () => {
    const state = createZionBattleState();
    state.units[0].x = 13;
    state.units[0].y = 5;
    state.units[1].x = 13;
    state.units[1].y = 7;
    state.units[2].x = 13;
    state.units[2].y = 8;

    const result = moveZionBattleUnit(state, 'moses', 13, 6);
    assert.equal(result.ok, true);
    assert.equal(state.outcome, 'won');
});

test('a complete route to Sinai is achievable while the pursuit alternates movement turns', () => {
    const state = createZionBattleState();
    const itinerary = [
        [
            { id: 'israelites-one', x: 3, y: 4 },
            { id: 'israelites-two', x: 8, y: 4 }
        ],
        [
            { id: 'moses', x: 7, y: 4 },
            { id: 'israelites-one', x: 4, y: 4 },
            { id: 'israelites-two', x: 9, y: 4 }
        ],
        [
            { id: 'moses', x: 8, y: 4 },
            { id: 'israelites-one', x: 5, y: 4 },
            { id: 'israelites-two', x: 10, y: 4 }
        ],
        [
            { id: 'moses', x: 9, y: 4 },
            { id: 'israelites-one', x: 6, y: 4 },
            { id: 'israelites-two', x: 11, y: 4 }
        ],
        [
            { id: 'moses', x: 10, y: 4 },
            { id: 'israelites-one', x: 7, y: 4 },
            { id: 'israelites-two', x: 12, y: 4 }
        ],
        [
            { id: 'moses', x: 11, y: 4 },
            { id: 'israelites-one', x: 8, y: 4 },
            { id: 'israelites-two', x: 13, y: 4 }
        ],
        [
            { id: 'moses', x: 12, y: 4 },
            { id: 'israelites-one', x: 9, y: 4 },
            { id: 'israelites-two', x: 13, y: 5 }
        ],
        [
            { id: 'moses', x: 13, y: 4 },
            { id: 'israelites-one', x: 10, y: 4 },
            { id: 'israelites-two', x: 13, y: 6 }
        ],
        [
            { id: 'moses', x: 13, y: 5 },
            { id: 'israelites-one', x: 11, y: 4 },
            { id: 'israelites-two', x: 13, y: 7 }
        ],
        [
            { id: 'moses', x: 13, y: 6 },
            { id: 'israelites-one', x: 12, y: 4 },
            { id: 'israelites-two', x: 13, y: 8 }
        ],
        [
            { id: 'moses', x: 13, y: 7 },
            { id: 'israelites-one', x: 13, y: 4 }
        ],
        [
            { id: 'israelites-one', x: 13, y: 5 }
        ],
        [
            { id: 'israelites-one', x: 13, y: 6 }
        ]
    ];

    assert.equal(splitZionBattleSea(state).ok, true);
    for (const actions of itinerary) {
        for (const action of actions) {
            assert.equal(moveZionBattleUnit(state, action.id, action.x, action.y).ok, true);
        }
        endZionBattleTurn(state);
    }
    assert.equal(state.outcome, 'won');
    assert.equal(state.turn, 13);
});

test('the campaign ends at the advertised 40-turn limit', () => {
    const state = createZionBattleState();
    state.enemies = [];
    for (let turn = 0; turn < ZION_BATTLE_MAX_TURNS; turn += 1) {
        endZionBattleTurn(state);
    }
    assert.equal(state.turn, ZION_BATTLE_MAX_TURNS);
    assert.equal(state.outcome, 'lost');
    assert.match(state.status, /第 40 回合/);
});


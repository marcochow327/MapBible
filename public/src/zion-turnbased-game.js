export const ZION_BATTLE_WIDTH = 16;
export const ZION_BATTLE_HEIGHT = 9;
export const ZION_BATTLE_MAX_TURNS = 40;

const DESTINATION = { x: 13, minY: 6, maxY: 8 };
const TERRAIN_LABELS = new Map([
    ['0,0', '尼羅河三角洲'],
    ['1,4', '蘭塞'],
    ['6,4', '以倘'],
    ['10,1', '紅海'],
    ['13,4', '瑪拉'],
    ['13,6', '訊曠野'],
    ['14,7', '西奈山']
]);

export function getZionBattleTerrain(x, y, seaSplit = false) {
    if ((x === 2 && y === 0) || (x === 2 && y === 1) || (x === 3 && y === 1) || (x === 3 && y === 2)) {
        return 'river';
    }
    if (x >= 8 && x <= 12) {
        if (y === 4) return seaSplit ? 'crossing' : 'sea';
        if (seaSplit && (y === 3 || y === 5)) return 'flame';
        return 'sea';
    }
    if (x >= 14 && x <= 15 && y >= 6 && y <= 8) return 'mountain';
    if (x <= 3 && y <= 2) return 'delta';
    if (y === 4 && x <= 7) return x === 1 ? 'town' : 'path';
    if ((x === 13 && y === 4) || (x === 13 && y >= 5 && y <= 8)) return x === 13 && y === 4 ? 'town' : 'path';
    return 'desert';
}

export function createZionBattleState() {
    return {
        turn: 1,
        seaSplit: false,
        selectedUnitId: 'moses',
        actedUnitIds: new Set(),
        morale: 3,
        status: '摩西已抵達以倘。分開紅海，為百姓開路。',
        outcome: null,
        units: [
            { id: 'moses', name: '摩西', symbol: '🧔🏻‍♂️', kind: 'ally', x: 6, y: 4 },
            { id: 'israelites-one', name: '以色列民・前隊', symbol: '👥', kind: 'ally', x: 2, y: 4 },
            { id: 'israelites-two', name: '以色列民・後隊', symbol: '👥', kind: 'ally', x: 7, y: 4 }
        ],
        enemies: [
            { id: 'egyptian-chariot', name: '埃及追兵', symbol: '🐎', kind: 'enemy', x: 3, y: 2 }
        ]
    };
}

export function getZionMissionObjectiveProgress(state) {
    const arrivedUnits = state.units.filter(unit =>
        unit.x === DESTINATION.x && unit.y >= DESTINATION.minY && unit.y <= DESTINATION.maxY
    ).length;
    return {
        seaSplit: state.seaSplit,
        arrivedUnits,
        completed: state.outcome === 'won',
        failed: state.outcome === 'lost'
    };
}

function isUnitTurnAvailable(state, unit) {
    return unit.kind === 'ally' && !state.actedUnitIds.has(unit.id);
}

function isWalkable(state, x, y) {
    const terrain = getZionBattleTerrain(x, y, state.seaSplit);
    return terrain !== 'sea' && terrain !== 'river' && terrain !== 'mountain' && terrain !== 'flame';
}

export function moveZionBattleUnit(state, unitId, x, y) {
    const unit = state.units.find(candidate => candidate.id === unitId);
    if (!unit || state.outcome) return { ok: false, reason: '目前無法移動這支部隊。' };
    if (!isUnitTurnAvailable(state, unit)) return { ok: false, reason: `${unit.name}本回合已行動。` };
    if (Math.abs(unit.x - x) + Math.abs(unit.y - y) !== 1) {
        return { ok: false, reason: '每次只能移動到相鄰格。' };
    }
    if (!isWalkable(state, x, y)) return { ok: false, reason: '前方是水域或山地，無法通行。' };
    if (state.units.some(other => other.id !== unit.id && other.x === x && other.y === y)) {
        return { ok: false, reason: '該格已有友軍，請選擇其他相鄰格。' };
    }

    unit.x = x;
    unit.y = y;
    state.actedUnitIds.add(unit.id);
    state.status = `${unit.name}前進一格。`;
    if (state.units.every(ally => ally.x === DESTINATION.x && ally.y >= DESTINATION.minY && ally.y <= DESTINATION.maxY)) {
        state.outcome = 'won';
        state.status = '全隊平安抵達西奈山腳！第一關完成。';
    }
    return { ok: true };
}

export function splitZionBattleSea(state) {
    const moses = state.units.find(unit => unit.id === 'moses');
    if (state.outcome || state.seaSplit) return { ok: false, reason: '紅海已經分開。' };
    if (!moses || Math.abs(moses.x - 7) > 1 || moses.y !== 4) {
        return { ok: false, reason: '請先帶摩西走到紅海西岸。' };
    }
    if (!isUnitTurnAvailable(state, moses)) return { ok: false, reason: '摩西本回合已行動。' };
    state.seaSplit = true;
    state.actedUnitIds.add(moses.id);
    state.status = '紅海分開，乾地顯現；火光守護通道，百姓可以前進。';
    return { ok: true };
}

function advanceEgyptianChariot(state) {
    const chariot = state.enemies[0];
    if (!chariot || state.outcome) return;
    if (state.turn % 2 !== 0) {
        state.status = '埃及追兵正在整隊，百姓可繼續前進。';
        return;
    }
    const pursuitPath = [
        { x: 3, y: 3 }, { x: 4, y: 3 }, { x: 5, y: 3 },
        { x: 6, y: 3 }, { x: 7, y: 3 }, { x: 7, y: 4 }
    ];
    if (state.seaSplit) {
        pursuitPath.push(
            { x: 8, y: 4 }, { x: 9, y: 4 }, { x: 10, y: 4 },
            { x: 11, y: 4 }, { x: 12, y: 4 }
        );
    }
    const nextPoint = pursuitPath[chariot.pathIndex || 0];
    if (nextPoint && !state.units.some(unit => unit.x === nextPoint.x && unit.y === nextPoint.y)) {
        chariot.x = nextPoint.x;
        chariot.y = nextPoint.y;
        chariot.pathIndex = (chariot.pathIndex || 0) + 1;
    }
    const threatened = state.units.find(unit =>
        Math.abs(unit.x - chariot.x) + Math.abs(unit.y - chariot.y) <= 1
    );
    if (threatened) {
        state.morale = Math.max(0, state.morale - 1);
        state.status = `埃及追兵逼近${threatened.name}！士氣 ${state.morale}/3。`;
        if (state.morale === 0) {
            state.outcome = 'lost';
            state.status = '隊伍士氣耗盡，戰役失敗。重新整隊再試一次。';
        }
    } else {
        state.status = '埃及追兵向紅海逼近，帶領隊伍繼續前進。';
    }
}

export function endZionBattleTurn(state) {
    if (state.outcome) return;
    advanceEgyptianChariot(state);
    if (state.outcome) return;
    if (state.turn === ZION_BATTLE_MAX_TURNS) {
        state.outcome = 'lost';
        state.status = '已到達第 40 回合，尚未抵達西奈山腳。重新整隊再試一次。';
        return;
    }
    state.turn += 1;
    state.actedUnitIds.clear();
}

function createMapCell(x, y, state) {
    const cell = document.createElement('button');
    const terrain = getZionBattleTerrain(x, y, state.seaSplit);
    const unit = state.units.find(candidate => candidate.x === x && candidate.y === y);
    const enemy = state.enemies.find(candidate => candidate.x === x && candidate.y === y);
    const label = TERRAIN_LABELS.get(`${x},${y}`);
    cell.type = 'button';
    cell.className = `zion-battle-cell terrain-${terrain}`;
    cell.dataset.x = String(x);
    cell.dataset.y = String(y);
    cell.setAttribute('role', 'gridcell');
    cell.setAttribute('aria-label', [
        label,
        unit?.name,
        enemy?.name,
        terrain === 'sea' ? '紅海' : '',
        terrain === 'flame' ? '火光屏障' : '',
        terrain === 'mountain' ? '山地' : ''
    ].filter(Boolean).join('，') || '曠野地形');

    if (label) {
        const terrainLabel = document.createElement('span');
        terrainLabel.className = 'zion-battle-terrain-label';
        terrainLabel.textContent = label;
        cell.appendChild(terrainLabel);
    }
    if (terrain === 'flame') {
        const fire = document.createElement('span');
        fire.className = 'zion-battle-fire';
        fire.setAttribute('aria-hidden', 'true');
        fire.textContent = '🔥';
        cell.appendChild(fire);
    }
    if (terrain === 'mountain') {
        const peak = document.createElement('span');
        peak.className = 'zion-battle-peak';
        peak.setAttribute('aria-hidden', 'true');
        peak.textContent = '▲';
        cell.appendChild(peak);
    }
    if (unit || enemy) {
        const token = document.createElement('span');
        token.className = `zion-battle-unit ${unit ? 'is-ally' : 'is-enemy'}${unit?.id === state.selectedUnitId ? ' is-selected' : ''}`;
        token.setAttribute('aria-hidden', 'true');
        token.textContent = (unit || enemy).symbol;
        cell.appendChild(token);
        if (unit?.id === state.selectedUnitId) cell.classList.add('is-selected-cell');
    }
    if (state.selectedUnitId && unit?.id !== state.selectedUnitId) {
        const selected = state.units.find(candidate => candidate.id === state.selectedUnitId);
        if (selected && Math.abs(selected.x - x) + Math.abs(selected.y - y) === 1 && isUnitTurnAvailable(state, selected) && isWalkable(state, x, y) && !state.units.some(other => other.x === x && other.y === y)) {
            cell.classList.add('is-reachable');
        }
    }
    return cell;
}

function renderMinimap(container, state) {
    container.replaceChildren();
    container.style.setProperty('--map-columns', String(ZION_BATTLE_WIDTH));
    for (let y = 0; y < ZION_BATTLE_HEIGHT; y += 1) {
        for (let x = 0; x < ZION_BATTLE_WIDTH; x += 1) {
            const point = document.createElement('span');
            const terrain = getZionBattleTerrain(x, y, state.seaSplit);
            point.className = `zion-minimap-cell terrain-${terrain}`;
            if (state.units.some(unit => unit.x === x && unit.y === y)) point.classList.add('is-ally');
            if (state.enemies.some(enemy => enemy.x === x && enemy.y === y)) point.classList.add('is-enemy');
            container.appendChild(point);
        }
    }
}

function initializeZionBattle() {
    const launchButton = document.getElementById('zionCampaignLaunch');
    const storyMode = document.getElementById('zionStoryMode');
    const campaign = document.getElementById('zionExodusCampaign');
    const panel = document.getElementById('zionPanelMinigames');
    const grid = document.getElementById('zionBattleGrid');
    if (!launchButton || !storyMode || !campaign || !panel || !grid) return;

    let state = createZionBattleState();
    const status = document.getElementById('zionBattleStatus');
    const turn = document.getElementById('zionBattleTurn');
    const splitButton = document.getElementById('zionSplitSea');
    const endTurnButton = document.getElementById('zionEndTurn');
    const restartButton = document.getElementById('zionBattleRestart');
    const minimap = document.getElementById('zionBattleMinimap');
    const objectivesButton = document.getElementById('zionMissionObjectivesBtn');
    const objectivesPanel = document.getElementById('zionMissionObjectives');

    const setObjectivesVisibility = visible => {
        if (!objectivesButton || !objectivesPanel) return;
        objectivesPanel.hidden = !visible;
        objectivesButton.classList.toggle('is-active', visible);
        objectivesButton.setAttribute('aria-expanded', String(visible));
    };

    const render = () => {
        grid.replaceChildren();
        for (let y = 0; y < ZION_BATTLE_HEIGHT; y += 1) {
            for (let x = 0; x < ZION_BATTLE_WIDTH; x += 1) {
                grid.appendChild(createMapCell(x, y, state));
            }
        }
        renderMinimap(minimap, state);
        if (status) status.textContent = `${state.status} 士氣 ${state.morale}/3。`;
        if (turn) turn.textContent = `回合 ${state.turn}/${ZION_BATTLE_MAX_TURNS}`;
        if (splitButton) splitButton.disabled = state.seaSplit || state.outcome !== null || !isUnitTurnAvailable(state, state.units[0]) || Math.abs(state.units[0].x - 7) > 1 || state.units[0].y !== 4;
        if (endTurnButton) endTurnButton.disabled = Boolean(state.outcome);
        if (restartButton) restartButton.hidden = !state.outcome;
        campaign.classList.toggle('has-result', Boolean(state.outcome));

        const objectiveProgress = getZionMissionObjectiveProgress(state);
        const updateObjective = (itemId, statusId, completed, statusText, failed = false) => {
            const item = document.getElementById(itemId);
            const statusTextElement = document.getElementById(statusId);
            if (item) {
                item.classList.toggle('is-complete', completed);
                item.classList.toggle('is-failed', failed);
            }
            if (statusTextElement) statusTextElement.textContent = statusText;
        };
        updateObjective(
            'zionObjectiveSplitSea',
            'zionObjectiveSplitSeaStatus',
            objectiveProgress.seaSplit,
            objectiveProgress.seaSplit ? '已完成' : '待完成'
        );
        updateObjective(
            'zionObjectiveReachSinai',
            'zionObjectiveReachSinaiStatus',
            objectiveProgress.arrivedUnits === state.units.length,
            `${objectiveProgress.arrivedUnits} / ${state.units.length}`
        );
        updateObjective(
            'zionObjectiveFinish',
            'zionObjectiveFinishStatus',
            objectiveProgress.completed,
            objectiveProgress.completed ? '已完成' : objectiveProgress.failed ? '未達成' : '待完成',
            objectiveProgress.failed
        );
    };

    objectivesButton?.addEventListener('click', () => {
        if (objectivesPanel) setObjectivesVisibility(objectivesPanel.hidden);
    });
    document.getElementById('zionMissionObjectivesClose')?.addEventListener('click', () => {
        setObjectivesVisibility(false);
    });
    launchButton.addEventListener('click', () => {
        storyMode.hidden = true;
        campaign.hidden = false;
        panel.classList.add('is-campaign-active');
        render();
        grid.querySelector('.zion-battle-cell')?.focus({ preventScroll: true });
    });
    document.getElementById('zionCampaignBack')?.addEventListener('click', () => {
        campaign.hidden = true;
        storyMode.hidden = false;
        panel.classList.remove('is-campaign-active');
    });
    splitButton?.addEventListener('click', () => {
        const result = splitZionBattleSea(state);
        if (!result.ok) state.status = result.reason;
        render();
    });
    endTurnButton?.addEventListener('click', () => {
        endZionBattleTurn(state);
        render();
    });
    restartButton?.addEventListener('click', () => {
        state = createZionBattleState();
        render();
        grid.querySelector('.zion-battle-cell')?.focus({ preventScroll: true });
    });
    document.getElementById('zionBattleReadVerse')?.addEventListener('click', () => {
        if (typeof window.openBibleWithVerse === 'function') {
            window.openBibleWithVerse('出埃及記 14:21-22');
        }
    });
    grid.addEventListener('click', event => {
        const cell = event.target.closest('.zion-battle-cell');
        if (!cell) return;
        const x = Number(cell.dataset.x);
        const y = Number(cell.dataset.y);
        const unit = state.units.find(candidate => candidate.x === x && candidate.y === y);
        if (unit) {
            state.selectedUnitId = unit.id;
            state.status = `${unit.name}已選取。點擊相鄰格移動。`;
        } else {
            const result = moveZionBattleUnit(state, state.selectedUnitId, x, y);
            if (!result.ok) state.status = result.reason;
        }
        render();
    });
    render();
}

if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initializeZionBattle, { once: true });
    } else {
        initializeZionBattle();
    }
}

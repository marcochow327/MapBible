import { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { GameCanvas } from './GameCanvas.tsx';
import { Dialogue, HUD } from './HUD.tsx';
import {
    attack, attackRange, canUse, createBattle, dangerRange, getZionMissionObjectiveProgress,
    move, movementRange, resolveEnemyPhase, respond, useRoleSkill, useSkill, wait, type Battle, type Skill
} from './battle.ts';
import { atShore, distance, HEIGHT, inCorridor, key, point, same, WIDTH, type Point } from './mapData.ts';
import './campaign.css';

type Config = { back: () => void; readVerse: (reference: string) => boolean };

function Campaign({ visible, back, readVerse }: Config & { visible: boolean }) {
    const [state, setState] = useState(createBattle);
    const [grid, setGrid] = useState(true);
    const [fast, setFast] = useState(false);
    const [showDanger, setShowDanger] = useState(true);
    const [preview, setPreview] = useState<Skill | null>(null);
    const selected = state.units.find(unit => unit.id === state.selected);
    const opponent = state.enemies.find(unit => unit.id === state.opponent);
    const range = useMemo(() => movementRange(state, selected), [state, selected]);
    const attacks = useMemo(() => attackRange(state, selected), [state, selected]);
    const danger = useMemo(() => showDanger ? dangerRange(state) : new Set<number>(), [showDanger, state]);
    const skillRange = useMemo(() => {
        const range = new Set<number>();
        if (preview && canUse(state, preview)) {
            const affects = preview === 'split' || preview === 'close' ? inCorridor : preview === 'fire' ? atShore :
                (p: Point) => distance(state.units[0], p) <= 3;
            for (let index = 0; index < WIDTH * HEIGHT; index++) if (affects(point(index))) range.add(index);
        }
        return range;
    }, [preview, state]);
    const update = (action: (next: Battle) => void) => {
        setState(current => {
            if (current.motion) return current;
            const next = structuredClone(current);
            next.motion = null;
            action(next);
            return next;
        });
    };

    useEffect(() => {
        const motion = state.motion;
        if (!motion) return;
        const timer = setTimeout(() => {
            setState(current => {
                if (current.motion !== motion) return current;
                const next = structuredClone(current);
                next.motion = null;
                return next;
            });
        }, motion.path.length * (fast ? 50 : 150) + 60);
        return () => clearTimeout(timer);
    }, [state.motion, fast]);

    useEffect(() => {
        const progress = getZionMissionObjectiveProgress(state);
        const objectives: [string, boolean, string, boolean?][] = [
            ['zionObjectiveSplitSea', progress.seaSplit, progress.seaSplit ? '已完成' : '待完成'],
            ['zionObjectiveReachSinai', progress.arrivedUnits === state.units.length, `${progress.arrivedUnits} / ${state.units.length}`],
            ['zionObjectiveFinish', progress.completed, progress.completed ? '已完成' : progress.failed ? '未達成' : '待完成', progress.failed]
        ];
        for (const [id, complete, label, failed] of objectives) {
            const item = document.getElementById(id);
            const status = document.getElementById(`${id}Status`);
            item?.classList.toggle('is-complete', complete);
            item?.classList.toggle('is-failed', Boolean(failed));
            if (status) status.textContent = label;
        }
    }, [state]);

    useEffect(() => {
        if (!visible || state.phase !== 'enemy' || state.outcome) return;
        const timer = setTimeout(() => {
            setState(current => {
                const next = structuredClone(current);
                next.motion = null;
                resolveEnemyPhase(next);
                return next;
            });
        }, fast ? 140 : 500);
        return () => clearTimeout(timer);
    }, [visible, state.phase, state.outcome, fast]);

    function activate(p: Point) {
        update(next => {
            if (next.event || next.phase !== 'player' || next.outcome || next.motion) return;
            const friend = next.units.find(unit => same(unit, p));
            const enemy = next.enemies.find(unit => same(unit, p));
            if (friend) {
                next.selected = friend.id;
                next.opponent = '';
                next.status = `${friend.name}已選取。點選藍色方格移動。`;
            } else if (enemy) {
                if (attackRange(next, next.units.find(unit => unit.id === next.selected)).has(key(enemy))) {
                    attack(next, next.selected, enemy.id);
                } else {
                    next.opponent = enemy.id;
                    next.status = `正在查看${enemy.name}。`;
                }
            } else if (move(next, next.selected, p)) next.opponent = '';
        });
    }

    return <>
        <HUD state={state} selected={selected} opponent={opponent} fast={fast} grid={grid} showDanger={showDanger}
            toggleFast={() => setFast(value => !value)} toggleGrid={() => setGrid(value => !value)}
            toggleDanger={() => setShowDanger(value => !value)}
            preview={setPreview}
            select={id => update(next => { next.selected = id; next.opponent = ''; })}
            inspect={id => update(next => { next.opponent = id; })}
            skill={skill => update(next => { if (!useSkill(next, skill)) next.status = '目前無法使用這項技能。'; })}
            roleSkill={id => update(next => { if (!useRoleSkill(next, id)) next.status = '目前無法使用這項技能。'; })}
            wait={id => update(next => { if (!wait(next, id)) next.status = '目前無法待命。'; })}
            restart={() => setState(createBattle())} back={back}>
            <GameCanvas state={state} paths={range} attacks={attacks} danger={danger} skillRange={skillRange}
                grid={grid} fast={fast} activate={activate} />
        </HUD>
        <Dialogue event={state.event} visible={visible} choose={choice => update(next => respond(next, choice))} readVerse={readVerse} />
    </>;
}

export function mountCampaign(host: HTMLElement, config: Config) {
    const root = createRoot(host);
    return (visible: boolean) => root.render(<Campaign {...config} visible={visible} />);
}

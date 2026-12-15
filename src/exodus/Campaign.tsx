import { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { GameCanvas } from './GameCanvas.tsx';
import { Dialogue, HUD } from './HUD.tsx';
import {
  advanceEnemyPhase,
  attack,
  attackRange,
  canUse,
  createBattle,
  dangerRange,
  endPlayerTurn,
  getZionMissionObjectiveProgress,
  hasAvailableAction,
  move,
  movementRange,
  respond,
  useRoleSkill,
  useSkill,
  wait,
  type Battle,
  type Skill,
} from './battle.ts';
import {
  atShore,
  distance,
  HEIGHT,
  inCorridor,
  key,
  point,
  same,
  WIDTH,
  type Point,
} from './mapData.ts';
import { loadBattleScript, type StageDefinition } from './scriptLoader.ts';
import './campaign.css';
import type { ViewMode } from './projection.ts';

type Config = { back: () => void; readVerse: (reference: string) => boolean };

function CampaignRuntime({
  visible,
  back,
  readVerse,
  definition,
}: Config & { visible: boolean; definition: StageDefinition }) {
  const [state, setState] = useState(() => createBattle(definition));
  const [grid, setGrid] = useState(true);
  const [fast, setFast] = useState(false);
  const [showDanger, setShowDanger] = useState(true);
  const [autoMove, setAutoMove] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>('tilt');
  const [inspected, setInspected] = useState<Point | null>(null);
  const [preview, setPreview] = useState<Skill | null>(null);
  const pendingWait = useRef('');
  const historyRef = useRef<Battle[]>([]);
  const lastTurnRef = useRef(state.turn);
  if (lastTurnRef.current !== state.turn) {
    lastTurnRef.current = state.turn;
    historyRef.current = [];
  }
  const selected = state.units.find((unit) => unit.id === state.selected);
  const opponent = state.enemies.find((unit) => unit.id === state.opponent);
  const range = useMemo(() => movementRange(state, selected), [state, selected]);
  const attacks = useMemo(() => attackRange(state, selected), [state, selected]);
  const danger = useMemo(
    () => (showDanger ? dangerRange(state) : new Set<number>()),
    [showDanger, state]
  );
  const skillRange = useMemo(() => {
    const range = new Set<number>();
    if (preview && canUse(state, preview)) {
      const affects =
        preview === 'split' || preview === 'close'
          ? (p: Point) => inCorridor(p, state.definition.map)
          : preview === 'fire'
            ? (p: Point) => atShore(p, state.definition.map)
            : (p: Point) => distance(state.units[0], p) <= 3;
      for (let index = 0; index < WIDTH * HEIGHT; index++)
        if (affects(point(index))) range.add(index);
    }
    return range;
  }, [preview, state]);
  const update = (action: (next: Battle) => void, recordHistory = true) => {
    setState((current) => {
      if (current.motion) return current;
      if (recordHistory && current.phase === 'player' && !current.outcome && !current.event) {
        const snap = structuredClone(current);
        snap.motion = null;
        snap.autoWaitPending = '';
        historyRef.current.push(snap);
      }
      const next = structuredClone(current);
      next.motion = null;
      action(next);
      return next;
    });
  };

  useEffect(() => {
    const motion = state.motion;
    if (!motion) return;
    const timer = setTimeout(
      () => {
        setState((current) => {
          if (current.motion !== motion) return current;
          const next = structuredClone(current);
          next.motion = null;
          return next;
        });
      },
      motion.path.length * (fast ? 50 : 150) + 60
    );
    return () => clearTimeout(timer);
  }, [state.motion, fast]);

  useEffect(() => {
    if (!visible || state.motion || state.event || state.phase !== 'player' || state.outcome)
      return;
    const queuedWait = pendingWait.current;
    const id = queuedWait || state.autoWaitPending;
    if (!id) return;
    const unit = state.units.find((candidate) => candidate.id === id);
    if (!unit) {
      pendingWait.current = '';
      return;
    }
    if (!queuedWait && hasAvailableAction(state, unit)) {
      setState((current) => {
        if (current.motion || current.autoWaitPending !== id) return current;
        const next = structuredClone(current);
        next.autoWaitPending = '';
        return next;
      });
      return;
    }
    pendingWait.current = '';
    update((next) => {
      if (!wait(next, id)) next.autoWaitPending = '';
    });
  }, [
    visible,
    state.motion,
    state.event,
    state.phase,
    state.outcome,
    state.autoWaitPending,
    state.units,
  ]);

  useEffect(() => {
    const progress = getZionMissionObjectiveProgress(state);
    const objectives: [string, boolean, string, boolean?][] = [
      ['zionObjectiveSplitSea', progress.seaSplit, progress.seaSplit ? '已完成' : '待完成'],
      [
        'zionObjectiveReachSinai',
        progress.arrivedUnits === state.units.length,
        `${progress.arrivedUnits} / ${state.units.length}`,
      ],
      [
        'zionObjectiveFinish',
        progress.completed,
        progress.completed ? '已完成' : progress.failed ? '未達成' : '待完成',
        progress.failed,
      ],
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
    const timer = setTimeout(
      () => {
        setState((current) => {
          if (current.phase !== 'enemy' || current.outcome || current.motion) return current;
          const next = structuredClone(current);
          advanceEnemyPhase(next);
          return next;
        });
      },
      fast ? 160 : 360
    );
    return () => clearTimeout(timer);
  }, [visible, state.phase, state.outcome, state.motion, state.enemyIndex, fast]);

  useEffect(() => {
    if (
      !autoMove ||
      !visible ||
      state.phase !== 'player' ||
      state.outcome ||
      state.event ||
      state.motion
    )
      return;
    const timer = setTimeout(
      () => {
        update((next) => {
          if (next.phase !== 'player' || next.outcome || next.event || next.motion) return;
          const actor = next.units.find((u) => u.hp > 0 && !u.waited);
          if (!actor) {
            endPlayerTurn(next);
            return;
          }
          next.selected = actor.id;
          if (!actor.moved) {
            const goal = !next.split
              ? state.definition.rules.autoGoalStage1
              : state.definition.rules.autoGoalStage2;
            const paths = movementRange(next, actor);
            let best: Point | null = null;
            let bestScore = distance(actor, goal);
            for (const idx of paths.keys()) {
              const p = point(idx);
              const d = distance(p, goal);
              if (d < bestScore) {
                bestScore = d;
                best = p;
              }
            }
            if (best && move(next, actor.id, best)) {
              if (!hasAvailableAction(next, actor)) wait(next, actor.id, false);
              return;
            }
          }
          wait(next, actor.id, false);
        }, false);
      },
      fast ? 180 : 380
    );
    return () => clearTimeout(timer);
  }, [autoMove, visible, state, fast]);

  function activate(p: Point) {
    if (state.motion) {
      const movingUnit =
        state.phase === 'player' && state.units.find((unit) => unit.id === state.motion?.id);
      if (movingUnit && (same(movingUnit, p) || state.motion.path.some((tile) => same(tile, p)))) {
        pendingWait.current = movingUnit.id;
      }
      return;
    }
    update((next) => {
      if (next.event || next.phase !== 'player' || next.outcome) return;
      const friend = next.units.find((unit) => same(unit, p));
      const enemy = next.enemies.find((unit) => same(unit, p));
      if (friend) {
        if (friend.moved && !friend.waited) {
          if (!wait(next, friend.id)) next.status = '目前無法待命。';
          return;
        }
        next.selected = friend.id;
        next.opponent = '';
        next.status = `${friend.name}已選取。點選藍色方格移動。`;
      } else if (enemy) {
        if (
          attackRange(
            next,
            next.units.find((unit) => unit.id === next.selected)
          ).has(key(enemy))
        ) {
          attack(next, next.selected, enemy.id);
        } else {
          next.opponent = enemy.id;
          next.status = `正在查看${enemy.name}。`;
        }
      } else if (move(next, next.selected, p)) next.opponent = '';
      else {
        // 點選其他地形：左下角顯示地形資料，並取消已選角色的可行格
        setInspected(p);
        next.selected = '';
        next.opponent = '';
      }
    });
  }

  return (
    <>
      <HUD
        state={state}
        selected={selected}
        opponent={opponent}
        fast={fast}
        grid={grid}
        showDanger={showDanger}
        autoMove={autoMove}
        toggleAutoMove={() => setAutoMove((value) => !value)}
        toggleFast={() => setFast((value) => !value)}
        toggleGrid={() => setGrid((value) => !value)}
        toggleDanger={() => setShowDanger((value) => !value)}
        viewMode={viewMode}
        toggleView={() => setViewMode((v) => (v === 'tilt' ? 'top' : 'tilt'))}
        preview={setPreview}
        select={(id) =>
          update((next) => {
            next.selected = id;
            next.opponent = '';
          })
        }
        inspect={(id) =>
          update((next) => {
            next.opponent = id;
          })
        }
        skill={(skill) =>
          update((next) => {
            if (!useSkill(next, skill)) next.status = '目前無法使用這項技能。';
          })
        }
        roleSkill={(id) =>
          update((next) => {
            if (!useRoleSkill(next, id)) next.status = '目前無法使用這項技能。';
          })
        }
        wait={(id, defend) =>
          update((next) => {
            if (!wait(next, id, defend)) next.status = '目前無法待命。';
          })
        }
        endTurn={() => {
          historyRef.current = [];
          update((next) => {
            if (!endPlayerTurn(next)) next.status = '目前無法結束回合。';
          }, false);
        }}
        canUndo={historyRef.current.length > 0 && !state.motion && state.phase === 'player'}
        undo={() => {
          const prev = historyRef.current.pop();
          if (prev) setState(prev);
        }}
        restart={() => {
          historyRef.current = [];
          setState(createBattle(definition));
        }}
        back={back}
        inspected={inspected}
        split={state.split}
      >
        <GameCanvas
          state={state}
          paths={range}
          attacks={attacks}
          danger={danger}
          skillRange={skillRange}
          grid={grid}
          fast={fast}
          activate={activate}
          viewMode={viewMode}
        />
        {!state.event && !state.outcome && (
          <div
            key={`${state.turn}-${state.phase}`}
            className={`exodus-phase-banner ${state.phase}`}
            aria-hidden="true"
          >
            {state.phase === 'player' ? '我方行動' : '敵軍行動'}
          </div>
        )}
      </HUD>
      <Dialogue
        event={state.event}
        scenes={state.definition.events}
        fatigueMoralePenalty={state.definition.rules.fatigueMoralePenalty}
        fatigueMoveBonus={state.definition.rules.fatigueMoveBonus}
        visible={visible}
        choose={(choice) => update((next) => respond(next, choice))}
        readVerse={readVerse}
      />
    </>
  );
}

export function mountCampaign(host: HTMLElement, config: Config, definition: StageDefinition) {
  const root = createRoot(host);
  return (visible: boolean) =>
    root.render(<CampaignRuntime {...config} definition={definition} visible={visible} />);
}

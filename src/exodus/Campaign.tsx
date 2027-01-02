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
import type { StageDefinition } from './scriptLoader.ts';
import {
  clearCampaignSave,
  deserializeBattle,
  isTutorialDone,
  loadDifficulty,
  loadPixelStyle,
  loadShowRanking,
  loadSpBalanceMode,
  markTutorialDone,
  saveCampaignState,
  saveDifficulty,
  savePixelStyle,
  saveShowRanking,
  saveSpBalanceMode,
  serializeBattle,
  type Difficulty,
  type SavePayload,
  type SerializableBattle,
  type SpBalanceMode,
} from './campaignMeta.ts';
import './campaign.css';
import { PIXEL_STYLE_ORDER, type PixelStyleId } from './pixelStyle.ts';
import type { ViewMode } from './projection.ts';
import {
  loadKnowledgePoints,
  type KnowledgeCluster,
  type KnowledgePoint,
} from './knowledgePoints.ts';

type Config = { back: () => void; readVerse: (reference: string) => boolean };

function CampaignRuntime({
  visible,
  back,
  readVerse,
  definition,
  initialSave,
  initialDifficulty,
  saveNotice,
}: Config & {
  visible: boolean;
  definition: StageDefinition;
  initialSave?: SavePayload | null;
  initialDifficulty?: Difficulty;
  saveNotice?: string;
}) {
  const [state, setState] = useState<Battle>(() =>
    initialSave ? deserializeBattle(initialSave.state, definition) : createBattle(definition)
  );
  const [difficulty, setDifficultyState] = useState<Difficulty>(
    () => initialSave?.difficulty ?? initialDifficulty ?? loadDifficulty()
  );
  const [gridMode, setGridMode] = useState<'auto' | 'on' | 'off'>('auto');
  const [cardMode, setCardMode] = useState<'follow' | 'fixed'>('fixed');
  const [unitAnchor, setUnitAnchor] = useState<{ x: number; y: number; visible: boolean } | null>(
    null
  );
  const [tutorialDone, setTutorialDone] = useState(() => isTutorialDone());
  const [fast, setFast] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [showDanger, setShowDanger] = useState(true);
  const [autoMove, setAutoMove] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>('tilt');
  const [pixelStyle, setPixelStyle] = useState<PixelStyleId>(() => loadPixelStyle());
  const [spBalanceMode, setSpBalanceMode] = useState<SpBalanceMode>(() => loadSpBalanceMode());
  const [showRanking, setShowRanking] = useState<boolean>(() => loadShowRanking());
  const [showKnowledge, setShowKnowledge] = useState(true);
  const [knowledgeClusters, setKnowledgeClusters] = useState<KnowledgeCluster[]>([]);
  const [jerusalemInset, setJerusalemInset] = useState<KnowledgePoint[]>([]);
  const [activeKnowledge, setActiveKnowledge] = useState<KnowledgeCluster | null>(null);
  const [jerusalemOpen, setJerusalemOpen] = useState(false);
  useEffect(() => {
    let alive = true;
    loadKnowledgePoints()
      .then((dataset) => {
        if (!alive) return;
        setKnowledgeClusters(dataset.clusters);
        setJerusalemInset(dataset.jerusalemInset);
      })
      .catch((err) => {
        console.warn('載入知識點失敗:', err);
      });
    return () => {
      alive = false;
    };
  }, []);
  const [inspected, setInspected] = useState<Point | null>(null);
  const [preview, setPreview] = useState<Skill | null>(null);
  const pendingWait = useRef('');
  const historyRef = useRef<Battle[]>([]);
  const checkpointRef = useRef<SerializableBattle>(
    initialSave?.checkpoint ?? serializeBattle(state)
  );
  const splitCheckpointCapturedRef = useRef(Boolean(state.split));
  const stateRef = useRef(state);
  stateRef.current = state;
  const lastTurnRef = useRef(state.turn);
  if (lastTurnRef.current !== state.turn) {
    lastTurnRef.current = state.turn;
    historyRef.current = [];
  }
  const selected = state.units.find((unit) => unit.id === state.selected);
  const opponent = state.enemies.find((unit) => unit.id === state.opponent);
  const effectiveGrid = gridMode === 'on' || (gridMode === 'auto' && Boolean(selected));
  const setDifficulty = (next: Difficulty) => {
    setDifficultyState(next);
    saveDifficulty(next);
  };
  const cycleGridMode = () =>
    setGridMode((m) => (m === 'auto' ? 'on' : m === 'on' ? 'off' : 'auto'));
  const cyclePixelStyle = () => {
    setPixelStyle((cur) => {
      const next =
        PIXEL_STYLE_ORDER[(PIXEL_STYLE_ORDER.indexOf(cur) + 1) % PIXEL_STYLE_ORDER.length];
      savePixelStyle(next);
      return next;
    });
  };
  const toggleSpBalanceMode = () => {
    setSpBalanceMode((cur) => {
      const next = cur === 'classic' ? 'relaxed' : 'classic';
      saveSpBalanceMode(next);
      return next;
    });
  };
  const toggleShowRanking = () => {
    setShowRanking((cur) => {
      const next = !cur;
      saveShowRanking(next);
      return next;
    });
  };
  const toggleCardMode = () => setCardMode((m) => (m === 'follow' ? 'fixed' : 'follow'));
  const dismissTutorial = () => {
    markTutorialDone();
    setTutorialDone(true);
  };
  const softRetry = () => {
    historyRef.current = [];
    setState(deserializeBattle(checkpointRef.current, definition));
  };
  const onSaveAndExit = () => {
    if (!state.outcome) {
      saveCampaignState(definition.rules.battleId, state, difficulty, checkpointRef.current);
    }
    back();
  };
  const onExitWithoutSave = () => {
    clearCampaignSave(definition.rules.battleId);
    back();
  };

  useEffect(() => {
    if (!splitCheckpointCapturedRef.current && state.split) {
      splitCheckpointCapturedRef.current = true;
      checkpointRef.current = serializeBattle(state);
    }
    if (state.outcome === 'won') {
      clearCampaignSave(definition.rules.battleId);
    } else if (!state.outcome && visible) {
      saveCampaignState(definition.rules.battleId, state, difficulty, checkpointRef.current);
    }
  }, [state, difficulty, visible, definition.rules.battleId]);
  const range = useMemo(() => movementRange(state, selected), [state, selected]);
  const attacks = useMemo(() => attackRange(state, selected), [state, selected]);
  const rangeRef = useRef(range);
  rangeRef.current = range;
  const attacksRef = useRef(attacks);
  attacksRef.current = attacks;

  useEffect(() => {
    if (!(import.meta.env.DEV || import.meta.env.MODE === 'test')) return;
    const win = window as Window & {
      __exodusTestHook?: {
        getState: () => Battle;
        getMovementRangeSize: () => number;
        getAttackRangeSize: () => number;
        seedState: (patcher: (draft: Battle) => void) => void;
      };
    };
    win.__exodusTestHook = {
      getState: () => stateRef.current,
      getMovementRangeSize: () => rangeRef.current.size,
      getAttackRangeSize: () => attacksRef.current.size,
      seedState: (patcher) =>
        setState((current) => {
          const next = structuredClone(current);
          next.motion = null;
          patcher(next);
          return next;
        }),
    };
    return () => {
      delete win.__exodusTestHook;
    };
  }, []);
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
        setInspected(null);
        if (friend.moved && !friend.waited) {
          if (!wait(next, friend.id, true, spBalanceMode)) next.status = '目前無法待命。';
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
        soundEnabled={soundEnabled}
        grid={effectiveGrid}
        gridMode={gridMode}
        cycleGridMode={cycleGridMode}
        cardMode={cardMode}
        toggleCardMode={toggleCardMode}
        unitAnchor={unitAnchor}
        difficulty={difficulty}
        setDifficulty={setDifficulty}
        softRetry={softRetry}
        saveNotice={saveNotice}
        onSaveAndExit={onSaveAndExit}
        onExitWithoutSave={onExitWithoutSave}
        tutorialDone={tutorialDone}
        dismissTutorial={dismissTutorial}
        showDanger={showDanger}
        autoMove={autoMove}
        toggleAutoMove={() => setAutoMove((value) => !value)}
        toggleFast={() => setFast((value) => !value)}
        toggleSound={() => setSoundEnabled((value) => !value)}
        toggleGrid={cycleGridMode}
        toggleDanger={() => setShowDanger((value) => !value)}
        viewMode={viewMode}
        toggleView={() => setViewMode((v) => (v === 'tilt' ? 'top' : 'tilt'))}
        pixelStyle={pixelStyle}
        cyclePixelStyle={cyclePixelStyle}
        spBalanceMode={spBalanceMode}
        toggleSpBalanceMode={toggleSpBalanceMode}
        showRanking={showRanking}
        toggleShowRanking={toggleShowRanking}
        preview={setPreview}
        select={(id) => {
          setInspected(null);
          update((next) => {
            next.selected = id;
            next.opponent = '';
          });
        }}
        inspect={(id) =>
          update((next) => {
            next.opponent = id;
          })
        }
        skill={(skill) =>
          update((next) => {
            if (!useSkill(next, skill, spBalanceMode)) next.status = '目前無法使用這項技能。';
          })
        }
        roleSkill={(id) =>
          update((next) => {
            if (!useRoleSkill(next, id, spBalanceMode)) next.status = '目前無法使用這項技能。';
          })
        }
        wait={(id, defend) =>
          update((next) => {
            if (!wait(next, id, defend, spBalanceMode)) next.status = '目前無法待命。';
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
          const fresh = createBattle(definition);
          checkpointRef.current = serializeBattle(fresh);
          splitCheckpointCapturedRef.current = false;
          clearCampaignSave(definition.rules.battleId);
          setState(fresh);
        }}
        back={onSaveAndExit}
        inspected={inspected}
        split={state.split}
        showKnowledge={showKnowledge}
        toggleKnowledge={() => setShowKnowledge((v) => !v)}
        jerusalemInset={jerusalemInset}
        activeKnowledge={activeKnowledge}
        setActiveKnowledge={setActiveKnowledge}
        jerusalemOpen={jerusalemOpen}
        setJerusalemOpen={setJerusalemOpen}
        readVerse={readVerse}
      >
        <GameCanvas
          state={state}
          paths={range}
          attacks={attacks}
          danger={danger}
          skillRange={skillRange}
          grid={effectiveGrid}
          fast={fast}
          soundEnabled={soundEnabled}
          activate={activate}
          viewMode={viewMode}
          pixelStyle={pixelStyle}
          showKnowledge={showKnowledge}
          knowledgeClusters={knowledgeClusters}
          onSelectKnowledge={(cluster) => {
            if (cluster.isJerusalemHub) setJerusalemOpen(true);
            else setActiveKnowledge(cluster);
          }}
          onSelectedAnchor={setUnitAnchor}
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

export function mountCampaign(host: HTMLElement, config: Config) {
  const root = createRoot(host);
  return (
    visible: boolean,
    definition: StageDefinition,
    session: number,
    options?: {
      initialSave?: SavePayload | null;
      initialDifficulty?: Difficulty;
      saveNotice?: string;
    }
  ) =>
    root.render(
      <CampaignRuntime
        key={`${definition.rules.battleId}-${session}`}
        {...config}
        definition={definition}
        visible={visible}
        initialSave={options?.initialSave}
        initialDifficulty={options?.initialDifficulty}
        saveNotice={options?.saveNotice}
      />
    );
}

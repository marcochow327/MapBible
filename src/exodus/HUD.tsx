import { useEffect, useRef, useState, type ReactNode } from 'react';
import { events, type EventId } from './events.ts';
import { landmarks, terrainAt, terrainInfo, type Point } from './mapData.ts';
import {
  budget,
  canUse,
  canUseRoleSkill,
  getExodusStarResults,
  getZionMissionObjectiveProgress,
  skillSpCost,
  type Battle,
  type Skill,
} from './battle.ts';
import { affinity, unitStats, type Role, type Unit } from './units.ts';
import type { StageEvent } from './scriptLoader.ts';
import { DIFFICULTY_OPTIONS, type Difficulty } from './campaignMeta.ts';
import { FOIL_GRADE_LABELS, getFoilGrade } from './foilTiers.ts';
import type { KnowledgeCluster, KnowledgePoint } from './knowledgePoints.ts';
import { portrait } from './art.ts';

const PORTRAIT_PNGS: Partial<Record<Role, string>> = {
  moses: `${import.meta.env.BASE_URL}assets/images/moses.png`,
  aaron: `${import.meta.env.BASE_URL}assets/images/aaron.png`,
  miriam: `${import.meta.env.BASE_URL}assets/images/miriam.png`,
  civilian: `${import.meta.env.BASE_URL}assets/images/villager_man.png`,
  chariot: `${import.meta.env.BASE_URL}assets/images/egyptian_chariot.png`,
};

export function Portrait({ role }: { role: Role }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [imgFailed, setImgFailed] = useState(false);
  const pngUrl = PORTRAIT_PNGS[role];

  useEffect(() => {
    setImgFailed(false);
  }, [role]);

  useEffect(() => {
    if (pngUrl && !imgFailed) return;
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (ctx && canvas) portrait(ctx, role);
  }, [role, pngUrl, imgFailed]);

  if (pngUrl && !imgFailed) {
    return (
      <span
        className="exodus-portrait-wrap"
        style={{ backgroundImage: `url('${import.meta.env.BASE_URL}assets/images/bg.png')` }}
      >
        <img
          src={pngUrl}
          alt=""
          aria-hidden="true"
          className="exodus-portrait exodus-portrait-img"
          onError={() => setImgFailed(true)}
        />
      </span>
    );
  }
  return (
    <canvas ref={ref} width={160} height={176} className="exodus-portrait" aria-hidden="true" />
  );
}

function Inspector({
  unit,
  state,
  enemy = false,
}: {
  unit?: Unit;
  state: Battle;
  enemy?: boolean;
}) {
  if (!unit) return null;
  const descriptor = unitStats(state.definition, unit.role);
  const terrain = terrainAt(unit, state.split, state.definition.map);
  const foilGrade = getFoilGrade(unit.role);
  return (
    <section
      className={`exodus-inspector${enemy ? ' is-enemy' : ''}`}
      data-foil-grade={foilGrade}
      aria-label={enemy ? '敵軍部隊資料' : '友軍部隊資料'}
    >
      <Portrait role={unit.role} />
      <div className="exodus-inspector-copy">
        <div className="exodus-inspector-title-row">
          <strong>{unit.name}</strong>
          <span className="exodus-foil-badge" data-foil-grade={foilGrade}>
            {FOIL_GRADE_LABELS[foilGrade]}
          </span>
        </div>
        <small>
          {descriptor.title} · 移動力 {budget(state, unit)}
          {unit.moved && ' · 已移動'}
          {unit.waited && ' · 已待命'}
        </small>
        <small>
          {terrainInfo[terrain].name} · 相性 {affinity(unit, terrain)}%
        </small>
        <div className="exodus-vitals">
          <div className="exodus-vital-row hp">
            <span>HP</span>
            <div className="exodus-vital-bar">
              <i style={{ width: `${(unit.hp / descriptor.hp) * 100}%` }} />
            </div>
            <b>
              {unit.hp}/{descriptor.hp}
            </b>
          </div>
          <div className="exodus-vital-row sp">
            <span>SP</span>
            <div className="exodus-vital-bar">
              <i style={{ width: `${descriptor.sp ? (unit.sp / descriptor.sp) * 100 : 0}%` }} />
            </div>
            <b>
              {unit.sp}/{descriptor.sp}
            </b>
          </div>
          <div className="exodus-vital-row morale">
            <span>士氣</span>
            <div className="exodus-vital-bar">
              <i style={{ width: `${unit.morale}%` }} />
            </div>
            <b>{unit.morale}/100</b>
          </div>
        </div>
      </div>
    </section>
  );
}

type HUDProps = {
  state: Battle;
  selected?: Unit;
  opponent?: Unit;
  fast: boolean;
  soundEnabled: boolean;
  grid: boolean;
  gridMode: 'auto' | 'on' | 'off';
  cycleGridMode: () => void;
  cardMode: 'follow' | 'fixed';
  toggleCardMode: () => void;
  unitAnchor: { x: number; y: number; visible: boolean } | null;
  difficulty: Difficulty;
  setDifficulty: (next: Difficulty) => void;
  softRetry: () => void;
  saveNotice?: string;
  onSaveAndExit: () => void;
  onExitWithoutSave: () => void;
  tutorialDone: boolean;
  dismissTutorial: () => void;
  showDanger: boolean;
  autoMove: boolean;
  toggleAutoMove: () => void;
  toggleFast: () => void;
  toggleSound: () => void;
  toggleGrid: () => void;
  toggleDanger: () => void;
  viewMode: 'tilt' | 'top';
  toggleView: () => void;
  select: (id: string) => void;
  inspect: (id: string) => void;
  skill: (skill: Skill) => void;
  roleSkill: (id: string) => void;
  wait: (id: string, defend?: boolean) => void;
  endTurn: () => void;
  canUndo: boolean;
  undo: () => void;
  restart: () => void;
  back: () => void;
  inspected: Point | null;
  split: boolean;
  showKnowledge: boolean;
  toggleKnowledge: () => void;
  jerusalemInset: KnowledgePoint[];
  activeKnowledge: KnowledgeCluster | null;
  setActiveKnowledge: (cluster: KnowledgeCluster | null) => void;
  jerusalemOpen: boolean;
  setJerusalemOpen: (open: boolean) => void;
  readVerse: (reference: string) => boolean;
  preview: (skill: Skill | null) => void;
  children: ReactNode;
};

export function HUD(props: HUDProps) {
  const { state } = props;
  const goalName = state.definition.map.meta.goal_name || '西奈山腳';
  const hasSeaCrossing = state.definition.map.meta.sea_crossing?.toLowerCase() !== 'false';
  const [skillsOpen, setSkillsOpen] = useState(false);
  const [skillDesc, setSkillDesc] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [rotateDismissed, setRotateDismissed] = useState(false);
  const [panel, setPanel] = useState<'units' | 'objectives' | 'settings' | null>(null);
  const [confirmExit, setConfirmExit] = useState(false);
  const [confirmEndTurn, setConfirmEndTurn] = useState(false);
  const [directorCaption, setDirectorCaption] = useState('');
  const [introStep, setIntroStep] = useState<number>(0);
  const [jerusalemQuery, setJerusalemQuery] = useState('');

  useEffect(() => {
    const onDirector = (e: Event) => {
      const detail = (e as CustomEvent<{ active: boolean; caption: string }>).detail;
      setDirectorCaption(detail?.active ? detail.caption : '');
    };
    window.addEventListener('exodus-redsea-director', onDirector);
    return () => window.removeEventListener('exodus-redsea-director', onDirector);
  }, []);
  const introBeats = Object.values(state.definition.events)
    .filter((event) => event.trigger === 'opening')
    .sort((a, b) => (a.step ?? 0) - (b.step ?? 0))
    .map((event) => ({
      role: event.portrait,
      speaker: event.speaker,
      text: event.text,
      focus: state.units.find((unit) => unit.role === event.portrait) ?? state.units[0],
    }));
  const activeIntro =
    state.turn === 1 && !state.event && introStep < introBeats.length
      ? introBeats[introStep]
      : null;
  const advanceIntro = () => {
    const nextStep = introStep + 1;
    setIntroStep(nextStep);
    if (nextStep < introBeats.length) {
      const target = introBeats[nextStep].focus;
      if (target) {
        window.dispatchEvent(
          new CustomEvent('exodus-camera-focus', { detail: { x: target.x, y: target.y } })
        );
      }
    } else {
      window.dispatchEvent(
        new CustomEvent('exodus-shore-showcase', {
          detail: {
            shore: state.definition.map.anchors.shore_west ?? { x: 32, y: 20 },
            moses: { x: state.units[0].x, y: state.units[0].y },
          },
        })
      );
    }
  };
  const locked = Boolean(state.event || state.outcome || state.phase !== 'player' || state.motion);
  const morale = Math.round(
    state.units.reduce((sum, unit) => sum + unit.morale, 0) / state.units.length
  );
  const selected = props.selected;
  const progress = getZionMissionObjectiveProgress(state);
  const starResults = getExodusStarResults(state);
  const earnedStars = starResults.filter((star) => star.earned).length;
  const supplyState = state.supplies === 0 ? 'empty' : state.supplies <= 3 ? 'low' : 'ready';
  const phaseLabel = state.outcome
    ? state.outcome === 'won'
      ? '任務完成'
      : '任務失敗'
    : state.phase === 'player'
      ? '我軍行動'
      : '敵軍行動';
  const togglePanel = (next: 'units' | 'objectives' | 'settings') =>
    setPanel((current) => (current === next ? null : next));
  const unactedCount = state.units.filter((u) => u.hp > 0 && !u.waited).length;
  const handleEndTurnClick = () => {
    if (locked) return;
    if (unactedCount > 0) {
      setConfirmEndTurn(true);
    } else {
      props.endTurn();
    }
  };
  const handleExitClick = () => {
    if (state.outcome) {
      props.back();
    } else {
      setConfirmExit(true);
    }
  };
  const turnRatio = Math.min(1, Math.max(0, state.turn / state.definition.rules.maxTurns));
  const ringRadius = 29;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference * (1 - turnRatio);
  const gridModeLabel =
    props.gridMode === 'auto' ? '選單位顯示' : props.gridMode === 'on' ? '常駐開' : '關';
  const tutorialText =
    !props.tutorialDone && state.turn <= 3 && !state.event && !state.outcome && !activeIntro
      ? selected?.moved || state.turn >= 2
        ? '教學 3/3：摩西抵達紅海西岸可施放「分開紅海」；按右上圓形按鈕結束回合。'
        : selected
          ? '教學 2/3：點選藍色格子前進；注意沙漠與曠野會消耗糧水。'
          : '教學 1/3：點選摩西（或任意友軍）查看藍色移動範圍。'
      : null;
  return (
    <div className="exodus-tactics" data-pixel-style="A">
      {!rotateDismissed && (
        <div className="exodus-rotate-gate" role="alert" aria-live="assertive">
          <div className="exodus-rotate-phone" aria-hidden="true">
            <svg
              viewBox="0 0 64 64"
              width="64"
              height="64"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
            >
              <rect x="20" y="10" width="24" height="44" rx="4" />
              <line x1="28" y1="15" x2="36" y2="15" strokeLinecap="round" />
            </svg>
          </div>
          <p>建議將手機順時針旋轉 90° 打橫進行遊戲</p>
          <button type="button" className="exodus-primary" onClick={() => setRotateDismissed(true)}>
            確定（繼續直式遊玩）
          </button>
        </div>
      )}
      <div className="exodus-field">
        {props.children}
        {props.inspected &&
          (() => {
            const terrain = terrainAt(props.inspected, props.split, state.definition.map);
            const info = terrainInfo[terrain];
            const place = (
              state.definition.map.landmarks.length ? state.definition.map.landmarks : landmarks
            ).find((l) => l.x === props.inspected!.x && l.y === props.inspected!.y);
            const desc: Record<string, string> = {
              water: '深水，不可通行。摩西在西岸舉杖可分開紅海。',
              river: '河水，不可通行。',
              grass: '水草豐美，移動輕鬆，回復士氣。',
              sand: '沙漠，移動耗糧水，戰車更慢。',
              rock: '曠野碎石，移動耗糧水。',
              mountain: '高山，不可通行。',
              outcrop: '岩丘障礙，不可通行，可繞行。',
              road: '道路，移動輕鬆。',
              town: '城鎮，停留可回復體力士氣。',
              oasis: '綠洲，停留補給糧水並回復。',
              seabed: '分開的乾海床，盡快通過！',
            };
            return (
              <aside className="exodus-terrain-card" aria-label="地形資料">
                <strong>
                  {place ? `${place.name} · ` : ''}
                  {info.name}
                </strong>
                <span>
                  座標（{props.inspected.x + 1}, {props.inspected.y + 1}）
                </span>
                <span>
                  移動消耗：{Number.isFinite(info.cost) ? info.cost : '不可通行'}
                  {info.affinity ? ` · 地形適應 ${info.affinity}%` : ''}
                </span>
                <p>{desc[terrain]}</p>
              </aside>
            );
          })()}
        <header className="exodus-turn-card" aria-live="polite">
          <div className="exodus-turn-heading">
            <div className="exodus-menu-tab">
              <button
                type="button"
                className="exodus-menu-button"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((v) => !v)}
              >
                ☰ 選單
              </button>
              {menuOpen && (
                <nav className="exodus-menu-list" aria-label="戰役選單">
                  <button
                    type="button"
                    onClick={() => {
                      togglePanel('units');
                      setMenuOpen(false);
                    }}
                  >
                    ⚔️ 人物
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      props.back();
                    }}
                  >
                    🌍 返回主地圖
                  </button>
                  <button
                    type="button"
                    aria-pressed={props.autoMove}
                    onClick={() => {
                      props.toggleAutoMove();
                      setMenuOpen(false);
                    }}
                  >
                    🤖 自動行軍：{props.autoMove ? '開' : '關'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      togglePanel('settings');
                      setMenuOpen(false);
                    }}
                  >
                    ⚙️ 設定
                  </button>
                  {import.meta.env.DEV && (
                    <button
                      type="button"
                      onClick={() => {
                        window.dispatchEvent(new CustomEvent('exodus-toggle-painter'));
                        setMenuOpen(false);
                      }}
                    >
                      🖌️ 地形編輯
                    </button>
                  )}
                </nav>
              )}
            </div>
            <span className="exodus-turn-title">
              <small>{state.definition.rules.battleName}</small>
              <strong id="zionBattleTurn">
                回合 {state.turn}/{state.definition.rules.maxTurns}
              </strong>
            </span>
            <span className={`exodus-phase is-${state.outcome ?? state.phase}`}>{phaseLabel}</span>
          </div>
          <span className="exodus-turn-track" aria-hidden="true">
            <span style={{ width: `${(state.turn / state.definition.rules.maxTurns) * 100}%` }} />
          </span>
          <div className="exodus-battle-meters">
            <div className="exodus-morale-meter" aria-label={`全軍平均士氣 ${morale}/100`}>
              <span>
                <span aria-hidden="true">✧</span> 士氣
              </span>
              <strong>
                {morale}
                <small>/100</small>
              </strong>
              <meter min={0} max={100} value={morale} aria-label="全軍平均士氣" />
            </div>
            <span
              className={`exodus-supplies is-${supplyState}`}
              role="meter"
              aria-label="糧水補給"
              aria-valuemin={0}
              aria-valuemax={12}
              aria-valuenow={state.supplies}
            >
              <span>
                <span aria-hidden="true">💧</span> 糧水
              </span>
              <strong>
                {state.supplies}
                <small>/12</small>
              </strong>
              <span className="exodus-supplies-track" aria-hidden="true">
                <span style={{ width: `${(state.supplies / 12) * 100}%` }} />
              </span>
            </span>
          </div>
          <div className="exodus-turn-actions">
            <button
              type="button"
              className="exodus-undo-turn"
              disabled={locked || !props.canUndo}
              onClick={props.undo}
            >
              ↩ 還原上步
            </button>
            <button type="button" className="exodus-exit-btn" onClick={handleExitClick}>
              🚪 退出
            </button>
          </div>
        </header>
        {props.saveNotice && (
          <div className="exodus-save-notice" role="status">
            {props.saveNotice}
          </div>
        )}
        {tutorialText && (
          <aside className="exodus-tutorial-pill" aria-label="新手教學提示">
            <span>{tutorialText}</span>
            <button type="button" onClick={props.dismissTutorial}>
              跳過教學
            </button>
          </aside>
        )}
        <section className="exodus-objective-card" aria-label="戰役進度">
          <div className="exodus-objective-heading">
            <span aria-hidden="true">⚑</span>
            <div>
              <small>護送任務</small>
              <strong>抵達{goalName}</strong>
            </div>
          </div>
          <div className="exodus-objective-progress">
            <div>
              <span>隊伍抵達</span>
              <strong>
                {progress.arrivedUnits}
                <small>/{state.units.length}</small>
              </strong>
            </div>
            <span className="exodus-objective-track" aria-hidden="true">
              <span style={{ width: `${(progress.arrivedUnits / state.units.length) * 100}%` }} />
            </span>
          </div>
          <div className="exodus-objective-footer">
            {hasSeaCrossing && (
              <span className={`exodus-crossing-status${progress.seaSplit ? ' is-open' : ''}`}>
                <span aria-hidden="true">{progress.seaSplit ? '✓' : '◇'}</span>
                {progress.seaSplit ? '海路已開' : '等待分開紅海'}
              </span>
            )}
            <button
              type="button"
              className="exodus-objective-btn"
              aria-expanded={panel === 'objectives'}
              onClick={() => togglePanel('objectives')}
            >
              🎯 階段目標
            </button>
          </div>
        </section>
        {panel && (
          <section
            className="exodus-side-panel"
            aria-label={panel === 'units' ? '人物' : panel === 'objectives' ? '階段目標' : '設定'}
          >
            <header>
              <h3>{panel === 'units' ? '人物' : panel === 'objectives' ? '階段目標' : '設定'}</h3>
              <button type="button" aria-label="關閉" onClick={() => setPanel(null)}>
                ×
              </button>
            </header>
            {panel === 'units' && (
              <>
                <section className="exodus-roster exodus-allies">
                  <h4>我方人物</h4>
                  {state.units.map((unit) => (
                    <button
                      key={unit.id}
                      type="button"
                      className={state.selected === unit.id ? 'is-selected' : ''}
                      disabled={locked || unit.hp <= 0}
                      onClick={() => {
                        props.select(unit.id);
                        setPanel(null);
                      }}
                    >
                      <Portrait role={unit.role} />
                      <span>
                        <strong>{unit.name}</strong>
                        <small>
                          {unit.hp > 0
                            ? `體力 ${unit.hp}/${unitStats(state.definition, unit.role).hp}${unit.waited ? ' · 待命' : ''}`
                            : '已倒下'}
                        </small>
                      </span>
                    </button>
                  ))}
                </section>
                {state.enemies.length > 0 && (
                  <section className="exodus-roster exodus-enemies">
                    <h4>敵方人物</h4>
                    {state.enemies.map((unit) => (
                      <button
                        key={unit.id}
                        type="button"
                        className={state.opponent === unit.id ? 'is-selected' : ''}
                        onClick={() => props.inspect(unit.id)}
                      >
                        <Portrait role={unit.role} />
                        <span>
                          <strong>{unit.name}</strong>
                          <small>
                            體力 {unit.hp}/{unitStats(state.definition, unit.role).hp}
                          </small>
                        </span>
                      </button>
                    ))}
                  </section>
                )}
              </>
            )}
            {panel === 'objectives' && (
              <div className="exodus-objectives">
                <ul className="exodus-stage-objectives">
                  {hasSeaCrossing && (
                    <li className={progress.seaSplit ? 'is-complete' : ''}>
                      分開紅海（{progress.seaSplit ? '已完成' : '待完成'}）
                    </li>
                  )}
                  <li className={progress.arrivedUnits === state.units.length ? 'is-complete' : ''}>
                    全員抵達{goalName}（{progress.arrivedUnits} / {state.units.length}）
                  </li>
                  <li
                    className={
                      progress.completed ? 'is-complete' : progress.failed ? 'is-failed' : ''
                    }
                  >
                    完成戰役（
                    {progress.completed ? '已完成' : progress.failed ? '未達成' : '待完成'}）
                  </li>
                </ul>
                <h4>勝利條件</h4>
                <p>護送摩西與百姓抵達{goalName}。</p>
                <p>
                  已抵達：{progress.arrivedUnits} / {state.units.length}
                </p>
                <h4>敗北條件</h4>
                <p>摩西或任一隊百姓倒下，或超過 {state.definition.rules.maxTurns} 回合。</p>
                <h4>三星任務</h4>
                <ol className="exodus-star-objectives">
                  {starResults.map((star, index) => (
                    <li key={star.id} className={star.earned ? 'is-earned' : ''}>
                      <span
                        className="exodus-star-mark"
                        aria-hidden="true"
                        style={star.earned ? { color: '#f7d060' } : undefined}
                      >
                        {star.earned ? '★' : '☆'} {index + 1}
                      </span>
                      <span>
                        <strong>{star.title}</strong>
                        <small>{star.description}</small>
                      </span>
                    </li>
                  ))}
                </ol>
                {selected && !selected.waited && !panel && (
                  <div className="exodus-floating-actions" aria-label={`${selected.name}指令`}>
                    <div className="exodus-action-buttons">
                      <button
                        type="button"
                        aria-expanded={skillsOpen}
                        disabled={locked || selected.waited || selected.role === 'civilian'}
                        onClick={() => setSkillsOpen((v) => !v)}
                      >
                        ✦ 技能
                      </button>
                      <button
                        type="button"
                        className="exodus-primary"
                        disabled={locked || selected.waited || selected.sp < 10}
                        onClick={() => props.wait(selected.id, true)}
                      >
                        🛡 防禦 SP−10
                      </button>
                      <button
                        type="button"
                        disabled={locked || selected.waited}
                        onClick={() => props.wait(selected.id, false)}
                      >
                        待命
                      </button>
                    </div>
                    {skillsOpen && (
                      <div className="exodus-skill-menu">
                        {selected.role === 'moses' &&
                          (
                            [
                              ['split', '分開紅海', '摩西站在西岸標記地點時使用'],
                              ['fire', '火柱阻敵', '分海後摩西可使用，封鎖西岸入口兩次敵軍階段'],
                              ['close', '合起紅海', '摩西站在東岸指定格，且全隊越海後使用'],
                              ['encourage', '安撫百姓', '恢復附近友軍的士氣'],
                            ] as const
                          )
                            .filter(([skill]) => hasSeaCrossing || skill === 'encourage')
                            .map(([skill, label, hint]) => (
                              <button
                                key={skill}
                                id={
                                  skill === 'split'
                                    ? 'zionSplitSea'
                                    : skill === 'close'
                                      ? 'zionCloseSea'
                                      : undefined
                                }
                                type="button"
                                title={hint}
                                disabled={locked || !canUse(state, skill)}
                                onClick={() => props.skill(skill)}
                                onPointerEnter={() => {
                                  props.preview(skill);
                                  setSkillDesc(hint);
                                }}
                                onPointerLeave={() => props.preview(null)}
                                onFocus={() => {
                                  props.preview(skill);
                                  setSkillDesc(hint);
                                }}
                                onBlur={() => props.preview(null)}
                              >
                                <span>{label}</span>
                                <em className="exodus-sp-cost">SP {skillSpCost(state, skill)}</em>
                              </button>
                            ))}
                        {selected.role === 'aaron' && (
                          <button
                            type="button"
                            disabled={locked || !canUseRoleSkill(state, selected.id)}
                            onClick={() => props.roleSkill(selected.id)}
                            onPointerEnter={() =>
                              setSkillDesc(
                                '九宮格恢復友軍體力與士氣（需範圍內有友軍體力未滿或士氣低於 100）'
                              )
                            }
                            onFocus={() =>
                              setSkillDesc(
                                '九宮格恢復友軍體力與士氣（需範圍內有友軍體力未滿或士氣低於 100）'
                              )
                            }
                          >
                            <span>祭司祝禱</span>
                            <em className="exodus-sp-cost">
                              SP {state.definition.rules.roleSkillSp}
                            </em>
                          </button>
                        )}
                        {selected.role === 'miriam' && (
                          <button
                            type="button"
                            disabled={locked || !canUseRoleSkill(state, selected.id)}
                            onClick={() => props.roleSkill(selected.id)}
                            onPointerEnter={() =>
                              setSkillDesc('九宮格鼓舞友軍提升士氣（需範圍內有友軍士氣低於 100）')
                            }
                            onFocus={() =>
                              setSkillDesc('九宮格鼓舞友軍提升士氣（需範圍內有友軍士氣低於 100）')
                            }
                          >
                            <span>先知之歌</span>
                            <em className="exodus-sp-cost">
                              SP {state.definition.rules.roleSkillSp}
                            </em>
                          </button>
                        )}
                        {selected.role === 'civilian' && (
                          <p>百姓沒有技能，只能以十字格普通攻擊。</p>
                        )}
                      </div>
                    )}
                    {skillsOpen && skillDesc && (
                      <div className="exodus-skill-desc">{skillDesc}</div>
                    )}
                  </div>
                )}
                {activeIntro && (
                  <section className="exodus-caocao-dialog" aria-label="戰前對話">
                    <Portrait role={activeIntro.role} />
                    <div className="exodus-caocao-copy">
                      <strong>{activeIntro.speaker}</strong>
                      <p>{activeIntro.text}</p>
                    </div>
                    <button type="button" className="exodus-primary" onClick={advanceIntro}>
                      {introStep + 1 < introBeats.length ? '繼續 ▶' : '開始行軍'}
                    </button>
                  </section>
                )}
                {state.outcome && (
                  <strong role="status">{state.outcome === 'won' ? '任務完成' : '任務失敗'}</strong>
                )}
              </div>
            )}
            {panel === 'settings' && (
              <div className="exodus-settings">
                <button type="button" aria-pressed={props.fast} onClick={props.toggleFast}>
                  移動速度：{props.fast ? '倍速' : '正常'}
                </button>
                <button type="button" aria-pressed={props.soundEnabled} onClick={props.toggleSound}>
                  戰鬥音效：{props.soundEnabled ? '開' : '靜音'}
                </button>
                <button type="button" aria-pressed={props.grid} onClick={props.cycleGridMode}>
                  顯示方格：{gridModeLabel}
                </button>
                <button
                  type="button"
                  aria-pressed={props.cardMode === 'follow'}
                  onClick={props.toggleCardMode}
                >
                  單位卡：{props.cardMode === 'follow' ? '跟隨單位' : '固定左下'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const order: Difficulty[] = ['story', 'standard', 'challenge'];
                    const next = order[(order.indexOf(props.difficulty) + 1) % order.length];
                    props.setDifficulty(next);
                  }}
                >
                  難度：{DIFFICULTY_OPTIONS[props.difficulty].label}
                </button>
                <button type="button" aria-pressed={props.showDanger} onClick={props.toggleDanger}>
                  敵軍威脅：{props.showDanger ? '開' : '關'}
                </button>
                <button
                  type="button"
                  aria-pressed={props.viewMode === 'tilt'}
                  onClick={props.toggleView}
                >
                  視角：{props.viewMode === 'tilt' ? '2.5D 斜俯視' : '俯視'}
                </button>
                <button
                  type="button"
                  aria-pressed={props.showKnowledge}
                  onClick={props.toggleKnowledge}
                >
                  知識點圖層：{props.showKnowledge ? '開' : '關'}
                </button>
                {props.jerusalemInset.length > 0 && (
                  <button type="button" onClick={() => props.setJerusalemOpen(true)}>
                    耶路撒冷詳圖 (+{props.jerusalemInset.length})
                  </button>
                )}
                {selected && !selected.waited && !panel && (
                  <div className="exodus-floating-actions" aria-label={`${selected.name}指令`}>
                    <div className="exodus-action-buttons">
                      <button
                        type="button"
                        aria-expanded={skillsOpen}
                        disabled={locked || selected.waited || selected.role === 'civilian'}
                        onClick={() => setSkillsOpen((v) => !v)}
                      >
                        ✦ 技能
                      </button>
                      <button
                        type="button"
                        className="exodus-primary"
                        disabled={locked || selected.waited || selected.sp < 10}
                        onClick={() => props.wait(selected.id, true)}
                      >
                        🛡 防禦 SP−10
                      </button>
                      <button
                        type="button"
                        disabled={locked || selected.waited}
                        onClick={() => props.wait(selected.id, false)}
                      >
                        待命
                      </button>
                    </div>
                    {skillsOpen && (
                      <div className="exodus-skill-menu">
                        {selected.role === 'moses' &&
                          (
                            [
                              ['split', '分開紅海', '摩西站在西岸標記地點時使用'],
                              ['fire', '火柱阻敵', '分海後摩西可使用，封鎖西岸入口兩次敵軍階段'],
                              ['close', '合起紅海', '摩西站在東岸指定格，且全隊越海後使用'],
                              ['encourage', '安撫百姓', '恢復附近友軍的士氣'],
                            ] as const
                          )
                            .filter(([skill]) => hasSeaCrossing || skill === 'encourage')
                            .map(([skill, label, hint]) => (
                              <button
                                key={skill}
                                id={
                                  skill === 'split'
                                    ? 'zionSplitSea'
                                    : skill === 'close'
                                      ? 'zionCloseSea'
                                      : undefined
                                }
                                type="button"
                                title={hint}
                                disabled={locked || !canUse(state, skill)}
                                onClick={() => props.skill(skill)}
                                onPointerEnter={() => {
                                  props.preview(skill);
                                  setSkillDesc(hint);
                                }}
                                onPointerLeave={() => props.preview(null)}
                                onFocus={() => {
                                  props.preview(skill);
                                  setSkillDesc(hint);
                                }}
                                onBlur={() => props.preview(null)}
                              >
                                <span>{label}</span>
                                <em className="exodus-sp-cost">SP {skillSpCost(state, skill)}</em>
                              </button>
                            ))}
                        {selected.role === 'aaron' && (
                          <button
                            type="button"
                            disabled={locked || !canUseRoleSkill(state, selected.id)}
                            onClick={() => props.roleSkill(selected.id)}
                            onPointerEnter={() =>
                              setSkillDesc(
                                '九宮格恢復友軍體力與士氣（需範圍內有友軍體力未滿或士氣低於 100）'
                              )
                            }
                            onFocus={() =>
                              setSkillDesc(
                                '九宮格恢復友軍體力與士氣（需範圍內有友軍體力未滿或士氣低於 100）'
                              )
                            }
                          >
                            <span>祭司祝禱</span>
                            <em className="exodus-sp-cost">
                              SP {state.definition.rules.roleSkillSp}
                            </em>
                          </button>
                        )}
                        {selected.role === 'miriam' && (
                          <button
                            type="button"
                            disabled={locked || !canUseRoleSkill(state, selected.id)}
                            onClick={() => props.roleSkill(selected.id)}
                            onPointerEnter={() =>
                              setSkillDesc('九宮格鼓舞友軍提升士氣（需範圍內有友軍士氣低於 100）')
                            }
                            onFocus={() =>
                              setSkillDesc('九宮格鼓舞友軍提升士氣（需範圍內有友軍士氣低於 100）')
                            }
                          >
                            <span>先知之歌</span>
                            <em className="exodus-sp-cost">
                              SP {state.definition.rules.roleSkillSp}
                            </em>
                          </button>
                        )}
                        {selected.role === 'civilian' && (
                          <p>百姓沒有技能，只能以十字格普通攻擊。</p>
                        )}
                      </div>
                    )}
                    {skillsOpen && skillDesc && (
                      <div className="exodus-skill-desc">{skillDesc}</div>
                    )}
                  </div>
                )}
                {activeIntro && (
                  <section className="exodus-caocao-dialog" aria-label="戰前對話">
                    <Portrait role={activeIntro.role} />
                    <div className="exodus-caocao-copy">
                      <strong>{activeIntro.speaker}</strong>
                      <p>{activeIntro.text}</p>
                    </div>
                    <button type="button" className="exodus-primary" onClick={advanceIntro}>
                      {introStep + 1 < introBeats.length ? '繼續 ▶' : '開始行軍'}
                    </button>
                  </section>
                )}
                {state.outcome && (
                  <button
                    id="zionBattleRestart"
                    type="button"
                    className="exodus-primary"
                    onClick={props.restart}
                  >
                    重新開始
                  </button>
                )}
              </div>
            )}
          </section>
        )}
        {directorCaption && (
          <div className="exodus-director-bar" role="status" aria-live="polite">
            <span>{directorCaption}</span>
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('exodus-redsea-skip'))}
            >
              跳過演出
            </button>
          </div>
        )}
        {selected && props.cardMode === 'fixed' && (
          <section
            className="exodus-command-panel"
            data-foil-grade={getFoilGrade(selected.role)}
            aria-label={`${selected.name}行動`}
          >
            <Inspector unit={selected} state={state} />
          </section>
        )}
        {selected && props.cardMode === 'follow' && props.unitAnchor?.visible && (
          <section
            className={`exodus-unit-follow-card${props.unitAnchor.x > (typeof window !== 'undefined' ? window.innerWidth * 0.55 : 640) ? ' is-left' : ' is-right'}${props.unitAnchor.y < 200 ? ' is-below' : ' is-above'}`}
            data-foil-grade={getFoilGrade(selected.role)}
            style={{
              left: `${Math.max(12, Math.min((typeof window !== 'undefined' ? window.innerWidth : 1280) - 248, props.unitAnchor.x > (typeof window !== 'undefined' ? window.innerWidth * 0.55 : 640) ? props.unitAnchor.x - 244 : props.unitAnchor.x + 28))}px`,
              top: `${Math.max(68, Math.min((typeof window !== 'undefined' ? window.innerHeight : 720) - 180, props.unitAnchor.y < 200 ? props.unitAnchor.y + 32 : props.unitAnchor.y - 110))}px`,
            }}
            aria-label={`${selected.name}跟隨資料卡`}
          >
            <Inspector unit={selected} state={state} />
          </section>
        )}
        {selected && !selected.waited && !panel && (
          <div className="exodus-floating-actions" aria-label={`${selected.name}指令`}>
            <div className="exodus-action-buttons">
              <button
                type="button"
                aria-expanded={skillsOpen}
                disabled={locked || selected.waited || selected.role === 'civilian'}
                onClick={() => setSkillsOpen((v) => !v)}
              >
                ✦ 技能
              </button>
              <button
                type="button"
                className="exodus-primary"
                disabled={locked || selected.waited || selected.sp < 10}
                onClick={() => props.wait(selected.id, true)}
              >
                🛡 防禦 SP−10
              </button>
              <button
                type="button"
                disabled={locked || selected.waited}
                onClick={() => props.wait(selected.id, false)}
              >
                待命
              </button>
            </div>
            {skillsOpen && (
              <div className="exodus-skill-menu">
                {selected.role === 'moses' &&
                  (
                    [
                      ['split', '分開紅海', '摩西站在西岸標記地點時使用'],
                      ['fire', '火柱阻敵', '分海後摩西可使用，封鎖西岸入口兩次敵軍階段'],
                      ['close', '合起紅海', '摩西站在東岸指定格，且全隊越海後使用'],
                      ['encourage', '安撫百姓', '恢復附近友軍的士氣'],
                    ] as const
                  )
                    .filter(([skill]) => hasSeaCrossing || skill === 'encourage')
                    .map(([skill, label, hint]) => (
                      <button
                        key={skill}
                        id={
                          skill === 'split'
                            ? 'zionSplitSea'
                            : skill === 'close'
                              ? 'zionCloseSea'
                              : undefined
                        }
                        type="button"
                        title={hint}
                        disabled={locked || !canUse(state, skill)}
                        onClick={() => props.skill(skill)}
                        onPointerEnter={() => {
                          props.preview(skill);
                          setSkillDesc(hint);
                        }}
                        onPointerLeave={() => props.preview(null)}
                        onFocus={() => {
                          props.preview(skill);
                          setSkillDesc(hint);
                        }}
                        onBlur={() => props.preview(null)}
                      >
                        <span>{label}</span>
                        <em className="exodus-sp-cost">SP {skillSpCost(state, skill)}</em>
                      </button>
                    ))}
                {selected.role === 'aaron' && (
                  <button
                    type="button"
                    disabled={locked || !canUseRoleSkill(state, selected.id)}
                    onClick={() => props.roleSkill(selected.id)}
                    onPointerEnter={() =>
                      setSkillDesc(
                        '九宮格恢復友軍體力與士氣（需範圍內有友軍體力未滿或士氣低於 100）'
                      )
                    }
                    onFocus={() =>
                      setSkillDesc(
                        '九宮格恢復友軍體力與士氣（需範圍內有友軍體力未滿或士氣低於 100）'
                      )
                    }
                  >
                    <span>祭司祝禱</span>
                    <em className="exodus-sp-cost">SP {state.definition.rules.roleSkillSp}</em>
                  </button>
                )}
                {selected.role === 'miriam' && (
                  <button
                    type="button"
                    disabled={locked || !canUseRoleSkill(state, selected.id)}
                    onClick={() => props.roleSkill(selected.id)}
                    onPointerEnter={() =>
                      setSkillDesc('九宮格鼓舞友軍提升士氣（需範圍內有友軍士氣低於 100）')
                    }
                    onFocus={() =>
                      setSkillDesc('九宮格鼓舞友軍提升士氣（需範圍內有友軍士氣低於 100）')
                    }
                  >
                    <span>先知之歌</span>
                    <em className="exodus-sp-cost">SP {state.definition.rules.roleSkillSp}</em>
                  </button>
                )}
                {selected.role === 'civilian' && <p>百姓沒有技能，只能以十字格普通攻擊。</p>}
              </div>
            )}
            {skillsOpen && skillDesc && <div className="exodus-skill-desc">{skillDesc}</div>}
          </div>
        )}
        {activeIntro && (
          <section className="exodus-caocao-dialog" aria-label="戰前對話">
            <Portrait role={activeIntro.role} />
            <div className="exodus-caocao-copy">
              <strong>{activeIntro.speaker}</strong>
              <p>{activeIntro.text}</p>
            </div>
            <button type="button" className="exodus-primary" onClick={advanceIntro}>
              {introStep + 1 < introBeats.length ? '繼續 ▶' : '開始行軍'}
            </button>
          </section>
        )}
        {state.outcome && (
          <section className="exodus-outcome" role="status">
            <strong>{state.outcome === 'won' ? '戰役勝利' : '戰役失敗'}</strong>
            {state.outcome === 'won' && <p>摩西與百姓已抵達{goalName}。</p>}
            <h3>{state.outcome === 'won' ? `三星任務 · ${earnedStars}/3` : '三星任務'}</h3>
            <ol className="exodus-star-results">
              {starResults.map((star) => (
                <li key={star.id} className={star.earned ? 'is-earned' : ''}>
                  <span className="exodus-star-mark" aria-hidden="true">
                    {star.earned ? '★' : '☆'}
                  </span>
                  <span>
                    <strong>{star.title}</strong>
                    <small>{star.description}</small>
                  </span>
                  <span className="exodus-star-state">{star.earned ? '已獲得' : '未達成'}</span>
                </li>
              ))}
            </ol>
            {state.outcome === 'lost' && props.difficulty === 'story' && (
              <button type="button" className="exodus-primary" onClick={props.softRetry}>
                從階段起點重試（故事模式）
              </button>
            )}
            <div className="exodus-geo-recap" aria-label="本章地理與經文回顧">
              <h4>🗺️ 本章地理與經文回顧</h4>
              <div className="exodus-recap-row">
                <span>地點：</span>
                {['蘭塞', '以倘', '紅海', '瑪拉', '訊的曠野', '西乃山'].map((place) => (
                  <button
                    key={place}
                    type="button"
                    className="exodus-recap-chip"
                    onClick={() => {
                      const win = window as Window & {
                        closeZionPanels?: () => void;
                        focusLocationByName?: (name: string) => void;
                      };
                      win.closeZionPanels?.();
                      win.focusLocationByName?.(place);
                    }}
                  >
                    📍 {place}
                  </button>
                ))}
              </div>
              <div className="exodus-recap-row">
                <span>人物：</span>
                {['摩西', '亞倫', '米利暗'].map((person) => (
                  <button
                    key={person}
                    type="button"
                    className="exodus-recap-chip"
                    onClick={() => {
                      const win = window as Window & {
                        closeZionPanels?: () => void;
                        openFigureBio?: (name: string) => void;
                      };
                      win.closeZionPanels?.();
                      win.openFigureBio?.(person);
                    }}
                  >
                    👤 {person}
                  </button>
                ))}
              </div>
              <div className="exodus-recap-row">
                <span>經文：</span>
                {[
                  '出埃及記 12:37',
                  '出埃及記 14:21',
                  '出埃及記 15:23',
                  '出埃及記 16:4',
                  '出埃及記 19:20',
                ].map((ref) => (
                  <button
                    key={ref}
                    type="button"
                    className="exodus-recap-chip is-verse"
                    onClick={() => {
                      const win = window as Window & {
                        closeZionPanels?: () => void;
                        openBibleWithVerse?: (r: string) => void;
                      };
                      win.closeZionPanels?.();
                      win.openBibleWithVerse?.(ref);
                    }}
                  >
                    📖 {ref}
                  </button>
                ))}
              </div>
            </div>
            <div className="exodus-outcome-actions">
              <button type="button" onClick={props.restart}>
                再玩一次
              </button>
              <button type="button" onClick={props.back}>
                返回章節
              </button>
            </div>
          </section>
        )}
        {props.activeKnowledge && (
          <div
            className="exodus-confirm-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label={props.activeKnowledge.primary.name}
          >
            <div className="exodus-knowledge-modal">
              <div className="exodus-knowledge-head">
                <div>
                  <h4>
                    📍 {props.activeKnowledge.primary.name}
                    <small> · {props.activeKnowledge.primary.en}</small>
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => props.setActiveKnowledge(null)}
                  aria-label="關閉知識卡"
                >
                  ✕
                </button>
              </div>
              {props.activeKnowledge.items.length > 1 && (
                <div className="exodus-knowledge-siblings">
                  {props.activeKnowledge.items.map((item) => (
                    <button
                      key={item.name}
                      type="button"
                      className={
                        item.name === props.activeKnowledge?.primary.name ? 'is-active' : ''
                      }
                      onClick={() =>
                        props.setActiveKnowledge({
                          ...props.activeKnowledge!,
                          primary: item,
                        })
                      }
                    >
                      {item.name}
                    </button>
                  ))}
                </div>
              )}
              <p className="exodus-knowledge-history">{props.activeKnowledge.primary.history}</p>
              <div className="exodus-knowledge-refs">
                {props.activeKnowledge.primary.verseRefs.length > 0 ? (
                  props.activeKnowledge.primary.verseRefs.map((ref) => (
                    <button
                      key={ref}
                      type="button"
                      className="exodus-recap-chip is-verse"
                      onClick={() => props.readVerse(ref)}
                    >
                      📖 {ref}
                    </button>
                  ))
                ) : (
                  <span className="exodus-knowledge-empty">關鍵經文：資料待補</span>
                )}
              </div>
            </div>
          </div>
        )}
        {props.jerusalemOpen && (
          <div
            className="exodus-confirm-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label="耶路撒冷詳圖"
          >
            <div className="exodus-jerusalem-modal">
              <div className="exodus-knowledge-head">
                <h4>🏛️ 耶路撒冷一帶詳圖（{props.jerusalemInset.length} 處）</h4>
                <button
                  type="button"
                  onClick={() => props.setJerusalemOpen(false)}
                  aria-label="關閉耶路撒冷詳圖"
                >
                  ✕
                </button>
              </div>
              <input
                type="search"
                className="exodus-jerusalem-search"
                placeholder="搜尋耶路撒冷地點名稱或英文…"
                value={jerusalemQuery}
                onChange={(e) => setJerusalemQuery(e.target.value)}
              />
              <div className="exodus-jerusalem-list">
                {props.jerusalemInset
                  .filter((pt) => {
                    const q = jerusalemQuery.trim().toLowerCase();
                    if (!q) return true;
                    return pt.name.toLowerCase().includes(q) || pt.en.toLowerCase().includes(q);
                  })
                  .slice(0, 60)
                  .map((pt) => (
                    <button
                      key={`${pt.name}-${pt.lat}-${pt.lng}`}
                      type="button"
                      className="exodus-jerusalem-item"
                      onClick={() => {
                        props.setJerusalemOpen(false);
                        props.setActiveKnowledge({
                          id: `kp-jer-${pt.name}`,
                          x: pt.x,
                          y: pt.y,
                          primary: pt,
                          items: [pt],
                          isJerusalemHub: false,
                          tier: pt.tier,
                        });
                      }}
                    >
                      <strong>{pt.name}</strong>
                      <small>{pt.en}</small>
                    </button>
                  ))}
              </div>
            </div>
          </div>
        )}
        <button
          type="button"
          className="exodus-end-turn-fab"
          disabled={locked}
          onClick={handleEndTurnClick}
          aria-label={`結束回合（第 ${state.turn} / ${state.definition.rules.maxTurns} 回合）`}
        >
          <svg viewBox="0 0 68 68" className="exodus-end-turn-ring" aria-hidden="true">
            <circle cx="34" cy="34" r={ringRadius} className="exodus-ring-track" />
            <circle
              cx="34"
              cy="34"
              r={ringRadius}
              className="exodus-ring-fill"
              strokeDasharray={ringCircumference}
              strokeDashoffset={ringDashOffset}
            />
          </svg>
          <span className="exodus-fab-copy">
            <strong>結束回合</strong>
            <small>
              {state.turn}/{state.definition.rules.maxTurns}
            </small>
          </span>
        </button>
        {confirmEndTurn && (
          <div
            className="exodus-confirm-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label="確認結束回合"
          >
            <div className="exodus-confirm-card">
              <h4>確認結束回合</h4>
              <p>尚有 {unactedCount} 支隊伍尚未行動，確定要結束本回合嗎？</p>
              <div className="exodus-confirm-actions">
                <button type="button" onClick={() => setConfirmEndTurn(false)}>
                  返回繼續操作
                </button>
                <button
                  type="button"
                  className="exodus-primary"
                  onClick={() => {
                    setConfirmEndTurn(false);
                    props.endTurn();
                  }}
                >
                  確定結束回合
                </button>
              </div>
            </div>
          </div>
        )}
        {confirmExit && (
          <div
            className="exodus-confirm-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label="確認退出戰役"
          >
            <div className="exodus-confirm-card">
              <h4>離開戰役</h4>
              <p>目前戰役仍在進行中，是否先保存進度再返回章節選單？</p>
              <div className="exodus-confirm-actions">
                <button type="button" onClick={() => setConfirmExit(false)}>
                  繼續戰役
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmExit(false);
                    props.onExitWithoutSave();
                  }}
                >
                  不儲存退出
                </button>
                <button
                  type="button"
                  className="exodus-primary"
                  onClick={() => {
                    setConfirmExit(false);
                    props.onSaveAndExit();
                  }}
                >
                  儲存並退出
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function Dialogue({
  event,
  scenes,
  fatigueMoralePenalty,
  fatigueMoveBonus,
  visible,
  choose,
  readVerse,
}: {
  event: EventId | null;
  scenes: Record<string, StageEvent>;
  fatigueMoralePenalty: number;
  fatigueMoveBonus: number;
  visible: boolean;
  choose: (choice?: string) => void;
  readVerse: (reference: string) => boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (event && visible) {
      if (dialog.open) return;
      const timer = window.setTimeout(() => {
        if (!dialog.open) dialog.showModal();
      }, 1000);
      return () => window.clearTimeout(timer);
    } else if (dialog.open) {
      dialog.close();
    }
  }, [event, visible]);
  const scene = event ? (scenes[event] ?? events[event as keyof typeof events]) : null;
  const sceneText =
    event === 'fatigue' && scene
      ? scene.text
          .replace('移動力增加 1', `移動力增加 ${fatigueMoveBonus}`)
          .replace('士氣各減少 15', `士氣各減少 ${fatigueMoralePenalty}`)
      : scene?.text;
  const openReference = () => {
    if (scene?.reference && readVerse(scene.reference) !== false) choose();
  };
  return (
    <dialog
      ref={ref}
      className="exodus-dialog"
      aria-labelledby="exodus-dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!scene?.choices?.length && event !== 'fatigue') choose();
      }}
      onClose={() => {
        if (visible && !event)
          document.getElementById('zionBattleGrid')?.focus({ preventScroll: true });
      }}
    >
      {scene && (
        <>
          <div className="exodus-dialog-body flex items-start gap-3">
            <Portrait role={scene.portrait} />
            <div>
              <p className="exodus-kicker">
                {scene.speaker} · {scene.choices || event === 'fatigue' ? '突發事件' : '敘事事件'}
              </p>
              <h4 id="exodus-dialog-title">{scene.title}</h4>
              <p className="exodus-dialog-text">{sceneText}</p>
              {scene.reference && (
                <p className="exodus-reference">
                  <a
                    href="#"
                    className="exodus-reference-link"
                    onClick={(event) => {
                      event.preventDefault();
                      openReference();
                    }}
                  >
                    {scene.reference}
                  </a>
                </p>
              )}
            </div>
          </div>
          <div className="exodus-dialog-actions flex flex-wrap gap-2">
            {scene.choices?.length ? (
              <>
                {scene.choices.map((choice, index) => (
                  <button
                    key={choice.id}
                    type="button"
                    className={index === 0 ? 'exodus-primary' : undefined}
                    onClick={() => choose(choice.id)}
                  >
                    {choice.label}
                    {choice.hint ? `（${choice.hint}）` : ''}
                  </button>
                ))}
              </>
            ) : event === 'fatigue' ? (
              <>
                <button type="button" onClick={() => choose('rest')}>
                  休息一回合（恢復體力士氣，追兵前進）
                </button>
                <button type="button" className="exodus-primary" onClick={() => choose('continue')}>
                  鼓勵百姓加快腳步（移動力 +{fatigueMoveBonus}，士氣 −{fatigueMoralePenalty}）
                </button>
              </>
            ) : (
              <>
                {scene.reference && (
                  <button type="button" onClick={openReference}>
                    閱讀經文
                  </button>
                )}
                <button type="button" className="exodus-primary" onClick={() => choose()}>
                  繼續戰役
                </button>
              </>
            )}
          </div>
        </>
      )}
    </dialog>
  );
}

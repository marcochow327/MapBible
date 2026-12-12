import { useEffect, useRef, useState, type ReactNode } from 'react';
import { events, type EventId } from './events.ts';
import { MAX_TURNS, terrainAt, terrainInfo } from './mapData.ts';
import {
    budget, canUse, canUseRoleSkill, EXODUS_STAR_MISSIONS, getExodusStarResults,
    getZionMissionObjectiveProgress, type Battle, type Skill
} from './battle.ts';
import { affinity, classes, type Role, type Unit } from './units.ts';
import { portrait } from './art.ts';

export function Portrait({ role }: { role: Role }) {
    const ref = useRef<HTMLCanvasElement>(null);
    useEffect(() => {
        const canvas = ref.current;
        const ctx = canvas?.getContext('2d');
        if (ctx && canvas) portrait(ctx, role);
    }, [role]);
    return <canvas ref={ref} width={40} height={44} className="exodus-portrait" aria-hidden="true" />;
}

function Inspector({ unit, state, enemy = false }: { unit?: Unit; state: Battle; enemy?: boolean }) {
    if (!unit) return null;
    const descriptor = classes[unit.role];
    const terrain = terrainAt(unit, state.split);
    return <section className={`exodus-inspector${enemy ? ' is-enemy' : ''}`} aria-label={enemy ? '敵軍部隊資料' : '友軍部隊資料'}>
        <Portrait role={unit.role} />
        <div className="exodus-inspector-copy">
            <strong>{unit.name}</strong>
            <small>{descriptor.title} · 移動力 {budget(state, unit)}{unit.moved && ' · 已移動'}{unit.waited && ' · 已待命'}</small>
            <small>{terrainInfo[terrain].name} · 相性 {affinity(unit, terrain)}%</small>
            <div className="exodus-inspector-vitals">
                <label>體力 <meter min={0} max={descriptor.hp} value={unit.hp} /> <span>{unit.hp}/{descriptor.hp}</span></label>
                <label>士氣 <meter min={0} max={100} value={unit.morale} /> <span>{unit.morale}/100</span></label>
            </div>
        </div>
    </section>;
}

type HUDProps = {
    state: Battle; selected?: Unit; opponent?: Unit;
    fast: boolean; grid: boolean; showDanger: boolean; toggleFast: () => void; toggleGrid: () => void; toggleDanger: () => void;
    select: (id: string) => void; inspect: (id: string) => void;
    skill: (skill: Skill) => void; roleSkill: (id: string) => void; wait: (id: string) => void; endTurn: () => void;
    restart: () => void; back: () => void;
    preview: (skill: Skill | null) => void;
    children: ReactNode;
};

export function HUD(props: HUDProps) {
    const { state } = props;
    const [panel, setPanel] = useState<'units' | 'objectives' | 'settings' | null>(null);
    const [skillsOpen, setSkillsOpen] = useState(false);
    const locked = Boolean(state.event || state.outcome || state.phase !== 'player' || state.motion);
    const morale = Math.round(state.units.reduce((sum, unit) => sum + unit.morale, 0) / state.units.length);
    const selected = props.selected;
    const progress = getZionMissionObjectiveProgress(state);
    const starResults = getExodusStarResults(state);
    const earnedStars = starResults.filter(star => star.earned).length;
    const supplyState = state.supplies === 0 ? 'empty' : state.supplies <= 3 ? 'low' : 'ready';
    const phaseLabel = state.outcome
        ? (state.outcome === 'won' ? '任務完成' : '任務失敗')
        : state.phase === 'player' ? '我軍行動' : '敵軍行動';
    const togglePanel = (next: 'units' | 'objectives' | 'settings') =>
        setPanel(current => current === next ? null : next);
    return <div className="exodus-tactics">
        <div className="exodus-field">
            {props.children}
            <header className="exodus-turn-card" aria-live="polite">
                <div className="exodus-turn-heading">
                    <span className="exodus-turn-crest" aria-hidden="true">✦</span>
                    <span className="exodus-turn-title">
                        <small>曠野行軍</small>
                        <strong id="zionBattleTurn">回合 {state.turn}/{MAX_TURNS}</strong>
                    </span>
                    <span className={`exodus-phase is-${state.outcome ?? state.phase}`}>{phaseLabel}</span>
                </div>
                <span className="exodus-turn-track" aria-hidden="true">
                    <span style={{ width: `${state.turn / MAX_TURNS * 100}%` }} />
                </span>
                <div className="exodus-battle-meters">
                    <div className="exodus-morale-meter" aria-label={`全軍平均士氣 ${morale}/100`}>
                        <span><span aria-hidden="true">✧</span> 士氣</span>
                        <strong>{morale}<small>/100</small></strong>
                        <meter min={0} max={100} value={morale} aria-label="全軍平均士氣" />
                    </div>
                    <span className={`exodus-supplies is-${supplyState}`} role="meter" aria-label="糧水補給"
                    aria-valuemin={0} aria-valuemax={12} aria-valuenow={state.supplies}>
                        <span><span aria-hidden="true">💧</span> 糧水</span>
                        <strong>{state.supplies}<small>/12</small></strong>
                        <span className="exodus-supplies-track" aria-hidden="true">
                            <span style={{ width: `${state.supplies / 12 * 100}%` }} />
                        </span>
                    </span>
                </div>
            </header>
            <section className="exodus-objective-card" aria-label="戰役進度">
                <div className="exodus-objective-heading">
                    <span aria-hidden="true">⚑</span>
                    <div><small>護送任務</small><strong>抵達西奈山</strong></div>
                </div>
                <div className="exodus-objective-progress">
                    <div><span>隊伍抵達</span><strong>{progress.arrivedUnits}<small>/{state.units.length}</small></strong></div>
                    <span className="exodus-objective-track" aria-hidden="true">
                        <span style={{ width: `${progress.arrivedUnits / state.units.length * 100}%` }} />
                    </span>
                </div>
                <span className={`exodus-crossing-status${progress.seaSplit ? ' is-open' : ''}`}>
                    <span aria-hidden="true">{progress.seaSplit ? '✓' : '◇'}</span>
                    {progress.seaSplit ? '海路已開' : '等待分開紅海'}
                </span>
            </section>
            <p className="exodus-map-key" aria-label="戰場圖例">
                <span className="exodus-key-north">北 ↑</span>
                <span className="exodus-key-move">移動</span>
                <span className="exodus-key-supply">耗糧水</span>
                <span className="exodus-key-attack">攻擊</span>
                <span className="exodus-key-danger">敵軍威脅</span>
                <span className="exodus-key-block">岩丘（不可通行）</span>
            </p>
            <nav className="exodus-campaign-dock" aria-label="戰役選單">
                <button type="button" aria-expanded={panel === 'units'} onClick={() => togglePanel('units')}>
                    <span aria-hidden="true">⚔️</span><span>人物</span>
                </button>
                <button type="button" aria-expanded={panel === 'objectives'} onClick={() => togglePanel('objectives')}>
                    <span aria-hidden="true">🎯</span><span>任務目標</span>
                </button>
                <button type="button" onClick={props.back}>
                    <span aria-hidden="true">🌍</span><span>返回主地圖</span>
                </button>
                <button type="button" aria-expanded={panel === 'settings'} onClick={() => togglePanel('settings')}>
                    <span aria-hidden="true">⚙️</span><span>設定</span>
                </button>
            </nav>
            {panel && <section className="exodus-side-panel" aria-label={panel === 'units' ? '人物' : panel === 'objectives' ? '任務目標' : '設定'}>
                <header>
                    <h3>{panel === 'units' ? '人物' : panel === 'objectives' ? '任務目標' : '設定'}</h3>
                    <button type="button" aria-label="關閉" onClick={() => setPanel(null)}>×</button>
                </header>
                {panel === 'units' && <>
                    <section className="exodus-roster exodus-allies">
                        <h4>我方人物</h4>
                        {state.units.map(unit => <button key={unit.id} type="button"
                            className={state.selected === unit.id ? 'is-selected' : ''}
                            disabled={locked || unit.hp <= 0} onClick={() => { props.select(unit.id); setPanel(null); }}>
                            <Portrait role={unit.role} />
                            <span><strong>{unit.name}</strong><small>{unit.hp > 0 ? `體力 ${unit.hp}/${classes[unit.role].hp}${unit.waited ? ' · 待命' : ''}` : '已倒下'}</small></span>
                        </button>)}
                    </section>
                    {state.enemies.length > 0 && <section className="exodus-roster exodus-enemies">
                        <h4>敵方人物</h4>
                        {state.enemies.map(unit => <button key={unit.id} type="button"
                            className={state.opponent === unit.id ? 'is-selected' : ''}
                            onClick={() => props.inspect(unit.id)}>
                            <Portrait role={unit.role} />
                            <span><strong>{unit.name}</strong><small>體力 {unit.hp}/{classes[unit.role].hp}</small></span>
                        </button>)}
                    </section>}
                </>}
                {panel === 'objectives' && <div className="exodus-objectives">
                    <h4>勝利條件</h4>
                    <p>護送摩西與百姓抵達西奈山腳。</p>
                    <p>已抵達：{progress.arrivedUnits} / {state.units.length}</p>
                    <h4>敗北條件</h4>
                    <p>摩西或任一隊百姓倒下，或超過 40 回合。</p>
                    <h4>三星任務</h4>
                    <ol className="exodus-star-objectives">
                        {EXODUS_STAR_MISSIONS.map((mission, index) => <li key={mission.id}>
                            <span aria-hidden="true">☆ {index + 1}</span>
                            <span><strong>{mission.title}</strong><small>{mission.description}</small></span>
                        </li>)}
                    </ol>
                    {state.outcome && <strong role="status">{state.outcome === 'won' ? '任務完成' : '任務失敗'}</strong>}
                </div>}
                {panel === 'settings' && <div className="exodus-settings">
                    <button type="button" aria-pressed={props.fast} onClick={props.toggleFast}>移動速度：{props.fast ? '倍速' : '正常'}</button>
                    <button type="button" aria-pressed={props.grid} onClick={props.toggleGrid}>顯示方格：{props.grid ? '開' : '關'}</button>
                    <button type="button" aria-pressed={props.showDanger} onClick={props.toggleDanger}>敵軍威脅：{props.showDanger ? '開' : '關'}</button>
                    {state.outcome && <button id="zionBattleRestart" type="button" className="exodus-primary" onClick={props.restart}>重新開始</button>}
                </div>}
            </section>}
            {selected && <section className="exodus-command-panel" aria-label={`${selected.name}行動`}>
                <Inspector unit={selected} state={state} />
                <p id="zionBattleStatus" role="status">{state.status}</p>
                {selected.waited ? <p className="exodus-command-hint">已待命防守，待全隊待命後自動換回合。</p> :
                    selected.moved && !selected.actionUsed && <p className="exodus-command-hint">點擊金色範圍內的敵軍攻擊；百姓限十字格，特殊人物可攻擊九宮格。</p>}
                <div className="exodus-action-buttons">
                    <button type="button" aria-expanded={skillsOpen} disabled={locked || selected.waited}
                        onClick={() => setSkillsOpen(value => !value)}>技能（神蹟）</button>
                    <button type="button" className="exodus-primary" disabled={locked || selected.waited}
                        onClick={() => { props.wait(selected.id); setSkillsOpen(false); }}>待命（防守）</button>
                    <button type="button" className="exodus-end-turn" disabled={locked}
                        onClick={() => { props.endTurn(); setSkillsOpen(false); }}>結束回合</button>
                </div>
                {skillsOpen && <div className="exodus-skill-menu">
                    {selected.role === 'moses' && ([
                        ['split', '分開紅海', '摩西站在西岸標記地點時使用'],
                        ['fire', '火柱阻敵', '分海後摩西在西岸使用，封鎖入口兩次敵軍階段'],
                        ['close', '合起紅海', '摩西站在東岸指定格，且全隊越海後使用'],
                        ['encourage', '安撫百姓', '恢復附近友軍的士氣']
                    ] as const).map(([skill, label, hint]) => <button key={skill}
                        id={skill === 'split' ? 'zionSplitSea' : skill === 'close' ? 'zionCloseSea' : undefined} type="button" title={hint}
                        disabled={locked || !canUse(state, skill)} onClick={() => props.skill(skill)}
                        onPointerEnter={() => props.preview(skill)} onPointerLeave={() => props.preview(null)}
                        onFocus={() => props.preview(skill)} onBlur={() => props.preview(null)}>{label}</button>)}
                    {selected.role === 'aaron' && <button type="button" disabled={locked || !canUseRoleSkill(state, selected.id)}
                        onClick={() => { props.roleSkill(selected.id); setSkillsOpen(false); }}>祭司祝禱 · 九宮格恢復體力與士氣</button>}
                    {selected.role === 'miriam' && <button type="button" disabled={locked || !canUseRoleSkill(state, selected.id)}
                        onClick={() => { props.roleSkill(selected.id); setSkillsOpen(false); }}>先知之歌 · 九宮格鼓舞友軍</button>}
                    {selected.role === 'civilian' && <p>百姓沒有技能，只能以十字格普通攻擊。</p>}
                </div>}
            </section>}
            {state.outcome && <section className="exodus-outcome" role="status">
                <strong>{state.outcome === 'won' ? '戰役勝利' : '戰役失敗'}</strong>
                {state.outcome === 'won' && <p>摩西與百姓已抵達西奈山腳。</p>}
                <h3>{state.outcome === 'won' ? `三星任務 · ${earnedStars}/3` : '三星任務'}</h3>
                <ol className="exodus-star-results">
                    {starResults.map((star, index) => <li key={star.id} className={star.earned ? 'is-earned' : ''}>
                        <span className="exodus-star-mark" aria-hidden="true">{star.earned ? '★' : '☆'}</span>
                        <span><strong>{star.title}</strong><small>{star.description}</small></span>
                        <span className="exodus-star-state">{star.earned ? '已獲得' : '未達成'}</span>
                    </li>)}
                </ol>
                <button type="button" onClick={props.restart}>重新開始</button>
            </section>
            }
        </div>
    </div>;
}

export function Dialogue({ event, visible, choose, readVerse }: {
    event: EventId | null; visible: boolean; choose: (choice?: 'continue' | 'rest') => void; readVerse: (reference: string) => boolean;
}) {
    const ref = useRef<HTMLDialogElement>(null);
    useEffect(() => {
        const dialog = ref.current;
        if (!dialog) return;
        if (event && visible && !dialog.open) dialog.showModal();
        else if ((!event || !visible) && dialog.open) dialog.close();
    }, [event, visible]);
    const scene = event ? events[event] : null;
    const openReference = () => {
        if (scene?.reference && readVerse(scene.reference) !== false) choose();
    };
    return <dialog ref={ref} className="exodus-dialog" aria-labelledby="exodus-dialog-title"
        onCancel={e => { e.preventDefault(); if (event !== 'fatigue') choose(); }}
        onClose={() => { if (visible && !event) document.getElementById('zionBattleGrid')?.focus({ preventScroll: true }); }}>
        {scene && <>
            <div className="exodus-dialog-body flex items-start gap-3">
                <Portrait role={scene.portrait} />
                <div>
                    <p className="exodus-kicker">{scene.speaker} · {event === 'fatigue' ? '突發事件' : '敘事事件'}</p>
                    <h4 id="exodus-dialog-title">{scene.title}</h4>
                    <p className="exodus-dialog-text">{scene.text}</p>
                    {scene.reference && <p className="exodus-reference">
                        <a href="#" className="exodus-reference-link" onClick={event => {
                            event.preventDefault();
                            openReference();
                        }}>{scene.reference}</a>
                    </p>}
                </div>
            </div>
            <div className="exodus-dialog-actions flex flex-wrap gap-2">
                {event === 'fatigue' ? <>
                    <button type="button" onClick={() => choose('rest')}>休息一回合</button>
                    <button type="button" className="exodus-primary" onClick={() => choose('continue')}>鼓勵百姓加快腳步</button>
                </> : <>
                    {scene.reference && <button type="button" onClick={openReference}>閱讀經文</button>}
                    <button type="button" className="exodus-primary" onClick={() => choose()}>繼續戰役</button>
                </>}
            </div>
        </>}
    </dialog>;
}

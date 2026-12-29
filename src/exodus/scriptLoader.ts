import { z } from 'zod';
import { events as defaultEvents, type EventChoice, type EventId } from './events.ts';
import type { Role } from './units.ts';
import type { Point, Terrain } from './mapData.ts';

export type BattleScriptConfig = {
  battleId: string;
  battleName: string;
  maxTurns: number;
  supplyMax: number;
  supplyTurnCost: number;
  oasisSupplyBonus: number;
  starvationMoraleLoss: number;
  starvationHpLoss: number;
  defendDamageFactor: number;
  seaCloseMinX: number;
  enemySpawnStartTurn: number;
  enemySpawnEndTurn: number;
  enemyTotalCount: number;
  enemyCohortSize: number;
  starCiviliansHpPct: number;
  starSpeedMaxTurn: number;
  autoGoalStage1: Point;
  autoGoalStage2: Point;
  skillSpSplit: number;
  skillSpFire: number;
  skillSpClose: number;
  skillSpEncourage: number;
  roleSkillSp: number;
  defendSpCost: number;
  fireDurationTurns: number;
  mannaMoveBonus: number;
  fatigueMoralePenalty: number;
  fatigueMoveBonus: number;
  eventCooldownTurns: number;
};

export type UnitDefinition = {
  id: string;
  name: string;
  role: Role;
  position: Point;
  stats?: Partial<{ hp: number; sp: number; movement: number; attack: number }>;
};
export type StageEvent = {
  id: string;
  step?: number;
  trigger: string;
  title: string;
  speaker: string;
  portrait: Role;
  text: string;
  reference: string;
  choices: EventChoice[];
  consequences: Record<string, string>;
  automaticConsequences: string;
};
export type StageMap = {
  id: string;
  width: number;
  height: number;
  tiles: Record<number, Terrain>;
  landmarks: Array<Point & { name: string; assetUrl?: string }>;
  meta: Record<string, string>;
  anchors: Partial<
    Record<'start' | 'shore_west' | 'shore_east' | 'marah' | 'sin' | 'sinai' | 'goal', Point>
  >;
};
export type StageDefinition = {
  schemaVersion: number;
  rules: BattleScriptConfig;
  units: UnitDefinition[];
  stats: Partial<
    Record<Role, Partial<{ hp: number; sp: number; movement: number; attack: number }>>
  >;
  events: Record<string, StageEvent>;
  objectives: Array<{
    id: string;
    title: string;
    text: string;
    reference: string;
    trigger: string;
  }>;
  map: StageMap;
};

export const SCRIPT_SCHEMA_VERSION = 3;
const MAP_SCHEMA_VERSION = 2;
export const SCRIPT_COLUMNS = [
  'schema_version',
  'battle_id',
  'battle_name',
  'row_type',
  'key',
  'step',
  'trigger',
  'speaker',
  'role',
  'focus_target',
  'title',
  'text',
  'choice_a',
  'choice_b',
  'choice_c',
  'choice_d',
  'consequence_a',
  'consequence_b',
  'consequence_c',
  'consequence_d',
  'reference',
  'auto_consequence',
] as const;
export const MAP_COLUMNS = [
  'schema_version',
  'battle_id',
  'map_id',
  'row_type',
  'key',
  'value',
  'x',
  'y',
  'terrain_type',
  'label',
  'asset_url',
] as const;
export const SCRIPT_ROW_TYPES = [
  'battle',
  'rule',
  'unit',
  'dialogue',
  'event',
  'objective',
] as const;
export const MAP_ROW_TYPES = ['meta', 'tile', 'landmark'] as const;

const DEFAULT_RULES: BattleScriptConfig = {
  battleId: 'exodus_1',
  battleName: '出埃及記：過紅海',
  maxTurns: 40,
  supplyMax: 12,
  supplyTurnCost: 2,
  oasisSupplyBonus: 6,
  starvationMoraleLoss: 15,
  starvationHpLoss: 8,
  defendDamageFactor: 0.6,
  seaCloseMinX: 41,
  enemySpawnStartTurn: 4,
  enemySpawnEndTurn: 10,
  enemyTotalCount: 12,
  enemyCohortSize: 3,
  starCiviliansHpPct: 70,
  starSpeedMaxTurn: 25,
  autoGoalStage1: { x: 32, y: 21 },
  autoGoalStage2: { x: 53, y: 34 },
  skillSpSplit: 30,
  skillSpFire: 25,
  skillSpClose: 30,
  skillSpEncourage: 10,
  roleSkillSp: 15,
  defendSpCost: 10,
  fireDurationTurns: 2,
  mannaMoveBonus: 1,
  fatigueMoralePenalty: 15,
  fatigueMoveBonus: 1,
  eventCooldownTurns: 2,
};

const RULE_KEYS: Record<string, keyof BattleScriptConfig> = {
  max_turns: 'maxTurns',
  supply_max: 'supplyMax',
  supply_turn_cost: 'supplyTurnCost',
  oasis_supply_bonus: 'oasisSupplyBonus',
  starvation_morale_loss: 'starvationMoraleLoss',
  starvation_hp_loss: 'starvationHpLoss',
  defend_damage_factor: 'defendDamageFactor',
  sea_close_min_x: 'seaCloseMinX',
  enemy_spawn_start_turn: 'enemySpawnStartTurn',
  enemy_spawn_end_turn: 'enemySpawnEndTurn',
  enemy_total_count: 'enemyTotalCount',
  enemy_cohort_size: 'enemyCohortSize',
  star_civilians_hp_pct: 'starCiviliansHpPct',
  star_speed_max_turn: 'starSpeedMaxTurn',
  skill_sp_split: 'skillSpSplit',
  skill_sp_fire: 'skillSpFire',
  skill_sp_close: 'skillSpClose',
  skill_sp_encourage: 'skillSpEncourage',
  role_skill_sp: 'roleSkillSp',
  defend_sp_cost: 'defendSpCost',
  fire_duration_turns: 'fireDurationTurns',
  manna_move_bonus: 'mannaMoveBonus',
  fatigue_morale_penalty: 'fatigueMoralePenalty',
  fatigue_move_bonus: 'fatigueMoveBonus',
  event_cooldown_turns: 'eventCooldownTurns',
  auto_goal_stage_1: 'autoGoalStage1',
  auto_goal_stage_2: 'autoGoalStage2',
};
export const SCRIPT_RULE_KEYS = Object.keys(RULE_KEYS);
const ROLE_IDS: Role[] = ['moses', 'aaron', 'miriam', 'civilian', 'egyptian-foot', 'chariot'];
const TERRAIN_IDS: Terrain[] = [
  'water',
  'river',
  'grass',
  'sand',
  'rock',
  'mountain',
  'outcrop',
  'road',
  'town',
  'oasis',
  'seabed',
];

export const activeScript = DEFAULT_RULES;

function csv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let value = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"' && quoted && text[i + 1] === '"') {
      value += '"';
      i++;
    } else if (ch === '"') quoted = !quoted;
    else if (ch === ',' && !quoted) {
      row.push(value);
      value = '';
    } else if ((ch === '\n' || ch === '\r') && !quoted) {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(value);
      if (row.some((cell) => cell.trim())) rows.push(row);
      row = [];
      value = '';
    } else value += ch;
  }
  if (quoted) throw new Error('CSV contains an unclosed quoted field');
  row.push(value);
  if (row.some((cell) => cell.trim())) rows.push(row);
  return rows;
}

function records(
  text: string,
  required: readonly string[],
  strictRows = true
): Array<Record<string, string>> {
  const rows = csv(text);
  if (!rows.length) throw new Error('CSV has no header');
  const headers = rows[0].map((cell) => cell.trim().replace(/^\uFEFF/, ''));
  const missing = required.filter((header) => !headers.includes(header));
  if (missing.length) throw new Error(`Missing CSV columns: ${missing.join(', ')}`);
  if (new Set(headers).size !== headers.length) throw new Error('Duplicate CSV columns');
  return rows.slice(1).map((cells, rowIndex) => {
    if (strictRows && cells.length > headers.length)
      throw new Error(`Unexpected columns on row ${rowIndex + 2}`);
    return Object.fromEntries(
      headers.map((header, index) => [header, (cells[index] ?? '').trim()])
    );
  });
}

function numberValue(value: string, label: string, integer = true): number {
  const parsed = Number(value);
  if (!value || !Number.isFinite(parsed) || (integer && !Number.isInteger(parsed)))
    throw new Error(`${label} must be a ${integer ? 'finite integer' : 'finite number'}`);
  return parsed;
}

function coordinate(value: string, label: string, width: number, height: number): Point {
  const parts = value.split(',').map((part) => Number(part.trim()));
  if (parts.length !== 2 || !parts.every(Number.isInteger))
    throw new Error(`${label} must be an x,y coordinate`);
  const [x, y] = parts;
  if (x < 0 || y < 0 || x >= width || y >= height)
    throw new Error(`${label} (${x},${y}) is outside ${width}x${height}`);
  return { x, y };
}

function validateConsequence(value: string, label: string) {
  const allowed = new Set([
    'enemy_advance',
    'aaron_wait',
    'move',
    'supply',
    'supplies',
    'morale',
    'civilian_morale',
    'hp',
    'civilian_hp',
    'manna',
  ]);
  for (const action of value
    .split(';')
    .map((part) => part.trim())
    .filter(Boolean)) {
    const [key, rawAmount] = action.split(':', 2);
    if (!allowed.has(key) || !rawAmount || !Number.isFinite(Number(rawAmount)))
      throw new Error(`${label} has invalid consequence "${action}"`);
  }
}

type StageAnchor = 'start' | 'shore_west' | 'shore_east' | 'marah' | 'sin' | 'sinai' | 'goal';
type ConditionId = 'enemy_near' | 'low_supply' | 'civilian_morale_low' | 'sea_closed';

export type StageTrigger =
  | { type: 'opening' }
  | { type: 'turn'; turn: number }
  | { type: 'tile'; x: number; y: number }
  | { type: 'anchor'; anchor: StageAnchor }
  | { type: 'near'; anchor: StageAnchor; radius: number }
  | { type: 'after'; eventId: string }
  | { type: 'skill'; skill: 'split' | 'close' }
  | {
      type: 'condition';
      condition: ConditionId;
      parameters: Record<string, number | boolean>;
    };

const CONDITION_PARAMETERS = {
  enemy_near: { min_turn: 0, radius: 0, require_split: false },
  low_supply: { min_turn: 0, max_supplies: 0 },
  civilian_morale_low: { min_turn: 0, morale_below: 0 },
  sea_closed: { min_turn: 0 },
} as const;
const ANCHORS: readonly StageAnchor[] = [
  'start',
  'shore_west',
  'shore_east',
  'marah',
  'sin',
  'sinai',
  'goal',
];

export function parseStageTrigger(value: string): StageTrigger {
  if (value === 'opening') return { type: 'opening' };
  const turn = /^turn:([1-9]\d*)$/.exec(value);
  if (turn) return { type: 'turn', turn: Number(turn[1]) };
  const tile = /^tile:(\d+),(\d+)$/.exec(value);
  if (tile) {
    const point = coordinate(`${tile[1]},${tile[2]}`, 'trigger', 72, 48);
    return { type: 'tile', ...point };
  }
  const anchor = /^anchor:([a-z_]+)$/.exec(value);
  if (anchor && (ANCHORS as readonly string[]).includes(anchor[1]))
    return { type: 'anchor', anchor: anchor[1] as StageAnchor };
  const near = /^near:([a-z_]+);radius=(\d+)$/.exec(value);
  if (near && (ANCHORS as readonly string[]).includes(near[1]) && Number(near[2]) <= 72)
    return { type: 'near', anchor: near[1] as StageAnchor, radius: Number(near[2]) };
  const after = /^after:([\w-]+)$/.exec(value);
  if (after) return { type: 'after', eventId: after[1] };
  const skill = /^skill:(split|close)$/.exec(value);
  if (skill) return { type: 'skill', skill: skill[1] as 'split' | 'close' };
  const condition =
    /^condition:(enemy_near|low_supply|civilian_morale_low|sea_closed)(?:;(.*))?$/.exec(value);
  const conditionId = condition?.[1];
  if (conditionId) {
    const parameters: Record<string, number | boolean> = {};
    const parameterSchema = CONDITION_PARAMETERS[conditionId as ConditionId];
    const seenParameters = new Set<string>();
    for (const entry of (condition?.[2] ?? '').split(';').filter(Boolean)) {
      const [key, raw] = entry.split('=', 2);
      if (!key || raw === undefined || !(key in parameterSchema) || seenParameters.has(key))
        throw new Error(`Unsupported trigger parameter "${entry}"`);
      seenParameters.add(key);
      const current = parameterSchema[key as keyof typeof parameterSchema];
      if (typeof current === 'boolean') {
        if (raw !== 'true' && raw !== 'false')
          throw new Error(`Trigger parameter "${key}" must be true or false`);
        parameters[key] = raw === 'true';
      } else {
        const parsed = Number(raw);
        if (
          !Number.isFinite(parsed) ||
          parsed < 0 ||
          (['min_turn', 'radius'].includes(key) && !Number.isInteger(parsed))
        )
          throw new Error(`Trigger parameter "${key}" must be a non-negative number`);
        parameters[key] = parsed;
      }
    }
    const missingParameters = Object.keys(parameterSchema).filter(
      (key) => !seenParameters.has(key)
    );
    if (missingParameters.length)
      throw new Error(`Missing trigger parameters: ${missingParameters.join(', ')}`);
    return { type: 'condition', condition: conditionId as ConditionId, parameters };
  }
  throw new Error(`Unsupported trigger "${value}"`);
}

function validateTrigger(value: string, label: string, type: 'dialogue' | 'event') {
  let trigger: StageTrigger;
  try {
    trigger = parseStageTrigger(value);
  } catch (error) {
    const detail = error instanceof Error ? `: ${error.message}` : '';
    throw new Error(`${label} has unsupported trigger "${value}"${detail}`);
  }
  if (type === 'dialogue' && ['turn', 'skill', 'condition', 'near'].includes(trigger.type))
    throw new Error(`${label} does not support trigger "${value}"`);
  if (type === 'event' && trigger.type === 'opening')
    throw new Error(`${label} does not support trigger "${value}"`);
}

function defaultEventData(): Record<string, StageEvent> {
  const triggers: Partial<Record<EventId, string>> = {
    intro: 'turn:1',
    fatigue: 'turn:3',
    sea: 'skill:split',
    'sea-close': 'skill:close',
    marah: 'anchor:marah',
    manna: 'near:sin;radius=2',
    panic: 'condition:enemy_near;min_turn=5;radius=8;require_split=false',
    thirst: 'condition:low_supply;min_turn=4;max_supplies=3',
    'lost-child': 'condition:civilian_morale_low;min_turn=8;morale_below=75',
    spring: 'condition:sea_closed;min_turn=12',
  };
  const automaticConsequences: Partial<Record<EventId, string>> = {
    marah: 'hp:25;morale:20;supplies:12',
    manna: 'hp:10;morale:20;supplies:12;manna:1',
  };
  return Object.fromEntries(
    Object.entries(defaultEvents).map(([id, event]) => [
      id,
      {
        ...event,
        id,
        trigger: triggers[id] ?? '',
        choices: event.choices ?? [],
        consequences: {},
        automaticConsequences: automaticConsequences[id] ?? '',
      },
    ])
  );
}

export function createDefaultStageDefinition(battleId = 'exodus_1'): StageDefinition {
  return {
    schemaVersion: SCRIPT_SCHEMA_VERSION,
    rules: { ...DEFAULT_RULES, battleId },
    units: [
      { id: 'moses', name: '摩西', role: 'moses', position: { x: 20, y: 15 } },
      { id: 'aaron', name: '亞倫', role: 'aaron', position: { x: 19, y: 15 } },
      { id: 'miriam', name: '米利暗', role: 'miriam', position: { x: 21, y: 15 } },
      { id: 'people-1', name: '以色列百姓一', role: 'civilian', position: { x: 19, y: 16 } },
      { id: 'people-2', name: '以色列百姓二', role: 'civilian', position: { x: 20, y: 16 } },
      { id: 'people-3', name: '以色列百姓三', role: 'civilian', position: { x: 21, y: 16 } },
    ],
    stats: {},
    events: defaultEventData(),
    objectives: [
      {
        id: 'people-health',
        title: '百姓安然',
        text: '三隊百姓全部存活，且結束時各隊體力至少 70%。',
        reference: '',
        trigger: 'people_health',
      },
      {
        id: 'defeat-egyptians',
        title: '全殲追兵',
        text: '讓 12 名埃及士兵全部出現並擊退／淹沒。',
        reference: '',
        trigger: 'defeat_egyptians',
      },
      {
        id: 'turn-limit',
        title: '迅速抵達',
        text: `在第 ${DEFAULT_RULES.starSpeedMaxTurn} 回合或之前完成戰役。`,
        reference: '',
        trigger: 'turn_limit',
      },
    ],
    map: {
      id: `${battleId}_map`,
      width: 72,
      height: 48,
      tiles: {},
      landmarks: [],
      meta: {},
      anchors: {
        start: { x: 20, y: 15 },
        shore_west: { x: 32, y: 20 },
        shore_east: { x: 41, y: 21 },
        marah: { x: 41, y: 23 },
        sin: { x: 46, y: 30 },
        sinai: { x: 51, y: 34 },
        goal: { x: 51, y: 34 },
      },
    },
  };
}

function parseRole(value: string, label: string): Role {
  if (!ROLE_IDS.includes(value as Role)) throw new Error(`${label} has unknown role "${value}"`);
  return value as Role;
}

function parseLegacy(text: string, battleId: string): StageDefinition {
  const rows = records(text, ['battle_id', 'row_type', 'key'], false);
  const definition = createDefaultStageDefinition(battleId);
  const read = (row: Record<string, string>, name: string) => row[name] ?? '';
  let selected = 0;
  for (const row of rows) {
    if (read(row, 'battle_id') !== battleId) continue;
    selected++;
    const key = read(row, 'key');
    const type = read(row, 'row_type');
    if (
      (type === 'rule' || type === 'map_condition') &&
      (key in RULE_KEYS || key === 'auto_goal_stage_1' || key === 'auto_goal_stage_2')
    ) {
      const raw = read(row, 'text');
      if (key === 'auto_goal_stage_1' || key === 'auto_goal_stage_2') {
        const [x, y] = raw.split(',').map(Number);
        if (Number.isInteger(x) && Number.isInteger(y)) {
          definition.rules[key === 'auto_goal_stage_1' ? 'autoGoalStage1' : 'autoGoalStage2'] = {
            x: x - 1,
            y: y - 1,
          };
        }
      } else {
        (definition.rules[RULE_KEYS[key]] as number) = numberValue(
          raw,
          key,
          key !== 'defend_damage_factor'
        );
      }
    } else if (
      !['battle', 'rule', 'map_condition', 'dialogue', 'sudden_event', 'camera_cue'].includes(type)
    ) {
      throw new Error(`Unknown legacy script row type "${type}"`);
    }
  }
  if (!selected) throw new Error(`No rows found for battle "${battleId}"`);
  return definition;
}

export function parseScriptCsv(text: string, battleId = 'exodus_1'): StageDefinition {
  const rawRows = csv(text);
  if (!rawRows.length) throw new Error('Script CSV is empty');
  const headers = rawRows[0].map((cell) => cell.trim().replace(/^\uFEFF/, ''));
  if (!headers.includes('schema_version')) return parseLegacy(text, battleId);
  const unexpected = headers.filter(
    (header) => !(SCRIPT_COLUMNS as readonly string[]).includes(header)
  );
  if (unexpected.length) throw new Error(`Unknown script columns: ${unexpected.join(', ')}`);
  const rows = records(text, SCRIPT_COLUMNS);
  const selected = rows.filter((row) => row.battle_id === battleId);
  if (!selected.length) throw new Error(`No rows found for battle "${battleId}"`);
  const definition = createDefaultStageDefinition(battleId);
  const seen = new Set<string>();
  const rulesSeen = new Set<string>();
  const unitIds = new Set<string>();
  const eventsById = new Map<string, StageEvent>();
  const roster: UnitDefinition[] = [];
  const stageObjectives: StageDefinition['objectives'] = [];
  const objectiveIds = new Set<string>();
  for (const row of selected) {
    if (row.schema_version !== String(SCRIPT_SCHEMA_VERSION))
      throw new Error(`Unsupported script schema_version "${row.schema_version}"`);
    const type = row.row_type;
    if (!(SCRIPT_ROW_TYPES as readonly string[]).includes(type))
      throw new Error(`Unknown script row_type "${type}"`);
    if (!row.key) throw new Error(`${type} row is missing key`);
    const identity = `${type}:${row.key}:${row.step}`;
    if (seen.has(identity)) throw new Error(`Duplicate script row "${identity}"`);
    seen.add(identity);
    if (!row.battle_name) throw new Error(`${identity} is missing battle_name`);
    definition.rules.battleName = row.battle_name;
    if (type === 'battle' || type === 'rule') {
      const property = RULE_KEYS[row.key];
      if (!property) throw new Error(`Unknown battle rule "${row.key}"`);
      if (rulesSeen.has(row.key)) throw new Error(`Duplicate battle rule "${row.key}"`);
      rulesSeen.add(row.key);
      if (type === 'battle' && !['max_turns', 'supply_max'].includes(row.key))
        throw new Error(`battle row "${row.key}" is not a required stage header value`);
      if (row.key === 'auto_goal_stage_1' || row.key === 'auto_goal_stage_2') {
        const point = coordinate(row.focus_target || row.text, row.key, 72, 48);
        (definition.rules as unknown as Record<string, number | Point | string>)[property] = point;
      } else {
        const numeric = numberValue(
          row.text,
          `${type}.${row.key}`,
          row.key !== 'defend_damage_factor'
        );
        if (numeric < 0) throw new Error(`${type}.${row.key} cannot be negative`);
        if (['max_turns', 'supply_max', 'enemy_cohort_size'].includes(row.key) && numeric <= 0)
          throw new Error(`${type}.${row.key} must be greater than zero`);
        if (row.key === 'defend_damage_factor' && numeric > 1)
          throw new Error('rule.defend_damage_factor must be between zero and one');
        if (row.key === 'event_cooldown_turns' && !Number.isInteger(numeric))
          throw new Error('rule.event_cooldown_turns must be an integer');
        if (row.key === 'star_civilians_hp_pct' && numeric > 100)
          throw new Error('rule.star_civilians_hp_pct must be between zero and 100');
        (definition.rules as unknown as Record<string, number | Point | string>)[property] =
          numeric;
      }
      continue;
    }
    if (type === 'unit') {
      if (unitIds.has(row.key)) throw new Error(`Duplicate unit id "${row.key}"`);
      unitIds.add(row.key);
      if (!row.speaker || !row.role || !row.focus_target)
        throw new Error(`unit.${row.key} requires speaker, role, and focus_target`);
      const stats = row.text
        ? z
            .object({
              hp: z.number().positive().optional(),
              sp: z.number().nonnegative().optional(),
              movement: z.number().nonnegative().optional(),
              attack: z.number().nonnegative().optional(),
            })
            .strict()
            .parse(JSON.parse(row.text))
        : {};
      const parsedRole = parseRole(row.role, `unit.${row.key}`);
      if ((parsedRole === 'moses') !== (row.key === 'moses'))
        throw new Error(
          'The Moses unit must use key "moses", and key "moses" must have role "moses"'
        );
      definition.stats[parsedRole] = { ...definition.stats[parsedRole], ...stats };
      if (parsedRole !== 'egyptian-foot' && parsedRole !== 'chariot') {
        roster.push({
          id: row.key,
          name: row.speaker,
          role: parsedRole,
          position: coordinate(row.focus_target, `unit.${row.key}`, 72, 48),
          stats: stats as UnitDefinition['stats'],
        });
      } else {
        coordinate(row.focus_target, `unit.${row.key}`, 72, 48);
      }
      continue;
    }
    if (type === 'dialogue' || type === 'event') {
      if (!row.title || !row.text || !row.speaker || !row.role)
        throw new Error(`${type}.${row.key} requires title, text, speaker, and role`);
      if (type === 'event' && !row.trigger) throw new Error(`event.${row.key} requires trigger`);
      if (row.trigger) validateTrigger(row.trigger, `${type}.${row.key}`, type);
      if (type === 'dialogue' && numberValue(row.step, `dialogue.${row.key}.step`) <= 0)
        throw new Error(`dialogue.${row.key}.step must be greater than zero`);
      const previous = eventsById.get(row.key);
      const event = previous ?? {
        id: row.key,
        trigger: row.trigger,
        title: row.title || row.key,
        speaker: row.speaker,
        portrait: parseRole(row.role || 'moses', `event.${row.key}`),
        text: row.text,
        reference: row.reference,
        choices: [] as EventChoice[],
        consequences: {} as Record<string, string>,
        automaticConsequences: '',
      };
      if (type === 'dialogue') event.step = numberValue(row.step, `dialogue.${row.key}.step`);
      if (row.trigger) event.trigger = row.trigger;
      if (row.title) event.title = row.title;
      if (row.speaker)
        event.speaker =
          previous && type === 'dialogue' ? `${previous.speaker}、${row.speaker}` : row.speaker;
      if (row.role) event.portrait = parseRole(row.role, `event.${row.key}`);
      if (row.text)
        event.text = previous && type === 'dialogue' ? `${previous.text}\n${row.text}` : row.text;
      if (row.reference) event.reference = row.reference;
      if (row.auto_consequence) {
        validateConsequence(row.auto_consequence, `${type}.${row.key}.auto_consequence`);
        event.automaticConsequences = row.auto_consequence;
      }
      for (const letter of ['a', 'b', 'c', 'd']) {
        const label = row[`choice_${letter}` as keyof typeof row];
        if (label) {
          const choiceId = `${row.key}:${letter}`;
          if (event.choices.some((choice) => choice.id === choiceId))
            throw new Error(`Duplicate choice "${choiceId}"`);
          event.choices.push({ id: choiceId, label, hint: '' });
          const consequence = row[`consequence_${letter}` as keyof typeof row];
          if (consequence) {
            validateConsequence(consequence, `${type}.${row.key}`);
            event.consequences[choiceId] = consequence;
          }
        } else if (row[`consequence_${letter}` as keyof typeof row]) {
          throw new Error(`${type}.${row.key} consequence_${letter} requires choice_${letter}`);
        }
      }
      eventsById.set(row.key, event);
      continue;
    }
    if (type === 'objective') {
      if (!row.title || !row.text || !row.trigger)
        throw new Error(`objective.${row.key} requires title, text, and trigger`);
      if (objectiveIds.has(row.key)) throw new Error(`Duplicate objective "${row.key}"`);
      objectiveIds.add(row.key);
      stageObjectives.push({
        id: row.key,
        title: row.title,
        text: row.text,
        reference: row.reference,
        trigger: row.trigger,
      });
    }
  }
  if (
    !selected.some((row) => row.row_type === 'battle' && row.key === 'max_turns') ||
    !selected.some((row) => row.row_type === 'battle' && row.key === 'supply_max')
  )
    throw new Error(`Battle "${battleId}" requires battle rows for max_turns and supply_max`);
  const missingRules = Object.keys(RULE_KEYS).filter((key) => !rulesSeen.has(key));
  if (missingRules.length) throw new Error(`Missing battle rules: ${missingRules.join(', ')}`);
  if (definition.rules.enemySpawnEndTurn < definition.rules.enemySpawnStartTurn)
    throw new Error('enemy_spawn_end_turn cannot precede enemy_spawn_start_turn');
  if (roster.length) {
    if (new Set(roster.map((unit) => unit.id)).size !== roster.length)
      throw new Error('Duplicate unit ids in roster');
    const positions = new Set(roster.map((unit) => `${unit.position.x},${unit.position.y}`));
    if (positions.size !== roster.length) throw new Error('Roster units cannot share a tile');
    if (!roster.some((unit) => unit.role === 'moses'))
      throw new Error(`Battle "${battleId}" roster must include Moses`);
    definition.units = roster.sort((a, b) => Number(b.id === 'moses') - Number(a.id === 'moses'));
  } else throw new Error(`Battle "${battleId}" requires unit roster rows`);
  definition.events = { ...definition.events, ...Object.fromEntries(eventsById) };
  if (stageObjectives.length) definition.objectives = stageObjectives;
  else throw new Error(`Battle "${battleId}" requires objective rows`);
  return definition;
}

export function parseMapCsv(text: string, battleId = 'exodus_1'): StageMap {
  const rawRows = csv(text);
  if (!rawRows.length) throw new Error('Map CSV is empty');
  const headers = rawRows[0].map((cell) => cell.trim().replace(/^\uFEFF/, ''));
  const unexpected = headers.filter(
    (header) => !(MAP_COLUMNS as readonly string[]).includes(header)
  );
  if (unexpected.length) throw new Error(`Unknown map columns: ${unexpected.join(', ')}`);
  const rows = records(text, MAP_COLUMNS);
  const selected = rows.filter((row) => row.battle_id === battleId);
  if (!selected.length) throw new Error(`No map rows found for battle "${battleId}"`);
  if (selected.some((row) => !row.map_id) || new Set(selected.map((row) => row.map_id)).size !== 1)
    throw new Error(`Map rows for "${battleId}" require one consistent map_id`);
  const map: StageMap = {
    id: selected[0].map_id,
    width: 72,
    height: 48,
    tiles: {},
    landmarks: [],
    meta: {},
    anchors: createDefaultStageDefinition(battleId).map.anchors,
  };
  const seen = new Set<string>();
  for (const row of selected) {
    if (row.schema_version !== String(MAP_SCHEMA_VERSION))
      throw new Error(`Unsupported map schema_version "${row.schema_version}"`);
    if (!(MAP_ROW_TYPES as readonly string[]).includes(row.row_type))
      throw new Error(`Unknown map row_type "${row.row_type}"`);
    if (!row.key) throw new Error(`${row.row_type} row is missing key`);
    const id = `${row.row_type}:${row.key}`;
    if (seen.has(id)) throw new Error(`Duplicate map row "${id}"`);
    seen.add(id);
    if (row.row_type === 'meta') {
      if (!row.value) throw new Error(`meta.${row.key} is missing value`);
      if (
        row.key === 'background_asset' &&
        !/^https?:\/\//i.test(row.value) &&
        (!row.value.startsWith('/') || row.value.startsWith('//'))
      )
        throw new Error('meta.background_asset must be an HTTP(S) or root-relative URL');
      map.meta[row.key] = row.value;
      if (row.key === 'width' || row.key === 'height') {
        const value = numberValue(row.value, `meta.${row.key}`);
        if (value <= 0 || value > 256) throw new Error(`meta.${row.key} must be from 1 to 256`);
        map[row.key] = value;
      }
      if (row.key in map.anchors) {
        const anchor = row.key as keyof StageMap['anchors'];
        map.anchors[anchor] = coordinate(row.value, `meta.${row.key}`, map.width, map.height);
      }
    }
  }
  const tileKeys = new Set<string>();
  for (const row of selected) {
    if (row.row_type === 'tile' || row.row_type === 'landmark') {
      if (!row.x || !row.y) throw new Error(`${row.row_type}.${row.key} requires x and y`);
      const p = coordinate(
        `${row.x},${row.y}`,
        `${row.row_type}.${row.key}`,
        map.width,
        map.height
      );
      const coordKey = `${p.x},${p.y}`;
      if (tileKeys.has(`${row.row_type}:${coordKey}`))
        throw new Error(`Duplicate ${row.row_type} coordinate "${coordKey}"`);
      tileKeys.add(`${row.row_type}:${coordKey}`);
      if (row.row_type === 'tile') {
        if (!(TERRAIN_IDS as readonly string[]).includes(row.terrain_type))
          throw new Error(`tile.${row.key} has unknown terrain_type "${row.terrain_type}"`);
        map.tiles[p.y * map.width + p.x] = row.terrain_type as Terrain;
      } else {
        if (!row.label) throw new Error(`landmark.${row.key} is missing label`);
        if (
          row.asset_url &&
          !/^https?:\/\//i.test(row.asset_url) &&
          (!row.asset_url.startsWith('/') || row.asset_url.startsWith('//'))
        )
          throw new Error(`landmark.${row.key} asset_url must be an HTTP(S) or root-relative URL`);
        map.landmarks.push({ ...p, name: row.label, assetUrl: row.asset_url || undefined });
      }
    }
  }
  if (!seen.has('meta:goal') && map.anchors.sinai) map.anchors.goal = { ...map.anchors.sinai };
  if (map.width !== 72 || map.height !== 48)
    throw new Error('Map dimensions must match the runtime grid (72x48)');
  if (!('width' in map.meta) || !('height' in map.meta))
    throw new Error('Map rows require meta.width and meta.height');
  return map;
}

const SCRIPT_URL =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vTNtIbpV0yFVQoygyhcQXteN-qZ3xLF5j1k5JvfZULBdWi1SbrK8iEebifXUsLCDarKeU2z47SOoU4B/pub?gid=1737040092&single=true&output=csv';
const MAP_URL =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vTNtIbpV0yFVQoygyhcQXteN-qZ3xLF5j1k5JvfZULBdWi1SbrK8iEebifXUsLCDarKeU2z47SOoU4B/pub?gid=1894431841&single=true&output=csv';

async function fetchCsv(url: string): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(`${url}${url.includes('?') ? '&' : '?'}_=${Date.now()}`, {
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`Data request failed: ${response.status}`);
    return await response.text();
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchOptionalMap(battleId: string): Promise<StageMap> {
  try {
    return parseMapCsv(await fetchCsv(MAP_URL), battleId);
  } catch {
    try {
      const base = import.meta.env?.BASE_URL || '/';
      return parseMapCsv(await fetchCsv(`${base}data/map.csv`), battleId);
    } catch {
      return createDefaultStageDefinition(battleId).map;
    }
  }
}

export async function loadBattleScript(battleId = 'exodus_1'): Promise<StageDefinition> {
  let definition: StageDefinition | undefined;
  try {
    definition = parseScriptCsv(await fetchCsv(SCRIPT_URL), battleId);
  } catch (onlineError) {
    try {
      const base = import.meta.env?.BASE_URL || '/';
      definition = parseScriptCsv(await fetchCsv(`${base}data/script.csv`), battleId);
    } catch (snapshotError) {
      console.warn('無法載入戰役資料，沿用內建離線設定。', onlineError, snapshotError);
      definition = createDefaultStageDefinition(battleId);
    }
  }
  definition.map = await fetchOptionalMap(battleId);
  return definition;
}

export type { EventId };

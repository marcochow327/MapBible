import type { Battle } from './battle.ts';
import type { EventId } from './events.ts';
import type { StageDefinition } from './scriptLoader.ts';

export const SAVE_SCHEMA_VERSION = 1;
export const SAVE_STORAGE_KEY = 'mapbible-exodus-save-v1';
export const DIFFICULTY_STORAGE_KEY = 'mapbible-exodus-difficulty';
export const TUTORIAL_STORAGE_KEY = 'mapbible-exodus-tutorial-done';

export type Difficulty = 'story' | 'standard' | 'challenge';

export type DifficultyOption = {
  id: Difficulty;
  label: string;
  description: string;
  softFail: boolean;
  enemyDamageMultiplier: number;
  enemyHpMultiplier: number;
};

// 數值差異保留為設定檔結構，目前全數維持 1.0（不改現行平衡）
export const DIFFICULTY_OPTIONS: Record<Difficulty, DifficultyOption> = {
  story: {
    id: 'story',
    label: '故事',
    description: '失敗時可由階段起點重試，不清除進度。',
    softFail: true,
    enemyDamageMultiplier: 1.0,
    enemyHpMultiplier: 1.0,
  },
  standard: {
    id: 'standard',
    label: '標準',
    description: '現行預設數值與戰役規則。',
    softFail: false,
    enemyDamageMultiplier: 1.0,
    enemyHpMultiplier: 1.0,
  },
  challenge: {
    id: 'challenge',
    label: '挑戰',
    description: '預留高難度檔位（目前維持標準數值）。',
    softFail: false,
    enemyDamageMultiplier: 1.0,
    enemyHpMultiplier: 1.0,
  },
};

export type SerializableBattle = Omit<
  Battle,
  'definition' | 'seen' | 'motion' | 'attackFx' | 'visualFx' | 'autoWaitPending'
> & {
  seen: EventId[];
};

export type SavePayload = {
  version: number;
  battleId: string;
  savedAt: number;
  difficulty: Difficulty;
  state: SerializableBattle;
  checkpoint?: SerializableBattle;
};

export type LoadSaveResult =
  | { status: 'none' }
  | { status: 'incompatible' }
  | { status: 'ok'; payload: SavePayload };

function getStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function serializeBattle(state: Battle): SerializableBattle {
  const {
    definition: _def,
    seen,
    motion: _m,
    attackFx: _a,
    visualFx: _v,
    autoWaitPending: _aw,
    ...rest
  } = state;
  return {
    ...structuredClone(rest),
    seen: Array.from(seen),
  };
}

export function deserializeBattle(
  raw: SerializableBattle,
  definition: StageDefinition
): Battle {
  const cloned = structuredClone(raw);
  return {
    ...cloned,
    definition,
    seen: new Set<EventId>(Array.isArray(cloned.seen) ? cloned.seen : ['intro']),
    autoWaitPending: '',
    motion: null,
    attackFx: null,
    visualFx: null,
  };
}

export function saveCampaignState(
  battleId: string,
  state: Battle,
  difficulty: Difficulty,
  checkpoint?: SerializableBattle,
  storage: Storage | null = getStorage()
): boolean {
  if (!storage) return false;
  try {
    const payload: SavePayload = {
      version: SAVE_SCHEMA_VERSION,
      battleId,
      savedAt: Date.now(),
      difficulty,
      state: serializeBattle(state),
      ...(checkpoint ? { checkpoint } : {}),
    };
    storage.setItem(SAVE_STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function loadCampaignSave(
  battleId: string,
  storage: Storage | null = getStorage()
): LoadSaveResult {
  if (!storage) return { status: 'none' };
  const raw = storage.getItem(SAVE_STORAGE_KEY);
  if (!raw) return { status: 'none' };
  try {
    const parsed = JSON.parse(raw) as Partial<SavePayload>;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      parsed.version !== SAVE_SCHEMA_VERSION ||
      typeof parsed.battleId !== 'string' ||
      !parsed.state ||
      typeof parsed.state.turn !== 'number' ||
      !Array.isArray(parsed.state.units)
    ) {
      storage.removeItem(SAVE_STORAGE_KEY);
      return { status: 'incompatible' };
    }
    if (parsed.battleId !== battleId) return { status: 'none' };
    const difficulty: Difficulty =
      parsed.difficulty && parsed.difficulty in DIFFICULTY_OPTIONS
        ? parsed.difficulty
        : 'standard';
    return {
      status: 'ok',
      payload: {
        version: parsed.version,
        battleId: parsed.battleId,
        savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : Date.now(),
        difficulty,
        state: parsed.state,
        checkpoint: parsed.checkpoint,
      },
    };
  } catch {
    storage.removeItem(SAVE_STORAGE_KEY);
    return { status: 'incompatible' };
  }
}

export function clearCampaignSave(
  battleId?: string,
  storage: Storage | null = getStorage()
): void {
  if (!storage) return;
  if (!battleId) {
    storage.removeItem(SAVE_STORAGE_KEY);
    return;
  }
  const existing = storage.getItem(SAVE_STORAGE_KEY);
  if (!existing) return;
  try {
    const parsed = JSON.parse(existing) as Partial<SavePayload>;
    if (!parsed.battleId || parsed.battleId === battleId) {
      storage.removeItem(SAVE_STORAGE_KEY);
    }
  } catch {
    storage.removeItem(SAVE_STORAGE_KEY);
  }
}

export function loadDifficulty(storage: Storage | null = getStorage()): Difficulty {
  if (!storage) return 'standard';
  const raw = storage.getItem(DIFFICULTY_STORAGE_KEY);
  return raw && raw in DIFFICULTY_OPTIONS ? (raw as Difficulty) : 'standard';
}

export function saveDifficulty(
  difficulty: Difficulty,
  storage: Storage | null = getStorage()
): void {
  if (!storage) return;
  try {
    storage.setItem(DIFFICULTY_STORAGE_KEY, difficulty);
  } catch {
    // Ignore quota errors
  }
}

export function isTutorialDone(storage: Storage | null = getStorage()): boolean {
  if (!storage) return false;
  return storage.getItem(TUTORIAL_STORAGE_KEY) === '1';
}

export function markTutorialDone(storage: Storage | null = getStorage()): void {
  if (!storage) return;
  try {
    storage.setItem(TUTORIAL_STORAGE_KEY, '1');
  } catch {
    // Ignore quota errors
  }
}

export function resetTutorialDone(storage: Storage | null = getStorage()): void {
  if (!storage) return;
  try {
    storage.removeItem(TUTORIAL_STORAGE_KEY);
  } catch {
    // Ignore quota errors
  }
}

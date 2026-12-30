export type FoilGrade = 'S' | 'A' | 'B' | 'normal';

const S_GRADE_IDS = new Set([
  'moses',
  'david',
  'abraham',
  'paul',
  'peter',
  'john',
  'mary',
  'john_baptist',
  'jesus', // 預留 S 級位，不自行生成肖像
]);

const A_GRADE_IDS = new Set([
  'aaron',
  'miriam',
  'joshua',
  'elijah',
  'samuel',
  'solomon',
  'daniel',
  'isaiah',
  'joseph',
  'esther',
]);

const NORMAL_IDS = new Set([
  'civilian',
  'egyptian-foot',
  'chariot',
  'villager_man',
  'villager_woman',
  'villager_child',
  'villager_elder',
  'villager_merchant',
]);

export function getFoilGrade(idOrRole: string): FoilGrade {
  const key = String(idOrRole ?? '')
    .trim()
    .toLowerCase();
  if (S_GRADE_IDS.has(key)) return 'S';
  if (A_GRADE_IDS.has(key)) return 'A';
  if (NORMAL_IDS.has(key)) return 'normal';
  return 'B';
}

export const FOIL_GRADE_LABELS: Record<FoilGrade, string> = {
  S: 'S 級',
  A: 'A 級',
  B: 'B 級',
  normal: '一般',
};

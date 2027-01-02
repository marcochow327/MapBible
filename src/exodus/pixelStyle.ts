export type PixelStyleId = 'A' | 'B' | 'C' | 'D' | 'E';

export type PixelStylePreset = {
  id: PixelStyleId;
  label: string;
  terrainFilter: string;
  crisp: boolean;
};

export const DEFAULT_PIXEL_STYLE: PixelStyleId = 'A';

export const PIXEL_STYLE_ORDER: PixelStyleId[] = ['A', 'B', 'C', 'D', 'E'];

export const STYLE_A: PixelStylePreset = {
  id: 'A',
  label: '75% HD',
  terrainFilter: 'saturate(1.22) contrast(1.05)',
  crisp: false,
};

export const PIXEL_STYLES: Record<PixelStyleId, PixelStylePreset> = {
  A: STYLE_A,
  B: {
    id: 'B',
    label: '羊皮古圖',
    terrainFilter: 'sepia(0.28) saturate(0.94) contrast(1.06) brightness(1.02)',
    crisp: false,
  },
  C: {
    id: 'C',
    label: '原畫柔和',
    terrainFilter: 'none',
    crisp: false,
  },
  D: {
    id: 'D',
    label: '像素銳利',
    terrainFilter: 'contrast(1.12) saturate(1.15)',
    crisp: true,
  },
  E: {
    id: 'E',
    label: '暮色史詩',
    terrainFilter: 'saturate(1.18) contrast(1.1) brightness(0.94) hue-rotate(-6deg)',
    crisp: false,
  },
};

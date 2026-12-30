import type { Point } from './mapData.ts';

export type OpenFxKind =
  | 'fire-pillar'
  | 'water-splash'
  | 'blessing-light'
  | 'slash-impact'
  | 'heal-prayer'
  | 'level-rally';

type SheetMeta = {
  file: string;
  frameWidth: number;
  frameHeight: number;
  frames: number;
  fps: number;
  pivotX: number;
  pivotY: number;
};

const SHEET_SPECS: Record<OpenFxKind, SheetMeta> = {
  'fire-pillar': {
    file: 'fire-pillar.png',
    frameWidth: 64,
    frameHeight: 96,
    frames: 8,
    fps: 12,
    pivotX: 32,
    pivotY: 82,
  },
  'water-splash': {
    file: 'water-splash.png',
    frameWidth: 96,
    frameHeight: 64,
    frames: 8,
    fps: 12,
    pivotX: 48,
    pivotY: 44,
  },
  'blessing-light': {
    file: 'blessing-light.png',
    frameWidth: 64,
    frameHeight: 80,
    frames: 8,
    fps: 11,
    pivotX: 32,
    pivotY: 68,
  },
  'slash-impact': {
    file: 'slash-impact.png',
    frameWidth: 64,
    frameHeight: 64,
    frames: 6,
    fps: 16,
    pivotX: 32,
    pivotY: 32,
  },
  'heal-prayer': {
    file: 'heal-prayer.png',
    frameWidth: 64,
    frameHeight: 80,
    frames: 8,
    fps: 11,
    pivotX: 32,
    pivotY: 66,
  },
  'level-rally': {
    file: 'level-rally.png',
    frameWidth: 64,
    frameHeight: 80,
    frames: 8,
    fps: 11,
    pivotX: 32,
    pivotY: 66,
  },
};

const imageCache = new Map<OpenFxKind, HTMLImageElement>();
const loadingCache = new Map<OpenFxKind, Promise<HTMLImageElement | null>>();

function loadSheet(kind: OpenFxKind): Promise<HTMLImageElement | null> {
  const cached = imageCache.get(kind);
  if (cached) return Promise.resolve(cached);
  const existing = loadingCache.get(kind);
  if (existing) return existing;

  const base = import.meta.env.BASE_URL || '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const url = `${normalizedBase}assets/openfx/${SHEET_SPECS[kind].file}`;

  const promise = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.onload = () => {
      imageCache.set(kind, img);
      resolve(img);
    };
    img.onerror = () => {
      console.warn(`無法載入 OpenFX 特效圖層：${url}`);
      resolve(null);
    };
    img.src = url;
  });
  loadingCache.set(kind, promise);
  return promise;
}

type ActiveOpenFx = {
  kind: OpenFxKind;
  point: Point;
  age: number;
  scale: number;
};

export class OpenFxPlayer {
  private active: ActiveOpenFx[] = [];

  play(kind: OpenFxKind, point: Point, options: { delay?: number; scale?: number } = {}) {
    void loadSheet(kind);
    if (this.active.length >= 6) this.active.shift();
    this.active.push({
      kind,
      point: { ...point },
      age: -(options.delay ?? 0),
      scale: options.scale ?? 0.85,
    });
  }

  hasActive(): boolean {
    return this.active.length > 0;
  }

  clear(): void {
    this.active = [];
  }

  updateAndDraw(
    ctx: CanvasRenderingContext2D,
    deltaSeconds: number,
    fast: boolean,
    tileSize: number,
    tilt: number
  ) {
    const speed = fast ? 2 : 1;
    const dt = Math.min(0.05, Math.max(0, deltaSeconds)) * speed;
    const survivors: ActiveOpenFx[] = [];

    for (const item of this.active) {
      item.age += dt;
      if (item.age < 0) {
        survivors.push(item);
        continue;
      }
      const spec = SHEET_SPECS[item.kind];
      const frameIndex = Math.floor(item.age * spec.fps);
      if (frameIndex >= spec.frames) continue;

      const img = imageCache.get(item.kind);
      if (img && img.complete && img.naturalWidth > 0) {
        const sx = frameIndex * spec.frameWidth;
        const dx = item.point.x * tileSize + tileSize / 2 - spec.pivotX * item.scale;
        const dy = (item.point.y * tileSize + tileSize / 2) * tilt - spec.pivotY * item.scale;
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(
          img,
          sx,
          0,
          spec.frameWidth,
          spec.frameHeight,
          dx,
          dy,
          spec.frameWidth * item.scale,
          spec.frameHeight * item.scale
        );
        ctx.restore();
      }
      survivors.push(item);
    }

    this.active = survivors;
  }
}

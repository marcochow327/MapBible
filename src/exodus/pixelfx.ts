import { Painter } from './pixelfx/src/core/painter.js';
import type {
  PixelfxEffect,
  PixelfxFrame,
  PixelfxMetadata,
  PixelfxOptions,
  PixelfxPainter,
} from './pixelfx/src/types.js';
import { create as createFire, meta as fireMeta } from './pixelfx/src/fx/fire/flame-pillar.js';
import {
  draw as drawBlessing,
  drawBack as drawBlessingBack,
  meta as holyMeta,
} from './pixelfx/src/fx/holy/blessing.js';
import { create as createImpact, meta as impactMeta } from './pixelfx/src/fx/impacts/hit-spark.js';
import { create as createWater, meta as waterMeta } from './pixelfx/src/fx/water/splash.js';
import type { Point } from './mapData.ts';

export type BattleFxKind = 'fire' | 'water' | 'holy' | 'impact';

type EffectSpec = {
  width: number;
  height: number;
  ox: number;
  oy: number;
  scale: number;
  duration: number;
  charge: boolean;
  metadata: PixelfxMetadata;
  create?: (options: PixelfxOptions) => PixelfxEffect;
  palette: string[];
};

const specs: Record<BattleFxKind, EffectSpec> = {
  fire: {
    width: 96,
    height: 176,
    ox: -48,
    oy: -150,
    scale: 0.35,
    duration: 2.45,
    charge: true,
    metadata: fireMeta,
    create: createFire,
    palette: [
      '#4a1712',
      '#8a1f17',
      '#c9281f',
      '#f2561d',
      '#ff8a2a',
      '#ffc23d',
      '#ffe26b',
      '#fff3a6',
      '#ffffff',
    ],
  },
  water: {
    width: 128,
    height: 88,
    ox: -64,
    oy: -60,
    scale: 0.38,
    duration: 2.5,
    charge: true,
    metadata: waterMeta,
    create: createWater,
    palette: [
      '#0a1630',
      '#123063',
      '#1b5596',
      '#2a7fc4',
      '#45a9e3',
      '#86d3f5',
      '#cdf1ff',
      '#ffffff',
    ],
  },
  holy: {
    width: 80,
    height: 128,
    ox: -40,
    oy: -114,
    scale: 0.34,
    duration: 1.25,
    charge: true,
    metadata: holyMeta,
    palette: [
      '#3b1d2a',
      '#7a3a2c',
      '#c4652e',
      '#f0a040',
      '#ffd25e',
      '#fff0a0',
      '#fffbe0',
      '#ffffff',
    ],
  },
  impact: {
    width: 112,
    height: 80,
    ox: -56,
    oy: -50,
    scale: 0.4,
    duration: 0.5,
    charge: false,
    metadata: impactMeta,
    create: createImpact,
    palette: ['#4a1712', '#c9281f', '#f2561d', '#ff8a2a', '#ffe26b', '#fff3a6', '#ffffff'],
  },
};

type ActiveEffect = {
  kind: BattleFxKind;
  point: Point;
  age: number;
  effect: PixelfxEffect;
  options: PixelfxOptions;
  frame: PixelfxFrame;
  painter: PixelfxPainter;
  surface: HTMLCanvasElement;
  surfaceContext: CanvasRenderingContext2D;
  image: ImageData;
  spec: EffectSpec;
  seed: number;
};

function makeFrame(spec: EffectSpec): PixelfxFrame {
  const size = spec.width * spec.height;
  return {
    w: spec.width,
    h: spec.height,
    ox: spec.ox,
    oy: spec.oy,
    color: new Uint32Array(size),
    light: new Uint32Array(size),
  };
}

export class BattleFxLayer {
  private active: ActiveEffect[] = [];
  private seed = 0;

  play(kind: BattleFxKind, point: Point, angle = 0.1, delay = 0) {
    const spec = specs[kind];
    const surface = document.createElement('canvas');
    surface.width = spec.width;
    surface.height = spec.height;
    const surfaceContext = surface.getContext('2d');
    if (!surfaceContext) {
      console.error('無法建立戰鬥特效畫布。');
      return;
    }

    const frame = makeFrame(spec);
    const painter = new Painter(frame) as PixelfxPainter;
    const seed = ++this.seed;
    const options: PixelfxOptions = {
      ...spec.metadata.options,
      palette: spec.palette,
      seed,
      ...(kind === 'impact' ? { aim: angle } : {}),
    };
    const effect = spec.create?.(options) ?? { draw: () => undefined };
    if (this.active.length >= 4) this.active.shift();
    this.active.push({
      kind,
      point: { ...point },
      age: -delay,
      effect,
      options,
      frame,
      painter,
      surface,
      surfaceContext,
      image: surfaceContext.createImageData(spec.width, spec.height),
      spec,
      seed,
    });
  }

  updateAndDraw(
    context: CanvasRenderingContext2D,
    deltaSeconds: number,
    fast: boolean,
    tileSize: number
  ) {
    const speed = fast ? 2 : 1;
    const delta = Math.min(0.05, Math.max(0, deltaSeconds)) * speed;
    const survivors: ActiveEffect[] = [];
    for (const active of this.active) {
      active.age += delta;
      if (active.age < 0) {
        survivors.push(active);
        continue;
      }
      const chargeTime = active.spec.charge ? 0.2 : 0;
      const effectTime = active.age - chargeTime;
      if (effectTime >= active.spec.duration) continue;
      if (effectTime < 0) {
        this.drawCharge(context, active, tileSize, active.age / chargeTime);
        survivors.push(active);
        continue;
      }

      if (active.effect.update) {
        const timeScale = active.spec.metadata.duration / active.spec.duration;
        active.effect.update(delta * timeScale);
      }

      const fadeIn = Math.min(1, effectTime / 0.06);
      const fadeOut = Math.min(1, (active.spec.duration - effectTime) / 0.22);
      active.painter.reset().place(0, 0);
      active.frame.color.fill(0);
      active.frame.light.fill(0);
      active.painter.fade = Math.min(fadeIn, fadeOut);
      active.painter.lightK = active.painter.fade;
      if (active.kind === 'holy') {
        drawBlessingBack(active.painter, effectTime, active.options);
        drawBlessing(active.painter, effectTime, active.options);
      } else {
        active.effect.drawBack?.(active.painter);
        active.effect.draw(active.painter);
      }
      this.composite(active);
      const x = active.point.x * tileSize + tileSize / 2;
      const y = active.point.y * tileSize + tileSize / 2;
      context.save();
      context.globalAlpha = 0.88;
      context.filter = 'blur(0.7px) saturate(0.92)';
      context.imageSmoothingEnabled = true;
      context.drawImage(
        active.surface,
        x + active.spec.ox * active.spec.scale,
        y + active.spec.oy * active.spec.scale,
        active.spec.width * active.spec.scale,
        active.spec.height * active.spec.scale
      );
      context.restore();
      survivors.push(active);
    }
    this.active = survivors;
  }

  clear() {
    this.active = [];
  }

  private drawCharge(
    context: CanvasRenderingContext2D,
    active: ActiveEffect,
    tileSize: number,
    progress: number
  ) {
    const centerX = active.point.x * tileSize + tileSize / 2;
    const centerY = active.point.y * tileSize + tileSize / 2;
    const color =
      active.kind === 'fire' ? '#ffc23d' : active.kind === 'water' ? '#86d3f5' : '#fff0a0';
    context.save();
    context.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 4; i++) {
      const angle = (i / 4) * Math.PI * 2 + active.seed;
      const radius = tileSize * (0.78 - progress * 0.62);
      const x = centerX + Math.cos(angle) * radius;
      const y = centerY + Math.sin(angle) * radius * 0.55;
      context.globalAlpha = (1 - progress) * 0.72;
      context.fillStyle = color;
      context.beginPath();
      context.arc(x, y, 1.5, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
  }

  private composite(active: ActiveEffect) {
    const { color, light } = active.frame;
    const pixels = active.image.data;
    for (let i = 0, offset = 0; i < color.length; i++, offset += 4) {
      const base = color[i];
      const glow = light[i];
      const red = base & 255;
      const green = (base >>> 8) & 255;
      const blue = (base >>> 16) & 255;
      const lightRed = glow & 255;
      const lightGreen = (glow >>> 8) & 255;
      const lightBlue = (glow >>> 16) & 255;
      pixels[offset] = Math.min(255, red + lightRed);
      pixels[offset + 1] = Math.min(255, green + lightGreen);
      pixels[offset + 2] = Math.min(255, blue + lightBlue);
      pixels[offset + 3] = Math.max(
        (base >>> 24) & 255,
        Math.min(144, Math.max(lightRed, lightGreen, lightBlue))
      );
    }
    active.surfaceContext.putImageData(active.image, 0, 0);
  }
}

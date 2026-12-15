import type { SpriteDirection, SpriteFrames } from '../utils/GlbSpriteBaker.ts';
import type { Point } from './mapData.ts';
import { classes, type Role } from './units.ts';
export const facingBetween = (from: Point, to: Point): SpriteDirection =>
  from.x !== to.x ? (from.x < to.x ? 'right' : 'left') : from.y < to.y ? 'down' : 'up';

export const pixelSprites = new WeakSet<HTMLCanvasElement>();
export const isPixelSprite = (canvas: HTMLCanvasElement) => pixelSprites.has(canvas);

const grayscaleCache = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();

export function grayscaleOf(canvas: HTMLCanvasElement): HTMLCanvasElement {
  const cached = grayscaleCache.get(canvas);
  if (cached) return cached;
  const out = document.createElement('canvas');
  out.width = canvas.width;
  out.height = canvas.height;
  const ctx = out.getContext('2d');
  if (!ctx) return canvas;
  ctx.drawImage(canvas, 0, 0);
  try {
    const img = ctx.getImageData(0, 0, out.width, out.height);
    const { data } = img;
    for (let i = 0; i < data.length; i += 4) {
      const lum = Math.round(data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11);
      data[i] = lum;
      data[i + 1] = lum;
      data[i + 2] = lum;
    }
    ctx.putImageData(img, 0, 0);
  } catch {
    return canvas;
  }
  if (isPixelSprite(canvas)) pixelSprites.add(out);
  grayscaleCache.set(canvas, out);
  return out;
}

type PixelView = 'front' | 'back' | 'side';

function drawPixelSprite(role: Role, view: PixelView): HTMLCanvasElement {
  const source = document.createElement('canvas');
  source.width = source.height = 48;
  const ctx = source.getContext('2d');
  if (!ctx) throw new Error('無法建立 2D 部隊精靈圖。');
  ctx.imageSmoothingEnabled = false;
  const [shade, cloth, accent] = classes[role].palette;
  const pixel = (color: string, x: number, y: number, width: number, height: number) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, width, height);
  };

  ctx.fillStyle = '#171a1880';
  ctx.beginPath();
  ctx.ellipse(24, 40, role === 'chariot' ? 18 : 11, 4, 0, 0, Math.PI * 2);
  ctx.fill();

  if (role === 'chariot') {
    pixel('#523c31', 9, 29, 6, 11);
    pixel('#523c31', 33, 29, 6, 11);
    pixel('#c4a16a', 11, 26, 4, 5);
    pixel('#c4a16a', 33, 26, 4, 5);
    pixel('#79523a', 15, 24, 18, 9);
    pixel('#4c352a', 17, 31, 14, 3);
    pixel('#704a36', 17, 13, 14, 13);
    pixel('#8b6041', 18, 9, 12, 9);
    pixel('#47352b', 18, 8, 12, 3);
    pixel(shade, 18, 19, 12, 9);
    pixel(accent, 20, 10, 8, 3);
  } else if (view === 'side') {
    pixel(shade, 21, 34, 6, 7);
    pixel('#332c28', 20, 39, 8, 3);
    pixel(cloth, 16, 20, 15, 16);
    pixel(shade, 28, 23, 5, 12);
    pixel('#9d704e', 19, 10, 10, 12);
    pixel('#49372e', 18, 8, 12, 5);
    pixel(accent, 19, 7, 10, 3);

    if (role === 'moses') {
      pixel('#b8b19c', 23, 20, 7, 6);
      pixel('#9b7545', 33, 13, 3, 29);
      pixel('#d1b675', 31, 12, 7, 3);
    } else if (role === 'aaron') {
      pixel('#dec589', 18, 6, 12, 4);
      pixel('#c5a45e', 16, 18, 15, 4);
      pixel('#9b7545', 33, 17, 3, 25);
    } else if (role === 'miriam') {
      pixel('#583843', 16, 7, 15, 5);
      pixel('#583843', 15, 11, 5, 16);
      pixel('#d9b786', 20, 22, 10, 12);
    } else if (role === 'egyptian-foot') {
      pixel('#d2b369', 17, 5, 14, 5);
      pixel('#9c744b', 15, 24, 6, 9);
      pixel('#b79761', 33, 13, 3, 29);
      pixel('#e1c98d', 31, 12, 7, 3);
    } else {
      pixel('#b99b70', 18, 7, 12, 4);
      pixel('#82684d', 15, 17, 5, 12);
    }
  } else {
    pixel(shade, 18, 34, 5, 7);
    pixel(shade, 26, 34, 5, 7);
    pixel('#332c28', 17, 39, 7, 3);
    pixel('#332c28', 25, 39, 7, 3);
    pixel(cloth, 14, 20, 20, 16);
    pixel(shade, 11, 23, 5, 12);
    pixel(shade, 32, 23, 5, 12);
    pixel(view === 'back' ? '#49372e' : '#9d704e', 18, 10, 12, 12);
    pixel('#49372e', 17, 8, 14, 5);
    pixel(accent, 18, 7, 12, 3);

    if (role === 'moses') {
      if (view === 'front') {
        pixel('#b8b19c', 18, 20, 12, 7);
        pixel('#d8c9a7', 21, 21, 6, 8);
      }
      pixel('#9b7545', 37, 13, 3, 29);
      pixel('#d1b675', 35, 12, 7, 3);
    } else if (role === 'aaron') {
      pixel('#dec589', 17, 6, 14, 4);
      pixel('#c5a45e', 15, 18, 18, 4);
      pixel('#9b7545', 37, 17, 3, 25);
    } else if (role === 'miriam') {
      pixel('#583843', 15, 7, 18, 5);
      pixel('#583843', 14, 11, 4, 16);
      pixel('#583843', 30, 11, 4, 16);
      if (view === 'front') pixel('#d9b786', 17, 22, 14, 12);
    } else if (role === 'egyptian-foot') {
      pixel('#d2b369', 16, 5, 16, 5);
      pixel('#9c744b', 12, 24, 5, 9);
      pixel('#b79761', 38, 13, 3, 29);
      pixel('#e1c98d', 36, 12, 7, 3);
    } else {
      pixel('#b99b70', 17, 7, 14, 4);
      pixel('#82684d', 13, 17, 4, 12);
    }
  }

  pixelSprites.add(source);
  return source;
}

function mirrorCanvas(source: HTMLCanvasElement): HTMLCanvasElement {
  const mirrored = document.createElement('canvas');
  mirrored.width = source.width;
  mirrored.height = source.height;
  const ctx = mirrored.getContext('2d');
  if (!ctx) return source;
  ctx.imageSmoothingEnabled = false;
  ctx.translate(source.width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(source, 0, 0);
  pixelSprites.add(mirrored);
  return mirrored;
}

function drawRoleSprites(role: Role): SpriteFrames {
  const right = drawPixelSprite(role, 'side');
  return {
    down: drawPixelSprite(role, 'front'),
    up: drawPixelSprite(role, 'back'),
    right,
    left: mirrorCanvas(right),
  };
}

export function createFallbackSprites(): Record<Role, SpriteFrames> {
  return {
    moses: drawRoleSprites('moses'),
    aaron: drawRoleSprites('aaron'),
    miriam: drawRoleSprites('miriam'),
    civilian: drawRoleSprites('civilian'),
    'egyptian-foot': drawRoleSprites('egyptian-foot'),
    chariot: drawRoleSprites('chariot'),
  };
}

// 日後若補齊 public/models/egyptian_soldier.glb 與 egyptian_chariot.glb，可改為 true 啟用
const OPTIONAL_ENEMY_GLBS = false;

let startup: Promise<Partial<Record<Role, SpriteFrames>>> | undefined;

export function loadBattleSprites() {
  return (startup ??= (async () => {
    const {
      bakeModelToSprites,
      bakePrimitiveToSprites,
      makeAaronPrimitive,
      makeCivilianPrimitive,
      makeChariotPrimitive,
      makeEgyptianFootPrimitive,
      makeMiriamPrimitive,
      releaseSpriteBakerRenderer,
    } = await import('../utils/GlbSpriteBaker.ts');
    const root = import.meta.env.BASE_URL;
    const characterBaseUrl = `${root}asset/zion3d/characters/`;
    const roles: Role[] = ['moses', 'aaron', 'miriam', 'civilian', 'egyptian-foot', 'chariot'];
    const propBaseUrl = `${root}asset/zion3d/props/`;
    const results = await Promise.allSettled([
      bakeModelToSprites(
        `${characterBaseUrl}moses.glb`,
        undefined,
        ['staff', 'tablets'],
        propBaseUrl
      ),
      bakeModelToSprites(
        `${characterBaseUrl}aaron.glb`,
        makeAaronPrimitive,
        ['censer'],
        propBaseUrl
      ),
      bakeModelToSprites(
        `${characterBaseUrl}miriam.glb`,
        makeMiriamPrimitive,
        ['tambourine'],
        propBaseUrl
      ),
      bakeModelToSprites(
        [
          `${root}asset/zion3d/characters/villager_man.glb`,
          `${root}asset/zion3d/characters/villager_woman.glb`,
        ],
        makeCivilianPrimitive
      ),
      OPTIONAL_ENEMY_GLBS
        ? bakeModelToSprites(`${root}models/egyptian_soldier.glb`, makeEgyptianFootPrimitive)
        : bakePrimitiveToSprites('primitive:egyptian-foot', makeEgyptianFootPrimitive),
      OPTIONAL_ENEMY_GLBS
        ? bakeModelToSprites(`${root}models/egyptian_chariot.glb`, makeChariotPrimitive)
        : bakePrimitiveToSprites('primitive:chariot', makeChariotPrimitive),
    ]);
    releaseSpriteBakerRenderer();
    const sprites: Partial<Record<Role, SpriteFrames>> = {};
    results.forEach((result, i) => {
      if (result.status === 'fulfilled') sprites[roles[i]] = result.value;
      else console.warn(`無法烘焙戰役部隊圖像：${roles[i]}`, result.reason);
    });
    if (import.meta.env.DEV) {
      (
        window as Window & { __exodusSprites?: Partial<Record<Role, SpriteFrames>> }
      ).__exodusSprites = sprites;
    }
    return sprites;
  })().catch((error) => {
    console.error('無法載入精靈圖烘焙程式。', error);
    return {};
  }));
}

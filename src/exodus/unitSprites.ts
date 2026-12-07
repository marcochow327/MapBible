import type { SpriteDirection, SpriteFrames } from '../utils/GlbSpriteBaker.ts';
import type { Point } from './mapData.ts';
import { classes, type Role } from './units.ts';

export const facingBetween = (from: Point, to: Point): SpriteDirection =>
  from.x !== to.x ? (from.x < to.x ? 'right' : 'left') : from.y < to.y ? 'down' : 'up';

function drawPixelSprite(role: Role, direction: SpriteDirection) {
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
  } else {
    pixel(shade, 18, 34, 5, 7);
    pixel(shade, 26, 34, 5, 7);
    pixel('#332c28', 17, 39, 7, 3);
    pixel('#332c28', 25, 39, 7, 3);
    pixel(cloth, 14, 20, 20, 16);
    pixel(shade, 11, 23, 5, 12);
    pixel(shade, 32, 23, 5, 12);
    pixel('#9d704e', 18, 10, 12, 12);
    pixel('#49372e', 17, 8, 14, 5);
    pixel(accent, 18, 7, 12, 3);

    if (role === 'moses') {
      pixel('#b8b19c', 18, 20, 12, 7);
      pixel('#d8c9a7', 21, 21, 6, 8);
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
      pixel('#d9b786', 17, 22, 14, 12);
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

  const rotation = { down: 0, right: Math.PI / 2, up: Math.PI, left: -Math.PI / 2 }[direction];
  if (!rotation) return source;
  const rotated = document.createElement('canvas');
  rotated.width = rotated.height = 48;
  const rotatedContext = rotated.getContext('2d');
  if (!rotatedContext) throw new Error('無法建立方向精靈圖。');
  rotatedContext.imageSmoothingEnabled = false;
  rotatedContext.translate(24, 24);
  rotatedContext.rotate(rotation);
  rotatedContext.drawImage(source, -24, -24);
  return rotated;
}

function drawRoleSprites(role: Role): SpriteFrames {
  return {
    down: drawPixelSprite(role, 'down'),
    left: drawPixelSprite(role, 'left'),
    right: drawPixelSprite(role, 'right'),
    up: drawPixelSprite(role, 'up'),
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

let startup: Promise<Partial<Record<Role, SpriteFrames>>> | undefined;

export function loadBattleSprites() {
  return (startup ??= (async () => {
    const {
      bakeModelToSprites,
      makeAaronPrimitive,
      makeCivilianPrimitive,
      makeChariotPrimitive,
      makeEgyptianFootPrimitive,
      makeMiriamPrimitive,
      releaseSpriteBakerRenderer,
    } = await import('../utils/GlbSpriteBaker.ts');
    const root = import.meta.env.BASE_URL;
    const roles: Role[] = ['moses', 'aaron', 'miriam', 'civilian', 'egyptian-foot', 'chariot'];
    const results = await Promise.allSettled([
      bakeModelToSprites(`${root}asset/zion3d/characters/moses.glb`),
      bakeModelToSprites(`${root}models/aaron.glb`, makeAaronPrimitive),
      bakeModelToSprites(`${root}models/miriam.glb`, makeMiriamPrimitive),
      bakeModelToSprites(`${root}models/israelite.glb`, makeCivilianPrimitive),
      bakeModelToSprites(`${root}models/egyptian_soldier.glb`, makeEgyptianFootPrimitive),
      bakeModelToSprites(`${root}models/egyptian_chariot.glb`, makeChariotPrimitive),
    ]);
    releaseSpriteBakerRenderer();
    const sprites: Partial<Record<Role, SpriteFrames>> = {};
    results.forEach((result, i) => {
      if (result.status === 'fulfilled') sprites[roles[i]] = result.value;
      else console.warn(`無法烘焙戰役部隊圖像：${roles[i]}`, result.reason);
    });
    return sprites;
  })().catch((error) => {
    console.error('無法載入精靈圖烘焙程式。', error);
    return {};
  }));
}

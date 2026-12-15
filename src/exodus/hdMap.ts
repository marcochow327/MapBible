import { SHORE, TILE, type Point } from './mapData.ts';

export const mapURL = `${import.meta.env.BASE_URL}assets/maps/exodus_hand_map.jpg`;

export function getMapURL(assetUrl?: string) {
  if (!assetUrl) return mapURL;
  if (/^https?:\/\//i.test(assetUrl)) return assetUrl;
  return `${import.meta.env.BASE_URL}${assetUrl.replace(/^\/+/, '')}`;
}

export function paintSeabed(
  ctx: CanvasRenderingContext2D,
  atlas: HTMLImageElement,
  x: number,
  y: number
) {
  const { width, height } = atlas;
  const layer = ctx.createLinearGradient(0, y, 0, y + TILE);
  layer.addColorStop(0, '#49392b80');
  layer.addColorStop(0.35, '#cda17733');
  layer.addColorStop(1, '#31251a74');
  ctx.drawImage(
    atlas,
    (0.32 + ((x / TILE) % 4) * 0.019) * width,
    (0.45 + ((y / TILE) % 2) * 0.022) * height,
    0.019 * width,
    0.022 * height,
    x,
    y,
    TILE,
    TILE
  );
  ctx.fillStyle = layer;
  ctx.fillRect(x, y, TILE, TILE);
}

export function paintWall(ctx: CanvasRenderingContext2D, p: Point, time: number) {
  const x = p.x * TILE;
  const north = p.y < SHORE.y;
  const y = (p.y + Number(north)) * TILE;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, north ? -1 : 1);
  const water = ctx.createLinearGradient(0, 0, 0, TILE * 0.72);
  water.addColorStop(0, '#e0eadb');
  water.addColorStop(0.21, '#7bb1af');
  water.addColorStop(0.51, '#397a85db');
  water.addColorStop(1, '#24536100');
  ctx.fillStyle = water;
  ctx.fillRect(0, 0, TILE, TILE * 0.72);
  for (let i = 0; i < 8; i++) {
    const offset = (i / 8 + time * 0.00035 + p.x * 0.17) % 1;
    ctx.fillStyle = i % 2 ? '#d9eee0a8' : '#daeac961';
    ctx.beginPath();
    ctx.ellipse(
      i * (TILE / 8) + 2,
      offset * TILE * 0.6,
      1.8 - offset,
      1 - offset * 0.66,
      0,
      0,
      2 * Math.PI
    );
    ctx.fill();
  }
  ctx.restore();
}

export function paintFire(ctx: CanvasRenderingContext2D, x: number, y: number, time: number) {
  const cx = x + TILE / 2;
  const cy = y + TILE * 0.54;
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, TILE * 0.55);
  glow.addColorStop(0, '#ffda7cbe');
  glow.addColorStop(0.48, '#ed902680');
  glow.addColorStop(1, '#b6472100');
  ctx.fillStyle = glow;
  ctx.fillRect(x, y, TILE, TILE);
  for (let i = 0; i < 6; i++) {
    const age = (time * (0.0011 + i * 0.00008) + i * 0.29) % 1;
    ctx.fillStyle = i % 2 ? `rgba(249, 211, 123, ${1 - age})` : `rgba(223, 99, 39, ${1 - age})`;
    ctx.beginPath();
    ctx.ellipse(
      cx + Math.sin(i * 3.3 + age * 6) * (3 + age * 7),
      cy + 7 - age * TILE * 0.72,
      3 - age * 2.2,
      6 - age * 4.7,
      ((i % 3) - 1) * 0.3,
      0,
      2 * Math.PI
    );
    ctx.fill();
  }
}

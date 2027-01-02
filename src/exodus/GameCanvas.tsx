import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { allUnits, fireAt, movementSupplyCost, type Battle, type Paths } from './battle.ts';
import {
  FAR_SHORE,
  HEIGHT,
  SHORE,
  TILE,
  WIDTH,
  atGoal,
  hashTile,
  inCorridor,
  inside,
  key,
  landmarks,
  terrainAt,
  terrainInfo,
  waterWall,
} from './mapData.ts';
import type { Point } from './mapData.ts';
import { isEnemy, unitStats, type Role } from './units.ts';
import { getMapURL, paintFire, paintSeabed, paintWall } from './hdMap.ts';
import {
  exportTerrain,
  isPaintTerrain,
  painterTypes,
  type PaintTerrain,
} from './terrainPainter.ts';
import {
  createFallbackSprites,
  facingBetween,
  grayscaleOf,
  isPixelSprite,
  loadBattleSprites,
} from './unitSprites.ts';
import { buildDecorLayer } from './decor.ts';
import type { SpriteDirection, SpriteFrames } from '../utils/GlbSpriteBaker.ts';
import { tiltOf, type ViewMode } from './projection.ts';
import { DEFAULT_PIXEL_STYLE, PIXEL_STYLES, type PixelStyleId } from './pixelStyle.ts';
import { visibleClustersForZoom, type KnowledgeCluster } from './knowledgePoints.ts';
import { OpenFxPlayer, type OpenFxKind } from './openfxPlayer.ts';
import { playBattleSound } from './battleSound.ts';

const WORLD_W = WIDTH * TILE;
const WORLD_H = HEIGHT * TILE;
const clamp = (value: number, max: number) => Math.min(Math.max(0, value), Math.max(0, max));
type Props = {
  state: Battle;
  paths: Paths;
  attacks: Set<number>;
  danger: Set<number>;
  skillRange: Set<number>;
  grid: boolean;
  fast: boolean;
  soundEnabled: boolean;
  activate: (p: Point) => void;
  viewMode: ViewMode;
  showKnowledge: boolean;
  pixelStyle?: PixelStyleId;
  knowledgeClusters: KnowledgeCluster[];
  onSelectKnowledge?: (cluster: KnowledgeCluster) => void;
  onSelectedAnchor?: (pos: { x: number; y: number; visible: boolean } | null) => void;
};

export function GameCanvas(props: Props) {
  const board = useRef<HTMLCanvasElement>(null);
  const map = useRef<HTMLCanvasElement>(null);
  const cursorStatus = useRef<HTMLSpanElement>(null);
  const latest = useRef(props);
  const [painting, setPainting] = useState(false);
  const [brush, setBrush] = useState<PaintTerrain>('deep_water');
  const [message, setMessage] = useState('');
  const [mapError, setMapError] = useState(false);
  const edits = useRef(new Map<number, PaintTerrain>());
  const painter = useRef({ painting, brush });
  useLayoutEffect(() => {
    latest.current = props;
  }, [props]);
  useLayoutEffect(() => {
    painter.current = { painting, brush };
  }, [painting, brush]);
  useEffect(() => {
    const toggle = () => {
      setPainting((value) => !value);
      setMessage('');
    };
    window.addEventListener('exodus-toggle-painter', toggle);
    return () => window.removeEventListener('exodus-toggle-painter', toggle);
  }, []);

  useLayoutEffect(() => {
    painter.current = { painting, brush };
  }, [painting, brush]);
  useEffect(() => {
    const canvas = board.current;
    const mini = map.current;
    const ctx = canvas?.getContext('2d');
    const mx = mini?.getContext('2d');
    if (!canvas || !mini || !ctx || !mx) {
      console.error('無法啟動畫布戰場。');
      return;
    }

    const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const atlas = new Image();
    const activeMapURL = getMapURL(props.state.definition.map.meta.background_asset);
    const overview = document.createElement('canvas');
    overview.width = mini.width;
    overview.height = mini.height;
    let mapReady = false;
    let alive = true;
    const sprites: Record<Role, SpriteFrames> = createFallbackSprites();
    const decor = buildDecorLayer();
    const facings = new Map<string, SpriteDirection>();
    atlas.onload = () => {
      const brush = overview.getContext('2d');
      if (!brush) throw new Error('無法繪製戰術小地圖。');
      brush.imageSmoothingEnabled = true;
      brush.imageSmoothingQuality = 'high';
      brush.drawImage(atlas, 0, 0, mini.width, mini.height);
      mapReady = true;
      dirty = true;
    };
    atlas.onerror = () => {
      console.error(`無法載入戰役地圖：${activeMapURL}`);
      setMapError(true);
    };
    atlas.src = activeMapURL;
    void loadBattleSprites().then((frames) => {
      if (!alive) return;
      Object.assign(sprites, frames);
      dirty = true;
    });
    let width = 0;
    let height = 0;
    let dpr = 1;
    let zoom = 1;
    let restoreZoom = 1;
    let restoreTarget = { x: 0, y: 0 };
    let focusedEnemy = false;
    let focusedId = '';
    let last: Props | undefined;
    let lastFrame = -1;
    let lastIdleTick = -1;
    let lastTurn = 0;
    let supplyCache: {
      paths?: Paths;
      selected?: string;
      split?: boolean;
      supplies?: number;
      map: Map<number, number>;
    } = {
      map: new Map(),
    };
    let revealAt = 0;
    let moveAt = 0;
    let motion: Battle['motion'] = null;
    let raf = 0;
    let camera = { x: 0, y: 0 };
    let target = { x: 0, y: 0 };
    let panEase = 0.24;
    let shorePulseAt = 0;
    let cursor: Point = { ...latest.current.state.units[0] };
    let focusMarker = false;
    let visible = false;
    let dirty = true;
    let drag: {
      id: number;
      x: number;
      y: number;
      camera: Point;
      moved: boolean;
      stroke?: Point;
    } | null = null;
    let lastPainter = painter.current;
    const hpSeen = new Map<string, number>();
    let floaters: { x: number; y: number; text: string; color: string; at: number }[] = [];
    let attackSeenSeq = 0;
    let attackAt = 0;
    let visualSeenSeq = 0;
    let lastFloaterTick = -1;
    let lastFxFrame = 0;
    let lastAnchorKey = '';
    let lastPhaseSeen = latest.current.state.phase;
    let lastOutcomeSeen = latest.current.state.outcome;
    let prevEnemies = new Map<string, Point>();
    let dissolves: Array<{ x: number; y: number; at: number }> = [];
    let directorStartAt = 0;
    let directorDuration = 4200;
    let directorActive = false;
    let splitPlayedBefore = false;
    let lastDirectorCaption = '';
    const openFx = new OpenFxPlayer();

    const tilt = () => tiltOf(latest.current.viewMode);
    const bounded = (p: Point) => ({
      x: clamp(p.x, WORLD_W - width / zoom),
      y: clamp(p.y, WORLD_H * tilt() - height / zoom),
    });
    const centerOn = (p: Point) => {
      target = bounded({
        x: p.x * TILE + TILE / 2 - width / zoom / 2,
        y: (p.y * TILE + TILE / 2) * tilt() - height / zoom / 2,
      });
    };
    const showOpening = (p: Point) => {
      centerOn(p);
    };
    const size = () => {
      const bounds = canvas.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      const first = width === 0;
      width = bounds.width;
      height = bounds.height;
      const rawDpr = window.devicePixelRatio || 1;
      const lowDevice =
        width < 640 ||
        (typeof navigator !== 'undefined' && (navigator.hardwareConcurrency || 8) <= 4) ||
        (window as Window & { mapbibleDeviceTier?: string }).mapbibleDeviceTier === 'low';
      dpr = lowDevice ? Math.min(rawDpr, 1.5) : rawDpr;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      if (first) {
        zoom = width < 640 ? 1.3 : 1;
        showOpening(latest.current.state.units[0]);
      }
      const minZ = Math.max(0.55, width / WORLD_W, height / (WORLD_H * tilt()));
      if (zoom < minZ) zoom = minZ;
      target = bounded(target);
      camera = first ? { ...target } : bounded(camera);
      dirty = true;
    };

    const renderMini = (data: Props) => {
      const { state } = data;
      const map = state.definition.map;
      const shore = map.anchors.shore_west ?? SHORE;
      const farShore = map.anchors.shore_east ?? FAR_SHORE;
      const sx = mini.width / WIDTH;
      const sy = mini.height / HEIGHT;
      mx.fillStyle = '#1b292b';
      mx.fillRect(0, 0, mini.width, mini.height);
      if (mapReady) mx.drawImage(overview, 0, 0);
      if (!mapReady) {
        for (const [index, terrain] of Object.entries(state.definition.map.tiles)) {
          const x = Number(index) % WIDTH;
          const y = Math.floor(Number(index) / WIDTH);
          const color = terrainInfo[terrain].colors[Math.floor(hashTile(x, y) * 3)];
          mx.fillStyle = color;
          mx.fillRect(x * sx, y * sy, Math.ceil(sx), Math.ceil(sy));
        }
      }
      if (state.split) {
        mx.fillStyle = '#ac825c';
        mx.fillRect((shore.x + 1) * sx, shore.y * sy, (farShore.x - shore.x - 1) * sx, 2 * sy);
      }
      mx.strokeStyle = '#f5dda2';
      const vx = (camera.x / TILE) * sx;
      const vy = (camera.y / tilt() / TILE) * sy;
      mx.strokeRect(
        vx + 0.5,
        vy + 0.5,
        Math.min(mini.width - vx - 1, (width / zoom / TILE) * sx),
        Math.min(mini.height - vy - 1, (height / zoom / tilt() / TILE) * sy)
      );
      for (const unit of allUnits(state)) {
        mx.fillStyle = '#20211e';
        mx.fillRect(unit.x * sx - 1, unit.y * sy - 1, sx + 2, sy + 2);
        mx.fillStyle = isEnemy(unit) ? '#f67b66' : '#84c8ff';
        mx.fillRect(unit.x * sx, unit.y * sy, sx, sy);
      }
    };

    const paint = (data: Props, time: number, deltaSeconds: number) => {
      const { state } = data;
      const map = state.definition.map;
      const shore = map.anchors.shore_west ?? SHORE;
      const farShore = map.anchors.shore_east ?? FAR_SHORE;
      const selectedUnit = state.units.find((unit) => unit.id === state.selected);
      const reduced = motionPreference.matches;
      const directorElapsed =
        directorActive && !reduced ? time - directorStartAt : directorDuration;
      const directorProg = directorActive ? Math.min(1, directorElapsed / directorDuration) : 1;
      if (directorActive && directorProg >= 1) {
        directorActive = false;
        if (lastDirectorCaption) {
          lastDirectorCaption = '';
          window.dispatchEvent(
            new CustomEvent('exodus-redsea-director', { detail: { active: false, caption: '' } })
          );
        }
      }
      const reveal = !state.split
        ? 0
        : reduced || !revealAt
          ? 1
          : directorActive
            ? Math.max(0, Math.min(1, (directorProg - 0.35) / 0.45))
            : Math.min(1, (time - revealAt) / (data.fast ? 260 : 800));
      const { x: left, y: top } = camera;
      const t = tilt();
      const topWorld = top / t;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      if (t < 1) {
        const sky = ctx.createLinearGradient(0, 0, 0, height);
        sky.addColorStop(0, '#7fa8c4');
        sky.addColorStop(0.35, '#c9d6c8');
        sky.addColorStop(1, '#1b292b');
        ctx.fillStyle = sky;
      } else ctx.fillStyle = '#1b292b';
      ctx.fillRect(0, 0, width, height);
      // 地面層：世界座標繪製，y 經投影壓縮
      const isMobileDegraded =
        width < 640 ||
        (typeof navigator !== 'undefined' && (navigator.hardwareConcurrency || 8) <= 4) ||
        (window as Window & { mapbibleDeviceTier?: string }).mapbibleDeviceTier === 'low';
      const activeStyle = PIXEL_STYLES[data.pixelStyle ?? DEFAULT_PIXEL_STYLE] ?? PIXEL_STYLES.A;
      ctx.setTransform(dpr * zoom, 0, 0, dpr * zoom * t, -left * dpr * zoom, -top * dpr * zoom);
      const vw = Math.min(WORLD_W - left, width / zoom + TILE);
      const vh = Math.min(WORLD_H - topWorld, height / zoom / t + TILE);
      if (mapReady && vw > 0 && vh > 0) {
        const k = atlas.naturalWidth / WORLD_W;
        const prevSmoothing = ctx.imageSmoothingEnabled;
        ctx.imageSmoothingEnabled = !activeStyle.crisp;
        ctx.filter = isMobileDegraded ? 'none' : activeStyle.terrainFilter;
        ctx.drawImage(atlas, left * k, topWorld * k, vw * k, vh * k, left, topWorld, vw, vh);
        ctx.filter = 'none';
        ctx.imageSmoothingEnabled = prevSmoothing;
      }
      if (!mapReady && vw > 0 && vh > 0) {
        ctx.drawImage(decor, left * 2, topWorld * 2, vw * 2, vh * 2, left, topWorld, vw, vh);
      }
      if (
        supplyCache.paths !== data.paths ||
        supplyCache.selected !== state.selected ||
        supplyCache.split !== state.split ||
        supplyCache.supplies !== state.supplies
      ) {
        const nextMap = new Map<number, number>();
        if (selectedUnit) {
          for (const index of data.paths.keys()) {
            const cost = movementSupplyCost(state, selectedUnit, data.paths, index);
            if (cost > 0) nextMap.set(index, cost);
          }
        }
        supplyCache = {
          paths: data.paths,
          selected: state.selected,
          split: state.split,
          supplies: state.supplies,
          map: nextMap,
        };
      }
      const units = allUnits(state);
      const occupied = new Set(state.units.map(key));
      const fxTime = reduced ? 0 : time;
      for (
        let y = Math.max(0, Math.floor(topWorld / TILE));
        y < Math.min(HEIGHT, (topWorld + height / zoom / t) / TILE);
        y++
      ) {
        for (
          let x = Math.floor(left / TILE);
          x < Math.min(WIDTH, (left + width / zoom) / TILE);
          x++
        ) {
          const p = { x, y };
          const px = x * TILE;
          const py = y * TILE;
          if (!mapReady && Object.prototype.hasOwnProperty.call(map.tiles, key(p))) {
            const terrain = terrainAt(p, state.split, map);
            const color = terrainInfo[terrain].colors[Math.floor(hashTile(x, y) * 3)];
            ctx.fillStyle = color;
            ctx.fillRect(px, py, TILE, TILE);
          }
          const revealed = (x - shore.x) / (farShore.x - shore.x - 1) <= reveal;
          if (state.split && revealed) {
            if (mapReady && inCorridor(p, map)) paintSeabed(ctx, atlas, px, py);
            if (waterWall(p, map)) paintWall(ctx, p, fxTime);
          }
          if (atGoal(p, map)) {
            ctx.strokeStyle = '#f3d695';
            ctx.setLineDash([3, 3]);
            ctx.strokeRect(px + 4, py + 4, TILE - 8, TILE - 8);
            ctx.setLineDash([]);
          }
          const index = key(p);
          if (data.danger.has(index)) {
            ctx.fillStyle = '#a3282a55';
            ctx.fillRect(px, py, TILE, TILE);
            ctx.strokeStyle = '#e17a6366';
            ctx.strokeRect(px + 1.5, py + 1.5, TILE - 3, TILE - 3);
          }
          if (data.paths.has(index) && !occupied.has(index)) {
            const supplyCost = supplyCache.map.get(index) ?? 0;
            const unaffordable = supplyCost > state.supplies;
            ctx.fillStyle = unaffordable ? '#bb454d88' : supplyCost > 0 ? '#d59c3066' : '#438bd466';
            ctx.fillRect(px, py, TILE, TILE);
            ctx.strokeStyle = unaffordable ? '#ffc0b8' : supplyCost > 0 ? '#ffe19a' : '#a0d6efb0';
            ctx.strokeRect(px + 2.5, py + 2.5, TILE - 5, TILE - 5);
            if (supplyCost > 0) {
              ctx.font = 'bold 9px sans-serif';
              ctx.textAlign = 'right';
              ctx.fillStyle = unaffordable ? '#fff1ed' : '#fff4d4';
              ctx.fillText(`−${supplyCost}`, px + TILE - 3, py + 10);
            }
          }
          if (terrainAt(p, state.split, state.definition.map) === 'oasis') {
            ctx.save();
            ctx.translate(px + TILE - 8, py + 8);
            ctx.fillStyle = '#55e3d0';
            ctx.strokeStyle = '#173c3b';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(0, -6);
            ctx.bezierCurveTo(2, -2, 5, 1, 5, 3);
            ctx.arc(0, 3, 5, 0, Math.PI);
            ctx.bezierCurveTo(-5, 1, -2, -2, 0, -6);
            ctx.fill();
            ctx.stroke();
            ctx.restore();
          }
          if (data.attacks.has(index)) {
            ctx.fillStyle = '#db9d3e66';
            ctx.fillRect(px, py, TILE, TILE);
            ctx.strokeStyle = '#ffe0a0';
            ctx.strokeRect(px + 2.5, py + 2.5, TILE - 5, TILE - 5);
          }
          const edit = painter.current.painting ? edits.current.get(index) : undefined;
          if (edit) {
            ctx.fillStyle = `${painterTypes[edit].color}99`;
            ctx.fillRect(px, py, TILE, TILE);
          }
          if (data.skillRange.has(index)) {
            ctx.strokeStyle = '#ff926d';
            ctx.setLineDash([4, 3]);
            ctx.strokeRect(px + 3.5, py + 3.5, TILE - 7, TILE - 7);
            ctx.setLineDash([]);
          }
          if (fireAt(state, p)) paintFire(ctx, px, py, fxTime);
        }
      }
      if (data.grid || painter.current.painting) {
        ctx.beginPath();
        ctx.lineWidth = 1 / zoom;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
        for (
          let x = Math.floor(left / TILE) * TILE;
          x <= Math.min(WORLD_W, left + width / zoom);
          x += TILE
        ) {
          ctx.moveTo(x, 0);
          ctx.lineTo(x, WORLD_H);
        }
        for (
          let y = Math.floor(topWorld / TILE) * TILE;
          y <= Math.min(WORLD_H, topWorld + height / zoom / t);
          y += TILE
        ) {
          ctx.moveTo(0, y);
          ctx.lineTo(WORLD_W, y);
        }
        ctx.stroke();
        ctx.lineWidth = 1;
      }
      if (!state.seaClosed) {
        const targets = state.split
          ? [{ tiles: [farShore], label: '摩西合海位置' }]
          : [{ tiles: [{ ...shore }, { x: shore.x, y: shore.y + 1 }], label: '摩西舉杖分海' }];
        ctx.font = 'bold 10px "Microsoft JhengHei", sans-serif';
        ctx.textAlign = 'center';
        for (const target of targets) {
          for (const tile of target.tiles) {
            const x = tile.x * TILE;
            const y = tile.y * TILE;
            const pulsing = !state.split && shorePulseAt > 0 && time - shorePulseAt < 2400;
            const phaseFlip = pulsing && Math.floor((time - shorePulseAt) / 300) % 2 === 0;
            ctx.fillStyle = pulsing
              ? phaseFlip
                ? 'rgba(0, 245, 255, 0.35)'
                : 'rgba(255, 190, 11, 0.35)'
              : '#f4d57c22';
            ctx.fillRect(x + 2, y + 2, TILE - 4, TILE - 4);
            ctx.strokeStyle = pulsing ? (phaseFlip ? '#00f5ff' : '#ffbe0b') : '#ffe3a0';
            ctx.lineWidth = pulsing ? 3 : 1;
            ctx.setLineDash(pulsing ? [] : [3, 2]);
            ctx.strokeRect(x + 2.5, y + 2.5, TILE - 5, TILE - 5);
            ctx.setLineDash([]);
            ctx.lineWidth = 1;
          }
          const centerX =
            target.tiles.reduce((sum, tile) => sum + (tile.x + 0.5) * TILE, 0) /
            target.tiles.length;
          const topY = Math.min(...target.tiles.map((tile) => tile.y)) * TILE - 5;
          const labelWidth = ctx.measureText(target.label).width + 8;
          ctx.fillStyle = '#29231de8';
          ctx.fillRect(centerX - labelWidth / 2, topY - 12, labelWidth, 14);
          ctx.fillStyle = '#ffe5a7';
          ctx.fillText(target.label, centerX, topY - 2);
        }
      }
      const actors = units
        .map((unit) => {
          let p: Point = unit;
          if (motion?.id === unit.id && !reduced) {
            const segment = (time - moveAt) / (data.fast ? 50 : 150);
            const i = Math.floor(segment);
            if (i + 1 < motion.path.length) {
              const from = motion.path[i];
              const to = motion.path[i + 1];
              p = {
                x: from.x + (to.x - from.x) * (segment - i),
                y: from.y + (to.y - from.y) * (segment - i),
              };
              facings.set(unit.id, facingBetween(from, to));
            } else {
              const { path } = motion;
              facings.set(unit.id, facingBetween(path[path.length - 2], path[path.length - 1]));
              motion = null;
            }
          }
          return { unit, p };
        })
        .sort((a, b) => a.p.y - b.p.y);
      // 標籤與單位層：不壓縮字形/精靈，位置經投影
      ctx.setTransform(dpr * zoom, 0, 0, dpr * zoom, -left * dpr * zoom, -top * dpr * zoom);
      ctx.font = 'bold 12px "Microsoft JhengHei", sans-serif';
      ctx.textAlign = 'center';
      // 山丘／城鎮南立面（曹操傳式高度表現）
      if (t < 1) {
        for (
          let y = Math.max(0, Math.floor(topWorld / TILE));
          y < Math.min(HEIGHT, (topWorld + height / zoom / t) / TILE);
          y++
        ) {
          for (
            let x = Math.floor(left / TILE);
            x < Math.min(WIDTH, (left + width / zoom) / TILE);
            x++
          ) {
            const terrain = terrainAt({ x, y }, state.split, state.definition.map);
            const h =
              terrain === 'mountain' ? 26 : terrain === 'outcrop' ? 16 : terrain === 'town' ? 8 : 0;
            if (!h) continue;
            const occludes = actors.some(
              ({ p }) => Math.round(p.x) === x && Math.round(p.y) === y - 1
            );
            ctx.globalAlpha = occludes ? 0.35 : 1;
            const fx = x * TILE,
              fy = (y + 1) * TILE * t;
            const grad = ctx.createLinearGradient(0, fy - h, 0, fy);
            grad.addColorStop(0, terrain === 'town' ? '#8a6a4a88' : '#5d524488');
            grad.addColorStop(1, '#2e282088');
            ctx.fillStyle = grad;
            if (terrain === 'town') {
              // 立體民宅：牆身＋紅瓦屋頂＋門窗
              ctx.fillStyle = '#00000030';
              ctx.beginPath();
              ctx.ellipse(fx + TILE / 2 + 2, fy + 2, TILE * 0.55, 5, 0, 0, Math.PI * 2);
              ctx.fill();
              const wall = ctx.createLinearGradient(0, fy - 14, 0, fy);
              wall.addColorStop(0, '#f2e2c0');
              wall.addColorStop(1, '#cbb086');
              ctx.fillStyle = wall;
              ctx.fillRect(fx + 5, fy - 14, TILE - 10, 14);
              ctx.fillStyle = '#b8a078';
              ctx.fillRect(fx + TILE - 9, fy - 14, 4, 14);
              const roof = ctx.createLinearGradient(0, fy - 26, 0, fy - 13);
              roof.addColorStop(0, '#c95f3a');
              roof.addColorStop(1, '#9c4526');
              ctx.fillStyle = roof;
              ctx.beginPath();
              ctx.moveTo(fx + 2, fy - 13);
              ctx.lineTo(fx + TILE / 2, fy - 27);
              ctx.lineTo(fx + TILE - 2, fy - 13);
              ctx.closePath();
              ctx.fill();
              ctx.strokeStyle = '#7e3519';
              ctx.lineWidth = 1;
              for (let i = 1; i <= 3; i++) {
                ctx.beginPath();
                ctx.moveTo(fx + 2 + i * 4, fy - 13 - i * 3.4);
                ctx.lineTo(fx + TILE - 2 - i * 4, fy - 13 - i * 3.4);
                ctx.stroke();
              }
              ctx.fillStyle = '#6e4a2c';
              ctx.fillRect(fx + TILE / 2 - 3, fy - 9, 6, 9);
              ctx.fillStyle = '#7fb6d9';
              ctx.fillRect(fx + 8, fy - 11, 5, 5);
              ctx.fillRect(fx + TILE - 13, fy - 11, 5, 5);
            } else {
              // 立體山群：主峰＋側峰、多面切面、投影、岩紋
              const v = hashTile(x, y);
              const baseY = fy + 2;
              ctx.fillStyle = '#00000038';
              ctx.beginPath();
              ctx.ellipse(fx + TILE / 2 + 3, baseY, TILE * 0.62, 6, 0, 0, Math.PI * 2);
              ctx.fill();
              const peak = (
                cx: number,
                w: number,
                ph: number,
                light: string,
                dark: string,
                snow: boolean
              ) => {
                const topY = baseY - ph;
                const lg = ctx.createLinearGradient(cx - w / 2, topY, cx, baseY);
                lg.addColorStop(0, light);
                lg.addColorStop(1, dark);
                ctx.fillStyle = lg;
                ctx.beginPath();
                ctx.moveTo(cx - w / 2, baseY);
                ctx.lineTo(cx, topY);
                ctx.lineTo(cx, baseY);
                ctx.closePath();
                ctx.fill();
                const dg = ctx.createLinearGradient(cx, topY, cx + w / 2, baseY);
                dg.addColorStop(0, dark);
                dg.addColorStop(1, '#4c3a2c');
                ctx.fillStyle = dg;
                ctx.beginPath();
                ctx.moveTo(cx, topY);
                ctx.lineTo(cx + w / 2, baseY);
                ctx.lineTo(cx, baseY);
                ctx.closePath();
                ctx.fill();
                // 中脊切面
                ctx.fillStyle = '#ffffff22';
                ctx.beginPath();
                ctx.moveTo(cx, topY);
                ctx.lineTo(cx - w * 0.18, baseY);
                ctx.lineTo(cx, baseY);
                ctx.closePath();
                ctx.fill();
                // 岩紋
                ctx.strokeStyle = '#00000030';
                ctx.lineWidth = 1;
                for (let i = 1; i <= 3; i++) {
                  const ry = topY + (ph * i) / 4,
                    rw = ((w / 2) * i) / 4;
                  ctx.beginPath();
                  ctx.moveTo(cx - rw, ry);
                  ctx.lineTo(cx - rw * 0.3, ry + 2);
                  ctx.stroke();
                  ctx.beginPath();
                  ctx.moveTo(cx + rw * 0.4, ry + 1);
                  ctx.lineTo(cx + rw, ry - 1);
                  ctx.stroke();
                }
                if (snow) {
                  ctx.fillStyle = '#f7f2e8';
                  ctx.beginPath();
                  ctx.moveTo(cx - w * 0.16, topY + ph * 0.22);
                  ctx.lineTo(cx, topY);
                  ctx.lineTo(cx + w * 0.16, topY + ph * 0.22);
                  ctx.lineTo(cx + w * 0.05, topY + ph * 0.16);
                  ctx.lineTo(cx, topY + ph * 0.24);
                  ctx.lineTo(cx - w * 0.06, topY + ph * 0.15);
                  ctx.closePath();
                  ctx.fill();
                }
              };
              if (terrain === 'mountain') {
                peak(fx + 8 + v * 4, 30, h * 0.62, '#b08a64', '#7d5f46', false);
                peak(fx + TILE - 7 - v * 4, 28, h * 0.55, '#a37c58', '#6e5544', false);
                peak(fx + TILE / 2 + (v - 0.5) * 6, 44, h + 12, '#c09a72', '#86644a', true);
              } else {
                peak(fx + 9, 26, h * 0.7, '#bb9468', '#86644a', false);
                peak(fx + TILE / 2 + (v - 0.5) * 8, 38, h + 6, '#c8a276', '#93704e', false);
                // 碎石
                ctx.fillStyle = '#7d5f46';
                for (const [rx, ry, rr] of [
                  [4, 0, 3],
                  [TILE - 5, -1, 2.4],
                  [TILE / 2 - 10, 1, 2],
                ] as const) {
                  ctx.beginPath();
                  ctx.ellipse(fx + rx, baseY + ry, rr, rr * 0.7, 0, 0, Math.PI * 2);
                  ctx.fill();
                }
              }
            }
            ctx.globalAlpha = 1;
          }
        }
      }
      // 確保地點標籤與單位名牌永遠在銳利層繪製（不進入景深模糊）
      ctx.filter = 'none';
      const usedRects: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
      const collides = (x1: number, y1: number, x2: number, y2: number) =>
        usedRects.some((r) => !(x2 < r.x1 || x1 > r.x2 || y2 < r.y1 || y1 > r.y2));
      if (data.showKnowledge && data.knowledgeClusters.length > 0) {
        const visibleClusters = visibleClustersForZoom(data.knowledgeClusters, zoom);
        ctx.save();
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (const cluster of visibleClusters) {
          const cx = cluster.x * TILE + TILE / 2;
          const cy = cluster.y * TILE * t + TILE * t * 0.35;
          if (cx < left - 32 || cx > left + width / zoom + 32) continue;
          if (cy < top - 32 || cy > top + height / zoom + 32) continue;
          ctx.fillStyle = cluster.isJerusalemHub ? '#f6cf6b' : '#4fa3d1';
          ctx.strokeStyle = '#1b1812';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(cx, cy, cluster.isJerusalemHub ? 7 : 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          const label =
            cluster.items.length > 1
              ? `${cluster.primary.name} +${cluster.items.length - 1}`
              : cluster.primary.name;
          const tw = ctx.measureText(label).width + 8;
          ctx.fillStyle = 'rgba(22, 24, 20, 0.84)';
          ctx.fillRect(Math.round(cx - tw / 2), Math.round(cy - 18), tw, 13);
          ctx.fillStyle = cluster.isJerusalemHub ? '#ffe599' : '#d8eefc';
          ctx.fillText(label, cx, cy - 11.5);
          usedRects.push({
            x1: cx - tw / 2 - 1,
            y1: cy - 22,
            x2: cx + tw / 2 + 1,
            y2: cy - 7,
          });
        }
        ctx.restore();
      }
      for (const place of state.definition.map.landmarks.length
        ? state.definition.map.landmarks
        : landmarks) {
        const overlapped = actors.some(
          ({ p }) =>
            Math.round(p.x) === place.x &&
            (Math.round(p.y) === place.y || Math.round(p.y) === place.y - 1)
        );
        ctx.globalAlpha = overlapped ? 0.45 : 1;
        const x = place.x * TILE + TILE / 2;
        const y = place.y * TILE * t - 2;
        const w = ctx.measureText(place.name).width + 12;
        ctx.fillStyle = '#25231be8';
        ctx.fillRect(Math.round(x - w / 2), y - 14, w, 18);
        ctx.fillStyle = '#f3dfb1';
        ctx.fillText(place.name, x, y);
        usedRects.push({
          x1: Math.round(x - w / 2) - 1,
          y1: y - 15,
          x2: Math.round(x - w / 2) + w + 1,
          y2: y + 5,
        });
      }
      ctx.globalAlpha = 1;
      const pendingLabels: Array<{
        priority: number;
        cx: number;
        y: number;
        label: string;
        enemy: boolean;
        selected: boolean;
      }> = [];
      let selectedScreenAnchor: { x: number; y: number; visible: boolean } | null = null;
      for (const { unit, p } of actors) {
        let x = Math.round(p.x * TILE);
        let y = Math.round(p.y * TILE * t);
        // 攻擊八拍節奏：前搖後拉 → 突進 → 命中閃白震動
        const fx = state.attackFx;
        const fxAge = fx && !reduced ? (time - attackAt) / (data.fast ? 260 : 480) : 1;
        let hitFlash = false;
        if (fx && fxAge < 1) {
          if (unit.id === fx.id) {
            if (fxAge < 0.16) {
              const windup = Math.sin((fxAge / 0.16) * Math.PI);
              x -= Math.round((fx.to.x - fx.from.x) * TILE * 0.16 * windup);
              y -= Math.round((fx.to.y - fx.from.y) * TILE * t * 0.16 * windup);
            } else {
              const lunge = Math.sin(Math.min(1, (fxAge - 0.16) / 0.84) * Math.PI);
              x += Math.round((fx.to.x - fx.from.x) * TILE * 0.42 * lunge);
              y +=
                Math.round((fx.to.y - fx.from.y) * TILE * t * 0.42 * lunge) - Math.round(lunge * 5);
            }
            facings.set(unit.id, facingBetween(fx.from, fx.to));
          }
          const targetUnit = units.find(
            (u) => u.x === fx.to.x && u.y === fx.to.y && u.id !== fx.id
          );
          if (targetUnit && unit.id === targetUnit.id && fxAge > 0.35) {
            if (fxAge < 0.56) hitFlash = true;
            const lunge = Math.sin(Math.min(1, fxAge) * Math.PI);
            const shake = Math.sin((fxAge - 0.35) * 40) * 3 * (1 - fxAge);
            x += Math.round(shake + (fx.to.x - fx.from.x) * 4 * lunge);
            y += Math.round((fx.to.y - fx.from.y) * 3 * lunge);
          }
        }
        ctx.beginPath();
        ctx.ellipse(x + 16, y + 27, 12, 4.5, 0, 0, Math.PI * 2);
        ctx.fillStyle = isEnemy(unit) ? '#98403266' : '#35577a66';
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = isEnemy(unit) ? '#ff9a84' : '#9fd0ff';
        ctx.stroke();
        if (unit.id === state.selected || unit.id === state.opponent) {
          ctx.beginPath();
          ctx.ellipse(x + 16, y + 27, 14, 5.5, 0, 0, Math.PI * 2);
          ctx.strokeStyle = '#ffdb7e';
          ctx.lineWidth = 2.5;
          ctx.stroke();
        }
        ctx.lineWidth = 1;
        ctx.globalAlpha = unit.waited ? 0.62 : unit.moved ? 0.72 : 1;
        const phase = [...unit.id].reduce((sum, character) => sum + character.charCodeAt(0), 0);
        const walking = motion?.id === unit.id;
        const direction = facings.get(unit.id) ?? 'down';
        const frames = sprites[unit.role].animations?.[walking ? 'walk' : 'idle'][direction];
        const frameDuration = walking ? (data.fast ? 16 : 24) : 150;
        const frameTime = reduced ? 0 : walking ? time - moveAt : time + phase;
        const frameIndex = frames ? Math.floor(frameTime / frameDuration) % frames.length : 0;
        const baseSprite = frames?.[frameIndex] ?? sprites[unit.role][direction];
        const sprite = unit.waited ? grayscaleOf(baseSprite) : baseSprite;
        const stride = walking && !frames ? Math.sin(time / 70 + phase) : 0;
        const bob = reduced
          ? 0
          : frames
            ? 0
            : walking
              ? Math.abs(stride) * 2.4
              : Math.sin(time / 420 + phase) * 0.6;
        const sway = reduced || !walking ? 0 : stride * 1.1;
        const tilt = reduced || !walking ? 0 : stride * 0.075;
        const breathe = reduced || walking || frames ? 1 : 1 + Math.sin(time / 420 + phase) * 0.018;
        const smoothing = ctx.imageSmoothingEnabled;
        ctx.imageSmoothingEnabled = !isPixelSprite(sprite);
        ctx.save();
        ctx.translate(x + 16 + sway, y + 28 - bob);
        if (tilt) ctx.rotate(tilt);
        if (breathe !== 1) ctx.scale(1, breathe);
        ctx.drawImage(sprite, -30, -50, 60, 60);
        if (hitFlash) {
          ctx.fillStyle = 'rgba(255, 250, 230, 0.55)';
          ctx.fillRect(-14, -36, 28, 36);
        }
        ctx.restore();
        ctx.imageSmoothingEnabled = smoothing;
        ctx.globalAlpha = 1;
        const ratio = Math.max(0, unit.hp / unitStats(state.definition, unit.role).hp);
        ctx.fillStyle = '#211c18';
        ctx.fillRect(x + 4, y + 28, 24, 5);
        ctx.fillStyle = isEnemy(unit)
          ? '#e17864'
          : ratio > 0.5
            ? '#acd583'
            : ratio > 0.25
              ? '#e8c45a'
              : '#e2674f';
        ctx.fillRect(x + 5, y + 29, Math.round(22 * ratio), 3);
        const label = unit.name.split('・')[0];
        const isSel = unit.id === state.selected || unit.id === state.opponent;
        const priority = isSel
          ? 0
          : isEnemy(unit)
            ? 1
            : unit.role === 'moses' || unit.role === 'aaron' || unit.role === 'miriam'
              ? 2
              : 3;
        pendingLabels.push({
          priority,
          cx: x + 16,
          y,
          label,
          enemy: isEnemy(unit),
          selected: isSel,
        });
        if (unit.id === state.selected) {
          const sx = (x + 16 - left) * zoom;
          const sy = (y + 16 - top) * zoom;
          selectedScreenAnchor = {
            x: Math.round(sx),
            y: Math.round(sy),
            visible: sx >= -24 && sx <= width + 24 && sy >= -24 && sy <= height + 24,
          };
        }
        const seenHp = hpSeen.get(unit.id);
        if (seenHp !== undefined && seenHp !== unit.hp) {
          const delta = unit.hp - seenHp;
          floaters.push({
            x: x + 16,
            y: y - 38,
            text: delta > 0 ? `+${delta}` : `${delta}`,
            color: delta > 0 ? '#9fe870' : '#ff7a5c',
            at: time,
          });
        }
        hpSeen.set(unit.id, unit.hp);
      }
      // 名字標籤防重疊（優先顯示選中／敵軍／主角，手機放大字體）
      const labelFontPx = width < 640 ? 12 : 11;
      const labelH = labelFontPx + 4;
      ctx.font = `bold ${labelFontPx}px "Microsoft JhengHei", sans-serif`;
      ctx.textAlign = 'center';
      pendingLabels.sort((a, b) => a.priority - b.priority);
      for (const item of pendingLabels) {
        const lw = Math.ceil(ctx.measureText(item.label).width) + 8;
        const x1 = item.cx - lw / 2;
        const x2 = x1 + lw;
        const candidateTops = [
          item.y - 36,
          item.y - 36 - (labelH + 2),
          item.y + 35,
          item.y - 36 - 2 * (labelH + 2),
        ];
        const freeTop = candidateTops.find((candY) => !collides(x1, candY, x2, candY + labelH));
        if (freeTop === undefined && !item.selected) {
          continue;
        }
        const topY = freeTop ?? candidateTops[0];
        usedRects.push({ x1: x1 - 1, y1: topY - 1, x2: x2 + 1, y2: topY + labelH + 1 });
        ctx.fillStyle = item.enemy ? '#4a1f18dd' : '#1d3049dd';
        ctx.fillRect(x1, topY, lw, labelH);
        if (item.selected) {
          ctx.strokeStyle = '#ffdb7e';
          ctx.lineWidth = 1;
          ctx.strokeRect(x1 + 0.5, topY + 0.5, lw - 1, labelH - 1);
        }
        ctx.fillStyle = item.enemy ? '#ffb3a0' : '#cfe6ff';
        ctx.fillText(item.label, item.cx, topY + labelFontPx);
      }
      if (data.onSelectedAnchor) {
        const anchorKey = selectedScreenAnchor
          ? `${Math.round(selectedScreenAnchor.x / 2)},${Math.round(selectedScreenAnchor.y / 2)},${selectedScreenAnchor.visible}`
          : 'none';
        if (anchorKey !== lastAnchorKey) {
          lastAnchorKey = anchorKey;
          data.onSelectedAnchor(selectedScreenAnchor);
        }
      }
      if (reduced) openFx.clear();
      else openFx.updateAndDraw(ctx, deltaSeconds, data.fast, TILE, t);
      dissolves = dissolves.filter((d) => time - d.at < 450);
      if (!reduced) {
        const particleCount = isMobileDegraded ? 3 : 6;
        for (const d of dissolves) {
          const age = (time - d.at) / 450;
          const dx = d.x * TILE + 16;
          const dy = d.y * TILE * t + 12;
          ctx.save();
          ctx.globalAlpha = 1 - age;
          ctx.fillStyle = '#e7d7b9';
          for (let i = 0; i < particleCount; i++) {
            const ox = Math.sin(i * 1.9 + age * 4) * (4 + age * 10);
            const oy = -age * 24 - (i % 3) * 4;
            ctx.fillRect(Math.round(dx + ox), Math.round(dy + oy), 2, 2);
          }
          ctx.restore();
        }
      }
      if (directorActive && !reduced) {
        ctx.save();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const dimAlpha =
          directorProg < 0.18
            ? (directorProg / 0.18) * 0.34
            : directorProg > 0.85
              ? ((1 - directorProg) / 0.15) * 0.34
              : 0.34;
        ctx.fillStyle = `rgba(18, 16, 12, ${dimAlpha.toFixed(3)})`;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
        const nextCaption =
          directorProg < 0.3
            ? '摩西向海伸杖…'
            : directorProg < 0.72
              ? '東風大作，海水漸分'
              : '乾地顯現，可以渡海！';
        if (nextCaption !== lastDirectorCaption) {
          lastDirectorCaption = nextCaption;
          window.dispatchEvent(
            new CustomEvent('exodus-redsea-director', {
              detail: { active: true, caption: nextCaption },
            })
          );
        }
      }
      floaters = floaters.filter((f) => time - f.at < 1100);
      ctx.font = 'bold 15px "Microsoft JhengHei", sans-serif';
      for (const f of floaters) {
        const age = (time - f.at) / 1100;
        ctx.globalAlpha = reduced ? 1 : 1 - age;
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#1a1208';
        ctx.strokeText(f.text, f.x, f.y - (reduced ? 0 : age * 26));
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, f.x, f.y - (reduced ? 0 : age * 26));
      }
      ctx.globalAlpha = 1;
      ctx.lineWidth = 1;
      // 揮擊弧光＋命中閃光
      const fx2 = state.attackFx;
      const age2 = fx2 && !reduced ? (time - attackAt) / (data.fast ? 260 : 480) : 1;
      if (fx2 && age2 > 0.25 && age2 < 1) {
        const cx = fx2.to.x * TILE + 16,
          cy = fx2.to.y * TILE * t + 8;
        const prog = (age2 - 0.25) / 0.75;
        ctx.save();
        ctx.globalAlpha = 1 - prog;
        ctx.strokeStyle = '#fff3c4';
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(cx, cy, 12 + prog * 16, -2.2 + prog * 2.4, -0.6 + prog * 2.4);
        ctx.stroke();
        ctx.strokeStyle = '#ffb35c';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, 8 + prog * 12, -2 + prog * 2.4, -0.8 + prog * 2.4);
        ctx.stroke();
        ctx.fillStyle = '#fff8dc';
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3 + prog * 2;
          ctx.beginPath();
          ctx.ellipse(
            cx + Math.cos(a) * (6 + prog * 18),
            cy + Math.sin(a) * (6 + prog * 18),
            2.4 * (1 - prog) + 0.6,
            1.4,
            a,
            0,
            Math.PI * 2
          );
          ctx.fill();
        }
        ctx.restore();
      }
      if (focusMarker) {
        ctx.strokeStyle = '#fff5cb';
        ctx.strokeRect(cursor.x * TILE + 3.5, cursor.y * TILE * t + 3.5, TILE - 7, TILE * t - 7);
      }
      renderMini(data);
    };

    function animate(time: number) {
      if (!visible) return;
      const data = latest.current;
      if (last?.state !== data.state) {
        if (!last?.state.split && data.state.split) {
          revealAt = time;
          if (!motionPreference.matches) {
            directorDuration = (splitPlayedBefore ? 1800 : 4200) * (data.fast ? 0.5 : 1);
            directorStartAt = time;
            directorActive = true;
            splitPlayedBefore = true;
          }
          const shore = data.state.definition.map.anchors.shore_west ?? SHORE;
          centerOn({ x: shore.x + 4, y: shore.y });
        }
        if (!data.state.split) revealAt = 0;
        if (data.state.phase !== lastPhaseSeen) {
          lastPhaseSeen = data.state.phase;
          if (data.soundEnabled) playBattleSound('turn', 0.02);
        }
        if (data.state.outcome !== lastOutcomeSeen) {
          lastOutcomeSeen = data.state.outcome;
          if (data.soundEnabled && data.state.outcome) {
            playBattleSound(data.state.outcome === 'won' ? 'victory' : 'defeat', 0.05);
          }
        }
        const currentEnemyIds = new Set(data.state.enemies.map((e) => e.id));
        for (const [eid, pos] of prevEnemies) {
          if (!currentEnemyIds.has(eid)) {
            dissolves.push({ x: pos.x, y: pos.y, at: time });
          }
        }
        prevEnemies = new Map(data.state.enemies.map((e) => [e.id, { x: e.x, y: e.y }]));
        if (data.state.motion) {
          motion = data.state.motion;
          moveAt = time;
        }
        if (data.state.attackFx && data.state.attackFx.seq !== attackSeenSeq) {
          attackSeenSeq = data.state.attackFx.seq;
          attackAt = time;
          if (!motionPreference.matches) {
            openFx.play('slash-impact', data.state.attackFx.to, {
              delay: data.fast ? 0.08 : 0.16,
              scale: 0.85,
            });
          }
          if (data.soundEnabled) {
            playBattleSound('impact', data.fast ? 0.06 : 0.14);
            playBattleSound('hit', data.fast ? 0.1 : 0.2);
          }
        }
        if (data.state.visualFx && data.state.visualFx.seq !== visualSeenSeq) {
          visualSeenSeq = data.state.visualFx.seq;
          const kind: OpenFxKind =
            data.state.visualFx.kind === 'fire'
              ? 'fire-pillar'
              : data.state.visualFx.kind === 'water'
                ? 'water-splash'
                : data.state.status.includes('亞倫')
                  ? 'heal-prayer'
                  : data.state.status.includes('米利暗')
                    ? 'level-rally'
                    : 'blessing-light';
          if (!motionPreference.matches) {
            openFx.play(kind, data.state.visualFx.target, { scale: 0.9 });
          }
          if (data.soundEnabled) {
            const snd =
              kind === 'fire-pillar'
                ? 'fire'
                : kind === 'water-splash'
                  ? 'water'
                  : kind === 'heal-prayer'
                    ? 'heal'
                    : kind === 'level-rally'
                      ? 'rally'
                      : 'holy';
            playBattleSound(snd, 0.12);
          }
        }
        if (data.state.turn < lastTurn) {
          showOpening(data.state.units[0]);
          cursor = { ...data.state.units[0] };
          motion = null;
          facings.clear();
        }
        lastTurn = data.state.turn;
      }
      if (data.state.phase === 'enemy' && data.state.focusId) {
        if (!focusedEnemy) {
          focusedEnemy = true;
          restoreZoom = zoom;
          restoreTarget = { ...target };
        }
        focusedId = data.state.focusId;
        zoom = Math.max(zoom, 1.35);
        const enemy = data.state.enemies.find((unit) => unit.id === focusedId);
        if (enemy) {
          let position: Point = enemy;
          if (motion?.id === focusedId) {
            const segment = (time - moveAt) / (data.fast ? 50 : 150);
            const index = Math.floor(segment);
            if (index + 1 < motion.path.length) {
              const from = motion.path[index];
              const to = motion.path[index + 1];
              position = {
                x: from.x + (to.x - from.x) * (segment - index),
                y: from.y + (to.y - from.y) * (segment - index),
              };
            }
          }
          target = bounded({
            x: position.x * TILE + TILE / 2 - width / zoom / 2,
            y: (position.y * TILE + TILE / 2) * tilt() - height / zoom / 2,
          });
        }
      } else if (focusedEnemy && data.state.phase !== 'enemy') {
        focusedEnemy = false;
        focusedId = '';
        zoom = restoreZoom;
        target = bounded(restoreTarget);
      }
      const frame = motionPreference.matches ? 0 : Math.floor(time / 32);
      const idleTick = motionPreference.matches ? 0 : Math.floor(time / 50);
      const floaterTick = Math.floor(time / 100);
      const moving = Math.abs(target.x - camera.x) > 0.1 || Math.abs(target.y - camera.y) > 0.1;
      if (moving) {
        const ease = motionPreference.matches ? 1 : panEase;
        camera.x += (target.x - camera.x) * ease;
        camera.y += (target.y - camera.y) * ease;
      }
      if (motionPreference.matches && motion) {
        const { id, path } = motion;
        facings.set(id, facingBetween(path[path.length - 2], path[path.length - 1]));
        motion = null;
      }
      if (
        width &&
        height &&
        (dirty ||
          last !== data ||
          lastPainter !== painter.current ||
          moving ||
          motion ||
          (!motionPreference.matches && idleTick !== lastIdleTick) ||
          (floaters.length > 0 && floaterTick !== lastFloaterTick) ||
          (dissolves.length > 0 && floaterTick !== lastFloaterTick) ||
          directorActive ||
          openFx.hasActive() ||
          (data.state.split && frame !== lastFrame))
      ) {
        const deltaSeconds = lastFxFrame ? (time - lastFxFrame) / 1000 : 0;
        lastFxFrame = time;
        paint(data, time, deltaSeconds);
        lastIdleTick = idleTick;
        lastFloaterTick = floaterTick;
      }
      lastPainter = painter.current;
      last = data;
      lastFrame = frame;
      dirty = false;
      raf = requestAnimationFrame(animate);
    }

    function tileUnder(x: number, y: number) {
      return {
        x: Math.floor((camera.x + x / zoom) / TILE),
        y: Math.floor((camera.y + y / zoom) / tilt() / TILE),
      };
    }
    const tileAtPointer = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      return tileUnder(event.clientX - rect.left, event.clientY - rect.top);
    };
    function stamp(p: Point) {
      if (!inside(p)) return;
      edits.current.set(key(p), painter.current.brush);
      dirty = true;
    }
    const changeZoom = (factor: number, x: number, y: number) => {
      const minZ = Math.max(0.55, width / WORLD_W, height / (WORLD_H * tilt()));
      const next = Math.min(2.5, Math.max(minZ, zoom * factor));
      if (next === zoom) return;
      const world = { x: camera.x + x / zoom, y: camera.y + y / zoom };
      zoom = next;
      target = bounded({ x: world.x - x / zoom, y: world.y - y / zoom });
      camera = { ...target };
      dirty = true;
    };
    const wheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const delta =
        event.deltaY * (event.deltaMode === 0 ? 1 : event.deltaMode === 1 ? 16 : rect.height);
      changeZoom(Math.exp(-delta * 0.0015), event.clientX - rect.left, event.clientY - rect.top);
    };
    const pointerDown = (event: PointerEvent) => {
      if (!event.isPrimary || event.button !== 0) return;
      canvas.focus({ preventScroll: true });
      focusMarker = false;
      dirty = true;
      canvas.setPointerCapture(event.pointerId);
      drag = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        camera: { ...camera },
        moved: false,
      };
      if (painter.current.painting && !event.shiftKey) {
        drag.stroke = tileAtPointer(event);
        stamp(drag.stroke);
      }
    };
    const pointerMove = (event: PointerEvent) => {
      if (!drag || drag.id !== event.pointerId) return;
      if (drag.stroke) {
        const p = tileAtPointer(event);
        const end = { x: clamp(p.x, WIDTH - 1), y: clamp(p.y, HEIGHT - 1) };
        const start = drag.stroke;
        const steps = Math.max(Math.abs(end.x - start.x), Math.abs(end.y - start.y), 1);
        for (let i = 1; i <= steps; i++) {
          stamp({
            x: Math.round(start.x + ((end.x - start.x) * i) / steps),
            y: Math.round(start.y + ((end.y - start.y) * i) / steps),
          });
        }
        drag.stroke = end;
        return;
      }
      const dx = drag.x - event.clientX;
      const dy = drag.y - event.clientY;
      if (Math.hypot(dx, dy) > 5) drag.moved = true;
      if (drag.moved) {
        target = bounded({ x: drag.camera.x + dx / zoom, y: drag.camera.y + dy / zoom });
        camera = { ...target };
        dirty = true;
      }
    };
    const pointerUp = (event: PointerEvent) => {
      if (!drag || drag.id !== event.pointerId) return;
      if (!drag.moved && !painter.current.painting && !drag.stroke) {
        const tile = tileAtPointer(event);
        if (inside(tile)) {
          if (latest.current.showKnowledge && latest.current.onSelectKnowledge) {
            const visibleClusters = visibleClustersForZoom(latest.current.knowledgeClusters, zoom);
            const hit = visibleClusters.find((c) => c.x === tile.x && c.y === tile.y);
            const unitOnTile = allUnits(latest.current.state).some(
              (u) => u.x === tile.x && u.y === tile.y
            );
            const moveTarget = latest.current.paths.has(key(tile));
            if (hit && !unitOnTile && !moveTarget) {
              latest.current.onSelectKnowledge(hit);
              drag = null;
              return;
            }
          }
          cursor = tile;
          latest.current.activate(tile);
        }
      }
      drag = null;
    };
    const cancelPointer = () => {
      drag = null;
    };
    const keyDown = (event: KeyboardEvent) => {
      const offsets: Record<string, Point> = {
        ArrowLeft: { x: -1, y: 0 },
        ArrowRight: { x: 1, y: 0 },
        ArrowUp: { x: 0, y: -1 },
        ArrowDown: { x: 0, y: 1 },
      };
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        if (painter.current.painting) stamp(cursor);
        else latest.current.activate(cursor);
      } else if (event.key === '+' || event.key === '=' || event.key === '-') {
        event.preventDefault();
        changeZoom(event.key === '-' ? 0.87 : 1.15, width / 2, height / 2);
      } else if (event.key === 'Home') {
        event.preventDefault();
        const { state } = latest.current;
        cursor = allUnits(state).find((unit) => unit.id === state.selected) ?? state.units[0];
        centerOn(cursor);
      } else if (Object.prototype.hasOwnProperty.call(offsets, event.key)) {
        event.preventDefault();
        const { x, y } = offsets[event.key];
        cursor = { x: clamp(cursor.x + x, WIDTH - 1), y: clamp(cursor.y + y, HEIGHT - 1) };
        centerOn(cursor);
      } else return;
      const data = latest.current;
      const unit = allUnits(data.state).find((candidate) => key(candidate) === key(cursor));
      const selectedUnit = data.state.units.find(
        (candidate) => candidate.id === data.state.selected
      );
      const supplyCost =
        selectedUnit && data.paths.has(key(cursor)) && !unit
          ? movementSupplyCost(data.state, selectedUnit, data.paths, key(cursor))
          : 0;
      if (cursorStatus.current)
        cursorStatus.current.textContent = [
          `第 ${cursor.y + 1} 列、第 ${cursor.x + 1} 欄`,
          terrainInfo[terrainAt(cursor, data.state.split, data.state.definition.map)].name,
          unit?.name,
          data.paths.has(key(cursor)) && !unit ? '可移動' : '',
          supplyCost > 0 ? `耗糧水 ${supplyCost}` : '',
        ]
          .filter(Boolean)
          .join('，');
      focusMarker = true;
      dirty = true;
    };
    const blur = () => {
      focusMarker = false;
      dirty = true;
    };
    const navigateMini = (event: MouseEvent) => {
      const box = mini.getBoundingClientRect();
      centerOn({
        x: ((event.clientX - box.left) / box.width) * WIDTH - 0.5,
        y: ((event.clientY - box.top) / box.height) * HEIGHT - 0.5,
      });
    };
    const resize = new ResizeObserver(size);
    resize.observe(canvas);
    const intersection = new IntersectionObserver((entries) => {
      visible = entries.some((entry) => entry.isIntersecting);
      cancelAnimationFrame(raf);
      if (visible) raf = requestAnimationFrame(animate);
    });
    intersection.observe(canvas);
    canvas.addEventListener('pointerdown', pointerDown);
    canvas.addEventListener('pointermove', pointerMove);
    canvas.addEventListener('pointerup', pointerUp);
    canvas.addEventListener('pointercancel', cancelPointer);
    canvas.addEventListener('lostpointercapture', cancelPointer);
    canvas.addEventListener('keydown', keyDown);
    canvas.addEventListener('wheel', wheel, { passive: false });
    canvas.addEventListener('blur', blur);
    mini.addEventListener('click', navigateMini);
    const onZoomBtn = (event: Event) => {
      const dir = (event as CustomEvent<number>).detail;
      changeZoom(dir > 0 ? 1.2 : 0.82, width / 2, height / 2);
    };
    window.addEventListener('exodus-zoom', onZoomBtn);
    let showcaseTimers: number[] = [];
    const onShoreShowcase = (event: Event) => {
      const detail = (event as CustomEvent<{ shore: Point; moses: Point }>).detail;
      if (!detail) return;
      showcaseTimers.forEach((id) => window.clearTimeout(id));
      showcaseTimers = [];
      panEase = 0.055;
      shorePulseAt = performance.now();
      centerOn(detail.shore);
      dirty = true;
      showcaseTimers.push(
        window.setTimeout(() => {
          centerOn(detail.moses);
          dirty = true;
        }, 2500),
        window.setTimeout(() => {
          panEase = 0.24;
          shorePulseAt = 0;
        }, 3800)
      );
    };
    window.addEventListener('exodus-shore-showcase', onShoreShowcase);
    const onCameraFocus = (event: Event) => {
      const detail = (event as CustomEvent<Point>).detail;
      if (detail && inside(detail)) {
        centerOn(detail);
        dirty = true;
      }
    };
    window.addEventListener('exodus-camera-focus', onCameraFocus);
    const onSkipDirector = () => {
      if (!directorActive) return;
      directorActive = false;
      revealAt = performance.now() - 10000;
      if (lastDirectorCaption) {
        lastDirectorCaption = '';
        window.dispatchEvent(
          new CustomEvent('exodus-redsea-director', { detail: { active: false, caption: '' } })
        );
      }
      dirty = true;
    };
    window.addEventListener('exodus-redsea-skip', onSkipDirector);
    return () => {
      showcaseTimers.forEach((id) => window.clearTimeout(id));
      window.removeEventListener('exodus-redsea-skip', onSkipDirector);
      window.removeEventListener('exodus-shore-showcase', onShoreShowcase);
      window.removeEventListener('exodus-zoom', onZoomBtn);
      window.removeEventListener('exodus-camera-focus', onCameraFocus);
      visible = false;
      alive = false;
      openFx.clear();
      atlas.onload = atlas.onerror = null;
      cancelAnimationFrame(raf);
      resize.disconnect();
      intersection.disconnect();
      canvas.removeEventListener('pointerdown', pointerDown);
      canvas.removeEventListener('pointermove', pointerMove);
      canvas.removeEventListener('pointerup', pointerUp);
      canvas.removeEventListener('pointercancel', cancelPointer);
      canvas.removeEventListener('lostpointercapture', cancelPointer);
      canvas.removeEventListener('keydown', keyDown);
      canvas.removeEventListener('wheel', wheel);
      canvas.removeEventListener('blur', blur);
      mini.removeEventListener('click', navigateMini);
    };
  }, []);

  async function copyTerrain() {
    try {
      await navigator.clipboard.writeText(exportTerrain(edits.current));
      setMessage('已複製地形資料。');
    } catch (error) {
      console.warn('無法複製地形資料。', error);
      setMessage('無法使用剪貼簿；請下載檔案。');
    }
  }

  function downloadTerrain() {
    const url = URL.createObjectURL(
      new Blob([exportTerrain(edits.current)], { type: 'application/json' })
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = 'mapGrid.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMessage('已匯出 mapGrid.json。');
  }

  return (
    <>
      <canvas
        ref={board}
        className={`exodus-board${painting ? ' is-painting' : ''}`}
        id="zionBattleGrid"
        tabIndex={0}
        aria-label="出埃及記戰場。拖曳移動視角，滾輪或加減鍵縮放，方向鍵移動準星，確認鍵選擇方格，起始鍵回到選取部隊。"
      >
        此戰場需要支援畫布的瀏覽器。
      </canvas>
      <span ref={cursorStatus} className="sr-only" aria-live="polite" />
      {mapError && (
        <p role="alert" className="exodus-map-error">
          無法載入高畫質地圖；仍可使用戰術方格。
        </p>
      )}
      {import.meta.env.DEV && painting && (
        <div className="exodus-terrain-painter">
          <select
            aria-label="地形筆刷"
            value={brush}
            onChange={(event) => {
              const next = event.target.value;
              if (isPaintTerrain(next)) setBrush(next);
            }}
          >
            {Object.entries(painterTypes).map(([value, style]) => (
              <option key={value} value={value}>
                {style.label}
              </option>
            ))}
          </select>
          <button type="button" onClick={() => void copyTerrain()}>
            複製
          </button>
          <button type="button" onClick={downloadTerrain}>
            下載
          </button>
          <button
            type="button"
            onClick={() => {
              setPainting(false);
              setMessage('');
            }}
          >
            完成
          </button>
          <p role="status">{message || '拖曳上色；按住 Shift 拖曳可平移。不改變戰役規則。'}</p>
        </div>
      )}
      <div className="exodus-minimap">
        <div className="exodus-zoom-controls" aria-label="地圖縮放">
          <button
            type="button"
            aria-label="放大地圖"
            onClick={() => window.dispatchEvent(new CustomEvent('exodus-zoom', { detail: 1 }))}
          >
            +
          </button>
          <button
            type="button"
            aria-label="縮小地圖"
            onClick={() => window.dispatchEvent(new CustomEvent('exodus-zoom', { detail: -1 }))}
          >
            −
          </button>
        </div>
        <strong>戰場地圖</strong>
        <canvas
          ref={map}
          width={192}
          height={128}
          role="img"
          aria-label="戰場地圖：藍點是友軍，紅點是追兵。點選可移動視角。"
        />
      </div>
    </>
  );
}

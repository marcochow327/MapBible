import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { allUnits, fireAt, movementSupplyCost, type Battle, type Paths } from './battle.ts';
import {
    CORRIDOR_WIDTH, FAR_SHORE, HEIGHT, SHORE, TILE, WEST_SHORE_TILES, WIDTH,
    atSinai, inCorridor, inside, key, landmarks, terrainAt, terrainInfo, waterWall
} from './mapData.ts';
import type { Point } from './mapData.ts';
import { classes, isEnemy, type Role } from './units.ts';
import { mapURL, paintFire, paintSeabed, paintWall } from './hdMap.ts';
import { exportTerrain, isPaintTerrain, painterTypes, type PaintTerrain } from './terrainPainter.ts';
import { createFallbackSprites, facingBetween, grayscaleOf, isPixelSprite, loadBattleSprites } from './unitSprites.ts';
import { buildDecorLayer } from './decor.ts';
import type { SpriteDirection, SpriteFrames } from '../utils/GlbSpriteBaker.ts';

const WORLD_W = WIDTH * TILE;
const WORLD_H = HEIGHT * TILE;
const clamp = (value: number, max: number) => Math.min(Math.max(0, value), Math.max(0, max));
type Props = {
    state: Battle; paths: Paths; attacks: Set<number>; danger: Set<number>; skillRange: Set<number>; grid: boolean; fast: boolean;
    activate: (p: Point) => void;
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
    useLayoutEffect(() => { latest.current = props; }, [props]);
    useLayoutEffect(() => { painter.current = { painting, brush }; }, [painting, brush]);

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
            brush.drawImage(decor, 0, 0, mini.width, mini.height);
            mapReady = true;
            dirty = true;
        };
        atlas.onerror = () => {
            console.error(`無法載入戰役地圖：${mapURL}`);
            setMapError(true);
        };
        atlas.src = mapURL;
        void loadBattleSprites().then(frames => {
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
        let supplyCache: { paths?: Paths; selected?: string; split?: boolean; supplies?: number; map: Map<number, number> } = {
            map: new Map()
        };
        let revealAt = 0;
        let moveAt = 0;
        let motion: Battle['motion'] = null;
        let raf = 0;
        let camera = { x: 0, y: 0 };
        let target = { x: 0, y: 0 };
        let cursor: Point = { ...latest.current.state.units[0] };
        let focusMarker = false;
        let visible = false;
        let dirty = true;
        let drag: { id: number; x: number; y: number; camera: Point; moved: boolean; stroke?: Point } | null = null;
        let lastPainter = painter.current;

        const bounded = (p: Point) => ({ x: clamp(p.x, WORLD_W - width / zoom), y: clamp(p.y, WORLD_H - height / zoom) });
        const centerOn = (p: Point) => { target = bounded({ x: p.x * TILE + TILE / 2 - width / zoom / 2, y: p.y * TILE + TILE / 2 - height / zoom / 2 }); };
        const showOpening = (p: Point) => {
            centerOn(p);
            target.y = Math.min(target.y, TILE * 1.5);
        };
        const size = () => {
            const bounds = canvas.getBoundingClientRect();
            if (!bounds.width || !bounds.height) return;
            const first = width === 0;
            width = bounds.width;
            height = bounds.height;
            dpr = window.devicePixelRatio || 1;
            canvas.width = Math.round(width * dpr);
            canvas.height = Math.round(height * dpr);
            if (first) {
                zoom = width < 640 ? 1.3 : 1;
                showOpening(SHORE);
            }
            target = bounded(target);
            camera = first ? { ...target } : bounded(camera);
            dirty = true;
        };

        const renderMini = (data: Props) => {
            const { state } = data;
            const sx = mini.width / WIDTH;
            const sy = mini.height / HEIGHT;
            mx.fillStyle = '#1b292b';
            mx.fillRect(0, 0, mini.width, mini.height);
            if (mapReady) mx.drawImage(overview, 0, 0);
            if (state.split) {
                mx.fillStyle = '#ac825c';
                mx.fillRect((SHORE.x + 1) * sx, SHORE.y * sy, CORRIDOR_WIDTH * sx, 2 * sy);
            }
            mx.strokeStyle = '#f5dda2';
            const vx = camera.x / TILE * sx;
            const vy = camera.y / TILE * sy;
            mx.strokeRect(vx + .5, vy + .5, Math.min(mini.width - vx - 1, width / zoom / TILE * sx),
                Math.min(mini.height - vy - 1, height / zoom / TILE * sy));
            for (const unit of allUnits(state)) {
                mx.fillStyle = '#20211e';
                mx.fillRect(unit.x * sx - 1, unit.y * sy - 1, sx + 2, sy + 2);
                mx.fillStyle = isEnemy(unit) ? '#f67b66' : '#84c8ff';
                mx.fillRect(unit.x * sx, unit.y * sy, sx, sy);
            }
        };

        const paint = (data: Props, time: number) => {
            const { state } = data;
            const selectedUnit = state.units.find(unit => unit.id === state.selected);
            const reduced = motionPreference.matches;
            const reveal = !state.split ? 0 : reduced || !revealAt ? 1 :
                Math.min(1, (time - revealAt) / (data.fast ? 260 : 800));
            const { x: left, y: top } = camera;
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            ctx.fillStyle = '#1b292b';
            ctx.fillRect(0, 0, width, height);
            ctx.scale(zoom, zoom);
            ctx.translate(-left, -top);
            const vw = Math.min(WORLD_W - left, width / zoom + TILE);
            const vh = Math.min(WORLD_H - top, height / zoom + TILE);
            if (mapReady && vw > 0 && vh > 0) {
                const k = atlas.naturalWidth / WORLD_W;
                ctx.drawImage(atlas, left * k, top * k, vw * k, vh * k, left, top, vw, vh);
            }
            if (vw > 0 && vh > 0) {
                ctx.drawImage(decor, left * 2, top * 2, vw * 2, vh * 2, left, top, vw, vh);
            }
            if (supplyCache.paths !== data.paths || supplyCache.selected !== state.selected ||
                supplyCache.split !== state.split || supplyCache.supplies !== state.supplies) {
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
                    map: nextMap
                };
            }
            const units = allUnits(state);
            const occupied = new Set(state.units.map(key));
            const fxTime = reduced ? 0 : time;
            for (let y = Math.floor(top / TILE); y < Math.min(HEIGHT, (top + height / zoom) / TILE); y++) {
                for (let x = Math.floor(left / TILE); x < Math.min(WIDTH, (left + width / zoom) / TILE); x++) {
                    const p = { x, y };
                    const px = x * TILE;
                    const py = y * TILE;
                    const revealed = (x - SHORE.x) / CORRIDOR_WIDTH <= reveal;
                    if (state.split && revealed) {
                        if (mapReady && inCorridor(p)) paintSeabed(ctx, atlas, px, py);
                        if (waterWall(p)) paintWall(ctx, p, fxTime);
                    }
                    if (atSinai(p)) {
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
                        ctx.fillStyle = unaffordable
                            ? '#bb454d88'
                            : supplyCost > 0 ? '#d59c3066' : '#438bd466';
                        ctx.fillRect(px, py, TILE, TILE);
                        ctx.strokeStyle = unaffordable
                            ? '#ffc0b8'
                            : supplyCost > 0 ? '#ffe19a' : '#a0d6efb0';
                        ctx.strokeRect(px + 2.5, py + 2.5, TILE - 5, TILE - 5);
                        if (supplyCost > 0) {
                            ctx.font = 'bold 9px sans-serif';
                            ctx.textAlign = 'right';
                            ctx.fillStyle = unaffordable ? '#fff1ed' : '#fff4d4';
                            ctx.fillText(`−${supplyCost}`, px + TILE - 3, py + 10);
                        }
                    }
                    if (terrainAt(p, state.split) === 'oasis') {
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
                for (let x = Math.floor(left / TILE) * TILE; x <= Math.min(WORLD_W, left + width / zoom); x += TILE) {
                    ctx.moveTo(x, 0); ctx.lineTo(x, WORLD_H);
                }
                for (let y = Math.floor(top / TILE) * TILE; y <= Math.min(WORLD_H, top + height / zoom); y += TILE) {
                    ctx.moveTo(0, y); ctx.lineTo(WORLD_W, y);
                }
                ctx.stroke();
                ctx.lineWidth = 1;
            }
            if (!state.seaClosed) {
                const targets = state.split
                    ? [{ tiles: [FAR_SHORE], label: '摩西合海位置' }]
                    : [{ tiles: WEST_SHORE_TILES, label: '摩西舉杖分海' }];
                ctx.font = 'bold 10px "Microsoft JhengHei", sans-serif';
                ctx.textAlign = 'center';
                for (const target of targets) {
                    for (const tile of target.tiles) {
                        const x = tile.x * TILE;
                        const y = tile.y * TILE;
                        ctx.fillStyle = '#f4d57c22';
                        ctx.fillRect(x + 2, y + 2, TILE - 4, TILE - 4);
                        ctx.strokeStyle = '#ffe3a0';
                        ctx.setLineDash([3, 2]);
                        ctx.strokeRect(x + 2.5, y + 2.5, TILE - 5, TILE - 5);
                        ctx.setLineDash([]);
                    }
                    const centerX = target.tiles.reduce((sum, tile) => sum + (tile.x + .5) * TILE, 0) / target.tiles.length;
                    const topY = Math.min(...target.tiles.map(tile => tile.y)) * TILE - 5;
                    const labelWidth = ctx.measureText(target.label).width + 8;
                    ctx.fillStyle = '#29231de8';
                    ctx.fillRect(centerX - labelWidth / 2, topY - 12, labelWidth, 14);
                    ctx.fillStyle = '#ffe5a7';
                    ctx.fillText(target.label, centerX, topY - 2);
                }
            }
            const actors = units.map(unit => {
                let p: Point = unit;
                if (motion?.id === unit.id && !reduced) {
                    const segment = (time - moveAt) / (data.fast ? 50 : 150);
                    const i = Math.floor(segment);
                    if (i + 1 < motion.path.length) {
                        const from = motion.path[i];
                        const to = motion.path[i + 1];
                        p = { x: from.x + (to.x - from.x) * (segment - i), y: from.y + (to.y - from.y) * (segment - i) };
                        facings.set(unit.id, facingBetween(from, to));
                    } else {
                        const { path } = motion;
                        facings.set(unit.id, facingBetween(path[path.length - 2], path[path.length - 1]));
                        motion = null;
                    }
                }
                return { unit, p };
            }).sort((a, b) => a.p.y - b.p.y);
            ctx.font = 'bold 12px "Microsoft JhengHei", sans-serif';
            ctx.textAlign = 'center';
            for (const place of landmarks) {
                const overlapped = actors.some(({ p }) => Math.round(p.x) === place.x && (Math.round(p.y) === place.y || Math.round(p.y) === place.y - 1));
                ctx.globalAlpha = overlapped ? .45 : 1;
                const x = place.x * TILE + TILE / 2;
                const y = place.y * TILE - 2;
                const w = ctx.measureText(place.name).width + 12;
                ctx.fillStyle = '#25231be8';
                ctx.fillRect(Math.round(x - w / 2), y - 14, w, 18);
                ctx.fillStyle = '#f3dfb1';
                ctx.fillText(place.name, x, y);
            }
            ctx.globalAlpha = 1;
            for (const { unit, p } of actors) {
                const x = Math.round(p.x * TILE);
                const y = Math.round(p.y * TILE);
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
                ctx.globalAlpha = unit.waited ? .62 : unit.moved ? .72 : 1;
                const baseSprite = sprites[unit.role][facings.get(unit.id) ?? 'down'];
                const sprite = unit.waited ? grayscaleOf(baseSprite) : baseSprite;
                const phase = [...unit.id].reduce((sum, character) => sum + character.charCodeAt(0), 0);
                const walking = motion?.id === unit.id;
                const stride = walking ? Math.sin(time / 70 + phase) : 0;
                const bob = reduced ? 0 : walking ? Math.abs(stride) * 2.4 : Math.sin(time / 420 + phase) * 0.6;
                const sway = reduced || !walking ? 0 : stride * 1.1;
                const tilt = reduced || !walking ? 0 : stride * 0.075;
                const breathe = reduced || walking ? 1 : 1 + Math.sin(time / 420 + phase) * 0.018;
                const smoothing = ctx.imageSmoothingEnabled;
                ctx.imageSmoothingEnabled = !isPixelSprite(sprite);
                ctx.save();
                ctx.translate(x + 16 + sway, y + 28 - bob);
                if (tilt) ctx.rotate(tilt);
                if (breathe !== 1) ctx.scale(1, breathe);
                ctx.drawImage(sprite, -24, -36, 48, 48);
                ctx.restore();
                ctx.imageSmoothingEnabled = smoothing;
                ctx.globalAlpha = 1;
                const ratio = Math.max(0, unit.hp / classes[unit.role].hp);
                ctx.fillStyle = '#211c18';
                ctx.fillRect(x + 4, y + 28, 24, 5);
                ctx.fillStyle = isEnemy(unit) ? '#e17864' : ratio > .5 ? '#acd583' : ratio > .25 ? '#e8c45a' : '#e2674f';
                ctx.fillRect(x + 5, y + 29, Math.round(22 * ratio), 3);
            }
            if (focusMarker) {
                ctx.strokeStyle = '#fff5cb';
                ctx.strokeRect(cursor.x * TILE + 3.5, cursor.y * TILE + 3.5, TILE - 7, TILE - 7);
            }
            renderMini(data);
        };

        function animate(time: number) {
            if (!visible) return;
            const data = latest.current;
            if (last?.state !== data.state) {
                if (!last?.state.split && data.state.split) {
                    revealAt = time;
                    centerOn({ x: SHORE.x + 4, y: SHORE.y });
                }
                if (!data.state.split) revealAt = 0;
                if (data.state.motion) { motion = data.state.motion; moveAt = time; }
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
                const enemy = data.state.enemies.find(unit => unit.id === focusedId);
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
                                y: from.y + (to.y - from.y) * (segment - index)
                            };
                        }
                    }
                    target = bounded({
                        x: position.x * TILE + TILE / 2 - width / zoom / 2,
                        y: position.y * TILE + TILE / 2 - height / zoom / 2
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
            const moving = Math.abs(target.x - camera.x) > .1 || Math.abs(target.y - camera.y) > .1;
            if (moving) {
                const ease = motionPreference.matches ? 1 : .24;
                camera.x += (target.x - camera.x) * ease;
                camera.y += (target.y - camera.y) * ease;
            }
            if (motionPreference.matches && motion) {
                const { id, path } = motion;
                facings.set(id, facingBetween(path[path.length - 2], path[path.length - 1]));
                motion = null;
            }
            if (width && height && (dirty || last !== data || lastPainter !== painter.current || moving || motion ||
                (!motionPreference.matches && idleTick !== lastIdleTick) || (data.state.split && frame !== lastFrame))) {
                paint(data, time);
                lastIdleTick = idleTick;
            }
            lastPainter = painter.current;
            last = data;
            lastFrame = frame;
            dirty = false;
            raf = requestAnimationFrame(animate);
        }

        function tileUnder(x: number, y: number) {
            return { x: Math.floor((camera.x + x / zoom) / TILE), y: Math.floor((camera.y + y / zoom) / TILE) };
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
            const next = Math.min(2.5, Math.max(.8, zoom * factor));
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
            const delta = event.deltaY * (event.deltaMode === 0 ? 1 : event.deltaMode === 1 ? 16 : rect.height);
            changeZoom(Math.exp(-delta * .0015), event.clientX - rect.left, event.clientY - rect.top);
        };
        const pointerDown = (event: PointerEvent) => {
            if (!event.isPrimary || event.button !== 0) return;
            canvas.focus({ preventScroll: true });
            focusMarker = false;
            dirty = true;
            canvas.setPointerCapture(event.pointerId);
            drag = { id: event.pointerId, x: event.clientX, y: event.clientY, camera: { ...camera }, moved: false };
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
                    stamp({ x: Math.round(start.x + (end.x - start.x) * i / steps),
                        y: Math.round(start.y + (end.y - start.y) * i / steps) });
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
                    cursor = tile;
                    latest.current.activate(tile);
                }
            }
            drag = null;
        };
        const cancelPointer = () => { drag = null; };
        const keyDown = (event: KeyboardEvent) => {
            const offsets: Record<string, Point> = {
                ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 },
                ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 }
            };
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                if (painter.current.painting) stamp(cursor);
                else latest.current.activate(cursor);
            } else if (event.key === '+' || event.key === '=' || event.key === '-') {
                event.preventDefault();
                changeZoom(event.key === '-' ? .87 : 1.15, width / 2, height / 2);
            } else if (event.key === 'Home') {
                event.preventDefault();
                const { state } = latest.current;
                cursor = allUnits(state).find(unit => unit.id === state.selected) ?? state.units[0];
                centerOn(cursor);
            } else if (Object.prototype.hasOwnProperty.call(offsets, event.key)) {
                event.preventDefault();
                const { x, y } = offsets[event.key];
                cursor = { x: clamp(cursor.x + x, WIDTH - 1), y: clamp(cursor.y + y, HEIGHT - 1) };
                centerOn(cursor);
            } else return;
            const data = latest.current;
            const unit = allUnits(data.state).find(candidate => key(candidate) === key(cursor));
            const selectedUnit = data.state.units.find(candidate => candidate.id === data.state.selected);
            const supplyCost = selectedUnit && data.paths.has(key(cursor)) && !unit
                ? movementSupplyCost(data.state, selectedUnit, data.paths, key(cursor))
                : 0;
            if (cursorStatus.current) cursorStatus.current.textContent = [
                `第 ${cursor.y + 1} 列、第 ${cursor.x + 1} 欄`,
                terrainInfo[terrainAt(cursor, data.state.split)].name, unit?.name,
                data.paths.has(key(cursor)) && !unit ? '可移動' : '',
                supplyCost > 0 ? `耗糧水 ${supplyCost}` : ''
            ].filter(Boolean).join('，');
            focusMarker = true;
            dirty = true;
        };
        const blur = () => { focusMarker = false; dirty = true; };
        const navigateMini = (event: MouseEvent) => {
            const box = mini.getBoundingClientRect();
            centerOn({ x: (event.clientX - box.left) / box.width * WIDTH - .5,
                y: (event.clientY - box.top) / box.height * HEIGHT - .5 });
        };
        const resize = new ResizeObserver(size);
        resize.observe(canvas);
        const intersection = new IntersectionObserver(entries => {
            visible = entries.some(entry => entry.isIntersecting);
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
        return () => {
            visible = false;
            alive = false;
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
        const url = URL.createObjectURL(new Blob([exportTerrain(edits.current)], { type: 'application/json' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = 'mapGrid.json';
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        setMessage('已匯出 mapGrid.json。');
    }

    return <>
        <canvas ref={board} className={`exodus-board${painting ? ' is-painting' : ''}`} id="zionBattleGrid" tabIndex={0}
            aria-label="出埃及記戰場。拖曳移動視角，滾輪或加減鍵縮放，方向鍵移動準星，確認鍵選擇方格，起始鍵回到選取部隊。">
            此戰場需要支援畫布的瀏覽器。
        </canvas>
        <span ref={cursorStatus} className="sr-only" aria-live="polite" />
        {mapError && <p role="alert" className="exodus-map-error">無法載入高畫質地圖；仍可使用戰術方格。</p>}
        {import.meta.env.DEV && <div className="exodus-terrain-painter">
            <button type="button" aria-pressed={painting} onClick={() => { setPainting(value => !value); setMessage(''); }}>
                地形編輯
            </button>
            {painting && <>
                <select aria-label="地形筆刷" value={brush} onChange={event => {
                    const next = event.target.value;
                    if (isPaintTerrain(next)) setBrush(next);
                }}>
                    {Object.entries(painterTypes).map(([value, style]) => <option key={value} value={value}>{style.label}</option>)}
                </select>
                <button type="button" onClick={() => void copyTerrain()}>複製</button>
                <button type="button" onClick={downloadTerrain}>下載</button>
                <p role="status">{message || '拖曳上色；按住 Shift 拖曳可平移。不改變戰役規則。'}</p>
            </>}
        </div>}
        <div className="exodus-minimap">
            <strong>戰術小地圖</strong>
            <canvas ref={map} width={192} height={128} role="img" aria-label="戰術小地圖：藍點是友軍，紅點是追兵。點選可移動視角。" />
        </div>
    </>;
}

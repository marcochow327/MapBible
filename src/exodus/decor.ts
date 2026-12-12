import { HEIGHT, TILE, WIDTH, hashTile, key, neighbors, pathTiles, terrainAt } from './mapData.ts';

function drawOutcrop(ctx: CanvasRenderingContext2D, px: number, py: number, h: number) {
    const ox = (h - 0.5) * 4;
    const oy = (((h * 13) % 1) - 0.5) * 3;
    const cx = px + TILE / 2 + ox;
    const cy = py + TILE * 0.58 + oy;

    ctx.fillStyle = '#00000033';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 7, 13, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Base dark rock
    ctx.fillStyle = '#5a4334';
    ctx.beginPath();
    ctx.moveTo(cx - 12, cy + 6);
    ctx.lineTo(cx - 9, cy - 6);
    ctx.lineTo(cx - 1, cy - 11);
    ctx.lineTo(cx + 9, cy - 7);
    ctx.lineTo(cx + 12, cy + 6);
    ctx.closePath();
    ctx.fill();

    // Mid face
    ctx.fillStyle = '#8a6a52';
    ctx.beginPath();
    ctx.moveTo(cx - 10, cy + 5);
    ctx.lineTo(cx - 7, cy - 5);
    ctx.lineTo(cx, cy - 9);
    ctx.lineTo(cx + 7, cy - 4);
    ctx.lineTo(cx + 8, cy + 5);
    ctx.closePath();
    ctx.fill();

    // Light top facet
    ctx.fillStyle = '#b89270';
    ctx.beginPath();
    ctx.moveTo(cx - 5, cy - 3);
    ctx.lineTo(cx, cy - 9);
    ctx.lineTo(cx + 5, cy - 3);
    ctx.lineTo(cx + 1, cy);
    ctx.closePath();
    ctx.fill();
}

function drawMountainPeak(ctx: CanvasRenderingContext2D, px: number, py: number) {
    const cx = px + TILE / 2;
    const base = py + TILE - 3;
    const top = py + 3;

    ctx.fillStyle = '#7d6150';
    ctx.beginPath();
    ctx.moveTo(px + 2, base);
    ctx.lineTo(cx, top);
    ctx.lineTo(cx, base);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#a8846a';
    ctx.beginPath();
    ctx.moveTo(cx, top);
    ctx.lineTo(px + TILE - 2, base);
    ctx.lineTo(cx, base);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#d9c3a0';
    ctx.beginPath();
    ctx.moveTo(cx - 5, top + 7);
    ctx.lineTo(cx, top);
    ctx.lineTo(cx + 5, top + 7);
    ctx.lineTo(cx, top + 5);
    ctx.closePath();
    ctx.fill();
}

function drawPalm(ctx: CanvasRenderingContext2D, x: number, y: number) {
    ctx.strokeStyle = '#7a5a3a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y + 7);
    ctx.quadraticCurveTo(x + 2, y + 1, x + 1, y - 5);
    ctx.stroke();
    ctx.lineWidth = 1;

    const topX = x + 1;
    const topY = y - 5;
    const leaves = [-2.4, -1.6, -0.8, 0, 0.8];
    leaves.forEach((angle, i) => {
        ctx.fillStyle = i % 2 === 0 ? '#3f7a3a' : '#5c9a48';
        ctx.beginPath();
        ctx.ellipse(
            topX + Math.cos(angle) * 4.5,
            topY + Math.sin(angle) * 3.5,
            4.5,
            1.6,
            angle,
            0,
            Math.PI * 2
        );
        ctx.fill();
    });
}

function drawShrub(ctx: CanvasRenderingContext2D, x: number, y: number) {
    ctx.fillStyle = '#3d4f2a';
    ctx.beginPath();
    ctx.arc(x, y, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6b8a45';
    ctx.beginPath();
    ctx.arc(x - 0.5, y - 0.5, 3.2, 0, Math.PI * 2);
    ctx.fill();
}

function drawTuft(ctx: CanvasRenderingContext2D, x: number, y: number) {
    ctx.strokeStyle = '#5c7a3e';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x - 2, y + 2);
    ctx.lineTo(x - 3, y - 2);
    ctx.moveTo(x, y + 2);
    ctx.lineTo(x, y - 3);
    ctx.moveTo(x + 2, y + 2);
    ctx.lineTo(x + 3, y - 2);
    ctx.stroke();
    ctx.lineWidth = 1;
}

export function buildDecorLayer(scale = 2): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH * TILE * scale;
    canvas.height = HEIGHT * TILE * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;
    ctx.scale(scale, scale);

    for (let y = 0; y < HEIGHT; y++) {
        for (let x = 0; x < WIDTH; x++) {
            const p = { x, y };
            const t = terrainAt(p);
            const px = x * TILE;
            const py = y * TILE;
            const h = hashTile(x, y);

            if (t === 'outcrop') {
                drawOutcrop(ctx, px, py, h);
                continue;
            }
            if (t === 'mountain') {
                drawMountainPeak(ctx, px, py);
                continue;
            }
            if (t === 'road' || t === 'town' || t === 'water' || t === 'seabed' || pathTiles.has(key(p))) {
                continue;
            }
            if (t === 'oasis') {
                drawPalm(ctx, px + 9, py + 15);
                drawPalm(ctx, px + 22, py + 20);
                continue;
            }
            if (t === 'sand' && neighbors(p).some(n => terrainAt(n) === 'oasis')) {
                drawPalm(ctx, px + 14 + (h - 0.5) * 6, py + 16);
                continue;
            }
            if ((t === 'sand' || t === 'rock') && h >= 0.11 && h < 0.20) {
                drawShrub(ctx, px + 16 + (h - 0.15) * 80, py + 18 + (((h * 17) % 1) - 0.5) * 10);
                continue;
            }
            if (t === 'grass' && h < 0.15) {
                drawTuft(ctx, px + 16 + (h - 0.07) * 90, py + 18);
            }
        }
    }
    return canvas;
}

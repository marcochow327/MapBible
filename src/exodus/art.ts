import { classes, type Role } from './units.ts';

export function portrait(ctx: CanvasRenderingContext2D, role: Role) {
    const [shade, cloth, accent] = classes[role].palette;
    const block = (color: string, x: number, y: number, w: number, h: number) => {
        ctx.fillStyle = color;
        ctx.fillRect(x, y, w, h);
    };
    block('#242820', 0, 0, 40, 44);
    block(shade, 4, 30, 32, 14);
    block(cloth, 8, 26, 23, 17);
    block('#69452f', 11, 9, 19, 20);
    block('#bb8c61', 14, 10, 15, 14);
    block('#ddad77', 16, 12, 8, 12);
    block('#382d27', 12, 15, 7, 2);
    block('#382d27', 24, 15, 5, 2);
    block('#855d45', 20, 17, 3, 5);
    block(shade, 8, 4, 24, 6);
    block(accent, 10, 5, 21, 5);
    if (role === 'moses') {
        block('#acaa92', 11, 21, 19, 7);
        block('#d4c9a8', 15, 24, 12, 8);
        block('#ddc18b', 32, 14, 3, 29);
    } else if (role === 'chariot') {
        block('#914536', 9, 8, 25, 4);
        block('#c09761', 22, 3, 8, 5);
        block('#6b4d3d', 13, 24, 15, 4);
        block(accent, 8, 32, 8, 4);
    } else if (role === 'egyptian-foot') {
        block('#914536', 8, 8, 26, 5);
        block('#c09761', 22, 4, 8, 5);
        block('#745341', 7, 24, 7, 12);
        block(accent, 31, 16, 3, 20);
    } else if (role === 'miriam') {
        block('#704452', 8, 5, 24, 8);
        block('#704452', 7, 11, 5, 14);
        block('#704452', 29, 11, 5, 14);
        block(accent, 8, 30, 7, 7);
    } else {
        block(accent, 7, 7, 6, 20);
        block('#966d4c', 27, 8, 5, 17);
        block('#7d593f', 17, 25, 10, 3);
    }
}

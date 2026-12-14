import { classes, type Role } from './units.ts';

export function portrait(ctx: CanvasRenderingContext2D, role: Role) {
    const w = ctx.canvas.width;
    const h = ctx.canvas.height;
    ctx.save();
    ctx.scale(w / 80, h / 88);
    ctx.clearRect(0, 0, 80, 88);

    const [shade, cloth, accent] = classes[role].palette;
    const bg = ctx.createLinearGradient(0, 0, 0, 88);
    bg.addColorStop(0, '#2b332a');
    bg.addColorStop(1, '#181c17');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 80, 88);

    // Subtle radial highlight behind head
    const halo = ctx.createRadialGradient(40, 32, 4, 40, 32, 36);
    halo.addColorStop(0, '#f3d69528');
    halo.addColorStop(1, '#f3d69500');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, 80, 88);

    // Shoulders & robe with 2D ink outline
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#1e1612';
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.moveTo(10, 88);
    ctx.quadraticCurveTo(14, 58, 40, 56);
    ctx.quadraticCurveTo(66, 58, 70, 88);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner tunic
    ctx.fillStyle = cloth;
    ctx.beginPath();
    ctx.moveTo(22, 88);
    ctx.lineTo(27, 58);
    ctx.lineTo(53, 58);
    ctx.lineTo(58, 88);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Neck & head
    ctx.fillStyle = '#b9865c';
    ctx.fillRect(34, 48, 12, 12);

    const skinGrad = ctx.createLinearGradient(24, 18, 56, 52);
    skinGrad.addColorStop(0, '#dfb080');
    skinGrad.addColorStop(1, '#b68156');
    ctx.fillStyle = skinGrad;
    ctx.beginPath();
    ctx.ellipse(40, 34, 15, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Eyes & brows
    ctx.fillStyle = '#241b16';
    ctx.fillRect(31, 31, 4, 3);
    ctx.fillRect(45, 31, 4, 3);
    ctx.fillStyle = '#4a362a';
    ctx.fillRect(29, 27, 7, 2);
    ctx.fillRect(44, 27, 7, 2);
    // Nose & mouth
    ctx.fillStyle = '#9b6944';
    ctx.fillRect(39, 34, 2, 6);
    ctx.fillStyle = '#6c4230';
    ctx.fillRect(36, 43, 8, 2);

    if (role === 'moses') {
        // White/grey beard & flowing headscarf + staff
        ctx.fillStyle = '#dcd5c3';
        ctx.beginPath();
        ctx.moveTo(26, 38);
        ctx.quadraticCurveTo(40, 66, 54, 38);
        ctx.lineTo(49, 48);
        ctx.quadraticCurveTo(40, 60, 31, 48);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#4b6b8a';
        ctx.beginPath();
        ctx.ellipse(40, 18, 17, 9, 0, Math.PI, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = accent;
        ctx.fillRect(24, 17, 32, 4);

        // Staff on right
        ctx.strokeStyle = '#8c6239';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(66, 86);
        ctx.lineTo(66, 20);
        ctx.stroke();
        ctx.fillStyle = '#e4c77b';
        ctx.beginPath();
        ctx.arc(66, 18, 4, 0, Math.PI * 2);
        ctx.fill();
    } else if (role === 'aaron') {
        // High priest mitre & golden breastplate
        ctx.fillStyle = '#e8dfc8';
        ctx.beginPath();
        ctx.moveTo(24, 22);
        ctx.quadraticCurveTo(40, 4, 56, 22);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#d9b55c';
        ctx.fillRect(25, 19, 30, 4);

        // Breastplate
        ctx.fillStyle = '#d9b55c';
        ctx.fillRect(30, 62, 20, 14);
        ctx.strokeRect(30, 62, 20, 14);
    } else if (role === 'miriam') {
        // Long dark-reddish veil & tambourine
        ctx.fillStyle = '#7c3f4c';
        ctx.beginPath();
        ctx.moveTo(20, 56);
        ctx.quadraticCurveTo(20, 12, 40, 12);
        ctx.quadraticCurveTo(60, 12, 60, 56);
        ctx.lineTo(54, 56);
        ctx.quadraticCurveTo(54, 20, 40, 20);
        ctx.quadraticCurveTo(26, 20, 26, 56);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Tambourine
        ctx.fillStyle = '#d9b778';
        ctx.beginPath();
        ctx.arc(62, 68, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
    } else if (role === 'egyptian-foot' || role === 'chariot') {
        // Egyptian nemes headdress & gold collar
        ctx.fillStyle = '#2d3b54';
        ctx.beginPath();
        ctx.moveTo(20, 44);
        ctx.lineTo(24, 15);
        ctx.quadraticCurveTo(40, 8, 56, 15);
        ctx.lineTo(60, 44);
        ctx.lineTo(52, 44);
        ctx.lineTo(52, 22);
        ctx.lineTo(28, 22);
        ctx.lineTo(28, 44);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#e0b85c';
        ctx.fillRect(25, 17, 30, 4);
        ctx.beginPath();
        ctx.arc(40, 58, 14, 0, Math.PI);
        ctx.fill();
        ctx.stroke();
    } else {
        // Israelite villager headscarf
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.ellipse(40, 19, 16, 8, 0, Math.PI, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = shade;
        ctx.fillRect(25, 18, 30, 3);
    }

    ctx.restore();
}

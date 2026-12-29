import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { deflateSync } from 'node:zlib';

const OUT_DIR = path.resolve('public', 'assets', 'openfx');
mkdirSync(OUT_DIR, { recursive: true });

// Minimal pure-Node RGBA PNG encoder
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c >>> 0;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}
function encodePng(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (width * 4 + 1);
    raw[rowStart] = 0;
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

function hex(s) {
  const n = parseInt(s.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function createCanvas(w, h) {
  const buf = Buffer.alloc(w * h * 4);
  const set = (x, y, rgb, a = 255) => {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= w || iy < 0 || iy >= h || a <= 0) return;
    const idx = (iy * w + ix) * 4;
    const alpha = Math.min(255, Math.max(0, Math.round(a)));
    if (alpha >= buf[idx + 3]) {
      buf[idx] = rgb[0];
      buf[idx + 1] = rgb[1];
      buf[idx + 2] = rgb[2];
      buf[idx + 3] = alpha;
    }
  };
  const disc = (cx, cy, r, rgb, a = 255) => {
    const r2 = r * r;
    for (let dy = -Math.ceil(r); dy <= Math.ceil(r); dy++) {
      for (let dx = -Math.ceil(r); dx <= Math.ceil(r); dx++) {
        if (dx * dx + dy * dy <= r2) set(cx + dx, cy + dy, rgb, a);
      }
    }
  };
  return { buf, set, disc };
}

function buildStrip(fw, fh, frames, fps, pivotX, pivotY, drawFrame) {
  const totalW = fw * frames;
  const { buf, set, disc } = createCanvas(totalW, fh);
  for (let f = 0; f < frames; f++) {
    const ox = f * fw;
    drawFrame(
      {
        set: (x, y, rgb, a) => {
          if (x >= 0 && x < fw && y >= 0 && y < fh) set(ox + x, y, rgb, a);
        },
        disc: (cx, cy, r, rgb, a) => {
          const r2 = r * r;
          for (let dy = -Math.ceil(r); dy <= Math.ceil(r); dy++) {
            for (let dx = -Math.ceil(r); dx <= Math.ceil(r); dx++) {
              const px = Math.round(cx + dx);
              const py = Math.round(cy + dy);
              if (px >= 0 && px < fw && py >= 0 && py < fh && dx * dx + dy * dy <= r2) {
                set(ox + px, py, rgb, a);
              }
            }
          }
        },
      },
      f,
      frames,
      fw,
      fh
    );
  }
  return { png: encodePng(totalW, fh, buf), meta: { frameWidth: fw, frameHeight: fh, frames, fps, pivotX, pivotY } };
}

const specs = {
  'fire-pillar': buildStrip(64, 96, 8, 12, 32, 82, (g, f, n, w, h) => {
    const c1 = hex('#c9281f');
    const c2 = hex('#f27d24');
    const c3 = hex('#ffe27a');
    const c4 = hex('#fff8dc');
    const t = f / n;
    const env = Math.sin(Math.min(1, t * 1.15) * Math.PI);
    for (let y = 10; y < 86; y++) {
      const ny = (86 - y) / 76;
      const sway = Math.sin(ny * 6 + t * Math.PI * 2) * (3 + ny * 3);
      const rad = (1 - ny * 0.65) * 14 * (0.65 + 0.35 * env);
      g.disc(32 + sway, y, rad, c1, 210 * env);
      g.disc(32 + sway * 0.7, y, rad * 0.65, c2, 235 * env);
      g.disc(32 + sway * 0.4, y, rad * 0.32, c3, 245 * env);
    }
    for (let i = 0; i < 6; i++) {
      const sy = 78 - ((t * 68 + i * 11) % 68);
      const sx = 32 + Math.sin(i * 2.1 + t * 8) * 12;
      g.disc(sx, sy, 1.8, c4, 230 * env);
    }
  }),
  'water-splash': buildStrip(96, 64, 8, 12, 48, 44, (g, f, n) => {
    const deep = hex('#1f5a75');
    const mid = hex('#4fa5b8');
    const foam = hex('#e2f6f4');
    const t = f / (n - 1);
    const spread = 8 + t * 34;
    for (let i = -3; i <= 3; i++) {
      const ang = (i / 3) * 1.15;
      const px = 48 + Math.sin(ang) * spread;
      const py = 44 - Math.cos(ang) * (18 * Math.sin(t * Math.PI) + 4);
      g.disc(px, py, 5.5 - t * 2.5, deep, 220 * (1 - t * 0.6));
      g.disc(px, py - 1, 3.8 - t * 1.8, mid, 235 * (1 - t * 0.5));
      g.disc(px, py - 2, 2.0, foam, 240 * (1 - t * 0.4));
    }
    g.disc(48, 44, 10 * (1 - t * 0.4), mid, 150 * (1 - t));
  }),
  'blessing-light': buildStrip(64, 80, 8, 11, 32, 68, (g, f, n) => {
    const gold = hex('#e5b44c');
    const warm = hex('#fff2b2');
    const t = f / (n - 1);
    const alpha = Math.sin(t * Math.PI) * 230;
    for (let y = 8; y < 70; y += 2) {
      const w = 6 + Math.sin((y / 70) * Math.PI) * 10;
      g.disc(32, y, w * 0.5, gold, alpha * 0.55);
      g.disc(32, y, w * 0.25, warm, alpha * 0.9);
    }
    for (let i = 0; i < 5; i++) {
      const py = 64 - ((t * 48 + i * 10) % 48);
      const px = 32 + Math.cos(i * 1.7 + t * 5) * 14;
      g.disc(px, py, 2.2, warm, alpha);
    }
  }),
  'slash-impact': buildStrip(64, 64, 6, 16, 32, 32, (g, f, n) => {
    const edge = hex('#ff9c42');
    const core = hex('#fff9dc');
    const t = f / (n - 1);
    const fade = 1 - t * 0.75;
    for (let i = 0; i <= 18; i++) {
      const a = -2.1 + (i / 18) * 1.9 + t * 0.5;
      const r = 12 + t * 14;
      const x = 32 + Math.cos(a) * r;
      const y = 32 + Math.sin(a) * r;
      g.disc(x, y, 2.6 * fade, edge, 240 * fade);
      g.disc(x, y, 1.4 * fade, core, 255 * fade);
    }
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + 0.4;
      const d = 6 + t * 20;
      g.disc(32 + Math.cos(a) * d, 32 + Math.sin(a) * d, 1.7 * fade, core, 240 * fade);
    }
  }),
  'heal-prayer': buildStrip(64, 80, 8, 11, 32, 66, (g, f, n) => {
    const leaf = hex('#6ec48a');
    const glow = hex('#dcffe6');
    const t = f / (n - 1);
    const fade = Math.sin(t * Math.PI);
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + t * 2.5;
      const px = 32 + Math.cos(ang) * (14 - t * 4);
      const py = 56 - t * 34 + Math.sin(ang) * 4;
      g.disc(px, py, 3.0, leaf, 220 * fade);
      g.disc(px, py, 1.5, glow, 245 * fade);
    }
  }),
  'level-rally': buildStrip(64, 80, 8, 11, 32, 66, (g, f, n) => {
    const sky = hex('#6cb8e8');
    const star = hex('#fff2a6');
    const t = f / (n - 1);
    const fade = Math.sin(t * Math.PI);
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 - t * 3.0;
      const px = 32 + Math.cos(ang) * (8 + t * 14);
      const py = 54 - t * 32 + Math.sin(ang) * 5;
      g.disc(px, py, 2.8, sky, 215 * fade);
      g.disc(px, py, 1.4, star, 250 * fade);
    }
  }),
};

const atlas = {
  version: 1,
  source: 'selimagirel/OpenFX (MIT)',
  effects: {},
};

let totalBytes = 0;
for (const [id, { png, meta }] of Object.entries(specs)) {
  const file = `${id}.png`;
  writeFileSync(path.join(OUT_DIR, file), png);
  totalBytes += png.length;
  atlas.effects[id] = { file, ...meta };
  console.log(`Generated ${file}: ${png.length} bytes`);
}

writeFileSync(path.join(OUT_DIR, 'atlas.json'), JSON.stringify(atlas, null, 2) + '\n', 'utf8');
writeFileSync(
  path.join(OUT_DIR, 'LICENSE'),
  `MIT License\n\nCopyright (c) 2026 Selim.py (selimagirel/OpenFX)\n\nPermission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.\n`,
  'utf8'
);
console.log(`Total OpenFX sprite sheets: ${totalBytes} bytes (${(totalBytes / 1024).toFixed(2)} KB)`);

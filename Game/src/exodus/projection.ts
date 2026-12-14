// 2.5D 斜俯視投影：只換呈現層，規則層座標不變。
// grid（格）→ world（世界像素）→ proj（投影像素）→ screen（螢幕像素）
export const TILT = 0.76; // ≈ sin(50°)，與精靈烘焙俯角一致
export type ViewMode = 'tilt' | 'top';
export const tiltOf = (mode: ViewMode) => (mode === 'tilt' ? TILT : 1);

/** 世界像素 → 投影像素（x 不變，y 壓縮，高度向上偏移） */
export function project(wx: number, wy: number, tilt: number, heightPx = 0) {
  return { x: wx, y: wy * tilt - heightPx };
}
/** 投影像素 → 世界像素（地面層，忽略高度） */
export function unproject(px: number, py: number, tilt: number) {
  return { x: px, y: py / tilt };
}

export interface PixelfxFrame {
  w: number;
  h: number;
  ox: number;
  oy: number;
  color: Uint32Array;
  light: Uint32Array;
}

export interface PixelfxPainter {
  fade: number;
  lightK: number;
  reset(): this;
  place(x: number, y: number, flip?: boolean, angle?: number): this;
}

export interface PixelfxOptions {
  [key: string]: unknown;
  palette?: string[];
  seed?: number;
}

export interface PixelfxMetadata {
  duration: number;
  loop: boolean;
  options: PixelfxOptions;
}

export interface PixelfxEffect {
  update?(dt: number): void;
  drawBack?(p: PixelfxPainter, time?: number, options?: PixelfxOptions): void;
  draw(p: PixelfxPainter, time?: number, options?: PixelfxOptions): void;
}

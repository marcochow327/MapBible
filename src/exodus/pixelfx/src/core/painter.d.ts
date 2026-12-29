import type { PixelfxFrame } from '../types.js';

export class Painter {
  constructor(frame: PixelfxFrame);
  fade: number;
  lightK: number;
  reset(): this;
  place(x: number, y: number, flip?: boolean, angle?: number): this;
}

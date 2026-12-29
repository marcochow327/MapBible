import type { PixelfxEffect, PixelfxMetadata, PixelfxOptions } from '../../types.js';

export const meta: PixelfxMetadata;
export function drawBack(
  painter: Parameters<PixelfxEffect['draw']>[0],
  time: number,
  options: PixelfxOptions
): void;
export function draw(
  painter: Parameters<PixelfxEffect['draw']>[0],
  time: number,
  options: PixelfxOptions
): void;

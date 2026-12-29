import { Particles as SourceParticles } from './sim.js';

export {
  TAU,
  clamp,
  ease,
  lerp,
  noise,
  noise2,
  rand,
  rng,
  Rng,
  smooth,
  wrap,
} from './math.js';
export { fit, hex, luma, mix, rgb, scale, WHITE } from './color.js';
export { B, Bits, Lights, P, PF, SMOKE_RAMP, band, sparkle } from './sim.js';
export { cycle } from './particles.js';

export class Particles extends SourceParticles {
  spawn(...args) {
    if (this.count < 32) super.spawn(...args);
  }
}

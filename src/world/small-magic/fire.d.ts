import type * as THREE from 'three';
import type { SmallMagicAir } from './air.js';
import type { SmallMagicFlames } from './flames.js';
import type { SmallMagicFx } from './fx.js';
import type { SmallMagicMeadow, SmallMagicTree } from './meadow/world.js';

export interface SmallMagicFire {
  glare?: number;
  ignite(x: number, z: number, radius: number, strength?: number): void;
  kindle(tree: SmallMagicTree): void;
  quench(x: number, z: number, radius: number): boolean;
  fan(x: number, z: number, dx: number, dz: number, wide: number): void;
  regrow(x: number, z: number, radius: number, amount: number): void;
  step(dt: number, eyePos: THREE.Vector3): void;
  reset(): void;
}

export function createFire(params: {
  world: SmallMagicMeadow;
  air: SmallMagicAir;
  fx: SmallMagicFx;
  flames: SmallMagicFlames;
}): SmallMagicFire;

import type * as THREE from 'three';
import type { SmallMagicAir } from './air.js';
import type { SmallMagicFire } from './fire.js';
import type { SmallMagicFx } from './fx.js';
import type { SmallMagicMeadow } from './meadow/world.js';
import type { SmallMagicRuin } from './ruin.js';

export interface SmallMagicBlast {
  pace: number;
  shake: number;
  begin(point: THREE.Vector3): void;
  gather(dt: number): boolean;
  fire(): void;
  cancel(): void;
  update(dt: number, realDt: number, eyePos: THREE.Vector3): void;
}

export function createBlast(params: {
  air: SmallMagicAir;
  world: SmallMagicMeadow;
  fx: SmallMagicFx;
  fire: SmallMagicFire;
  ruin: SmallMagicRuin | null;
  scene: THREE.Scene;
}): SmallMagicBlast;

import type * as THREE from 'three';
import type { SmallMagicAir } from './air.js';
import type { SmallMagicFx } from './fx.js';
import type { SmallMagicMeadow } from './meadow/world.js';
import type { SmallMagicRuin } from './ruin.js';

export interface SmallMagicCleave {
  phase: string;
  pace: number;
  shake: number;
  hold(down: boolean, eyePos: THREE.Vector3, dir: THREE.Vector3): void;
  cancel(): void;
  clear(): void;
}

export function createCleave(params: {
  air: SmallMagicAir;
  world: SmallMagicMeadow;
  ruin: SmallMagicRuin | null;
  fx: SmallMagicFx;
  scene: THREE.Scene;
  camera: THREE.Camera;
  heard?: (what: string, opts?: unknown) => void;
}): SmallMagicCleave;

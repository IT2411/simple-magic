import type * as THREE from 'three';
import type { SmallMagicAir } from './air.js';
import type { SmallMagicFx } from './fx.js';
import type { SmallMagicMeadow } from './meadow/world.js';

export interface SmallMagicRuin {
  update(dt: number): void;
  reset(): void;
  block(feet: THREE.Vector3): void;
  touches(point: THREE.Vector3, radius: number): boolean;
  blast(point: THREE.Vector3, radius: number, power: number): void;
  flatten(point: THREE.Vector3, radius: number): number;
  heave(
    x: number,
    z: number,
    radius: number,
    opts?: { sods?: number; clods?: number; power?: number; up?: number }
  ): void;
  orbit(
    center: THREE.Vector3,
    normal: THREE.Vector3,
    reach: number,
    radius: number,
    shut: number,
    dt: number
  ): void;
  puff(point: THREE.Vector3, from: number, to: number, speed: number, far: number): number;
}

export function createRuin(params: {
  air: SmallMagicAir;
  meadow: SmallMagicMeadow;
  scene: THREE.Scene;
  fx: SmallMagicFx;
  say: (text: string) => void;
  turn: () => Promise<void>;
}): Promise<SmallMagicRuin>;

import type * as THREE from 'three';
import type { SmallMagicAir } from './air.js';

export interface SmallMagicFlames {
  mesh: THREE.Object3D;
  extra?: [number, number, number];
}

export function createFlames(air: SmallMagicAir, cap?: number): SmallMagicFlames;

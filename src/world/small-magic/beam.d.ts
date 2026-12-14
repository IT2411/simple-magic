import type * as THREE from 'three';
import type { SmallMagicAir } from './air.js';

export interface SmallMagicBeam {
  mesh: THREE.Object3D;
  set(
    from: THREE.Vector3,
    to: THREE.Vector3,
    sag: number,
    r1: number,
    r2: number,
    outerRgb: [number, number, number],
    coreRgb: [number, number, number],
    power: number
  ): void;
  warm?(from: THREE.Vector3, to: THREE.Vector3): void;
}

export function createBeam(air: SmallMagicAir): SmallMagicBeam;

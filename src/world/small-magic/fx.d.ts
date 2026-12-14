import type * as THREE from 'three';
import type { SmallMagicAir } from './air.js';

export interface SmallMagicFx {
  mesh?: THREE.Object3D;
  group?: THREE.Object3D;
  spawn?(opts: {
    kind?: number;
    x: number;
    y: number;
    z: number;
    vx?: number;
    vy?: number;
    vz?: number;
    life?: number;
    size?: [number, number];
    colour?: [number, number, number];
    alpha?: number;
    wind?: number;
  }): void;
  update?(dt: number, realDt?: number): void;
}

export function createFx(air: SmallMagicAir): SmallMagicFx;

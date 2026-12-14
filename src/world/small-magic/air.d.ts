import type * as THREE from 'three';

export interface SmallMagicAir {
  uniforms: {
    uNow: { value: number };
    [key: string]: { value: unknown };
  };
}

export const SUN: THREE.Vector3;
export function createAir(): SmallMagicAir;

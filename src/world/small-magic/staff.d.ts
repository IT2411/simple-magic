import type * as THREE from 'three';
import type { SmallMagicAir } from './air.js';

export interface SmallMagicStaff {
  group?: THREE.Object3D;
  scene?: THREE.Scene;
  camera?: THREE.Camera;
  resize?(aspect: number): void;
  cast?(
    colour: THREE.Color,
    power: number,
    circle: number,
    kick: number,
    dt: number,
    sides?: number
  ): void;
  tip?(camera: THREE.Camera, out: THREE.Vector3): THREE.Vector3;
  update?(dt: number, ...args: unknown[]): void;
  render?(renderer: THREE.WebGLRenderer): void;
}

export function createStaff(params: {
  air: SmallMagicAir;
  atlas?: THREE.Texture;
}): SmallMagicStaff;

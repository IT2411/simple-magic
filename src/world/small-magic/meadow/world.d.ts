import type * as THREE from 'three';
import type { SmallMagicAir } from '../air.js';
import type { SmallMagicGraphics } from '../graphics.js';

export interface SmallMagicMeadow {
  atlas?: THREE.Texture;
  ground?: (x: number, z: number) => number;
  update?: (dt: number, feet: THREE.Vector3, camera: THREE.Camera, speed: number) => void;
  [key: string]: unknown;
}

export function ground(x: number, z: number): number;
export function createWorld(params: {
  air: SmallMagicAir;
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  say: (text: string) => void;
  turn: () => Promise<void>;
  graphics: SmallMagicGraphics;
}): Promise<SmallMagicMeadow>;

import type * as THREE from 'three';
import type { SmallMagicAir } from '../air.js';
import type { SmallMagicGraphics } from '../graphics.js';

export interface SmallMagicTree {
  clumps: [number, number, number, number][];
  frost?: number;
  [key: string]: unknown;
}

export interface SmallMagicMeadow {
  atlas?: THREE.Texture;
  fov?: number;
  far?: number;
  start?: { x: number; z: number; yaw: number };
  layers?: unknown[];
  trees?: SmallMagicTree[];
  treeChanged?: (tree: SmallMagicTree) => void;
  ground?: (x: number, z: number) => number;
  mark?: (x: number, z: number, radius: number, kind: number, strength: number) => void;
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

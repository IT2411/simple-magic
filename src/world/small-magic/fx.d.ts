import type { SmallMagicAir } from './air.js';

export interface SmallMagicFx {
  update?: (dt: number) => void;
  [key: string]: unknown;
}

export function createFx(air: SmallMagicAir): SmallMagicFx;

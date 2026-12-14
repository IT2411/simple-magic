export interface SmallMagicGraphics {
  grass: number;
  flowers: number;
  shadows: number;
  samples: number;
  rays: boolean;
  bloom: boolean;
}

export const PRESETS: Record<'low' | 'medium' | 'high', SmallMagicGraphics>;
export function loadGraphics(): SmallMagicGraphics;
export function setVegetationCounts(layers: unknown[], config: SmallMagicGraphics): void;

import type { ElementDefinition } from '../../core/types';

export const WIND_ELEMENT: ElementDefinition = {
  id: 'WIND',
  displayName: 'Wind',
  domain: 'Air currents and atmospheric pressure',
  defaultKey: 'R',
  invertTo: 'EARTH',
  defaultShape: 'GUST',
  tags: ['AERIAL', 'PUSH'],
  baseStats: {
    speed: 36,
    radius: 0.9,
    mass: 0.3,
    damage: 12,
    lifetime: 3.8,
    gravityScale: 0,
    forceImpulse: 34,
  },
  vfx: {
    primaryColor: '#B2EBF2',
    secondaryColor: '#80DEEA',
    coreColor: '#FFFFFF',
    emissiveIntensity: 1.1,
    shaderPreset: 'wind_ribbons',
    particlePreset: 'air_streaks',
    distortionStrength: 0.25,
  },
  audio: {
    baseFrequencyHz: 310,
    waveform: 'noise',
    filterCutoffHz: 1800,
    attackMs: 45,
    decayMs: 500,
  },
};

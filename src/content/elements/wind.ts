import type { ElementDefinition } from '../../core/types';

export const WIND_ELEMENT: ElementDefinition = {
  id: 'WIND',
  displayName: 'Wind',
  domain: 'Cyclones, air blades, and swiftness',
  defaultKey: '3',
  singleHandGesture: 'PEACE_V',
  invertTo: 'EARTH',
  defaultShape: 'GUST',
  tags: ['AERIAL', 'PUSH', 'FAST'],
  baseStats: { speed: 38, radius: 1.2, mass: 0.35, damage: 16, lifetime: 4.0, gravityScale: 0, forceImpulse: 34 },
  vfx: {
    primaryColor: '#80DEEA',
    secondaryColor: '#B2EBF2',
    coreColor: '#FFFFFF',
    emissiveIntensity: 1.2,
    shaderPreset: 'wind_ribbons',
    particlePreset: 'air_streaks',
    distortionStrength: 0.28,
  },
  audio: { baseFrequencyHz: 340, waveform: 'noise', filterCutoffHz: 1800, attackMs: 40, decayMs: 480 },
};

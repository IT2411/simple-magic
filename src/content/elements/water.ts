import type { ElementDefinition } from '../../core/types';

export const WATER_ELEMENT: ElementDefinition = {
  id: 'WATER',
  displayName: 'Water',
  domain: 'Tides, frost, cleansing, and vitality',
  defaultKey: '2',
  singleHandGesture: 'FLAT_PALM',
  invertTo: 'FIRE',
  defaultShape: 'SHARD',
  tags: ['WET', 'FLUID', 'CONDUCTIVE', 'COLD'],
  baseStats: { speed: 26, radius: 1.15, mass: 1.5, damage: 18, lifetime: 4.5, gravityScale: 0.2, forceImpulse: 26 },
  vfx: {
    primaryColor: '#29B6F6',
    secondaryColor: '#0288D1',
    coreColor: '#E1F5FE',
    emissiveIntensity: 1.5,
    shaderPreset: 'water_wave',
    particlePreset: 'water_spray',
    distortionStrength: 0.22,
  },
  audio: { baseFrequencyHz: 320, waveform: 'sine', filterCutoffHz: 1900, attackMs: 35, decayMs: 440 },
};

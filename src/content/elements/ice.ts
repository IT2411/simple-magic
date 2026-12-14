import type { ElementDefinition } from '../../core/types';

export const ICE_ELEMENT: ElementDefinition = {
  id: 'ICE',
  displayName: 'Ice',
  domain: 'Cold and crystallization',
  defaultKey: 'E',
  invertTo: 'FIRE',
  defaultShape: 'SHARD',
  tags: ['FROZEN', 'SOLID', 'SHARP'],
  baseStats: {
    speed: 32,
    radius: 0.55,
    mass: 1.4,
    damage: 20,
    lifetime: 4.5,
    gravityScale: 0.25,
    forceImpulse: 22,
  },
  vfx: {
    primaryColor: '#4FC3F7',
    secondaryColor: '#0288D1',
    coreColor: '#E1F5FE',
    emissiveIntensity: 1.5,
    shaderPreset: 'crystal_fresnel',
    particlePreset: 'frost_shards',
    distortionStrength: 0.1,
  },
  audio: {
    baseFrequencyHz: 880,
    waveform: 'triangle',
    filterCutoffHz: 4600,
    attackMs: 12,
    decayMs: 300,
  },
};

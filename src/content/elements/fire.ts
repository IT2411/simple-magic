import type { ElementDefinition } from '../../core/types';

export const FIRE_ELEMENT: ElementDefinition = {
  id: 'FIRE',
  displayName: 'Fire',
  domain: 'Thermal energy and combustion',
  defaultKey: 'W',
  invertTo: 'ICE',
  defaultShape: 'ORB',
  tags: ['BURNING', 'HEAT'],
  baseStats: {
    speed: 28,
    radius: 0.65,
    mass: 0.8,
    damage: 24,
    lifetime: 4.0,
    gravityScale: 0.08,
    forceImpulse: 18,
  },
  vfx: {
    primaryColor: '#FF5722',
    secondaryColor: '#FFAB00',
    coreColor: '#FFF3E0',
    emissiveIntensity: 2.0,
    shaderPreset: 'flame_noise',
    particlePreset: 'fire_embers',
    distortionStrength: 0.35,
  },
  audio: {
    baseFrequencyHz: 180,
    waveform: 'sawtooth',
    filterCutoffHz: 1400,
    attackMs: 25,
    decayMs: 380,
  },
};

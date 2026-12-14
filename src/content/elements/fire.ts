import type { ElementDefinition } from '../../core/types';

export const FIRE_ELEMENT: ElementDefinition = {
  id: 'FIRE',
  displayName: 'Fire',
  domain: 'Combustion, heat, and volcanic eruptions',
  defaultKey: '1',
  singleHandGesture: 'INDEX_UP',
  invertTo: 'WATER',
  defaultShape: 'ORB',
  tags: ['BURNING', 'HEAT'],
  baseStats: { speed: 28, radius: 1.0, mass: 0.9, damage: 26, lifetime: 4.0, gravityScale: 0.06, forceImpulse: 22 },
  vfx: {
    primaryColor: '#FF5722',
    secondaryColor: '#FFB300',
    coreColor: '#FFF3E0',
    emissiveIntensity: 2.2,
    shaderPreset: 'flame_noise',
    particlePreset: 'fire_embers',
    distortionStrength: 0.35,
  },
  audio: { baseFrequencyHz: 180, waveform: 'sawtooth', filterCutoffHz: 1400, attackMs: 25, decayMs: 380 },
};

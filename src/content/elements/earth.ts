import type { ElementDefinition } from '../../core/types';

export const EARTH_ELEMENT: ElementDefinition = {
  id: 'EARTH',
  displayName: 'Earth',
  domain: 'Minerals, stone, and solid mass',
  defaultKey: 'I',
  invertTo: 'WIND',
  defaultShape: 'BOULDER',
  tags: ['SOLID', 'HEAVY', 'PHYSICAL'],
  baseStats: {
    speed: 22,
    radius: 0.85,
    mass: 4.2,
    damage: 28,
    lifetime: 5.5,
    gravityScale: 0.85,
    forceImpulse: 42,
  },
  vfx: {
    primaryColor: '#8D6E63',
    secondaryColor: '#5D4037',
    coreColor: '#D7CCC8',
    emissiveIntensity: 0.4,
    shaderPreset: 'stone_procedural',
    particlePreset: 'rock_dust',
    distortionStrength: 0.0,
  },
  audio: {
    baseFrequencyHz: 95,
    waveform: 'triangle',
    filterCutoffHz: 600,
    attackMs: 18,
    decayMs: 460,
  },
};

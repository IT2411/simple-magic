import type { ElementDefinition } from '../../core/types';

export const EARTH_ELEMENT: ElementDefinition = {
  id: 'EARTH',
  displayName: 'Earth',
  domain: 'Stone ramparts, quakes, and living roots',
  defaultKey: '4',
  singleHandGesture: 'CLOSED_FIST',
  invertTo: 'WIND',
  defaultShape: 'BOULDER',
  tags: ['SOLID', 'HEAVY', 'PHYSICAL'],
  baseStats: { speed: 22, radius: 1.25, mass: 4.5, damage: 28, lifetime: 5.5, gravityScale: 0.8, forceImpulse: 42 },
  vfx: {
    primaryColor: '#8D6E63',
    secondaryColor: '#5D4037',
    coreColor: '#D7CCC8',
    emissiveIntensity: 0.5,
    shaderPreset: 'stone_procedural',
    particlePreset: 'rock_dust',
    distortionStrength: 0.05,
  },
  audio: { baseFrequencyHz: 95, waveform: 'triangle', filterCutoffHz: 620, attackMs: 18, decayMs: 460 },
};

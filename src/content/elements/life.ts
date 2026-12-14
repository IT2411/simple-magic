import type { ElementDefinition } from '../../core/types';

export const LIFE_ELEMENT: ElementDefinition = {
  id: 'LIFE',
  displayName: 'Life',
  domain: 'Biological vitality and growth',
  defaultKey: 'U',
  invertTo: 'VOID',
  defaultShape: 'BLOOM',
  tags: ['ORGANIC', 'HEAL', 'GROWTH'],
  baseStats: {
    speed: 24,
    radius: 0.75,
    mass: 0.7,
    damage: 14,
    lifetime: 4.5,
    gravityScale: 0.05,
    forceImpulse: 10,
  },
  vfx: {
    primaryColor: '#66BB6A',
    secondaryColor: '#AED581',
    coreColor: '#F1F8E9',
    emissiveIntensity: 1.6,
    shaderPreset: 'organic_pulse',
    particlePreset: 'emerald_spores',
    distortionStrength: 0.05,
  },
  audio: {
    baseFrequencyHz: 432,
    waveform: 'sine',
    filterCutoffHz: 2400,
    attackMs: 50,
    decayMs: 520,
  },
};

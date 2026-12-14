import type { ElementDefinition } from '../../core/types';

export const DARK_ELEMENT: ElementDefinition = {
  id: 'DARK',
  displayName: 'Dark',
  domain: 'Soul drain, abyssal gravity, and shadow cleaves',
  defaultKey: '6',
  singleHandGesture: 'THREE_CLAW',
  invertTo: 'LIGHT',
  defaultShape: 'SINGULARITY',
  tags: ['DARK', 'DRAIN', 'GRAVITY', 'PULL'],
  baseStats: { speed: 24, radius: 1.15, mass: 2.8, damage: 26, lifetime: 5.0, gravityScale: 0, forceImpulse: -28 },
  vfx: {
    primaryColor: '#7B1FA2',
    secondaryColor: '#311B92',
    coreColor: '#0A0014',
    emissiveIntensity: 1.9,
    shaderPreset: 'void_singularity',
    particlePreset: 'dark_inflow',
    distortionStrength: 0.65,
  },
  audio: { baseFrequencyHz: 78, waveform: 'sine', filterCutoffHz: 460, attackMs: 55, decayMs: 620 },
};

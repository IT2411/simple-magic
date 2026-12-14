import type { ElementDefinition } from '../../core/types';

export const LIGHT_ELEMENT: ElementDefinition = {
  id: 'LIGHT',
  displayName: 'Light',
  domain: 'Solar beams, healing sanctuaries, and radiant life',
  defaultKey: '5',
  singleHandGesture: 'OPEN_SPREAD',
  invertTo: 'DARK',
  defaultShape: 'BEAM',
  tags: ['RADIANT', 'BRIGHT', 'HEAL', 'ORGANIC'],
  baseStats: { speed: 46, radius: 1.0, mass: 0.3, damage: 24, lifetime: 3.5, gravityScale: 0, forceImpulse: 18 },
  vfx: {
    primaryColor: '#FFD54F',
    secondaryColor: '#FFF176',
    coreColor: '#FFFDE7',
    emissiveIntensity: 2.6,
    shaderPreset: 'solar_corona',
    particlePreset: 'radiant_motes',
    distortionStrength: 0.16,
  },
  audio: { baseFrequencyHz: 540, waveform: 'sine', filterCutoffHz: 3400, attackMs: 30, decayMs: 400 },
};

import type { ElementDefinition } from '../../core/types';

export const SUN_ELEMENT: ElementDefinition = {
  id: 'SUN',
  displayName: 'Sun',
  domain: 'Light and radiant energy',
  defaultKey: 'Q',
  invertTo: 'VOID',
  defaultShape: 'BEAM',
  tags: ['RADIANT', 'HEAT', 'BRIGHT'],
  baseStats: {
    speed: 38,
    radius: 0.75,
    mass: 0.4,
    damage: 22,
    lifetime: 3.5,
    gravityScale: 0,
    forceImpulse: 12,
  },
  vfx: {
    primaryColor: '#FFD54F',
    secondaryColor: '#FF8F00',
    coreColor: '#FFFDE7',
    emissiveIntensity: 2.4,
    shaderPreset: 'solar_corona',
    particlePreset: 'radiant_motes',
    distortionStrength: 0.15,
  },
  audio: {
    baseFrequencyHz: 520,
    waveform: 'sine',
    filterCutoffHz: 3200,
    attackMs: 35,
    decayMs: 420,
  },
};

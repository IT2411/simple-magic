import type { ElementDefinition } from '../../core/types';

export const VOID_ELEMENT: ElementDefinition = {
  id: 'VOID',
  displayName: 'Void',
  domain: 'Gravity and spatial darkness',
  defaultKey: 'Y',
  invertTo: 'SUN',
  defaultShape: 'SINGULARITY',
  tags: ['GRAVITY', 'DARK', 'PULL'],
  baseStats: {
    speed: 20,
    radius: 0.8,
    mass: 3.0,
    damage: 26,
    lifetime: 5.0,
    gravityScale: 0,
    forceImpulse: -28,
  },
  vfx: {
    primaryColor: '#4A148C',
    secondaryColor: '#1A0033',
    coreColor: '#05000A',
    emissiveIntensity: 1.8,
    shaderPreset: 'void_singularity',
    particlePreset: 'dark_inflow',
    distortionStrength: 0.65,
  },
  audio: {
    baseFrequencyHz: 75,
    waveform: 'sine',
    filterCutoffHz: 420,
    attackMs: 60,
    decayMs: 650,
  },
};

import type { ElementDefinition } from '../../core/types';

export const STORM_ELEMENT: ElementDefinition = {
  id: 'STORM',
  displayName: 'Storm',
  domain: 'Electricity and plasma arcs',
  defaultKey: 'T',
  invertTo: 'LIFE',
  defaultShape: 'ARC',
  tags: ['ELECTRIC', 'FAST'],
  baseStats: {
    speed: 48,
    radius: 0.5,
    mass: 0.25,
    damage: 25,
    lifetime: 2.5,
    gravityScale: 0,
    forceImpulse: 16,
  },
  vfx: {
    primaryColor: '#7C4DFF',
    secondaryColor: '#40C4FF',
    coreColor: '#F3E5F5',
    emissiveIntensity: 2.6,
    shaderPreset: 'lightning_arc',
    particlePreset: 'electric_sparks',
    distortionStrength: 0.2,
  },
  audio: {
    baseFrequencyHz: 660,
    waveform: 'square',
    filterCutoffHz: 4000,
    attackMs: 8,
    decayMs: 240,
  },
};

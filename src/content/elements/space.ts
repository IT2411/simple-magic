import type { ElementDefinition } from '../../core/types';

export const SPACE_ELEMENT: ElementDefinition = {
  id: 'SPACE',
  displayName: 'Space',
  domain: 'Dimension slashes, rifts, gravity wells, and blink',
  defaultKey: '8',
  singleHandGesture: 'SHAKA_HORNS',
  invertTo: 'TIME',
  defaultShape: 'ARC',
  tags: ['SPATIAL', 'RIFT', 'WARP'],
  baseStats: { speed: 44, radius: 1.2, mass: 1.2, damage: 27, lifetime: 4.0, gravityScale: 0, forceImpulse: 30 },
  vfx: {
    primaryColor: '#651FFF',
    secondaryColor: '#00E5FF',
    coreColor: '#EDE7F6',
    emissiveIntensity: 2.5,
    shaderPreset: 'spatial_rift',
    particlePreset: 'star_sparks',
    distortionStrength: 0.72,
  },
  audio: { baseFrequencyHz: 240, waveform: 'sawtooth', filterCutoffHz: 2900, attackMs: 15, decayMs: 360 },
};

import type { ElementDefinition } from '../../core/types';

export const TIME_ELEMENT: ElementDefinition = {
  id: 'TIME',
  displayName: 'Time',
  domain: 'Time dilation, echoes, erosion, and rewind',
  defaultKey: '7',
  singleHandGesture: 'OK_CIRCLE',
  invertTo: 'SPACE',
  defaultShape: 'BLOOM',
  tags: ['TEMPORAL', 'STASIS', 'ECHO'],
  baseStats: { speed: 30, radius: 1.35, mass: 0.6, damage: 18, lifetime: 5.5, gravityScale: 0, forceImpulse: 12 },
  vfx: {
    primaryColor: '#FFCA28',
    secondaryColor: '#26C6DA',
    coreColor: '#FFF8E1',
    emissiveIntensity: 2.0,
    shaderPreset: 'chrono_dome',
    particlePreset: 'clock_sparks',
    distortionStrength: 0.45,
  },
  audio: { baseFrequencyHz: 440, waveform: 'triangle', filterCutoffHz: 2600, attackMs: 40, decayMs: 520 },
};

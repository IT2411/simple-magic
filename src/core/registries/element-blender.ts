import type {
  AudioProfile,
  ElementBaseStats,
  ElementDefinition,
  FusionDefinition,
  VfxProfile,
} from '../types';

export interface BlendedElementResult {
  readonly displayName: string;
  readonly stats: ElementBaseStats;
  readonly vfx: VfxProfile;
  readonly audio: AudioProfile;
  readonly tags: string[];
}

function parseHexColor(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) {
    return [255, 255, 255];
  }
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  return [
    Number.isNaN(r) ? 255 : r,
    Number.isNaN(g) ? 255 : g,
    Number.isNaN(b) ? 255 : b,
  ];
}

function toHexByte(value: number): string {
  const clamped = Math.max(0, Math.min(255, Math.round(value)));
  return clamped.toString(16).padStart(2, '0').toUpperCase();
}

export function blendHexColors(hexA: string, hexB: string, weightA = 0.6): string {
  const weightB = 1 - weightA;
  const [r1, g1, b1] = parseHexColor(hexA);
  const [r2, g2, b2] = parseHexColor(hexB);
  const r = r1 * weightA + r2 * weightB;
  const g = g1 * weightA + g2 * weightB;
  const b = b1 * weightA + b2 * weightB;
  return `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}`;
}

function roundStat(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/**
 * Dynamically blends two base elements (60% primary / 40% secondary)
 * and applies any optional named FusionDefinition overrides.
 */
export function blendElements(
  primary: ElementDefinition,
  secondary: ElementDefinition,
  fusion?: FusionDefinition
): BlendedElementResult {
  const w1 = 0.6;
  const w2 = 0.4;

  const mult = fusion?.statMultipliers ?? {};

  const stats: ElementBaseStats = {
    speed: roundStat((primary.baseStats.speed * w1 + secondary.baseStats.speed * w2) * (mult.speed ?? 1)),
    radius: roundStat((primary.baseStats.radius * w1 + secondary.baseStats.radius * w2) * (mult.radius ?? 1)),
    mass: roundStat((primary.baseStats.mass * w1 + secondary.baseStats.mass * w2) * (mult.mass ?? 1)),
    damage: roundStat((primary.baseStats.damage * w1 + secondary.baseStats.damage * w2) * (mult.damage ?? 1)),
    lifetime: roundStat((primary.baseStats.lifetime * w1 + secondary.baseStats.lifetime * w2) * (mult.lifetime ?? 1)),
    gravityScale: roundStat(
      (primary.baseStats.gravityScale * w1 + secondary.baseStats.gravityScale * w2) * (mult.gravityScale ?? 1)
    ),
    forceImpulse: roundStat(
      (primary.baseStats.forceImpulse * w1 + secondary.baseStats.forceImpulse * w2) * (mult.forceImpulse ?? 1)
    ),
  };

  const baseVfx: VfxProfile = {
    primaryColor: blendHexColors(primary.vfx.primaryColor, secondary.vfx.primaryColor, w1),
    secondaryColor: secondary.vfx.primaryColor,
    coreColor: blendHexColors(primary.vfx.coreColor, secondary.vfx.coreColor, 0.5),
    emissiveIntensity: roundStat(Math.max(primary.vfx.emissiveIntensity, secondary.vfx.emissiveIntensity)),
    shaderPreset: `${primary.vfx.shaderPreset}+${secondary.vfx.shaderPreset}`,
    particlePreset: `${primary.vfx.particlePreset}+${secondary.vfx.particlePreset}`,
    distortionStrength: roundStat(Math.max(primary.vfx.distortionStrength, secondary.vfx.distortionStrength)),
  };

  const vfx: VfxProfile = {
    ...baseVfx,
    ...(fusion?.vfxOverride ?? {}),
  };

  const audio: AudioProfile = {
    baseFrequencyHz: roundStat(primary.audio.baseFrequencyHz * w1 + secondary.audio.baseFrequencyHz * w2),
    waveform: primary.audio.waveform,
    filterCutoffHz: roundStat(primary.audio.filterCutoffHz * w1 + secondary.audio.filterCutoffHz * w2),
    attackMs: roundStat(primary.audio.attackMs * w1 + secondary.audio.attackMs * w2),
    decayMs: roundStat(primary.audio.decayMs * w1 + secondary.audio.decayMs * w2),
  };

  const tagSet = new Set<string>([
    ...primary.tags,
    ...secondary.tags,
    ...(fusion?.bonusTags ?? []),
  ]);

  return {
    displayName: fusion?.displayName ?? `${primary.displayName}-${secondary.displayName}`,
    stats,
    vfx,
    audio,
    tags: Array.from(tagSet),
  };
}

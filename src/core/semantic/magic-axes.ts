import type { MagicAxisVector } from '../types';

export type MagicAxisKey = keyof MagicAxisVector;

export interface BipolarAxisAnchor {
  readonly axis: MagicAxisKey;
  readonly positivePrompt: string;
  readonly negativePrompt: string;
  readonly signed: boolean;
}

/**
 * Bipolar anchor phrases used by Tier-2 on-device Model2Vec (potion-base-8M)
 * to generalize ANY unknown English word into continuous 3D spell physics & behaviour.
 */
export const MAGIC_AXIS_ANCHORS: readonly BipolarAxisAnchor[] = [
  { axis: 'scale', positivePrompt: 'giant colossal huge massive enormous vast towering', negativePrompt: 'tiny miniature microscopic small narrow pinpoint', signed: true },
  { axis: 'speed', positivePrompt: 'supersonic rapid swift fast lightning blitz quick', negativePrompt: 'slow sluggish crawl glacial frozen gentle drift', signed: true },
  { axis: 'spin', positivePrompt: 'cyclone tornado vortex spiral whirlwind spin orbit twirl', negativePrompt: 'straight linear direct still rigid', signed: false },
  { axis: 'homing', positivePrompt: 'homing seek chase track hunt pursue guided lock-on', negativePrompt: 'random blind wild unguided straight', signed: false },
  { axis: 'radialForce', positivePrompt: 'explode blast burst shatter erupt detonate shockwave cataclysm', negativePrompt: 'implode collapse vacuum gravity pull suck absorb inward', signed: true },
  { axis: 'liftForce', positivePrompt: 'levitate float ascend skyward launch rise anti-gravity updraft', negativePrompt: 'crush slam sink heavy bury flatten smash downward', signed: true },
  { axis: 'multiplicity', positivePrompt: 'swarm volley barrage legion rain cluster hail multiply clone', negativePrompt: 'single solo lone focused one concentrated', signed: false },
  { axis: 'fragmentation', positivePrompt: 'shatter splinter fragment shrapnel scatter fracture break', negativePrompt: 'solid unbroken whole cohesive intact', signed: false },
  { axis: 'penetration', positivePrompt: 'pierce penetrate drill impale ghost phase intangible spectral through', negativePrompt: 'stop blunt block bounce wall', signed: false },
  { axis: 'bounciness', positivePrompt: 'bounce ricochet rebound boomerang deflect reflect pinball return', negativePrompt: 'stick stop embed dead', signed: false },
  { axis: 'delay', positivePrompt: 'delay trap mine timer ambush wait postpone lingering countdown', negativePrompt: 'instant immediate sudden snap', signed: false },
  { axis: 'duration', positivePrompt: 'eternal endless persistent lingering permanent lasting marathon', negativePrompt: 'brief flash fleeting instant momentary', signed: true },
  { axis: 'vitalityShift', positivePrompt: 'heal restore mend bless cure sanctuary rejuvenate revive purify', negativePrompt: 'drain vampire vampiric leech siphon wither poison curse necrotic', signed: true },
  { axis: 'shielding', positivePrompt: 'shield barrier armor fortress defend protect reflect ward bastion', negativePrompt: 'attack strike offense destroy', signed: false },
  { axis: 'mobility', positivePrompt: 'teleport blink dash warp flash-step leap surge shift step', negativePrompt: 'rooted anchored stationary immobile', signed: false },
  { axis: 'polarityFlip', positivePrompt: 'invert reverse opposite mirror flip negate anti polarize', negativePrompt: 'normal standard pure natural', signed: false },
];

export function createZeroAxisVector(): MagicAxisVector {
  return {
    scale: 0,
    speed: 0,
    spin: 0,
    homing: 0,
    radialForce: 0,
    liftForce: 0,
    multiplicity: 0,
    fragmentation: 0,
    penetration: 0,
    bounciness: 0,
    delay: 0,
    duration: 0,
    vitalityShift: 0,
    shielding: 0,
    mobility: 0,
    polarityFlip: 0,
  };
}

export function clampAxisVector(vec: MagicAxisVector): MagicAxisVector {
  const clampSigned = (v: number): number => Math.max(-1, Math.min(1, Math.round(v * 1000) / 1000));
  const clampUnsigned = (v: number): number => Math.max(0, Math.min(1, Math.round(v * 1000) / 1000));
  return {
    scale: clampSigned(vec.scale),
    speed: clampSigned(vec.speed),
    spin: clampUnsigned(vec.spin),
    homing: clampUnsigned(vec.homing),
    radialForce: clampSigned(vec.radialForce),
    liftForce: clampSigned(vec.liftForce),
    multiplicity: clampUnsigned(vec.multiplicity),
    fragmentation: clampUnsigned(vec.fragmentation),
    penetration: clampUnsigned(vec.penetration),
    bounciness: clampUnsigned(vec.bounciness),
    delay: clampUnsigned(vec.delay),
    duration: clampSigned(vec.duration),
    vitalityShift: clampSigned(vec.vitalityShift),
    shielding: clampUnsigned(vec.shielding),
    mobility: clampUnsigned(vec.mobility),
    polarityFlip: clampUnsigned(vec.polarityFlip),
  };
}

export function mergeAxisDeltas(
  base: MagicAxisVector,
  delta?: Partial<MagicAxisVector>
): MagicAxisVector {
  if (!delta) return clampAxisVector({ ...base });
  const next = { ...base };
  for (const key of Object.keys(delta) as MagicAxisKey[]) {
    const val = delta[key];
    if (typeof val === 'number' && Number.isFinite(val)) {
      next[key] += val;
    }
  }
  return clampAxisVector(next);
}

/**
 * Tier-1 open-vocabulary semantic concept dictionary.
 * Maps expressive non-core words directly onto continuous 16-axis deltas
 * so players can speak rich fantasy/physics concepts even with 0 MB AI downloads.
 */
export const OPEN_CONCEPT_AXES: Readonly<Record<string, Partial<MagicAxisVector>>> = {
  // Vitality / Drain / Heal
  vampiric: { vitalityShift: -0.9, radialForce: -0.35, duration: 0.25 },
  vampire: { vitalityShift: -0.9, radialForce: -0.35 },
  leeching: { vitalityShift: -0.85, radialForce: -0.3 },
  siphoning: { vitalityShift: -0.85, radialForce: -0.4 },
  necrotic: { vitalityShift: -0.8, duration: 0.4 },
  healing: { vitalityShift: 0.9, shielding: 0.35, duration: 0.35 },
  restorative: { vitalityShift: 0.95, duration: 0.45 },
  blessed: { vitalityShift: 0.7, shielding: 0.4 },
  sanctuary: { vitalityShift: 0.8, shielding: 0.85, scale: 0.45, duration: 0.5 },
  purifying: { vitalityShift: 0.75, scale: 0.3 },

  // Cataclysm / Scale / Destruction
  cataclysmic: { scale: 0.95, radialForce: 0.95, fragmentation: 0.7 },
  apocalyptic: { scale: 1.0, radialForce: 1.0, multiplicity: 0.6 },
  nuclear: { scale: 0.95, radialForce: 1.0, duration: 0.4 },
  titanic: { scale: 1.0, liftForce: -0.4 },
  colossal: { scale: 0.95 },
  microscopic: { scale: -0.85, speed: 0.55, penetration: 0.6 },
  miniature: { scale: -0.65, speed: 0.35 },
  tiny: { scale: -0.6, speed: 0.3 },

  // Gravity / Lift / Crush
  levitating: { liftForce: 0.9, speed: -0.25, duration: 0.4 },
  floating: { liftForce: 0.75, speed: -0.3, duration: 0.4 },
  anti: { liftForce: 0.5, polarityFlip: 0.8 },
  crushing: { liftForce: -0.85, radialForce: -0.5, scale: 0.35 },
  seismic: { liftForce: -0.6, radialForce: 0.85, scale: 0.55 },
  earthquake: { liftForce: -0.5, radialForce: 0.9, scale: 0.7, fragmentation: 0.6 },

  // Motion / Patterns / Creative Physics
  boomerang: { bounciness: 0.85, homing: 0.65, spin: 0.55 },
  orbital: { spin: 0.85, duration: 0.5, multiplicity: 0.4 },
  serpentine: { spin: 0.45, homing: 0.6, speed: 0.35 },
  whispering: { penetration: 0.7, speed: 0.35, scale: -0.25 },
  invisible: { penetration: 0.85, speed: 0.25 },
  phantom: { penetration: 0.9, speed: 0.2 },
  echoing: { duration: 0.5, delay: 0.35, multiplicity: 0.45 },
  eternal: { duration: 1.0 },
  fleeting: { duration: -0.6, speed: 0.65 },
  shielding: { shielding: 0.9, duration: 0.4 },
  fortress: { shielding: 1.0, scale: 0.5, duration: 0.6 },
  deflecting: { shielding: 0.8, bounciness: 0.85 },
  teleporting: { mobility: 1.0, speed: 0.7 },
  blinking: { mobility: 0.95, speed: 0.65 },
  dashing: { mobility: 0.85, speed: 0.75 },
  meteoric: { scale: 0.7, liftForce: -0.85, radialForce: 0.85, speed: 0.55 },
  tsunami: { scale: 0.9, radialForce: 0.75, speed: 0.3 },
  hurricane: { scale: 0.85, spin: 0.95, liftForce: 0.7 },
  swarming: { multiplicity: 0.9, homing: 0.55, scale: -0.3 },
  shrapnel: { fragmentation: 0.95, multiplicity: 0.4 },
  ambush: { delay: 0.85, penetration: 0.4 },
  mine: { delay: 0.9, radialForce: 0.8 },
};

/**
 * Pluggable embedding provider interface for Tier-2 on-device AI generalization
 * (e.g., minishlab/potion-base-8M Model2Vec running locally in a Web Worker).
 */
export interface EmbeddingProvider {
  embed(text: string): Promise<Float32Array>;
}

function dotProduct(a: Float32Array, b: Float32Array): number {
  const len = Math.min(a.length, b.length);
  let sum = 0;
  for (let i = 0; i < len; i++) {
    sum += (a[i] ?? 0) * (b[i] ?? 0);
  }
  return sum;
}

/**
 * Projects any unseen word's semantic embedding onto all 16 Magic Axes
 * using bipolar cosine similarity (positive anchor - negative anchor).
 */
export class SemanticAxisProjector {
  private readonly provider: EmbeddingProvider;
  private anchorVectors: {
    axis: MagicAxisKey;
    pos: Float32Array;
    neg: Float32Array;
    signed: boolean;
  }[] = [];
  private initialized = false;

  public constructor(provider: EmbeddingProvider) {
    this.provider = provider;
  }

  public async init(): Promise<void> {
    if (this.initialized) return;
    const built = [];
    for (const anchor of MAGIC_AXIS_ANCHORS) {
      const [pos, neg] = await Promise.all([
        this.provider.embed(anchor.positivePrompt),
        this.provider.embed(anchor.negativePrompt),
      ]);
      built.push({ axis: anchor.axis, pos, neg, signed: anchor.signed });
    }
    this.anchorVectors = built;
    this.initialized = true;
  }

  public async projectWord(word: string, threshold = 0.08): Promise<Partial<MagicAxisVector>> {
    if (!this.initialized) {
      await this.init();
    }
    const vec = await this.provider.embed(word);
    const out: Partial<MagicAxisVector> = {};

    for (const anchor of this.anchorVectors) {
      const posSim = dotProduct(vec, anchor.pos);
      const negSim = dotProduct(vec, anchor.neg);
      const diff = posSim - negSim;

      if (anchor.signed) {
        if (Math.abs(diff) >= threshold) {
          out[anchor.axis] = Math.max(-1, Math.min(1, Math.round(diff * 2.2 * 1000) / 1000));
        }
      } else if (diff >= threshold) {
        out[anchor.axis] = Math.min(1, Math.round(diff * 2.2 * 1000) / 1000);
      }
    }

    return out;
  }
}

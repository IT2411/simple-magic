import { blendElements } from '../registries/element-blender';
import type { ElementRegistry } from '../registries/element-registry';
import type { FusionRegistry } from '../registries/fusion-registry';
import type { HybridRegistry } from '../registries/hybrid-registry';
import type { ModifierRegistry } from '../registries/modifier-registry';
import type { ReactionRegistry } from '../registries/reaction-registry';
import type { SpellMatrixRegistry } from '../registries/spell-matrix-registry';
import { createZeroAxisVector, mergeAxisDeltas } from '../semantic/magic-axes';
import type {
  AudioProfile,
  CanonicalModifierInstance,
  CompiledSpellStats,
  ElementBaseStats,
  ElementDefinition,
  ElementId,
  MagicAxisVector,
  ModifierId,
  RawSpellIntent,
  SpellArchetype,
  SpellBlueprint,
  VfxProfile,
  VitalityMode,
} from '../types';
import { computeSpellId, fnv1a32 } from './spell-hash';
import { generateSpellName } from './spell-namer';

export interface SpellEngineRegistries {
  readonly elements: ElementRegistry;
  readonly matrix: SpellMatrixRegistry;
  readonly fusions: FusionRegistry;
  readonly modifiers: ModifierRegistry;
  readonly hybrids: HybridRegistry;
  readonly reactions: ReactionRegistry;
}

export interface CompileOptions {
  readonly sandboxMode?: boolean;
  readonly unlockedModifiers?: ReadonlySet<ModifierId>;
}

const MIN_INTENSITY = 0.5;
const MAX_INTENSITY = 2.0;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function createInitialCompiledStats(base: ElementBaseStats): CompiledSpellStats {
  return {
    speed: base.speed,
    radius: base.radius,
    mass: base.mass,
    damage: base.damage,
    lifetime: base.lifetime,
    gravityScale: base.gravityScale,
    forceImpulse: base.forceImpulse,
    angularVelocity: 0,
    projectileCount: 1,
    homingStrength: 0,
    pierceCount: 0,
    bounceCount: 0,
    shatterCount: 0,
    delaySeconds: 0,
    pullForce: 0,
    absorbRadius: 0,
    phaseDuration: 0,
    healAmount: 0,
    drainAmount: 0,
    liftImpulse: 0,
  };
}

function applyAxisDeltasToStats(
  stats: CompiledSpellStats,
  axes: MagicAxisVector,
  tags: Set<string>
): void {
  if (axes.scale !== 0) {
    stats.radius *= 1 + axes.scale * 0.75;
    stats.forceImpulse *= 1 + axes.scale * 0.35;
  }
  if (axes.speed !== 0) {
    stats.speed *= 1 + axes.speed * 0.65;
  }
  if (axes.spin > 0) {
    stats.angularVelocity += axes.spin * 4.0;
    tags.add('VORTEX');
  }
  if (axes.homing > 0) {
    stats.homingStrength += axes.homing * 4.5;
    tags.add('HOMING');
  }
  if (axes.radialForce > 0) {
    stats.forceImpulse += axes.radialForce * 28;
    stats.damage *= 1 + axes.radialForce * 0.25;
  } else if (axes.radialForce < 0) {
    stats.pullForce += Math.abs(axes.radialForce) * 32;
    tags.add('IMPLODING');
  }
  if (axes.liftForce !== 0) {
    stats.liftImpulse += axes.liftForce * 22;
    if (axes.liftForce > 0.35) tags.add('LEVITATE');
    if (axes.liftForce < -0.35) tags.add('CRUSH');
  }
  if (axes.multiplicity > 0.2) {
    stats.projectileCount += Math.round(axes.multiplicity * 4);
    tags.add('MULTIPLIED');
  }
  if (axes.fragmentation > 0.2) {
    stats.shatterCount += Math.round(axes.fragmentation * 6);
    tags.add('SHATTERING');
  }
  if (axes.penetration > 0.2) {
    stats.pierceCount += Math.round(axes.penetration * 3);
    stats.phaseDuration += axes.penetration * 1.1;
    tags.add('PHASING');
  }
  if (axes.bounciness > 0.2) {
    stats.bounceCount += Math.round(axes.bounciness * 4);
    tags.add('REBOUNDING');
  }
  if (axes.delay > 0.2) {
    stats.delaySeconds += axes.delay * 1.4;
    stats.lifetime += axes.delay * 1.4;
    tags.add('DELAYED');
  }
  if (axes.duration !== 0) {
    stats.lifetime *= 1 + axes.duration * 0.6;
  }
  if (axes.vitalityShift > 0.25) {
    stats.healAmount += axes.vitalityShift * 28;
    tags.add('HEAL');
  } else if (axes.vitalityShift < -0.25) {
    stats.drainAmount += Math.abs(axes.vitalityShift) * 24;
    tags.add('DRAIN');
  }
  if (axes.shielding > 0.3) {
    tags.add('SHIELD');
  }
  if (axes.mobility > 0.4) {
    tags.add('TELEPORT');
  }
}

function modulateAudio(
  baseAudio: AudioProfile,
  stats: CompiledSpellStats,
  baseSpeed: number,
  baseRadius: number
): AudioProfile {
  const speedRatio = clamp(stats.speed / Math.max(1, baseSpeed), 0.55, 1.75);
  const sizeRatio = clamp(stats.radius / Math.max(0.2, baseRadius), 0.6, 2.0);
  const freq = clamp(baseAudio.baseFrequencyHz * (speedRatio / Math.sqrt(sizeRatio)), 45, 2200);
  const cutoff = clamp(baseAudio.filterCutoffHz * speedRatio, 200, 8000);
  return { ...baseAudio, baseFrequencyHz: round3(freq), filterCutoffHz: round3(cutoff) };
}

export class SpellEngine {
  public readonly registries: SpellEngineRegistries;

  public constructor(registries: SpellEngineRegistries) {
    this.registries = registries;
  }

  public compile(intent: RawSpellIntent, options: CompileOptions = {}): SpellBlueprint {
    const warnings: string[] = [];
    const sandboxMode = options.sandboxMode ?? true;

    // 1. Validate ordered elements (Right = Primary, Left = Secondary; 1 element X -> [X, X])
    const validOriginalDefs: ElementDefinition[] = [];
    for (const rawId of intent.elements) {
      const normalized = rawId.trim().toUpperCase();
      const def = this.registries.elements.get(normalized);
      if (!def) {
        warnings.push(`Unknown element "${rawId}" was ignored.`);
        continue;
      }
      if (validOriginalDefs.length >= 2) {
        warnings.push(`Maximum 2 base elements per spell; ignored "${def.id}".`);
        continue;
      }
      validOriginalDefs.push(def);
    }

    const origPrimary = validOriginalDefs[0];
    if (!origPrimary) {
      throw new Error('Cannot compile spell without at least one valid registered element.');
    }
    const origSecondary = validOriginalDefs[1] ?? origPrimary;
    const originalElements: readonly [ElementId, ElementId] = [origPrimary.id, origSecondary.id];

    // 2. Validate, deduplicate, check progression unlocks, and sort modifiers
    const modifierMap = new Map<string, CanonicalModifierInstance>();
    for (const rawMod of intent.modifiers) {
      const normalized = rawMod.id.trim().toUpperCase();
      const def = this.registries.modifiers.get(normalized);
      if (!def) {
        warnings.push(`Unknown modifier "${rawMod.id}" was ignored.`);
        continue;
      }
      if (!sandboxMode && options.unlockedModifiers && !options.unlockedModifiers.has(def.id)) {
        warnings.push(`Modifier "${def.id}" is locked at your current progression stage.`);
        continue;
      }
      const boundedIntensity = round3(clamp(rawMod.intensity, MIN_INTENSITY, MAX_INTENSITY));
      const existing = modifierMap.get(def.id);
      if (!existing || boundedIntensity > existing.intensity) {
        modifierMap.set(def.id, { id: def.id, intensity: boundedIntensity });
      }
    }

    const sortedModifiers = this.registries.modifiers.sortByPriority(
      Array.from(modifierMap.values())
    );
    const axes = mergeAxisDeltas(createZeroAxisVector(), intent.axisDeltas);

    // 3. Apply INVERT (either via modifier or semantic polarityFlip axis)
    const shouldInvert = modifierMap.has('INVERT') || axes.polarityFlip >= 0.5;
    const primaryDef = shouldInvert
      ? this.registries.elements.resolveInversion(origPrimary.id)
      : origPrimary;
    const secondaryDef = shouldInvert
      ? this.registries.elements.resolveInversion(origSecondary.id)
      : origSecondary;
    const resolvedElementIds: readonly [ElementId, ElementId] = [primaryDef.id, secondaryDef.id];

    // 4. Look up Ordered 8x8 Matrix entry (FIRE+WATER !== WATER+FIRE; X+X supported!)
    const matrixEntry = this.registries.matrix.get(primaryDef.id, secondaryDef.id);

    // 5. Blend primary & secondary stats/VFX/audio and apply matrix overrides
    const blended =
      primaryDef.id === secondaryDef.id
        ? {
            displayName: matrixEntry?.displayName ?? primaryDef.displayName,
            stats: { ...primaryDef.baseStats },
            vfx: { ...primaryDef.vfx, ...(matrixEntry?.vfxOverride ?? {}) },
            audio: { ...primaryDef.audio },
            tags: Array.from(new Set([...primaryDef.tags, ...(matrixEntry?.bonusTags ?? [])])),
          }
        : blendElements(primaryDef, secondaryDef, matrixEntry ? {
            id: matrixEntry.id,
            displayName: matrixEntry.displayName,
            pair: [matrixEntry.primary, matrixEntry.secondary],
            bonusTags: matrixEntry.bonusTags,
            statMultipliers: matrixEntry.statMultipliers,
            vfxOverride: matrixEntry.vfxOverride,
            description: matrixEntry.description,
          } : undefined);

    const tagSet = new Set<string>(blended.tags);
    const stats = createInitialCompiledStats(blended.stats);

    // Determine initial archetype & vitality mode from matrix entry + semantic overrides
    let archetype: SpellArchetype = matrixEntry?.archetype ?? 'NOVA';
    let vitalityMode: VitalityMode = matrixEntry?.vitalityMode ?? 'DAMAGE';

    if (vitalityMode === 'HEAL' || vitalityMode === 'RESTORE') {
      stats.healAmount = 24;
    } else if (vitalityMode === 'DRAIN') {
      stats.drainAmount = 18;
    }

    // 6. Run deterministic modifier onCompile hooks
    for (const modInstance of sortedModifiers) {
      const modDef = this.registries.modifiers.getOrThrow(modInstance.id);
      modDef.onCompile?.(stats, tagSet, modInstance.intensity);
    }

    // 7. Apply continuous 16-axis semantic deltas (open-vocabulary generalization!)
    applyAxisDeltasToStats(stats, axes, tagSet);
    if (axes.vitalityShift >= 0.45) vitalityMode = 'HEAL';
    else if (axes.vitalityShift <= -0.45) vitalityMode = 'DRAIN';
    if (axes.mobility >= 0.75) archetype = 'BLINK';

    // 8. Detect & apply opposing-pair Hybrids
    const activeHybrids = this.registries.hybrids.detectHybrids(
      sortedModifiers.map((m) => m.id)
    );
    for (const hybrid of activeHybrids) {
      const intA = modifierMap.get(hybrid.pair[0])?.intensity ?? 1.0;
      const intB = modifierMap.get(hybrid.pair[1])?.intensity ?? 1.0;
      hybrid.onCompile?.(stats, tagSet, round3((intA + intB) / 2));
      for (const bonusTag of hybrid.bonusTags) {
        tagSet.add(bonusTag);
      }
    }

    // 9. Clamp & normalize stats
    const finalStats: CompiledSpellStats = {
      speed: round3(clamp(stats.speed, 2, 160)),
      radius: round3(clamp(stats.radius, 0.25, 16)),
      mass: round3(clamp(stats.mass, 0.05, 50)),
      damage: round3(clamp(stats.damage, 1, 500)),
      lifetime: round3(clamp(stats.lifetime, 0.5, 25)),
      gravityScale: round3(clamp(stats.gravityScale, -2, 4)),
      forceImpulse: round3(clamp(stats.forceImpulse, -200, 300)),
      angularVelocity: round3(clamp(stats.angularVelocity, -20, 20)),
      projectileCount: Math.max(1, Math.min(12, Math.round(stats.projectileCount))),
      homingStrength: round3(clamp(stats.homingStrength, 0, 20)),
      pierceCount: Math.max(0, Math.min(10, Math.round(stats.pierceCount))),
      bounceCount: Math.max(0, Math.min(10, Math.round(stats.bounceCount))),
      shatterCount: Math.max(0, Math.min(12, Math.round(stats.shatterCount))),
      delaySeconds: round3(clamp(stats.delaySeconds, 0, 5)),
      pullForce: round3(clamp(stats.pullForce, 0, 150)),
      absorbRadius: round3(clamp(stats.absorbRadius, 0, 20)),
      phaseDuration: round3(clamp(stats.phaseDuration, 0, 6)),
      healAmount: round3(clamp(stats.healAmount, 0, 100)),
      drainAmount: round3(clamp(stats.drainAmount, 0, 100)),
      liftImpulse: round3(clamp(stats.liftImpulse, -60, 60)),
    };

    const audio = modulateAudio(blended.audio, finalStats, blended.stats.speed, blended.stats.radius);
    const hybridIds = activeHybrids.map((h) => h.id);
    const id = computeSpellId(resolvedElementIds, sortedModifiers, hybridIds);
    const displayName = generateSpellName({
      primary: primaryDef,
      secondary: secondaryDef,
      matrixEntry,
      modifiers: sortedModifiers,
      hybrids: activeHybrids,
    });
    const seed = intent.seed ?? fnv1a32(`${id}:${intent.sourceMode}`);

    return {
      id,
      displayName,
      elements: resolvedElementIds,
      originalElements,
      matrixEntryId: matrixEntry?.id ?? null,
      archetype,
      vitalityMode,
      fusionId: matrixEntry?.id ?? null,
      modifiers: sortedModifiers,
      hybrids: hybridIds,
      axes,
      stats: finalStats,
      vfx: blended.vfx as VfxProfile,
      audio,
      tags: Array.from(tagSet).sort(),
      seed,
      warnings,
    };
  }
}

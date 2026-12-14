import { blendElements } from '../registries/element-blender';
import type { ElementRegistry } from '../registries/element-registry';
import type { FusionRegistry } from '../registries/fusion-registry';
import type { HybridRegistry } from '../registries/hybrid-registry';
import type { ModifierRegistry } from '../registries/modifier-registry';
import type { ReactionRegistry } from '../registries/reaction-registry';
import type {
  AudioProfile,
  CanonicalModifierInstance,
  CompiledSpellStats,
  ElementBaseStats,
  ElementDefinition,
  ElementId,
  ModifierId,
  RawSpellIntent,
  SpellBlueprint,
  VfxProfile,
} from '../types';
import { computeSpellId, fnv1a32 } from './spell-hash';
import { generateSpellName } from './spell-namer';

export interface SpellEngineRegistries {
  readonly elements: ElementRegistry;
  readonly fusions: FusionRegistry;
  readonly modifiers: ModifierRegistry;
  readonly hybrids: HybridRegistry;
  readonly reactions: ReactionRegistry;
}

export interface CompileOptions {
  /** When false, modifiers not present in unlockedModifiers are skipped with a warning. */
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
  };
}

function modulateAudio(baseAudio: AudioProfile, stats: CompiledSpellStats, baseSpeed: number, baseRadius: number): AudioProfile {
  const speedRatio = clamp(stats.speed / Math.max(1, baseSpeed), 0.55, 1.75);
  const sizeRatio = clamp(stats.radius / Math.max(0.2, baseRadius), 0.6, 2.0);
  const freq = clamp(baseAudio.baseFrequencyHz * (speedRatio / Math.sqrt(sizeRatio)), 45, 2200);
  const cutoff = clamp(baseAudio.filterCutoffHz * speedRatio, 200, 8000);

  return {
    ...baseAudio,
    baseFrequencyHz: round3(freq),
    filterCutoffHz: round3(cutoff),
  };
}

export class SpellEngine {
  public readonly registries: SpellEngineRegistries;

  public constructor(registries: SpellEngineRegistries) {
    this.registries = registries;
  }

  public compile(intent: RawSpellIntent, options: CompileOptions = {}): SpellBlueprint {
    const warnings: string[] = [];
    const sandboxMode = options.sandboxMode ?? true;

    // 1. Validate, deduplicate, and cap base elements to 1 or 2
    const validOriginalDefs: ElementDefinition[] = [];
    const seenElements = new Set<string>();

    for (const rawId of intent.elements) {
      const normalized = rawId.trim().toUpperCase();
      const def = this.registries.elements.get(normalized);
      if (!def) {
        warnings.push(`Unknown element "${rawId}" was ignored.`);
        continue;
      }
      if (seenElements.has(def.id)) {
        warnings.push(`Duplicate element "${def.id}" was deduplicated.`);
        continue;
      }
      if (validOriginalDefs.length >= 2) {
        warnings.push(`Maximum 2 base elements per spell; ignored "${def.id}".`);
        continue;
      }
      seenElements.add(def.id);
      validOriginalDefs.push(def);
    }

    const firstOriginal = validOriginalDefs[0];
    if (!firstOriginal) {
      throw new Error('Cannot compile spell without at least one valid registered element.');
    }
    const secondOriginal = validOriginalDefs[1];
    const originalElements: readonly [ElementId] | readonly [ElementId, ElementId] = secondOriginal
      ? [firstOriginal.id, secondOriginal.id]
      : [firstOriginal.id];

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

    // 3. Apply INVERT transformation to base element(s) if active
    const hasInvert = modifierMap.has('INVERT');
    const resolvedDefsList: ElementDefinition[] = [];
    const seenResolved = new Set<string>();

    for (const origDef of validOriginalDefs) {
      const targetDef = hasInvert
        ? this.registries.elements.resolveInversion(origDef.id)
        : origDef;
      if (seenResolved.has(targetDef.id)) {
        warnings.push(
          `Inverted elements converged into single element "${targetDef.id}".`
        );
        continue;
      }
      seenResolved.add(targetDef.id);
      resolvedDefsList.push(targetDef);
    }

    const firstResolved = resolvedDefsList[0] ?? firstOriginal;
    const secondResolved = resolvedDefsList[1];
    const resolvedPair:
      | readonly [ElementDefinition]
      | readonly [ElementDefinition, ElementDefinition] = secondResolved
      ? [firstResolved, secondResolved]
      : [firstResolved];

    const resolvedElementIds: readonly [ElementId] | readonly [ElementId, ElementId] =
      secondResolved ? [firstResolved.id, secondResolved.id] : [firstResolved.id];

    // 4. Resolve Single Element vs. Dual-Element Fusion
    const fusion = secondResolved
      ? this.registries.fusions.find(firstResolved.id, secondResolved.id)
      : undefined;

    let baseStats: ElementBaseStats;
    let vfx: VfxProfile;
    let baseAudio: AudioProfile;
    const tagSet = new Set<string>();

    if (secondResolved) {
      const blended = blendElements(firstResolved, secondResolved, fusion);
      baseStats = blended.stats;
      vfx = blended.vfx;
      baseAudio = blended.audio;
      for (const tag of blended.tags) {
        tagSet.add(tag);
      }
    } else {
      baseStats = { ...firstResolved.baseStats };
      vfx = { ...firstResolved.vfx };
      baseAudio = { ...firstResolved.audio };
      for (const tag of firstResolved.tags) {
        tagSet.add(tag);
      }
    }

    // 5. Compile stats through deterministic modifier hooks
    const stats = createInitialCompiledStats(baseStats);

    for (const modInstance of sortedModifiers) {
      const modDef = this.registries.modifiers.getOrThrow(modInstance.id);
      modDef.onCompile?.(stats, tagSet, modInstance.intensity);
    }

    // 6. Detect & apply opposing-pair Hybrid hooks
    const activeHybrids = this.registries.hybrids.detectHybrids(
      sortedModifiers.map((m) => m.id)
    );

    for (const hybrid of activeHybrids) {
      const intA = modifierMap.get(hybrid.pair[0])?.intensity ?? 1.0;
      const intB = modifierMap.get(hybrid.pair[1])?.intensity ?? 1.0;
      const avgIntensity = round3((intA + intB) / 2);

      hybrid.onCompile?.(stats, tagSet, avgIntensity);
      for (const bonusTag of hybrid.bonusTags) {
        tagSet.add(bonusTag);
      }
    }

    // 7. Clamp & normalize compiled stats for cross-client determinism
    const finalStats: CompiledSpellStats = {
      speed: round3(clamp(stats.speed, 2, 160)),
      radius: round3(clamp(stats.radius, 0.2, 12)),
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
    };

    const audio = modulateAudio(baseAudio, finalStats, baseStats.speed, baseStats.radius);
    const hybridIds = activeHybrids.map((h) => h.id);
    const id = computeSpellId(resolvedElementIds, sortedModifiers, hybridIds);
    const displayName = generateSpellName({
      resolvedElements: resolvedPair,
      fusion,
      modifiers: sortedModifiers,
      hybrids: activeHybrids,
    });
    const seed = intent.seed ?? fnv1a32(`${id}:${intent.sourceMode}`);

    return {
      id,
      displayName,
      elements: resolvedElementIds,
      originalElements,
      fusionId: fusion?.id ?? null,
      modifiers: sortedModifiers,
      hybrids: hybridIds,
      stats: finalStats,
      vfx,
      audio,
      tags: Array.from(tagSet).sort(),
      seed,
      warnings,
    };
  }
}

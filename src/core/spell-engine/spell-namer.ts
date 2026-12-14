import type {
  CanonicalModifierInstance,
  DefaultSpellShape,
  ElementDefinition,
  FusionDefinition,
  HybridDefinition,
} from '../types';

const SHAPE_NOUNS: Record<DefaultSpellShape, string> = {
  ORB: 'Orb',
  BEAM: 'Ray',
  SHARD: 'Shard',
  GUST: 'Gust',
  ARC: 'Bolt',
  SINGULARITY: 'Singularity',
  BLOOM: 'Bloom',
  BOULDER: 'Boulder',
};

const MODIFIER_ADJECTIVES: Record<string, string> = {
  EXPAND: 'Giant',
  COLLAPSE: 'Imploding',
  ACCELERATE: 'Swift',
  SLOW: 'Drifting',
  MULTIPLY: 'Volley',
  SEEK: 'Homing',
  PIERCE: 'Piercing',
  ROTATE: 'Spinning',
  SHATTER: 'Shattering',
  DELAY: 'Delayed',
  ABSORB: 'Devouring',
  REBOUND: 'Ricochet',
  PHASE: 'Phasing',
};

function selectDynamicNoun(
  primaryElement: ElementDefinition,
  modifierIds: ReadonlySet<string>,
  hasFusion: boolean
): string {
  if (modifierIds.has('ROTATE') && (modifierIds.has('EXPAND') || modifierIds.has('MULTIPLY'))) {
    return 'Cyclone';
  }
  if (modifierIds.has('COLLAPSE') && modifierIds.has('ABSORB')) {
    return 'Devourer';
  }
  if (modifierIds.has('MULTIPLY') && modifierIds.has('EXPAND')) {
    return 'Storm';
  }
  if (modifierIds.has('SHATTER') && modifierIds.has('EXPAND')) {
    return 'Eruption';
  }
  if (modifierIds.has('ROTATE')) {
    return 'Vortex';
  }
  if (hasFusion) {
    return 'Burst';
  }
  return SHAPE_NOUNS[primaryElement.defaultShape];
}

/**
 * Generates a consistent, human-readable spell name derived strictly from the
 * FINAL resolved elements (post-INVERT), active fusion, hybrids, and modifiers.
 */
export function generateSpellName(params: {
  resolvedElements: readonly [ElementDefinition] | readonly [ElementDefinition, ElementDefinition];
  fusion?: FusionDefinition;
  modifiers: readonly CanonicalModifierInstance[];
  hybrids: readonly HybridDefinition[];
}): string {
  const { resolvedElements, fusion, modifiers, hybrids } = params;
  const primary = resolvedElements[0];
  const secondary = resolvedElements[1];

  const modIds = new Set(modifiers.map((m) => m.id));
  const hybridConsumed = new Set<string>();
  for (const hybrid of hybrids) {
    hybridConsumed.add(hybrid.pair[0]);
    hybridConsumed.add(hybrid.pair[1]);
  }

  const prefixes: string[] = [];

  for (const hybrid of hybrids) {
    prefixes.push(hybrid.displayName);
  }

  for (const mod of modifiers) {
    if (mod.id === 'INVERT' || hybridConsumed.has(mod.id)) continue;
    const adj = MODIFIER_ADJECTIVES[mod.id];
    if (adj && prefixes.length < 3) {
      prefixes.push(adj);
    }
  }

  const elementCore = secondary
    ? fusion?.displayName ?? `${primary.displayName}-${secondary.displayName}`
    : primary.displayName;

  const noun = selectDynamicNoun(primary, modIds, Boolean(secondary));

  return [...prefixes, elementCore, noun].join(' ');
}

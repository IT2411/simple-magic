import type {
  CanonicalModifierInstance,
  ElementDefinition,
  HybridDefinition,
  OrderedSpellEntry,
} from '../types';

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

export function generateSpellName(params: {
  primary: ElementDefinition;
  secondary: ElementDefinition;
  matrixEntry?: OrderedSpellEntry;
  modifiers: readonly CanonicalModifierInstance[];
  hybrids: readonly HybridDefinition[];
}): string {
  const { primary, secondary, matrixEntry, modifiers, hybrids } = params;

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

  const coreName =
    matrixEntry?.displayName ??
    (primary.id === secondary.id
      ? `Pure ${primary.displayName}`
      : `${primary.displayName}-${secondary.displayName} Burst`);

  return [...prefixes, coreName].join(' ');
}

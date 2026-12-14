import type { CanonicalModifierInstance, ElementId, HybridId } from '../types';

/**
 * Fast, deterministic FNV-1a 32-bit hash for reproducible Spellbook IDs
 * and multiplayer cast seeds.
 */
export function fnv1a32(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function buildSpellSignature(
  elements: readonly ElementId[],
  modifiers: readonly CanonicalModifierInstance[],
  hybrids: readonly HybridId[]
): string {
  const elPart = elements.map((e) => e.trim().toUpperCase()).join('+');
  const modPart = [...modifiers]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((m) => `${m.id.toUpperCase()}@${m.intensity.toFixed(1)}`)
    .join(',');
  const hybridPart = [...hybrids].sort().join(',');
  return `E[${elPart}]|M[${modPart}]|H[${hybridPart}]`;
}

export function computeSpellId(
  elements: readonly ElementId[],
  modifiers: readonly CanonicalModifierInstance[],
  hybrids: readonly HybridId[]
): string {
  const sig = buildSpellSignature(elements, modifiers, hybrids);
  const hashHex = fnv1a32(sig).toString(16).padStart(8, '0');
  return `spell_${hashHex}`;
}

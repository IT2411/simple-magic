import type { HybridDefinition, HybridId, ModifierId } from '../types';

export function normalizeModifierPairKey(a: ModifierId, b: ModifierId): string {
  const first = a.trim().toUpperCase();
  const second = b.trim().toUpperCase();
  return first <= second ? `${first}+${second}` : `${second}+${first}`;
}

export class HybridRegistry {
  private readonly hybridsByPair = new Map<string, HybridDefinition>();
  private readonly hybridsById = new Map<string, HybridDefinition>();

  public register(definition: HybridDefinition): void {
    const idKey = definition.id.trim().toUpperCase();
    const pairKey = normalizeModifierPairKey(definition.pair[0], definition.pair[1]);

    if (this.hybridsById.has(idKey)) {
      throw new Error(`Hybrid "${idKey}" is already registered.`);
    }
    if (this.hybridsByPair.has(pairKey)) {
      throw new Error(`Hybrid for pair "${pairKey}" is already registered.`);
    }

    this.hybridsById.set(idKey, definition);
    this.hybridsByPair.set(pairKey, definition);
  }

  public registerMany(definitions: readonly HybridDefinition[]): void {
    for (const def of definitions) {
      this.register(def);
    }
  }

  public find(a: ModifierId, b: ModifierId): HybridDefinition | undefined {
    return this.hybridsByPair.get(normalizeModifierPairKey(a, b));
  }

  public getById(id: HybridId): HybridDefinition | undefined {
    return this.hybridsById.get(id.trim().toUpperCase());
  }

  /**
   * Detects all active hybrids formed by any opposing modifier pairs in the set.
   * Returned deterministically sorted by hybrid ID.
   */
  public detectHybrids(modifierIds: readonly ModifierId[]): HybridDefinition[] {
    const normalized = Array.from(new Set(modifierIds.map((m) => m.trim().toUpperCase())));
    const matched = new Map<string, HybridDefinition>();

    for (let i = 0; i < normalized.length; i++) {
      for (let j = i + 1; j < normalized.length; j++) {
        const first = normalized[i];
        const second = normalized[j];
        if (!first || !second) continue;
        const found = this.find(first, second);
        if (found) {
          matched.set(found.id, found);
        }
      }
    }

    return Array.from(matched.values()).sort((a, b) => a.id.localeCompare(b.id));
  }

  public list(): HybridDefinition[] {
    return Array.from(this.hybridsById.values());
  }

  public clear(): void {
    this.hybridsByPair.clear();
    this.hybridsById.clear();
  }
}

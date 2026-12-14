import type { ElementId, FusionDefinition } from '../types';

export function normalizeElementPairKey(a: ElementId, b: ElementId): string {
  const first = a.trim().toUpperCase();
  const second = b.trim().toUpperCase();
  return first <= second ? `${first}+${second}` : `${second}+${first}`;
}

export class FusionRegistry {
  private readonly fusionsByPair = new Map<string, FusionDefinition>();
  private readonly fusionsById = new Map<string, FusionDefinition>();

  public register(definition: FusionDefinition): void {
    const idKey = definition.id.trim().toUpperCase();
    const pairKey = normalizeElementPairKey(definition.pair[0], definition.pair[1]);

    if (this.fusionsById.has(idKey)) {
      throw new Error(`Fusion id "${idKey}" is already registered.`);
    }
    if (this.fusionsByPair.has(pairKey)) {
      throw new Error(`Fusion for pair "${pairKey}" is already registered.`);
    }

    this.fusionsById.set(idKey, definition);
    this.fusionsByPair.set(pairKey, definition);
  }

  public registerMany(definitions: readonly FusionDefinition[]): void {
    for (const def of definitions) {
      this.register(def);
    }
  }

  public find(a: ElementId, b: ElementId): FusionDefinition | undefined {
    return this.fusionsByPair.get(normalizeElementPairKey(a, b));
  }

  public getById(id: string): FusionDefinition | undefined {
    return this.fusionsById.get(id.trim().toUpperCase());
  }

  public list(): FusionDefinition[] {
    return Array.from(this.fusionsById.values());
  }

  public clear(): void {
    this.fusionsByPair.clear();
    this.fusionsById.clear();
  }
}

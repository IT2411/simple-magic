import type { ElementId, OrderedSpellEntry } from '../types';

export function buildOrderedKey(primary: ElementId, secondary: ElementId): string {
  return `${primary.trim().toUpperCase()}>${secondary.trim().toUpperCase()}`;
}

/**
 * Strictly ORDERED 8x8 = 64 Spell Combination Registry.
 * FIRE + WATER !== WATER + FIRE; single hand X automatically resolves as X + X.
 */
export class SpellMatrixRegistry {
  private readonly byPair = new Map<string, OrderedSpellEntry>();
  private readonly byId = new Map<string, OrderedSpellEntry>();

  public register(entry: OrderedSpellEntry): void {
    const pairKey = buildOrderedKey(entry.primary, entry.secondary);
    const idKey = entry.id.trim().toUpperCase();

    if (this.byPair.has(pairKey)) {
      throw new Error(`Ordered spell matrix pair "${pairKey}" is already registered.`);
    }
    if (this.byId.has(idKey)) {
      throw new Error(`Ordered spell matrix id "${idKey}" is already registered.`);
    }

    this.byPair.set(pairKey, entry);
    this.byId.set(idKey, entry);
  }

  public registerMany(entries: readonly OrderedSpellEntry[]): void {
    for (const entry of entries) {
      this.register(entry);
    }
  }

  public get(primary: ElementId, secondary: ElementId): OrderedSpellEntry | undefined {
    return this.byPair.get(buildOrderedKey(primary, secondary));
  }

  public getById(id: string): OrderedSpellEntry | undefined {
    return this.byId.get(id.trim().toUpperCase());
  }

  public list(): OrderedSpellEntry[] {
    return Array.from(this.byPair.values());
  }

  public clear(): void {
    this.byPair.clear();
    this.byId.clear();
  }
}

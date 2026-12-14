import type {
  CanonicalModifierInstance,
  ModifierDefinition,
  ModifierId,
} from '../types';

export class ModifierRegistry {
  private readonly modifiers = new Map<string, ModifierDefinition>();

  public register(definition: ModifierDefinition): void {
    const key = this.normalizeId(definition.id);
    if (this.modifiers.has(key)) {
      throw new Error(`Modifier "${key}" is already registered.`);
    }
    this.modifiers.set(key, definition);
  }

  public registerMany(definitions: readonly ModifierDefinition[]): void {
    for (const def of definitions) {
      this.register(def);
    }
  }

  public get(id: ModifierId): ModifierDefinition | undefined {
    return this.modifiers.get(this.normalizeId(id));
  }

  public getOrThrow(id: ModifierId): ModifierDefinition {
    const found = this.get(id);
    if (!found) {
      throw new Error(`Unknown modifier "${id}".`);
    }
    return found;
  }

  public has(id: ModifierId): boolean {
    return this.modifiers.has(this.normalizeId(id));
  }

  public getByKey(key: string): ModifierDefinition | undefined {
    const target = key.trim().toUpperCase();
    for (const def of this.modifiers.values()) {
      if (def.defaultKey.toUpperCase() === target) {
        return def;
      }
    }
    return undefined;
  }

  public list(): ModifierDefinition[] {
    return Array.from(this.modifiers.values());
  }

  public listByUnlockStage(
    stage: ModifierDefinition['unlockStage']
  ): ModifierDefinition[] {
    return this.list().filter((def) => def.unlockStage === stage);
  }

  /**
   * Returns a deterministically ordered copy of modifiers sorted by executionPriority
   * (with lexicographical ID tie-breaking).
   */
  public sortByPriority(
    instances: readonly CanonicalModifierInstance[]
  ): CanonicalModifierInstance[] {
    return [...instances].sort((a, b) => {
      const defA = this.get(a.id);
      const defB = this.get(b.id);
      const prioA = defA?.executionPriority ?? Number.MAX_SAFE_INTEGER;
      const prioB = defB?.executionPriority ?? Number.MAX_SAFE_INTEGER;
      if (prioA !== prioB) {
        return prioA - prioB;
      }
      return a.id.localeCompare(b.id);
    });
  }

  public clear(): void {
    this.modifiers.clear();
  }

  private normalizeId(id: ModifierId): string {
    return id.trim().toUpperCase();
  }
}

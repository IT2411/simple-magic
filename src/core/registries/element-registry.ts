import type { ElementDefinition, ElementId } from '../types';

export class ElementRegistry {
  private readonly elements = new Map<string, ElementDefinition>();

  public register(definition: ElementDefinition): void {
    const key = this.normalizeId(definition.id);
    if (this.elements.has(key)) {
      throw new Error(`Element "${key}" is already registered.`);
    }
    this.elements.set(key, definition);
  }

  public registerMany(definitions: readonly ElementDefinition[]): void {
    for (const def of definitions) {
      this.register(def);
    }
  }

  public get(id: ElementId): ElementDefinition | undefined {
    return this.elements.get(this.normalizeId(id));
  }

  public getOrThrow(id: ElementId): ElementDefinition {
    const found = this.get(id);
    if (!found) {
      throw new Error(`Unknown element "${id}".`);
    }
    return found;
  }

  public has(id: ElementId): boolean {
    return this.elements.has(this.normalizeId(id));
  }

  public getByKey(key: string): ElementDefinition | undefined {
    const target = key.trim().toUpperCase();
    for (const def of this.elements.values()) {
      if (def.defaultKey.toUpperCase() === target) {
        return def;
      }
    }
    return undefined;
  }

  public resolveInversion(id: ElementId): ElementDefinition {
    const source = this.getOrThrow(id);
    return this.get(source.invertTo) ?? source;
  }

  public list(): ElementDefinition[] {
    return Array.from(this.elements.values());
  }

  public clear(): void {
    this.elements.clear();
  }

  private normalizeId(id: ElementId): string {
    return id.trim().toUpperCase();
  }
}

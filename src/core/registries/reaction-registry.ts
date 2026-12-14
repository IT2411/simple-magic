import type { ReactionDefinition } from '../types';

export function normalizeTagPairKey(a: string, b: string): string {
  const first = a.trim().toUpperCase();
  const second = b.trim().toUpperCase();
  return first <= second ? `${first}+${second}` : `${second}+${first}`;
}

export class ReactionRegistry {
  private readonly reactionsById = new Map<string, ReactionDefinition>();
  private readonly reactionsByTagPair = new Map<string, ReactionDefinition[]>();

  public register(definition: ReactionDefinition): void {
    const idKey = definition.id.trim().toUpperCase();
    if (this.reactionsById.has(idKey)) {
      throw new Error(`Reaction "${idKey}" is already registered.`);
    }

    const pairKey = normalizeTagPairKey(
      definition.requiredTags[0],
      definition.requiredTags[1]
    );
    const list = this.reactionsByTagPair.get(pairKey) ?? [];
    list.push(definition);

    this.reactionsById.set(idKey, definition);
    this.reactionsByTagPair.set(pairKey, list);
  }

  public registerMany(definitions: readonly ReactionDefinition[]): void {
    for (const def of definitions) {
      this.register(def);
    }
  }

  /**
   * Evaluates all world reactions triggered when two tag sets collide
   * (e.g., Spell A colliding with Spell B or an environmental object).
   */
  public findReactions(
    tagsA: readonly string[],
    tagsB: readonly string[]
  ): ReactionDefinition[] {
    const matched = new Map<string, ReactionDefinition>();
    const normA = tagsA.map((t) => t.trim().toUpperCase());
    const normB = tagsB.map((t) => t.trim().toUpperCase());

    for (const a of normA) {
      for (const b of normB) {
        const pairKey = normalizeTagPairKey(a, b);
        const candidates = this.reactionsByTagPair.get(pairKey);
        if (!candidates) continue;
        for (const reaction of candidates) {
          matched.set(reaction.id, reaction);
        }
      }
    }

    return Array.from(matched.values()).sort((a, b) => a.id.localeCompare(b.id));
  }

  public list(): ReactionDefinition[] {
    return Array.from(this.reactionsById.values());
  }

  public clear(): void {
    this.reactionsById.clear();
    this.reactionsByTagPair.clear();
  }
}

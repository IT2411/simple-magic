import type { ReactionRegistry } from '../../core/registries/reaction-registry';
import { CORE_REACTIONS } from './core-reactions';

export function registerCoreReactions(registry: ReactionRegistry): void {
  registry.registerMany(CORE_REACTIONS);
}

export { CORE_REACTIONS };

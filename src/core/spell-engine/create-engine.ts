import { registerCoreElements } from '../../content/elements';
import { registerCoreFusions } from '../../content/fusions';
import { registerCoreHybrids } from '../../content/hybrids';
import { registerCoreModifiers } from '../../content/modifiers';
import { registerCoreReactions } from '../../content/reactions';
import { ElementRegistry } from '../registries/element-registry';
import { FusionRegistry } from '../registries/fusion-registry';
import { HybridRegistry } from '../registries/hybrid-registry';
import { ModifierRegistry } from '../registries/modifier-registry';
import { ReactionRegistry } from '../registries/reaction-registry';
import { SpellEngine } from './spell-engine';

export function createCoreSpellEngine(): SpellEngine {
  const elements = new ElementRegistry();
  const fusions = new FusionRegistry();
  const modifiers = new ModifierRegistry();
  const hybrids = new HybridRegistry();
  const reactions = new ReactionRegistry();

  registerCoreElements(elements);
  registerCoreFusions(fusions);
  registerCoreModifiers(modifiers);
  registerCoreHybrids(hybrids);
  registerCoreReactions(reactions);

  return new SpellEngine({
    elements,
    fusions,
    modifiers,
    hybrids,
    reactions,
  });
}

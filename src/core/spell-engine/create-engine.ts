import { registerCoreElements } from '../../content/elements';
import { registerCoreHybrids } from '../../content/hybrids';
import { registerCoreSpellMatrix } from '../../content/matrix';
import { registerCoreModifiers } from '../../content/modifiers';
import { registerCoreReactions } from '../../content/reactions';
import { ElementRegistry } from '../registries/element-registry';
import { FusionRegistry } from '../registries/fusion-registry';
import { HybridRegistry } from '../registries/hybrid-registry';
import { ModifierRegistry } from '../registries/modifier-registry';
import { ReactionRegistry } from '../registries/reaction-registry';
import { SpellMatrixRegistry } from '../registries/spell-matrix-registry';
import { SpellEngine } from './spell-engine';

export function createCoreSpellEngine(): SpellEngine {
  const elements = new ElementRegistry();
  const matrix = new SpellMatrixRegistry();
  const fusions = new FusionRegistry();
  const modifiers = new ModifierRegistry();
  const hybrids = new HybridRegistry();
  const reactions = new ReactionRegistry();

  registerCoreElements(elements);
  registerCoreSpellMatrix(matrix);
  registerCoreModifiers(modifiers);
  registerCoreHybrids(hybrids);
  registerCoreReactions(reactions);

  return new SpellEngine({
    elements,
    matrix,
    fusions,
    modifiers,
    hybrids,
    reactions,
  });
}

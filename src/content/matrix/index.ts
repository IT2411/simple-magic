import type { SpellMatrixRegistry } from '../../core/registries/spell-matrix-registry';
import { CORE_SPELL_MATRIX } from './core-matrix';

export function registerCoreSpellMatrix(registry: SpellMatrixRegistry): void {
  registry.registerMany(CORE_SPELL_MATRIX);
}

export { CORE_SPELL_MATRIX };

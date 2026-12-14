import type { ModifierRegistry } from '../../core/registries/modifier-registry';
import type { ModifierDefinition } from '../../core/types';
import { ABSORB_MODIFIER } from './absorb';
import { ACCELERATE_MODIFIER } from './accelerate';
import { COLLAPSE_MODIFIER } from './collapse';
import { DELAY_MODIFIER } from './delay';
import { EXPAND_MODIFIER } from './expand';
import { INVERT_MODIFIER } from './invert';
import { MULTIPLY_MODIFIER } from './multiply';
import { PHASE_MODIFIER } from './phase';
import { PIERCE_MODIFIER } from './pierce';
import { REBOUND_MODIFIER } from './rebound';
import { ROTATE_MODIFIER } from './rotate';
import { SEEK_MODIFIER } from './seek';
import { SHATTER_MODIFIER } from './shatter';
import { SLOW_MODIFIER } from './slow';

export const CORE_MODIFIERS: readonly ModifierDefinition[] = [
  INVERT_MODIFIER,
  EXPAND_MODIFIER,
  COLLAPSE_MODIFIER,
  ACCELERATE_MODIFIER,
  SLOW_MODIFIER,
  MULTIPLY_MODIFIER,
  SEEK_MODIFIER,
  PIERCE_MODIFIER,
  ROTATE_MODIFIER,
  SHATTER_MODIFIER,
  DELAY_MODIFIER,
  ABSORB_MODIFIER,
  REBOUND_MODIFIER,
  PHASE_MODIFIER,
];

export function registerCoreModifiers(registry: ModifierRegistry): void {
  registry.registerMany(CORE_MODIFIERS);
}

export {
  ABSORB_MODIFIER,
  ACCELERATE_MODIFIER,
  COLLAPSE_MODIFIER,
  DELAY_MODIFIER,
  EXPAND_MODIFIER,
  INVERT_MODIFIER,
  MULTIPLY_MODIFIER,
  PHASE_MODIFIER,
  PIERCE_MODIFIER,
  REBOUND_MODIFIER,
  ROTATE_MODIFIER,
  SEEK_MODIFIER,
  SHATTER_MODIFIER,
  SLOW_MODIFIER,
};

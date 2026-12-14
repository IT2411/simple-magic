import type { ElementRegistry } from '../../core/registries/element-registry';
import type { ElementDefinition } from '../../core/types';
import { EARTH_ELEMENT } from './earth';
import { FIRE_ELEMENT } from './fire';
import { ICE_ELEMENT } from './ice';
import { LIFE_ELEMENT } from './life';
import { STORM_ELEMENT } from './storm';
import { SUN_ELEMENT } from './sun';
import { VOID_ELEMENT } from './void';
import { WIND_ELEMENT } from './wind';

export const CORE_ELEMENTS: readonly ElementDefinition[] = [
  SUN_ELEMENT,
  FIRE_ELEMENT,
  ICE_ELEMENT,
  WIND_ELEMENT,
  STORM_ELEMENT,
  VOID_ELEMENT,
  LIFE_ELEMENT,
  EARTH_ELEMENT,
];

export function registerCoreElements(registry: ElementRegistry): void {
  registry.registerMany(CORE_ELEMENTS);
}

export {
  EARTH_ELEMENT,
  FIRE_ELEMENT,
  ICE_ELEMENT,
  LIFE_ELEMENT,
  STORM_ELEMENT,
  SUN_ELEMENT,
  VOID_ELEMENT,
  WIND_ELEMENT,
};

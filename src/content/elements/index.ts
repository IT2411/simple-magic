import type { ElementRegistry } from '../../core/registries/element-registry';
import type { ElementDefinition } from '../../core/types';
import { DARK_ELEMENT } from './dark';
import { EARTH_ELEMENT } from './earth';
import { FIRE_ELEMENT } from './fire';
import { LIGHT_ELEMENT } from './light';
import { SPACE_ELEMENT } from './space';
import { TIME_ELEMENT } from './time';
import { WATER_ELEMENT } from './water';
import { WIND_ELEMENT } from './wind';

export const CORE_ELEMENTS: readonly ElementDefinition[] = [
  FIRE_ELEMENT,
  WATER_ELEMENT,
  WIND_ELEMENT,
  EARTH_ELEMENT,
  LIGHT_ELEMENT,
  DARK_ELEMENT,
  TIME_ELEMENT,
  SPACE_ELEMENT,
];

export function registerCoreElements(registry: ElementRegistry): void {
  registry.registerMany(CORE_ELEMENTS);
}

export {
  DARK_ELEMENT,
  EARTH_ELEMENT,
  FIRE_ELEMENT,
  LIGHT_ELEMENT,
  SPACE_ELEMENT,
  TIME_ELEMENT,
  WATER_ELEMENT,
  WIND_ELEMENT,
};

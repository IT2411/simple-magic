import type { FusionRegistry } from '../../core/registries/fusion-registry';
import { CORE_FUSIONS } from './core-fusions';

export function registerCoreFusions(registry: FusionRegistry): void {
  registry.registerMany(CORE_FUSIONS);
}

export { CORE_FUSIONS };

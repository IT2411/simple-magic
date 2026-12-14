import type { HybridRegistry } from '../../core/registries/hybrid-registry';
import { CORE_HYBRIDS } from './core-hybrids';

export function registerCoreHybrids(registry: HybridRegistry): void {
  registry.registerMany(CORE_HYBRIDS);
}

export { CORE_HYBRIDS };

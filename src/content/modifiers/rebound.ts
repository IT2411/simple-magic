import type { ModifierDefinition } from '../../core/types';
import { vec3Reflect } from '../../core/math/vec3';

export const REBOUND_MODIFIER: ModifierDefinition = {
  id: 'REBOUND',
  displayName: 'Rebound',
  category: 'COLLISION',
  defaultKey: 'C',
  executionPriority: 75,
  unlockStage: 'ARCHMAGE',
  description: 'Ricochets cleanly off surfaces and obstacles.',
  onCompile(stats, tags, intensity) {
    stats.bounceCount += Math.max(1, Math.round(3 * intensity));
    tags.add('REBOUNDING');
  },
  onCollide(entity, hit, world) {
    if (entity.remainingBounces <= 0) return;
    entity.remainingBounces -= 1;
    entity.velocity = vec3Reflect(entity.velocity, hit.normal);
    world.emitEvent('spell:rebound', {
      entityId: entity.entityId,
      remainingBounces: entity.remainingBounces,
    });
  },
};

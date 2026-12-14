import type { ModifierDefinition } from '../../core/types';
import { vec3 } from '../../core/math/vec3';

export const DELAY_MODIFIER: ModifierDefinition = {
  id: 'DELAY',
  displayName: 'Delay',
  category: 'TIMING',
  defaultKey: 'Z',
  executionPriority: 65,
  unlockStage: 'CONJURER',
  description: 'Suspends spell activation in a glowing rune before unleashing.',
  onCompile(stats, tags, intensity) {
    stats.delaySeconds += 0.9 * intensity;
    stats.lifetime += 0.9 * intensity;
    tags.add('DELAYED');
  },
  onSpawn(entity) {
    if (entity.blueprint.stats.delaySeconds <= 0) return;
    entity.customState['storedVx'] = entity.velocity.x;
    entity.customState['storedVy'] = entity.velocity.y;
    entity.customState['storedVz'] = entity.velocity.z;
    entity.velocity = vec3(0, 0, 0);
    entity.isDelayed = true;
  },
  onTick(entity, _dt, world) {
    if (!entity.isDelayed) return;
    if (entity.age >= entity.blueprint.stats.delaySeconds) {
      entity.isDelayed = false;
      entity.velocity = {
        x: Number(entity.customState['storedVx'] ?? 0),
        y: Number(entity.customState['storedVy'] ?? 0),
        z: Number(entity.customState['storedVz'] ?? 0),
      };
      world.emitEvent('spell:delay_released', { entityId: entity.entityId });
    }
  },
};

import type { ModifierDefinition } from '../../core/types';
import {
  vec3Length,
  vec3Lerp,
  vec3Normalize,
  vec3Scale,
  vec3Sub,
} from '../../core/math/vec3';

export const SEEK_MODIFIER: ModifierDefinition = {
  id: 'SEEK',
  displayName: 'Seek',
  category: 'BEHAVIOUR',
  defaultKey: 'H',
  executionPriority: 45,
  unlockStage: 'ADEPT',
  description: 'Curves trajectory smoothly to hunt down nearby targets.',
  onCompile(stats, tags, intensity) {
    stats.homingStrength += 4.2 * intensity;
    tags.add('HOMING');
  },
  onTick(entity, dt, world, intensity) {
    if (entity.isDelayed) return;
    const targetPos = world.findNearestTarget(entity.position, 45, entity.entityId);
    if (!targetPos) return;

    const speed = vec3Length(entity.velocity);
    if (speed <= 1e-4) return;

    const currentDir = vec3Normalize(entity.velocity);
    const desiredDir = vec3Normalize(vec3Sub(targetPos, entity.position));
    const steerFactor = Math.min(1, entity.blueprint.stats.homingStrength * intensity * dt);
    const nextDir = vec3Normalize(vec3Lerp(currentDir, desiredDir, steerFactor));
    entity.velocity = vec3Scale(nextDir, speed);
  },
};

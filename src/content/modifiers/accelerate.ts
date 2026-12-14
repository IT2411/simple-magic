import type { ModifierDefinition } from '../../core/types';
import { vec3Scale } from '../../core/math/vec3';

export const ACCELERATE_MODIFIER: ModifierDefinition = {
  id: 'ACCELERATE',
  displayName: 'Accelerate',
  category: 'VELOCITY',
  defaultKey: 'D',
  executionPriority: 30,
  unlockStage: 'APPRENTICE',
  description: 'Boosts launch speed and continuously accelerates spell velocity.',
  onCompile(stats, tags, intensity) {
    stats.speed *= 1 + 0.55 * intensity;
    stats.forceImpulse *= 1 + 0.25 * intensity;
    tags.add('ACCELERATED');
  },
  onTick(entity, dt, _world, intensity) {
    if (entity.isDelayed) return;
    const boost = 1 + 0.45 * intensity * dt;
    entity.velocity = vec3Scale(entity.velocity, boost);
  },
};

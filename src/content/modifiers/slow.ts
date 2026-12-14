import type { ModifierDefinition } from '../../core/types';
import { vec3Length, vec3Scale } from '../../core/math/vec3';

export const SLOW_MODIFIER: ModifierDefinition = {
  id: 'SLOW',
  displayName: 'Slow',
  category: 'VELOCITY',
  defaultKey: 'B',
  executionPriority: 35,
  unlockStage: 'APPRENTICE',
  description: 'Reduces movement speed while extending spell duration and stability.',
  onCompile(stats, tags, intensity) {
    stats.speed = Math.max(3, stats.speed / (1 + 0.55 * intensity));
    stats.lifetime *= 1 + 0.4 * intensity;
    tags.add('SLOWED');
  },
  onTick(entity, dt, _world, intensity) {
    if (entity.isDelayed) return;
    const currentSpeed = vec3Length(entity.velocity);
    if (currentSpeed > 3) {
      const damping = Math.max(0.5, 1 - 0.35 * intensity * dt);
      entity.velocity = vec3Scale(entity.velocity, damping);
    }
  },
};

import type { ModifierDefinition } from '../../core/types';
import { vec3RotateY } from '../../core/math/vec3';

export const ROTATE_MODIFIER: ModifierDefinition = {
  id: 'ROTATE',
  displayName: 'Rotate',
  category: 'BEHAVIOUR',
  defaultKey: 'K',
  executionPriority: 55,
  unlockStage: 'CONJURER',
  description: 'Introduces cyclonic spin and spiral flight curvature.',
  onCompile(stats, tags, intensity) {
    stats.angularVelocity += 3.2 * intensity;
    tags.add('VORTEX');
  },
  onTick(entity, dt, _world, intensity) {
    if (entity.isDelayed) return;
    const turnAngle = entity.blueprint.stats.angularVelocity * 0.45 * intensity * dt;
    entity.velocity = vec3RotateY(entity.velocity, turnAngle);
  },
};

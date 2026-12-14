import type { ModifierDefinition } from '../../core/types';
import { vec3Clone, vec3RotateY } from '../../core/math/vec3';

export const MULTIPLY_MODIFIER: ModifierDefinition = {
  id: 'MULTIPLY',
  displayName: 'Multiply',
  category: 'BEHAVIOUR',
  defaultKey: 'G',
  executionPriority: 40,
  unlockStage: 'ADEPT',
  description: 'Splits the cast into multiple synchronized projectiles in a fan formation.',
  onCompile(stats, tags, intensity) {
    stats.projectileCount = Math.max(1, Math.round(stats.projectileCount + 2 * intensity));
    tags.add('MULTIPLIED');
  },
  onSpawn(entity, world) {
    if (entity.customState['isChild'] === true) return;
    const total = entity.blueprint.stats.projectileCount;
    if (total <= 1) return;

    const spreadStep = 0.18;
    for (let i = 1; i < total; i++) {
      const side = i % 2 === 1 ? 1 : -1;
      const tier = Math.ceil(i / 2);
      const angle = side * tier * spreadStep;
      world.spawnChildSpell(entity, {
        position: vec3Clone(entity.position),
        velocity: vec3RotateY(entity.velocity, angle),
        customState: { ...entity.customState, isChild: true },
      });
    }
  },
};

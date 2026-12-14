import type { ModifierDefinition } from '../../core/types';

export const COLLAPSE_MODIFIER: ModifierDefinition = {
  id: 'COLLAPSE',
  displayName: 'Collapse',
  category: 'SPATIAL',
  defaultKey: 'S',
  executionPriority: 25,
  unlockStage: 'APPRENTICE',
  description: 'Compresses spell core and pulls nearby matter inward.',
  onCompile(stats, tags, intensity) {
    stats.radius = Math.max(0.25, stats.radius * (0.72 / Math.sqrt(intensity)));
    stats.pullForce += 24 * intensity;
    stats.damage *= 1 + 0.2 * intensity;
    tags.add('IMPLODING');
  },
  onTick(entity, _dt, world, intensity) {
    if (entity.isDelayed) return;
    world.applyRadialForce(entity.position, entity.radius * 4.5, -24 * intensity);
  },
};

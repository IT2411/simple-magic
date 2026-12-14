import type { ModifierDefinition } from '../../core/types';

export const ABSORB_MODIFIER: ModifierDefinition = {
  id: 'ABSORB',
  displayName: 'Absorb',
  category: 'BEHAVIOUR',
  defaultKey: 'X',
  executionPriority: 70,
  unlockStage: 'ARCHMAGE',
  description: 'Draws in nearby magical energy and debris, growing stronger as it consumes.',
  onCompile(stats, tags, intensity) {
    stats.absorbRadius += 3.5 * intensity;
    stats.pullForce += 12 * intensity;
    tags.add('ABSORBING');
  },
  onTick(entity, dt, world, intensity) {
    if (entity.isDelayed) return;
    world.applyRadialForce(
      entity.position,
      entity.blueprint.stats.absorbRadius,
      -14 * intensity
    );
    entity.radius = Math.min(entity.blueprint.stats.radius * 1.8, entity.radius + 0.08 * intensity * dt);
  },
  onCollide(entity, hit, world, intensity) {
    if (hit.targetKind !== 'SPELL') return;
    entity.radius = Math.min(entity.blueprint.stats.radius * 2.2, entity.radius + 0.25 * intensity);
    world.emitEvent('spell:absorbed', {
      entityId: entity.entityId,
      consumedId: hit.targetId,
    });
  },
};

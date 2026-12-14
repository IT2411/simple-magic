import type { ModifierDefinition } from '../../core/types';

export const PHASE_MODIFIER: ModifierDefinition = {
  id: 'PHASE',
  displayName: 'Phase',
  category: 'COLLISION',
  defaultKey: 'V',
  executionPriority: 80,
  unlockStage: 'ARCHMAGE',
  description: 'Turns the spell briefly intangible so it passes straight through barriers.',
  onCompile(stats, tags, intensity) {
    stats.phaseDuration += 1.2 * intensity;
    tags.add('PHASING');
  },
  onTick(entity, dt) {
    if (entity.isDelayed) return;
    if (entity.phaseRemaining > 0) {
      entity.phaseRemaining = Math.max(0, entity.phaseRemaining - dt);
    }
  },
  onCollide(entity, hit, world) {
    if (entity.phaseRemaining > 0) {
      world.emitEvent('spell:phased_through', {
        entityId: entity.entityId,
        targetId: hit.targetId,
      });
    }
  },
};

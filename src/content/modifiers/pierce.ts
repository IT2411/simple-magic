import type { ModifierDefinition } from '../../core/types';

export const PIERCE_MODIFIER: ModifierDefinition = {
  id: 'PIERCE',
  displayName: 'Pierce',
  category: 'COLLISION',
  defaultKey: 'J',
  executionPriority: 50,
  unlockStage: 'ADEPT',
  description: 'Penetrates straight through obstacles and targets without stopping.',
  onCompile(stats, tags, intensity) {
    stats.pierceCount += Math.max(1, Math.round(2 * intensity));
    tags.add('PIERCING');
  },
  onCollide(entity, hit, world) {
    if (hit.targetKind === 'TERRAIN') return;
    if (entity.remainingPierces > 0) {
      entity.remainingPierces -= 1;
      world.emitEvent('spell:pierce', {
        entityId: entity.entityId,
        targetId: hit.targetId,
        remainingPierces: entity.remainingPierces,
      });
    }
  },
};

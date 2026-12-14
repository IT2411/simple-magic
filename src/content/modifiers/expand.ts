import type { ModifierDefinition } from '../../core/types';

export const EXPAND_MODIFIER: ModifierDefinition = {
  id: 'EXPAND',
  displayName: 'Expand',
  category: 'SPATIAL',
  defaultKey: 'A',
  executionPriority: 20,
  unlockStage: 'APPRENTICE',
  description: 'Increases spell size, area of effect, and impact impulse.',
  onCompile(stats, tags, intensity) {
    const scale = 1 + 0.65 * intensity;
    stats.radius *= scale;
    stats.forceImpulse *= 1 + 0.35 * intensity;
    stats.damage *= 1 + 0.15 * intensity;
    tags.add('EXPANDED');
  },
};

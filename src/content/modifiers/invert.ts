import type { ModifierDefinition } from '../../core/types';

export const INVERT_MODIFIER: ModifierDefinition = {
  id: 'INVERT',
  displayName: 'Invert',
  category: 'TRANSFORMATION',
  defaultKey: 'F',
  executionPriority: 10,
  unlockStage: 'APPRENTICE',
  description: 'Transforms the base element(s) into their defined polar opposites.',
  onCompile(_stats, tags) {
    tags.add('INVERTED');
  },
};

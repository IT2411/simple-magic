import { describe, expect, it } from 'vitest';
import type { RawSpellIntent, SpellBlueprint } from '../../src/core/types';
import { ENGINE_VERSION } from '../../src/main';

describe('Sub-Phase 1.1 Bootstrap', () => {
  it('exposes the engine version', () => {
    expect(ENGINE_VERSION).toBe('0.3.0');
  });

  it('supports dual-element extensible spell intents at the type level', () => {
    const intent: RawSpellIntent = {
      elements: ['FIRE', 'WATER'],
      modifiers: [
        { id: 'EXPAND', intensity: 1.5 },
        { id: 'ROTATE', intensity: 1.0 },
      ],
      sourceMode: 'INCANTATION',
      rawInput: 'giant spinning flaming ice',
    };

    const customElementIntent: RawSpellIntent = {
      elements: ['WATER'],
      modifiers: [],
      sourceMode: 'SEAL_WEAVING',
    };

    expect(intent.elements).toHaveLength(2);
    expect(customElementIntent.elements[0]).toBe('WATER');
  });

  it('validates SpellBlueprint structural shape', () => {
    const mockBlueprint: Pick<SpellBlueprint, 'elements' | 'hybrids' | 'fusionId'> = {
      elements: ['FIRE', 'EARTH'],
      fusionId: 'MAGMA',
      hybrids: ['PULSING_IMPLOSION'],
    };

    expect(mockBlueprint.fusionId).toBe('MAGMA');
    expect(mockBlueprint.hybrids).toContain('PULSING_IMPLOSION');
  });
});

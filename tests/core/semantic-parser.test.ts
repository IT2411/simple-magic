import { beforeEach, describe, expect, it } from 'vitest';
import { SemanticParser } from '../../src/core/semantic/semantic-parser';
import { createCoreSpellEngine } from '../../src/core/spell-engine/create-engine';
import type { SpellEngine } from '../../src/core/spell-engine/spell-engine';

describe('Sub-Phase 1.5 — Semantic Magic Engine', () => {
  let parser: SemanticParser;
  let engine: SpellEngine;

  beforeEach(() => {
    parser = new SemanticParser();
    engine = createCoreSpellEngine();
  });

  it('maps SRS synonym acceptance cases accurately', () => {
    expect(parser.parse('SPIN').modifiers.map((m) => m.id)).toEqual(['ROTATE']);
    expect(parser.parse('TWIRL').modifiers.map((m) => m.id)).toEqual(['ROTATE']);
    expect(parser.parse('FAST').modifiers.map((m) => m.id)).toEqual(['ACCELERATE']);
    expect(parser.parse('HINDER').modifiers.map((m) => m.id)).toEqual(['SLOW']);
  });

  it('deduplicates canonical synonyms so ROTATE + SPIN consumes only one slot', () => {
    const result = parser.parse('ROTATE and SPIN and TWIRL');
    expect(result.modifiers).toHaveLength(1);
    expect(result.modifiers[0]?.id).toBe('ROTATE');
  });

  it('interprets the SRS natural-language example accurately', () => {
    const parsed = parser.parse(
      'Create a giant fireball that spins slowly and chases enemies.'
    );

    expect(parsed.elements).toEqual(['FIRE']);
    expect(parsed.modifiers.map((m) => m.id)).toEqual(
      expect.arrayContaining(['EXPAND', 'ROTATE', 'SLOW', 'SEEK'])
    );
    expect(parsed.modifiers).toHaveLength(4);

    const expandMod = parsed.modifiers.find((m) => m.id === 'EXPAND');
    expect(expandMod?.intensity).toBe(1.5);
    expect(parsed.unrecognizedTokens).toEqual([]);
  });

  it('matches multi-word phrases cleanly before individual tokens', () => {
    const parsed = parser.parse('ice that speeds up, sucks in, and passes through');
    expect(parsed.elements).toEqual(['ICE']);
    expect(parsed.modifiers.map((m) => m.id)).toEqual(
      expect.arrayContaining(['ACCELERATE', 'ABSORB', 'PHASE'])
    );
  });

  it('supports spoken dual-element sentences and fusion shortcut words', () => {
    const dual = parser.parse('giant spinning flaming ice');
    expect(dual.elements).toEqual(['FIRE', 'ICE']);
    expect(dual.modifiers.map((m) => m.id)).toEqual(
      expect.arrayContaining(['EXPAND', 'ROTATE'])
    );

    const shortcut = parser.parse('homing volcanic magma cyclone');
    expect(shortcut.elements).toEqual(['FIRE', 'EARTH']);
    expect(shortcut.modifiers.map((m) => m.id)).toEqual(
      expect.arrayContaining(['SEEK', 'ROTATE'])
    );
  });

  it('applies global prefix intensifiers to the following modifier', () => {
    const parsed = parser.parse('super fast fire');
    expect(parsed.elements).toEqual(['FIRE']);
    const accel = parsed.modifiers.find((m) => m.id === 'ACCELERATE');
    expect(accel?.intensity).toBeCloseTo(1.45, 2);
  });

  it('detects Open-Mic cast trigger words cleanly while preserving FIRE as an element', () => {
    const withTrigger = parser.parse('giant fire unleash');
    expect(withTrigger.elements).toEqual(['FIRE']);
    expect(withTrigger.hasCastTrigger).toBe(true);

    const fireOnly = parser.parse('fire');
    expect(fireOnly.elements).toEqual(['FIRE']);
    expect(fireOnly.hasCastTrigger).toBe(false);
  });

  it('merges keyboard fallback element with spoken modifiers end-to-end into SpellEngine', () => {
    const parsed = parser.parse('giant spinning seeker');
    const intent = parsed.toSpellIntent({ fallbackElements: ['ICE'] });
    const blueprint = engine.compile(intent);

    expect(blueprint.elements).toEqual(['ICE']);
    expect(blueprint.modifiers.map((m) => m.id)).toEqual(
      expect.arrayContaining(['EXPAND', 'ROTATE', 'SEEK'])
    );
    expect(blueprint.displayName).toContain('Ice Cyclone');
  });

  it('reports unrecognized words safely without crashing and allows runtime synonym registration', () => {
    const before = parser.parse('beyblade fire');
    expect(before.elements).toEqual(['FIRE']);
    expect(before.unrecognizedTokens).toEqual(['beyblade']);

    parser.addModifierSynonym('ROTATE', 'beyblade', 1.4);
    const after = parser.parse('beyblade fire');
    expect(after.modifiers).toEqual([{ id: 'ROTATE', intensity: 1.4 }]);
    expect(after.unrecognizedTokens).toEqual([]);
  });
});

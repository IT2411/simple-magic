import { beforeEach, describe, expect, it } from 'vitest';
import { createCoreSpellEngine } from '../../src/core/spell-engine/create-engine';
import type { SpellEngine } from '../../src/core/spell-engine/spell-engine';

describe('Sub-Phase 2.5A — Ordered 64-Spell Engine & 16-Axis Generalization', () => {
  let engine: SpellEngine;

  beforeEach(() => {
    engine = createCoreSpellEngine();
  });

  it('auto-duplicates single-hand element X into X + X (FIRE -> FIRE + FIRE Inferno Nova)', () => {
    const spell = engine.compile({
      elements: ['FIRE'],
      modifiers: [],
      sourceMode: 'SEAL_WEAVING',
    });

    expect(spell.elements).toEqual(['FIRE', 'FIRE']);
    expect(spell.matrixEntryId).toBe('INFERNO_NOVA');
    expect(spell.archetype).toBe('NOVA');
    expect(spell.displayName).toBe('Inferno Nova');
  });

  it('produces distinct spells, archetypes, and IDs for FIRE+WATER vs WATER+FIRE', () => {
    const fw = engine.compile({
      elements: ['FIRE', 'WATER'],
      modifiers: [],
      sourceMode: 'SEAL_WEAVING',
    });
    const wf = engine.compile({
      elements: ['WATER', 'FIRE'],
      modifiers: [],
      sourceMode: 'SEAL_WEAVING',
    });

    expect(fw.displayName).toBe('Scalding Geyser');
    expect(fw.archetype).toBe('RING_AOE');
    expect(wf.displayName).toBe('Boiling Surge');
    expect(wf.archetype).toBe('WAVE');
    expect(fw.id).not.toBe(wf.id);
  });

  it('compiles EARTH+LIGHT as Overgrowth Ring (HEAL/RING_AOE) and DARK+LIGHT as Soul Drain Ring (DRAIN/RING_AOE)', () => {
    const overgrowth = engine.compile({
      elements: ['EARTH', 'LIGHT'],
      modifiers: [],
      sourceMode: 'SEAL_WEAVING',
    });
    expect(overgrowth.displayName).toBe('Overgrowth Ring');
    expect(overgrowth.archetype).toBe('RING_AOE');
    expect(overgrowth.vitalityMode).toBe('HEAL');
    expect(overgrowth.stats.healAmount).toBeGreaterThan(0);

    const drain = engine.compile({
      elements: ['DARK', 'LIGHT'],
      modifiers: [],
      sourceMode: 'SEAL_WEAVING',
    });
    expect(drain.displayName).toBe('Soul Drain Ring');
    expect(drain.archetype).toBe('RING_AOE');
    expect(drain.vitalityMode).toBe('DRAIN');
    expect(drain.stats.drainAmount).toBeGreaterThan(0);
  });

  it('inverts ordered dual-element pairs into their polar opposite matrix spell (FIRE+EARTH -> WATER+WIND Glacier Spires)', () => {
    const inverted = engine.compile({
      elements: ['FIRE', 'EARTH'],
      modifiers: [{ id: 'INVERT', intensity: 1.0 }],
      sourceMode: 'INCANTATION',
    });

    expect(inverted.originalElements).toEqual(['FIRE', 'EARTH']);
    expect(inverted.elements).toEqual(['WATER', 'WIND']);
    expect(inverted.matrixEntryId).toBe('GLACIER_SPIRES');
    expect(inverted.displayName).toBe('Glacier Spires');
  });

  it('applies continuous 16-axis semantic deltas (e.g. vampiric, levitating, boomerang) directly into spell stats', () => {
    const vampiricFire = engine.compile({
      elements: ['FIRE'],
      modifiers: [],
      axisDeltas: { vitalityShift: -0.9, liftForce: 0.8, bounciness: 0.8 },
      sourceMode: 'INCANTATION',
    });

    expect(vampiricFire.vitalityMode).toBe('DRAIN');
    expect(vampiricFire.stats.drainAmount).toBeGreaterThan(0);
    expect(vampiricFire.stats.liftImpulse).toBeGreaterThan(0);
    expect(vampiricFire.stats.bounceCount).toBeGreaterThan(0);
  });

  it('balances opposing modifiers into Hybrids while preserving matrix archetype', () => {
    const pulse = engine.compile({
      elements: ['SPACE', 'SPACE'],
      modifiers: [
        { id: 'EXPAND', intensity: 1.0 },
        { id: 'COLLAPSE', intensity: 1.0 },
      ],
      sourceMode: 'SEAL_WEAVING',
    });

    expect(pulse.archetype).toBe('SLASH');
    expect(pulse.hybrids).toEqual(['PULSING_IMPLOSION']);
    expect(pulse.displayName).toContain('Dimension Cleave');
  });
});

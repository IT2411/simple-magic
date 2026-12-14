import { beforeEach, describe, expect, it } from 'vitest';
import { createCoreSpellEngine } from '../../src/core/spell-engine/create-engine';
import type { SpellEngine } from '../../src/core/spell-engine/spell-engine';

describe('Sub-Phase 1.4 — Deterministic SpellEngine & ReactionRegistry', () => {
  let engine: SpellEngine;

  beforeEach(() => {
    engine = createCoreSpellEngine();
  });

  it('compiles a basic single-element spell cleanly', () => {
    const spell = engine.compile({
      elements: ['FIRE'],
      modifiers: [],
      sourceMode: 'SEAL_WEAVING',
    });

    expect(spell.elements).toEqual(['FIRE']);
    expect(spell.fusionId).toBeNull();
    expect(spell.displayName).toBe('Fire Orb');
    expect(spell.stats.speed).toBeGreaterThan(0);
    expect(spell.warnings).toHaveLength(0);
  });

  it('compiles dual-element named fusions and emergent unnamed fusions', () => {
    const magma = engine.compile({
      elements: ['FIRE', 'EARTH'],
      modifiers: [{ id: 'ROTATE', intensity: 1.0 }],
      sourceMode: 'INCANTATION',
    });

    expect(magma.elements).toEqual(['FIRE', 'EARTH']);
    expect(magma.fusionId).toBe('MAGMA');
    expect(magma.displayName).toContain('Magma');
    expect(magma.tags).toEqual(expect.arrayContaining(['BURNING', 'SOLID', 'MOLTEN', 'VORTEX']));

    const sunEarth = engine.compile({
      elements: ['SUN', 'EARTH'],
      modifiers: [],
      sourceMode: 'SEAL_WEAVING',
    });

    expect(sunEarth.elements).toEqual(['SUN', 'EARTH']);
    expect(sunEarth.fusionId).toBeNull();
    expect(sunEarth.displayName).toBe('Sun-Earth Burst');
  });

  it('caps base elements at 2 with a clear warning instead of crashing', () => {
    const spell = engine.compile({
      elements: ['FIRE', 'ICE', 'WIND'],
      modifiers: [],
      sourceMode: 'INCANTATION',
    });

    expect(spell.elements).toEqual(['FIRE', 'ICE']);
    expect(spell.fusionId).toBe('THERMAL_SHOCK');
    expect(spell.warnings.some((w) => w.includes('Maximum 2'))).toBe(true);
  });

  it('transforms SUN + INVERT + COLLAPSE + ACCELERATE into an accelerated collapsing VOID spell with consistent name', () => {
    const spell = engine.compile({
      elements: ['SUN'],
      modifiers: [
        { id: 'INVERT', intensity: 1.0 },
        { id: 'COLLAPSE', intensity: 1.0 },
        { id: 'ACCELERATE', intensity: 1.0 },
      ],
      sourceMode: 'INCANTATION',
    });

    expect(spell.originalElements).toEqual(['SUN']);
    expect(spell.elements).toEqual(['VOID']);
    expect(spell.displayName).toContain('Void');
    expect(spell.displayName).not.toContain('Sun');
    expect(spell.stats.pullForce).toBeGreaterThan(0);
    expect(spell.stats.speed).toBeGreaterThan(20);
  });

  it('inverts dual-element spells into their opposite fusion automatically (FIRE+EARTH+INVERT -> ICE+WIND Blizzard)', () => {
    const spell = engine.compile({
      elements: ['FIRE', 'EARTH'],
      modifiers: [{ id: 'INVERT', intensity: 1.0 }],
      sourceMode: 'SEAL_WEAVING',
    });

    expect(spell.originalElements).toEqual(['FIRE', 'EARTH']);
    expect(spell.elements).toEqual(['ICE', 'WIND']);
    expect(spell.fusionId).toBe('BLIZZARD');
    expect(spell.displayName).toContain('Blizzard');
  });

  it('handles converging inversions safely (SUN + LIFE both invert to VOID)', () => {
    const spell = engine.compile({
      elements: ['SUN', 'LIFE'],
      modifiers: [{ id: 'INVERT', intensity: 1.0 }],
      sourceMode: 'SEAL_WEAVING',
    });

    expect(spell.elements).toEqual(['VOID']);
    expect(spell.warnings.some((w) => w.includes('converged'))).toBe(true);
  });

  it('produces identical IDs and stats regardless of modifier input order', () => {
    const a = engine.compile({
      elements: ['ICE'],
      modifiers: [
        { id: 'SEEK', intensity: 1.0 },
        { id: 'ROTATE', intensity: 1.0 },
        { id: 'EXPAND', intensity: 1.2 },
        { id: 'MULTIPLY', intensity: 1.0 },
      ],
      sourceMode: 'INCANTATION',
    });

    const b = engine.compile({
      elements: ['ICE'],
      modifiers: [
        { id: 'EXPAND', intensity: 1.2 },
        { id: 'MULTIPLY', intensity: 1.0 },
        { id: 'SEEK', intensity: 1.0 },
        { id: 'ROTATE', intensity: 1.0 },
      ],
      sourceMode: 'INCANTATION',
    });

    expect(a.id).toBe(b.id);
    expect(a.displayName).toBe(b.displayName);
    expect(a.stats).toEqual(b.stats);
    expect(a.displayName).toContain('Cyclone');
  });

  it('deduplicates repeated modifiers and keeps bounded max intensity', () => {
    const spell = engine.compile({
      elements: ['FIRE'],
      modifiers: [
        { id: 'EXPAND', intensity: 1.0 },
        { id: 'EXPAND', intensity: 5.0 },
      ],
      sourceMode: 'INCANTATION',
    });

    expect(spell.modifiers).toHaveLength(1);
    expect(spell.modifiers[0]).toEqual({ id: 'EXPAND', intensity: 2.0 });
  });

  it('balances opposing modifiers into emergent Hybrids without discarding them', () => {
    const pulse = engine.compile({
      elements: ['VOID'],
      modifiers: [
        { id: 'EXPAND', intensity: 1.0 },
        { id: 'COLLAPSE', intensity: 1.0 },
      ],
      sourceMode: 'SEAL_WEAVING',
    });

    expect(pulse.hybrids).toEqual(['PULSING_IMPLOSION']);
    expect(pulse.displayName).toContain('Pulsing Implosion');
    expect(pulse.tags).toContain('PULSING_IMPLOSION');

    const surge = engine.compile({
      elements: ['STORM'],
      modifiers: [
        { id: 'ACCELERATE', intensity: 1.0 },
        { id: 'SLOW', intensity: 1.0 },
      ],
      sourceMode: 'INCANTATION',
    });

    expect(surge.hybrids).toEqual(['TEMPORAL_SURGE']);
    expect(surge.displayName).toContain('Temporal Surge');
  });

  it('enforces progression unlocks when sandboxMode is false and ignores unknown modifiers safely', () => {
    const apprenticeUnlocks = new Set(['EXPAND', 'COLLAPSE', 'ACCELERATE', 'SLOW', 'INVERT']);

    const spell = engine.compile(
      {
        elements: ['FIRE'],
        modifiers: [
          { id: 'EXPAND', intensity: 1.0 },
          { id: 'ROTATE', intensity: 1.0 },
          { id: 'NON_EXISTENT_MOD', intensity: 1.0 },
        ],
        sourceMode: 'INCANTATION',
      },
      { sandboxMode: false, unlockedModifiers: apprenticeUnlocks }
    );

    expect(spell.modifiers.map((m) => m.id)).toEqual(['EXPAND']);
    expect(spell.warnings.some((w) => w.includes('ROTATE'))).toBe(true);
    expect(spell.warnings.some((w) => w.includes('NON_EXISTENT_MOD'))).toBe(true);
  });

  it('triggers tag-based elemental world reactions dynamically', () => {
    const fire = engine.compile({ elements: ['FIRE'], modifiers: [], sourceMode: 'SEAL_WEAVING' });
    const ice = engine.compile({ elements: ['ICE'], modifiers: [], sourceMode: 'SEAL_WEAVING' });

    const reactions = engine.registries.reactions.findReactions(fire.tags, ice.tags);
    expect(reactions.map((r) => r.id)).toContain('STEAM_EXPLOSION');

    // Future WATER element carrying CONDUCTIVE automatically reacts with STORM
    const storm = engine.compile({ elements: ['STORM'], modifiers: [], sourceMode: 'SEAL_WEAVING' });
    const stormWaterReactions = engine.registries.reactions.findReactions(storm.tags, [
      'WET',
      'CONDUCTIVE',
    ]);
    expect(stormWaterReactions.map((r) => r.id)).toContain('CONDUCTIVE_CHAIN');
  });
});

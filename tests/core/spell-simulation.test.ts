import { beforeEach, describe, expect, it } from 'vitest';
import { SpellSimulation } from '../../src/core/simulation/spell-simulation';
import { createCoreSpellEngine } from '../../src/core/spell-engine/create-engine';
import type { SpellEngine } from '../../src/core/spell-engine/spell-engine';

describe('Sub-Phase 2.1 — Deterministic SpellSimulation Runtime', () => {
  let engine: SpellEngine;
  let sim: SpellSimulation;

  beforeEach(() => {
    engine = createCoreSpellEngine();
    sim = new SpellSimulation(engine, { qualityPreset: 'MEDIUM' });
  });

  it('spawns, moves, and impacts terrain while emitting radial force for destruction bridge', () => {
    const earth = engine.compile({
      elements: ['EARTH'],
      modifiers: [],
      sourceMode: 'INCANTATION',
    });

    const entity = sim.spawnSpell(earth, { x: 0, y: 2, z: 0 }, { x: 0, y: -1, z: -1 });
    expect(entity).not.toBeNull();
    expect(sim.activeCount).toBe(1);

    for (let i = 0; i < 30; i++) {
      sim.step(0.02);
    }

    const events = sim.drainEvents();
    const forces = sim.drainRadialForces();

    expect(events.some((e) => e.type === 'spell:impact')).toBe(true);
    expect(forces.length).toBeGreaterThan(0);
    expect(sim.activeCount).toBe(0);
  });

  it('executes MULTIPLY fan spawns and obeys LOW quality entity budget cap', () => {
    const lowSim = new SpellSimulation(engine, { qualityPreset: 'LOW', maxActiveEntities: 5 });
    const volley = engine.compile({
      elements: ['WATER'],
      modifiers: [{ id: 'MULTIPLY', intensity: 1.5 }],
      sourceMode: 'SEAL_WEAVING',
    });

    lowSim.spawnSpell(volley, { x: 0, y: 4, z: 0 }, { x: 0, y: 0, z: -1 });
    expect(lowSim.activeCount).toBeGreaterThan(1);
    expect(lowSim.activeCount).toBeLessThanOrEqual(5);
  });

  it('bounces REBOUND spells off ground instead of dying on first hit', () => {
    const bouncy = engine.compile({
      elements: ['FIRE'],
      modifiers: [{ id: 'REBOUND', intensity: 1.0 }],
      sourceMode: 'INCANTATION',
    });

    const entity = sim.spawnSpell(bouncy, { x: 0, y: 1.2, z: 0 }, { x: 0, y: -1, z: -1 });
    expect(entity).not.toBeNull();

    sim.step(0.05);
    const events = sim.drainEvents();
    expect(events.some((e) => e.type === 'spell:rebound')).toBe(true);
    expect(sim.activeCount).toBe(1);
    expect(entity?.velocity.y).toBeGreaterThan(0);
  });

  it('lets PHASE spells pass cleanly through destructible obstacles while phaseRemaining > 0', () => {
    const phasing = engine.compile({
      elements: ['SPACE'],
      modifiers: [{ id: 'PHASE', intensity: 1.0 }],
      sourceMode: 'INCANTATION',
    });

    const entity = sim.spawnSpell(phasing, { x: 0, y: 3, z: 0 }, { x: 0, y: 0, z: -1 });
    expect(entity).not.toBeNull();

    sim.step(0.05, {
      raycastHit: (_from, to) => ({
        targetId: 'stone-wall',
        targetKind: 'DESTRUCTIBLE',
        point: to,
        normal: { x: 0, y: 0, z: 1 },
        tags: ['PHYSICAL'],
      }),
    });

    const events = sim.drainEvents();
    expect(events.some((e) => e.type === 'spell:phased_through')).toBe(true);
    expect(events.some((e) => e.type === 'spell:impact')).toBe(false);
    expect(sim.activeCount).toBe(1);
  });

  it('triggers STEAM_EXPLOSION reaction when a FIRE spell and an ICE spell collide mid-air', () => {
    const fire = engine.compile({ elements: ['FIRE'], modifiers: [], sourceMode: 'SEAL_WEAVING' });
    const ice = engine.compile({ elements: ['WATER'], modifiers: [], sourceMode: 'INCANTATION' });

    sim.spawnSpell(fire, { x: -0.5, y: 4, z: 0 }, { x: 1, y: 0, z: 0 });
    sim.spawnSpell(ice, { x: 0.5, y: 4, z: 0 }, { x: -1, y: 0, z: 0 });

    sim.step(0.02);
    const events = sim.drainEvents();
    const reactionEvent = events.find((e) => e.type === 'spell:reaction');
    expect(reactionEvent).toBeDefined();
    expect(reactionEvent?.payload['reactionId']).toBe('STEAM_EXPLOSION');
  });

  it('handles DELAY release and SHATTER expiry fragments automatically', () => {
    const delayedShatter = engine.compile({
      elements: ['WATER'],
      modifiers: [
        { id: 'DELAY', intensity: 1.0 },
        { id: 'SHATTER', intensity: 1.0 },
      ],
      sourceMode: 'INCANTATION',
    });

    const entity = sim.spawnSpell(delayedShatter, { x: 0, y: 10, z: 0 }, { x: 0, y: 0, z: -1 });
    expect(entity?.isDelayed).toBe(true);

    // Advance past delaySeconds (~0.9s)
    for (let i = 0; i < 25; i++) {
      sim.step(0.04);
    }
    expect(entity?.isDelayed).toBe(false);

    // Advance until maxLifetime expires and triggers SHATTER fragments
    for (let i = 0; i < 150; i++) {
      sim.step(0.05);
    }

    const events = sim.drainEvents();
    expect(events.some((e) => e.type === 'spell:delay_released')).toBe(true);
    expect(events.some((e) => e.type === 'spell:child_spawned')).toBe(true);
  });
});

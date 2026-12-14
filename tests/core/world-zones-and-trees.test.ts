import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { SpellSimulation } from '../../src/core/simulation/spell-simulation';
import { WorldZoneManager } from '../../src/core/simulation/world-zones';
import { createCoreSpellEngine } from '../../src/core/spell-engine/create-engine';
import { InteractiveTreeField } from '../../src/world/interactive-trees';

describe('Sub-Phase 2.5B-1 — Persistent Lava, Flammable/Black-Hole Trees & Real Time-Stop', () => {
  it('spawns persistent Lava pools that stay in the world and ignite nearby objects', () => {
    const engine = createCoreSpellEngine();
    const zones = new WorldZoneManager();

    const magma = engine.compile({
      elements: ['FIRE', 'EARTH'],
      modifiers: [],
      sourceMode: 'SEAL_WEAVING',
    });

    const lava = zones.spawnFromBlueprint(magma, { x: 0, y: 0, z: 0 });
    expect(lava?.kind).toBe('LAVA_POOL');
    expect(lava?.maxLifetime).toBeGreaterThanOrEqual(20);

    // Still burning 10 seconds later!
    zones.step(10);
    expect(zones.count).toBe(1);
    const sample = zones.sampleFieldAt({ x: 1, y: 0.5, z: 0 });
    expect(sample.ignite).toBe(true);
  });

  it('catches trees on fire, chars them black, uproots them on blast, and pulls them into a Black Hole', () => {
    const engine = createCoreSpellEngine();
    const zones = new WorldZoneManager();
    const scene = new THREE.Scene();
    const trees = new InteractiveTreeField(scene, () => 0, [{ x: 3, z: 0 }]);

    const tree = trees.list[0]!;
    expect(tree.healthState).toBe('INTACT');
    expect(tree.uprooted).toBe(false);

    // 1. Ignite via persistent Lava/Fire -> burns -> chars!
    const lavaSpell = engine.compile({ elements: ['FIRE', 'EARTH'], modifiers: [], sourceMode: 'INCANTATION' });
    zones.spawnFromBlueprint(lavaSpell, { x: 3, y: 0, z: 0 });
    trees.update(0.05, zones);
    expect(tree.healthState).toBe('BURNING');

    for (let i = 0; i < 120; i++) trees.update(0.05, zones);
    expect(tree.healthState).toBe('CHARRED');

    // Reset tree & test Black Hole uprooting + inward pull!
    trees.reset();
    zones.clear();
    expect(tree.healthState).toBe('INTACT');
    expect(tree.uprooted).toBe(false);

    const blackHole = engine.compile({ elements: ['DARK', 'DARK'], modifiers: [], sourceMode: 'SEAL_WEAVING' });
    zones.spawnFromBlueprint(blackHole, { x: 0, y: 2, z: 0 });
    const startX = tree.position.x;

    for (let i = 0; i < 20; i++) trees.update(0.04, zones);
    expect(tree.uprooted).toBe(true);
    expect(tree.position.x).toBeLessThan(startX); // Pulled inward toward Black Hole at x=0!

    trees.dispose();
  });

  it('freezes BOTH flying spells and airborne trees dead in mid-air inside a real TIME_STOP dome', () => {
    const engine = createCoreSpellEngine();
    const zones = new WorldZoneManager();
    const sim = new SpellSimulation(engine);
    const scene = new THREE.Scene();
    const trees = new InteractiveTreeField(scene, () => 0, [{ x: 1, z: 0 }]);

    // Launch a tree into the air and cast a Fire spell right through x=0
    trees.applyBlast({ x: 0, y: 0, z: 0 }, 5, 16);
    trees.update(0.04, zones);
    const fire = engine.compile({ elements: ['FIRE'], modifiers: [], sourceMode: 'INCANTATION' });
    const spellEnt = sim.spawnSpell(fire, { x: 0, y: 3, z: 0 }, { x: 1, y: 0, z: 0 })!;

    // Activate TIME_STOP dome covering (0, 2, 0)
    const timeStop = engine.compile({ elements: ['TIME', 'TIME'], modifiers: [], sourceMode: 'SEAL_WEAVING' });
    const dome = zones.spawnFromBlueprint(timeStop, { x: 0, y: 2, z: 0 });
    expect(dome?.kind).toBe('TIME_STOP_DOME');

    const frozenSpellX = spellEnt.position.x;
    const frozenTreeY = trees.list[0]!.position.y;

    for (let i = 0; i < 15; i++) {
      sim.step(0.04, { isFrozenAt: (pos) => zones.isPositionFrozen(pos) });
      trees.update(0.04, zones);
    }

    // Both spell AND airborne tree stayed completely frozen!
    expect(spellEnt.position.x).toBe(frozenSpellX);
    expect(spellEnt.customState['timeFrozen']).toBe(true);
    expect(trees.list[0]!.position.y).toBe(frozenTreeY);
    expect(trees.list[0]!.frozen).toBe(true);

    // Expire Time-Stop dome -> everything resumes moving immediately!
    zones.step(20);
    sim.step(0.04, { isFrozenAt: (pos) => zones.isPositionFrozen(pos) });
    trees.update(0.04, zones);
    expect(spellEnt.position.x).toBeGreaterThan(frozenSpellX);
    expect(trees.list[0]!.frozen).toBe(false);

    trees.dispose();
  });

  it('provides Healing rates for Spring of Life / Overgrowth and Drain rates for Soul Drain Ring', () => {
    const engine = createCoreSpellEngine();
    const zones = new WorldZoneManager();

    const heal = engine.compile({ elements: ['WATER', 'LIGHT'], modifiers: [], sourceMode: 'SEAL_WEAVING' });
    zones.spawnFromBlueprint(heal, { x: 0, y: 0, z: 0 });
    expect(zones.sampleFieldAt({ x: 0.5, y: 0, z: 0 }).healPerSec).toBeGreaterThan(0);

    zones.clear();
    const drain = engine.compile({ elements: ['DARK', 'LIGHT'], modifiers: [], sourceMode: 'SEAL_WEAVING' });
    zones.spawnFromBlueprint(drain, { x: 0, y: 0, z: 0 });
    expect(zones.sampleFieldAt({ x: 0.5, y: 0, z: 0 }).drainPerSec).toBeGreaterThan(0);
  });
});

import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { SpellSimulation } from '../../src/core/simulation/spell-simulation';
import { WorldZoneManager } from '../../src/core/simulation/world-zones';
import { createCoreSpellEngine } from '../../src/core/spell-engine/create-engine';
import { ValleyCliffs } from '../../src/world/valley-cliffs';

describe('Sub-Phase 2.6A — ValleyCliffs, Persistent Lava & Real Time-Stop', () => {
  it('encloses the meadow with physical mountain cliffs and slides player feet cleanly along them', () => {
    const scene = new THREE.Scene();
    const cliffs = new ValleyCliffs(scene, () => 0, { playableRadius: 78, cliffCount: 24 });

    const inside = new THREE.Vector3(30, 0, 20);
    expect(cliffs.constrainFeet(inside)).toBe(false);

    const pastWall = new THREE.Vector3(120, 0, 0);
    expect(cliffs.constrainFeet(pastWall)).toBe(true);
    expect(Math.hypot(pastWall.x, pastWall.z)).toBeCloseTo(78, 2);

    cliffs.dispose();
  });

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

    zones.step(10);
    expect(zones.count).toBe(1);
    expect(zones.sampleFieldAt({ x: 1, y: 0.5, z: 0 }).ignite).toBe(true);
  });

  it('freezes flying spells dead in mid-air inside a real TIME_STOP dome and resumes when expired', () => {
    const engine = createCoreSpellEngine();
    const zones = new WorldZoneManager();
    const sim = new SpellSimulation(engine);

    const fire = engine.compile({ elements: ['FIRE'], modifiers: [], sourceMode: 'INCANTATION' });
    const spellEnt = sim.spawnSpell(fire, { x: 0, y: 3, z: 0 }, { x: 1, y: 0, z: 0 })!;

    const timeStop = engine.compile({ elements: ['TIME', 'TIME'], modifiers: [], sourceMode: 'SEAL_WEAVING' });
    zones.spawnFromBlueprint(timeStop, { x: 0, y: 2, z: 0 });

    const frozenX = spellEnt.position.x;
    for (let i = 0; i < 15; i++) {
      sim.step(0.04, { isFrozenAt: (pos) => zones.isPositionFrozen(pos) });
    }
    expect(spellEnt.position.x).toBe(frozenX);
    expect(spellEnt.customState['timeFrozen']).toBe(true);

    zones.step(20);
    sim.step(0.04, { isFrozenAt: (pos) => zones.isPositionFrozen(pos) });
    expect(spellEnt.position.x).toBeGreaterThan(frozenX);
  });
});

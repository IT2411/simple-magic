import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { SpellAudioEngine } from '../../src/core/audio/spell-audio';
import { SpellSimulation } from '../../src/core/simulation/spell-simulation';
import { createCoreSpellEngine } from '../../src/core/spell-engine/create-engine';
import { SpellVfxRenderer } from '../../src/core/vfx/spell-vfx-renderer';
import { type DestructibleWorldAdapter, SpellBridge } from '../../src/world/spell-bridge';

function createTestBridge(overrides: Partial<DestructibleWorldAdapter> = {}) {
  const engine = createCoreSpellEngine();
  const scene = new THREE.Scene();
  const sim = new SpellSimulation(engine, { qualityPreset: 'LOW' });
  const vfx = new SpellVfxRenderer(scene, 'LOW');
  const audio = new SpellAudioEngine();

  const world: DestructibleWorldAdapter = {
    getGroundHeight: () => 0,
    touchesDestructible: () => false,
    blast: vi.fn(),
    flatten: vi.fn(),
    heave: vi.fn(),
    orbit: vi.fn(),
    puff: vi.fn(),
    markGround: vi.fn(),
    igniteTrees: vi.fn(),
    blastTrees: vi.fn(),
    teleportCaster: vi.fn(),
    restoreWorldNear: vi.fn(),
    ...overrides,
  };

  const bridge = new SpellBridge({ sim, vfx, scene, audio, world });
  return { engine, bridge, world, vfx, audio };
}

describe('Sub-Phase 2.5B-2 — 10-Archetype Non-Orb SpellBridge & Living World VFX', () => {
  it('spawns Overgrowth Ring (EARTH+LIGHT), Soul Drain Ring (DARK+LIGHT), and Persistent Lava (FIRE+EARTH)', () => {
    const { engine, bridge, vfx } = createTestBridge();

    const overgrowth = engine.compile({ elements: ['EARTH', 'LIGHT'], modifiers: [], sourceMode: 'SEAL_WEAVING' });
    bridge.cast(overgrowth, { x: 0, y: 2, z: 10 }, { x: 0, y: -0.2, z: -1 });

    const drain = engine.compile({ elements: ['DARK', 'LIGHT'], modifiers: [], sourceMode: 'SEAL_WEAVING' });
    bridge.cast(drain, { x: 5, y: 2, z: 10 }, { x: 0, y: -0.2, z: -1 });

    const magma = engine.compile({ elements: ['FIRE', 'EARTH'], modifiers: [], sourceMode: 'INCANTATION' });
    bridge.cast(magma, { x: -5, y: 2, z: 10 }, { x: 0, y: -0.2, z: -1 });

    bridge.update(0.05, { x: 0, y: 1.6, z: 10 });

    const kinds = bridge.zones.list().map((z) => z.kind);
    expect(kinds).toContain('OVERGROWTH_RING');
    expect(kinds).toContain('DRAIN_RING');
    expect(kinds).toContain('LAVA_POOL');
    expect(bridge.zoneVfx.activeZoneVisualCount).toBeGreaterThanOrEqual(3);

    bridge.dispose();
    vfx.dispose();
  });

  it('fires full-length LIGHT+LIGHT Beam immediately with tree blast & ground scorch, and teleports on SPACE+LIGHT Blink', () => {
    const { engine, bridge, world, vfx } = createTestBridge();

    const beam = engine.compile({ elements: ['LIGHT', 'LIGHT'], modifiers: [], sourceMode: 'INCANTATION' });
    bridge.cast(beam, { x: 0, y: 2, z: 10 }, { x: 0, y: -0.1, z: -1 });
    expect(world.blast).toHaveBeenCalled();
    expect(world.blastTrees).toHaveBeenCalled();
    expect(bridge.zoneVfx.activeTransientCount).toBeGreaterThanOrEqual(1);

    const blink = engine.compile({ elements: ['SPACE', 'LIGHT'], modifiers: [], sourceMode: 'SEAL_WEAVING' });
    bridge.cast(blink, { x: 0, y: 2, z: 10 }, { x: 0, y: -0.2, z: -1 });
    expect(world.teleportCaster).toHaveBeenCalled();

    bridge.dispose();
    vfx.dispose();
  });

  it('activates real Time-Stop Dome and detects hasActiveTimeStop()', () => {
    const { engine, bridge, vfx } = createTestBridge();

    const timeStop = engine.compile({ elements: ['TIME', 'TIME'], modifiers: [], sourceMode: 'SEAL_WEAVING' });
    bridge.cast(timeStop, { x: 0, y: 2, z: 10 }, { x: 0, y: -0.2, z: -1 });
    bridge.update(0.05);

    expect(bridge.hasActiveTimeStop()).toBe(true);
    expect(bridge.zones.list()[0]?.kind).toBe('TIME_STOP_DOME');

    bridge.dispose();
    vfx.dispose();
  });
});

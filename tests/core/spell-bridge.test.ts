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
    igniteVolumetricFire: vi.fn(),
    quenchVolumetricFire: vi.fn(),
    fanVolumetricFire: vi.fn(),
    regrowMeadow: vi.fn(),
    frostRealTrees: vi.fn(),
    fireVolumetricBeam: vi.fn(),
    triggerVolumetricBlast: vi.fn(),
    triggerVolumetricHole: vi.fn(),
    triggerVolumetricTwister: vi.fn(),
    triggerVolumetricCleave: vi.fn(),
    spawnFxPuff: vi.fn(),
    teleportCaster: vi.fn(),
    restoreWorldNear: vi.fn(),
    ...overrides,
  };

  const bridge = new SpellBridge({ sim, vfx, scene, audio, world });
  return { engine, bridge, world, vfx, audio };
}

describe('Sub-Phase 2.6A — Real Small Magic Volumetric VFX SpellBridge', () => {
  it('routes FIRE+FIRE to volumetric blast + volumetric fire, DARK+DARK to hole, WIND+WIND to twister, SPACE+SPACE to cleave, LIGHT+LIGHT to beam', () => {
    const { engine, bridge, world, vfx } = createTestBridge();

    bridge.cast(engine.compile({ elements: ['FIRE'], modifiers: [], sourceMode: 'SEAL_WEAVING' }), { x: 0, y: 2, z: 10 }, { x: 0, y: -0.2, z: -1 });
    expect(world.triggerVolumetricBlast).toHaveBeenCalledTimes(1);
    expect(world.igniteVolumetricFire).toHaveBeenCalledTimes(1);

    bridge.cast(engine.compile({ elements: ['DARK'], modifiers: [], sourceMode: 'SEAL_WEAVING' }), { x: 0, y: 2, z: 10 }, { x: 0, y: -0.2, z: -1 });
    expect(world.triggerVolumetricHole).toHaveBeenCalledTimes(1);

    bridge.cast(engine.compile({ elements: ['WIND'], modifiers: [], sourceMode: 'SEAL_WEAVING' }), { x: 0, y: 2, z: 10 }, { x: 0, y: -0.2, z: -1 });
    expect(world.triggerVolumetricTwister).toHaveBeenCalledTimes(1);

    bridge.cast(engine.compile({ elements: ['SPACE'], modifiers: [], sourceMode: 'SEAL_WEAVING' }), { x: 0, y: 2, z: 10 }, { x: 0, y: -0.2, z: -1 });
    expect(world.triggerVolumetricCleave).toHaveBeenCalledTimes(1);

    bridge.cast(engine.compile({ elements: ['LIGHT'], modifiers: [], sourceMode: 'SEAL_WEAVING' }), { x: 0, y: 2, z: 10 }, { x: 0, y: -0.2, z: -1 });
    expect(world.fireVolumetricBeam).toHaveBeenCalledTimes(1);

    bridge.dispose();
    vfx.dispose();
  });

  it('regrows burnt meadow on EARTH+LIGHT Overgrowth Ring and quenches fire + frosts real trees on WATER+WIND Glacier Spires', () => {
    const { engine, bridge, world, vfx } = createTestBridge();

    bridge.cast(engine.compile({ elements: ['EARTH', 'LIGHT'], modifiers: [], sourceMode: 'SEAL_WEAVING' }), { x: 0, y: 2, z: 10 }, { x: 0, y: -0.2, z: -1 });
    expect(world.regrowMeadow).toHaveBeenCalledTimes(1);

    bridge.cast(engine.compile({ elements: ['WATER', 'WIND'], modifiers: [], sourceMode: 'SEAL_WEAVING' }), { x: 0, y: 2, z: 10 }, { x: 0, y: -0.2, z: -1 });
    expect(world.quenchVolumetricFire).toHaveBeenCalledTimes(1);
    expect(world.frostRealTrees).toHaveBeenCalledTimes(1);

    bridge.dispose();
    vfx.dispose();
  });
});

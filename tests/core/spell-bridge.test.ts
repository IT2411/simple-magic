import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { SpellAudioEngine } from '../../src/core/audio/spell-audio';
import { SpellSimulation } from '../../src/core/simulation/spell-simulation';
import { createCoreSpellEngine } from '../../src/core/spell-engine/create-engine';
import { SpellVfxRenderer } from '../../src/core/vfx/spell-vfx-renderer';
import { type DestructibleWorldAdapter, SpellBridge } from '../../src/world/spell-bridge';

describe('Sub-Phase 2.2B — Small Magic Destructible World SpellBridge', () => {
  it('routes EARTH impact to both ruin.blast and ruin.heave on destructible hits', () => {
    const engine = createCoreSpellEngine();
    const sim = new SpellSimulation(engine, { qualityPreset: 'LOW' });
    const vfx = new SpellVfxRenderer(new THREE.Scene(), 'LOW');
    const audio = new SpellAudioEngine();

    const blast = vi.fn();
    const heave = vi.fn();
    const orbit = vi.fn();
    const puff = vi.fn();

    const world: DestructibleWorldAdapter = {
      getGroundHeight: () => 0,
      touchesDestructible: () => true,
      blast,
      heave,
      orbit,
      puff,
    };

    const bridge = new SpellBridge({ sim, vfx, audio, world });
    const earth = engine.compile({
      elements: ['EARTH'],
      modifiers: [{ id: 'EXPAND', intensity: 1.2 }],
      sourceMode: 'INCANTATION',
    });

    bridge.cast(earth, { x: 0, y: 2, z: 5 }, { x: 0, y: 0, z: -1 });
    bridge.update(0.05);

    expect(blast).toHaveBeenCalledTimes(1);
    expect(heave).toHaveBeenCalledTimes(1);
    vfx.dispose();
  });

  it('routes VOID + COLLAPSE inward pull force directly to ruin.orbit', () => {
    const engine = createCoreSpellEngine();
    const sim = new SpellSimulation(engine, { qualityPreset: 'MEDIUM' });
    const vfx = new SpellVfxRenderer(new THREE.Scene(), 'MEDIUM');
    const audio = new SpellAudioEngine();

    const orbit = vi.fn();
    const world: DestructibleWorldAdapter = {
      getGroundHeight: () => 0,
      touchesDestructible: () => false,
      blast: vi.fn(),
      heave: vi.fn(),
      orbit,
      puff: vi.fn(),
    };

    const bridge = new SpellBridge({ sim, vfx, audio, world });
    const voidCollapse = engine.compile({
      elements: ['VOID'],
      modifiers: [{ id: 'COLLAPSE', intensity: 1.0 }],
      sourceMode: 'SEAL_WEAVING',
    });

    bridge.cast(voidCollapse, { x: 0, y: 5, z: 0 }, { x: 0, y: 0, z: -1 });
    bridge.update(0.04);

    expect(orbit).toHaveBeenCalled();
    vfx.dispose();
  });

  it('routes WIND impact to ruin.puff and triggers blast on FIRE+ICE mid-air reaction', () => {
    const engine = createCoreSpellEngine();
    const sim = new SpellSimulation(engine, { qualityPreset: 'MEDIUM' });
    const vfx = new SpellVfxRenderer(new THREE.Scene(), 'MEDIUM');
    const audio = new SpellAudioEngine();

    const blast = vi.fn();
    const puff = vi.fn();
    const world: DestructibleWorldAdapter = {
      getGroundHeight: () => 0,
      touchesDestructible: () => false,
      blast,
      heave: vi.fn(),
      orbit: vi.fn(),
      puff,
    };

    const bridge = new SpellBridge({ sim, vfx, audio, world });
    const fire = engine.compile({ elements: ['FIRE'], modifiers: [], sourceMode: 'INCANTATION' });
    const ice = engine.compile({ elements: ['ICE'], modifiers: [], sourceMode: 'INCANTATION' });

    bridge.cast(fire, { x: -0.4, y: 4, z: 0 }, { x: 1, y: 0, z: 0 });
    bridge.cast(ice, { x: 0.4, y: 4, z: 0 }, { x: -1, y: 0, z: 0 });

    const events = bridge.update(0.02);
    expect(events.some((e) => e.type === 'spell:reaction')).toBe(true);
    expect(blast).toHaveBeenCalled();

    const wind = engine.compile({ elements: ['WIND'], modifiers: [], sourceMode: 'INCANTATION' });
    bridge.cast(wind, { x: 0, y: 1.0, z: 0 }, { x: 0, y: -1, z: 0 });
    for (let i = 0; i < 10; i++) bridge.update(0.03);
    expect(puff).toHaveBeenCalled();

    vfx.dispose();
  });
});

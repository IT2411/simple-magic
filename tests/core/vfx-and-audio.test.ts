import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { SpellAudioEngine } from '../../src/core/audio/spell-audio';
import { SpellSimulation } from '../../src/core/simulation/spell-simulation';
import { createCoreSpellEngine } from '../../src/core/spell-engine/create-engine';
import { SpellVfxRenderer } from '../../src/core/vfx/spell-vfx-renderer';

describe('Sub-Phase 2.2A — Procedural Web Audio & Pooled Three.js VFX', () => {
  it('runs SpellAudioEngine safely in headless Node environments and respects mute/volume', () => {
    const engine = createCoreSpellEngine();
    const audio = new SpellAudioEngine();
    const spell = engine.compile({
      elements: ['FIRE', 'ICE'],
      modifiers: [{ id: 'ROTATE', intensity: 1.0 }],
      sourceMode: 'INCANTATION',
    });

    audio.setVolume(0.6);
    expect(audio.volume).toBe(0.6);
    audio.setMuted(true);
    expect(audio.isMuted).toBe(true);
    audio.setMuted(false);

    expect(() => {
      audio.unlock();
      audio.playSealChime(0);
      audio.playSealChime(3);
      audio.playSpellCast(spell);
      audio.playSpellImpact(spell, 30);
      audio.playReaction();
      audio.playBlinkDash();
      audio.dispose();
    }).not.toThrow();
  });

  it('syncs Three.js spell visuals, impact bursts, and quality budgets cleanly', () => {
    const engine = createCoreSpellEngine();
    const sim = new SpellSimulation(engine, { qualityPreset: 'LOW' });
    const scene = new THREE.Scene();
    const vfx = new SpellVfxRenderer(scene, 'LOW');

    expect(vfx.maxParticles).toBe(300);

    const spell = engine.compile({
      elements: ['FIRE', 'EARTH'],
      modifiers: [{ id: 'EXPAND', intensity: 1.2 }],
      sourceMode: 'INCANTATION',
    });

    sim.spawnSpell(spell, { x: 0, y: 1.5, z: 0 }, { x: 0, y: -1, z: -1 });
    vfx.sync(sim.listEntities(), sim.drainEvents(), 0.05);
    expect(vfx.activeVisualCount).toBe(1);

    // Advance until impact with ground
    for (let i = 0; i < 25; i++) {
      sim.step(0.03);
      vfx.sync(sim.listEntities(), sim.drainEvents(), 0.03);
    }

    expect(vfx.activeVisualCount).toBe(0);
    expect(vfx.activeParticleCount).toBeGreaterThan(0);

    // Upgrade preset dynamically without leaking
    vfx.setQualityPreset('HIGH');
    expect(vfx.maxParticles).toBe(2000);

    vfx.dispose();
  });
});

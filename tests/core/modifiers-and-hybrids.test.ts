import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CORE_HYBRIDS, registerCoreHybrids } from '../../src/content/hybrids';
import { CORE_MODIFIERS, registerCoreModifiers } from '../../src/content/modifiers';
import { vec3Length } from '../../src/core/math/vec3';
import { HybridRegistry } from '../../src/core/registries/hybrid-registry';
import { ModifierRegistry } from '../../src/core/registries/modifier-registry';
import type {
  CompiledSpellStats,
  SimulationWorldContext,
  SpellBlueprint,
  SpellEntityState,
} from '../../src/core/types';

function createBaseStats(): CompiledSpellStats {
  return {
    speed: 28,
    radius: 0.65,
    mass: 1,
    damage: 20,
    lifetime: 4,
    gravityScale: 0,
    forceImpulse: 18,
    angularVelocity: 0,
    projectileCount: 1,
    homingStrength: 0,
    pierceCount: 0,
    bounceCount: 0,
    shatterCount: 0,
    delaySeconds: 0,
    pullForce: 0,
    absorbRadius: 0,
    phaseDuration: 0, healAmount: 0, drainAmount: 0, liftImpulse: 0,
  };
}

function createMockEntity(stats: CompiledSpellStats): SpellEntityState {
  const blueprint: SpellBlueprint = {
    id: 'test-spell',
    displayName: 'Test Fire',
    elements: ['FIRE', 'FIRE'],
    originalElements: ['FIRE', 'FIRE'],
    matrixEntryId: 'INFERNO_NOVA',
    archetype: 'NOVA',
    vitalityMode: 'DAMAGE',
    fusionId: 'INFERNO_NOVA',
    axes: { scale: 0, speed: 0, spin: 0, homing: 0, radialForce: 0, liftForce: 0, multiplicity: 0, fragmentation: 0, penetration: 0, bounciness: 0, delay: 0, duration: 0, vitalityShift: 0, shielding: 0, mobility: 0, polarityFlip: 0 },
    modifiers: [],
    hybrids: [],
    stats,
    vfx: {
      primaryColor: '#FF5722',
      secondaryColor: '#FFAB00',
      coreColor: '#FFF3E0',
      emissiveIntensity: 2,
      shaderPreset: 'flame_noise',
      particlePreset: 'fire_embers',
      distortionStrength: 0.3,
    },
    audio: {
      baseFrequencyHz: 180,
      waveform: 'sawtooth',
      filterCutoffHz: 1400,
      attackMs: 20,
      decayMs: 350,
    },
    tags: ['BURNING'],
    seed: 42,
    warnings: [],
  };

  return {
    entityId: 'entity-1',
    blueprint,
    position: { x: 0, y: 1, z: 0 },
    velocity: { x: 0, y: 0, z: -20 },
    radius: stats.radius,
    age: 0,
    maxLifetime: stats.lifetime,
    remainingPierces: stats.pierceCount,
    remainingBounces: stats.bounceCount,
    phaseRemaining: stats.phaseDuration,
    isDelayed: false,
    isAlive: true,
    customState: {},
  };
}

describe('Sub-Phase 1.3 — Modifiers, Hybrids & Lifecycle Hooks', () => {
  let modifierRegistry: ModifierRegistry;
  let hybridRegistry: HybridRegistry;

  beforeEach(() => {
    modifierRegistry = new ModifierRegistry();
    hybridRegistry = new HybridRegistry();
    registerCoreModifiers(modifierRegistry);
    registerCoreHybrids(hybridRegistry);
  });

  it('registers all 14 core modifiers with unique IDs and unique keyboard defaults', () => {
    const mods = modifierRegistry.list();
    expect(mods).toHaveLength(14);
    expect(new Set(mods.map((m) => m.id)).size).toBe(14);
    expect(new Set(mods.map((m) => m.defaultKey.toUpperCase())).size).toBe(14);
  });

  it('matches SRS progressive unlock stage distribution exactly', () => {
    expect(modifierRegistry.listByUnlockStage('APPRENTICE').map((m) => m.id)).toEqual(
      expect.arrayContaining(['EXPAND', 'COLLAPSE', 'ACCELERATE', 'SLOW', 'INVERT'])
    );
    expect(modifierRegistry.listByUnlockStage('ADEPT').map((m) => m.id)).toEqual(
      expect.arrayContaining(['MULTIPLY', 'SEEK', 'PIERCE'])
    );
    expect(modifierRegistry.listByUnlockStage('CONJURER').map((m) => m.id)).toEqual(
      expect.arrayContaining(['ROTATE', 'SHATTER', 'DELAY'])
    );
    expect(modifierRegistry.listByUnlockStage('ARCHMAGE').map((m) => m.id)).toEqual(
      expect.arrayContaining(['ABSORB', 'REBOUND', 'PHASE'])
    );
  });

  it('sorts modifiers deterministically by executionPriority', () => {
    const sorted = modifierRegistry.sortByPriority([
      { id: 'PHASE', intensity: 1 },
      { id: 'INVERT', intensity: 1 },
      { id: 'ROTATE', intensity: 1 },
      { id: 'EXPAND', intensity: 1 },
    ]);
    expect(sorted.map((m) => m.id)).toEqual(['INVERT', 'EXPAND', 'ROTATE', 'PHASE']);
  });

  it('detects all 5 opposing-pair hybrids regardless of modifier order', () => {
    expect(hybridRegistry.list()).toHaveLength(CORE_HYBRIDS.length);
    expect(hybridRegistry.detectHybrids(['COLLAPSE', 'EXPAND']).map((h) => h.id)).toEqual([
      'PULSING_IMPLOSION',
    ]);
    expect(hybridRegistry.detectHybrids(['SLOW', 'ACCELERATE']).map((h) => h.id)).toEqual([
      'TEMPORAL_SURGE',
    ]);
    expect(hybridRegistry.detectHybrids(['REBOUND', 'PIERCE']).map((h) => h.id)).toEqual([
      'RICOCHET_SHRED',
    ]);
    expect(hybridRegistry.detectHybrids(['SHATTER', 'PIERCE']).map((h) => h.id)).toEqual([
      'BURROW_BURST',
    ]);
    expect(hybridRegistry.detectHybrids(['MULTIPLY', 'ABSORB']).map((h) => h.id)).toEqual([
      'SWARM_SIPHON',
    ]);
  });

  it('executes ROTATE, SEEK, REBOUND, DELAY, and SHATTER hooks cleanly in headless simulation', () => {
    const spawnChildSpell = vi.fn();
    const applyRadialForce = vi.fn();
    const emitEvent = vi.fn();
    const world: SimulationWorldContext = {
      time: 0,
      findNearestTarget: () => ({ x: 10, y: 1, z: -10 }),
      spawnChildSpell,
      applyRadialForce,
      emitEvent,
    };

    // 1. ROTATE curves velocity around Y axis
    const stats = createBaseStats();
    const tags = new Set<string>();
    const rotate = modifierRegistry.getOrThrow('ROTATE');
    rotate.onCompile?.(stats, tags, 1.0);
    const entity = createMockEntity(stats);
    rotate.onTick?.(entity, 0.2, world, 1.0);
    expect(entity.velocity.x).not.toBe(0);

    // 2. SEEK steers toward target at (+10, 1, -10)
    const seekStats = createBaseStats();
    const seek = modifierRegistry.getOrThrow('SEEK');
    seek.onCompile?.(seekStats, new Set(), 1.0);
    const seekEntity = createMockEntity(seekStats);
    seek.onTick?.(seekEntity, 0.1, world, 1.0);
    expect(seekEntity.velocity.x).toBeGreaterThan(0);

    // 3. REBOUND reflects velocity across a Z wall normal
    const reboundStats = createBaseStats();
    const rebound = modifierRegistry.getOrThrow('REBOUND');
    rebound.onCompile?.(reboundStats, new Set(), 1.0);
    const reboundEntity = createMockEntity(reboundStats);
    rebound.onCollide?.(
      reboundEntity,
      {
        targetId: 'wall-1',
        targetKind: 'TERRAIN',
        point: { x: 0, y: 1, z: -5 },
        normal: { x: 0, y: 0, z: 1 },
        tags: [],
      },
      world,
      1.0
    );
    expect(reboundEntity.velocity.z).toBeGreaterThan(0);
    expect(reboundEntity.remainingBounces).toBe(2);

    // 4. DELAY holds velocity until delaySeconds elapses
    const delayStats = createBaseStats();
    const delay = modifierRegistry.getOrThrow('DELAY');
    delay.onCompile?.(delayStats, new Set(), 1.0);
    const delayEntity = createMockEntity(delayStats);
    delay.onSpawn?.(delayEntity, world, 1.0);
    expect(delayEntity.isDelayed).toBe(true);
    expect(vec3Length(delayEntity.velocity)).toBe(0);
    delayEntity.age = 1.0;
    delay.onTick?.(delayEntity, 0.05, world, 1.0);
    expect(delayEntity.isDelayed).toBe(false);
    expect(delayEntity.velocity.z).toBe(-20);

    // 5. SHATTER spawns fragments once on expire
    const shatterStats = createBaseStats();
    const shatter = modifierRegistry.getOrThrow('SHATTER');
    shatter.onCompile?.(shatterStats, new Set(), 1.0);
    const shatterEntity = createMockEntity(shatterStats);
    shatter.onExpire?.(shatterEntity, world, 1.0);
    expect(spawnChildSpell).toHaveBeenCalledTimes(4);
  });

  it('executes TEMPORAL_SURGE and PULSING_IMPLOSION hybrid behaviours deterministically', () => {
    const applyRadialForce = vi.fn();
    const emitEvent = vi.fn();
    const world: SimulationWorldContext = {
      time: 1,
      findNearestTarget: () => null,
      spawnChildSpell: vi.fn(),
      applyRadialForce,
      emitEvent,
    };

    const surge = hybridRegistry.getById('TEMPORAL_SURGE');
    expect(surge).toBeDefined();
    const surgeEntity = createMockEntity(createBaseStats());
    surgeEntity.age = 0.7;
    surge?.onTick?.(surgeEntity, 0.05, world, 1.0);
    expect(vec3Length(surgeEntity.velocity)).toBeCloseTo(44, 1);
    expect(emitEvent).toHaveBeenCalledWith('hybrid:temporal_surge', {
      entityId: 'entity-1',
    });

    const implosion = hybridRegistry.getById('PULSING_IMPLOSION');
    expect(implosion).toBeDefined();
    const pulseEntity = createMockEntity(createBaseStats());
    pulseEntity.age = Math.PI / 5 / 2; // sin = +1 (expansion phase)
    implosion?.onTick?.(pulseEntity, 0.05, world, 1.0);
    expect(applyRadialForce).toHaveBeenLastCalledWith(
      pulseEntity.position,
      expect.any(Number),
      18
    );

    pulseEntity.age = (3 * Math.PI) / 5 / 2; // sin = -1 (collapse phase)
    implosion?.onTick?.(pulseEntity, 0.05, world, 1.0);
    expect(applyRadialForce).toHaveBeenLastCalledWith(
      pulseEntity.position,
      expect.any(Number),
      -36
    );
  });

  it('ensures every core modifier list entry is registered', () => {
    for (const def of CORE_MODIFIERS) {
      expect(modifierRegistry.has(def.id)).toBe(true);
    }
  });
});

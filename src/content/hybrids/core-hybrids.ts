import { vec3Clone, vec3Reflect, vec3RotateY, vec3Scale } from '../../core/math/vec3';
import type { HybridDefinition } from '../../core/types';

export const CORE_HYBRIDS: readonly HybridDefinition[] = [
  {
    id: 'PULSING_IMPLOSION',
    displayName: 'Pulsing Implosion',
    pair: ['EXPAND', 'COLLAPSE'],
    bonusTags: ['HYBRID_PULSING', 'SHOCKWAVE_PULL'],
    description:
      'Balances EXPAND + COLLAPSE: swells outward to capture debris, then violently collapses inward.',
    onCompile(stats, tags, intensity) {
      stats.radius *= 1.25;
      stats.pullForce += 20 * intensity;
      tags.add('PULSING_IMPLOSION');
    },
    onTick(entity, _dt, world, intensity) {
      if (entity.isDelayed) return;
      const phase = Math.sin(entity.age * 5.0);
      const baseRadius = entity.blueprint.stats.radius;
      entity.radius = baseRadius * (1 + 0.35 * phase);
      // Outward push on expansion peak, heavy inward pull on collapse trough
      const pulseForce = phase >= 0 ? 18 * intensity : -36 * intensity;
      world.applyRadialForce(entity.position, entity.radius * 4, pulseForce);
    },
  },
  {
    id: 'TEMPORAL_SURGE',
    displayName: 'Temporal Surge',
    pair: ['ACCELERATE', 'SLOW'],
    bonusTags: ['HYBRID_SURGE', 'SNAP_BURST'],
    description:
      'Balances ACCELERATE + SLOW: glides slowly to charge energy, then snaps into a hyper-speed burst.',
    onCompile(stats, tags, intensity) {
      stats.damage *= 1 + 0.2 * intensity;
      tags.add('TEMPORAL_SURGE');
    },
    onTick(entity, _dt, world, intensity) {
      if (entity.isDelayed) return;
      if (entity.age >= 0.65 && entity.customState['surgeTriggered'] !== true) {
        entity.customState['surgeTriggered'] = true;
        entity.velocity = vec3Scale(entity.velocity, 2.2 * intensity);
        world.emitEvent('hybrid:temporal_surge', { entityId: entity.entityId });
      }
    },
  },
  {
    id: 'RICOCHET_SHRED',
    displayName: 'Ricochet Shred',
    pair: ['PIERCE', 'REBOUND'],
    bonusTags: ['HYBRID_RICOCHET', 'ARMOR_SHRED'],
    description:
      'Balances PIERCE + REBOUND: tears straight through destructible structures while ricocheting off heavy terrain.',
    onCompile(stats, tags) {
      stats.pierceCount = Math.max(stats.pierceCount, 2);
      stats.bounceCount = Math.max(stats.bounceCount, 2);
      tags.add('RICOCHET_SHRED');
    },
    onCollide(entity, hit, world) {
      if (hit.targetKind === 'TERRAIN' && entity.remainingBounces > 0) {
        entity.remainingBounces -= 1;
        entity.velocity = vec3Reflect(entity.velocity, hit.normal);
        world.emitEvent('hybrid:ricochet_bounce', { entityId: entity.entityId });
      } else if (hit.targetKind === 'DESTRUCTIBLE' && entity.remainingPierces > 0) {
        entity.remainingPierces -= 1;
        world.emitEvent('hybrid:ricochet_shred', {
          entityId: entity.entityId,
          targetId: hit.targetId,
        });
      }
    },
  },
  {
    id: 'BURROW_BURST',
    displayName: 'Burrow Burst',
    pair: ['PIERCE', 'SHATTER'],
    bonusTags: ['HYBRID_BURROW', 'INTERNAL_FRACTURE'],
    description:
      'Balances PIERCE + SHATTER: burrows inside structures before shattering them from the inside out.',
    onCompile(stats, tags, intensity) {
      stats.shatterCount = Math.max(stats.shatterCount, Math.round(5 * intensity));
      stats.forceImpulse *= 1.3;
      tags.add('BURROW_BURST');
    },
    onCollide(entity, hit, world) {
      if (hit.targetKind === 'DESTRUCTIBLE') {
        entity.customState['burrowed'] = true;
        world.emitEvent('hybrid:burrow_detonate', {
          entityId: entity.entityId,
          targetId: hit.targetId,
        });
      }
    },
  },
  {
    id: 'SWARM_SIPHON',
    displayName: 'Swarm Siphon',
    pair: ['ABSORB', 'MULTIPLY'],
    bonusTags: ['HYBRID_SWARM', 'ENERGY_CLONE'],
    description:
      'Balances ABSORB + MULTIPLY: siphoned magical energy splits off into orbiting mini-spells.',
    onCompile(stats, tags) {
      stats.absorbRadius = Math.max(stats.absorbRadius, 4.0);
      tags.add('SWARM_SIPHON');
    },
    onCollide(entity, hit, world) {
      if (hit.targetKind !== 'SPELL') return;
      if (entity.customState['isChild'] === true) return;
      world.spawnChildSpell(entity, {
        position: vec3Clone(entity.position),
        velocity: vec3RotateY(entity.velocity, 0.45),
        radius: Math.max(0.25, entity.radius * 0.5),
        customState: { isChild: true },
      });
      world.emitEvent('hybrid:swarm_siphon_spawn', { entityId: entity.entityId });
    },
  },
];

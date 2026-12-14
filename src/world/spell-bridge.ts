import * as THREE from 'three';
import type { SpellAudioEngine } from '../core/audio/spell-audio';
import type {
  SimulationEvent,
  SpellSimulation,
  WorldCollisionQuery,
} from '../core/simulation/spell-simulation';
import { WorldZoneManager } from '../core/simulation/world-zones';
import type { QualityPreset, SpellBlueprint, Vec3 } from '../core/types';
import type { SpellVfxRenderer } from '../core/vfx/spell-vfx-renderer';
import { WorldZoneVfxRenderer } from '../core/vfx/world-zone-vfx-renderer';

export interface DestructibleWorldAdapter {
  getGroundHeight(x: number, z: number): number;
  touchesDestructible(point: THREE.Vector3, radius: number): boolean;
  blast(point: THREE.Vector3, radius: number, power: number): void;
  flatten(point: THREE.Vector3, radius: number): void;
  heave(x: number, z: number, radius: number, power: number): void;
  orbit(center: THREE.Vector3, reach: number, radius: number, dt: number): void;
  puff(point: THREE.Vector3, radius: number, speed: number): void;
  markGround?(x: number, z: number, radius: number, kind: 'SCORCH' | 'FROST'): void;
  // Real Small Magic volumetric VFX & living meadow hooks!
  igniteVolumetricFire?(x: number, z: number, radius: number, strength?: number): void;
  quenchVolumetricFire?(x: number, z: number, radius: number): void;
  fanVolumetricFire?(x: number, z: number, dx: number, dz: number, wide: number): void;
  regrowMeadow?(x: number, z: number, radius: number): void;
  frostRealTrees?(center: Vec3, radius: number): void;
  fireVolumetricBeam?(origin: Vec3, target: Vec3, blueprint: SpellBlueprint): void;
  triggerVolumetricBlast?(point: Vec3): void;
  triggerVolumetricHole?(point: Vec3): void;
  triggerVolumetricTwister?(point: Vec3): void;
  triggerVolumetricCleave?(origin: Vec3, direction: Vec3): void;
  spawnFxPuff?(point: Vec3, colorHex: string, count: number, lift?: number): void;
  teleportCaster?(destination: Vec3): void;
  restoreWorldNear?(center: Vec3, radius: number): void;
  findNearestTarget?(origin: Vec3, maxRange: number): Vec3 | null;
}

export class SpellBridge {
  public readonly zones: WorldZoneManager;
  public readonly zoneVfx: WorldZoneVfxRenderer;
  private readonly sim: SpellSimulation;
  private readonly vfx: SpellVfxRenderer;
  private readonly audio: SpellAudioEngine;
  private readonly world: DestructibleWorldAdapter;
  private readonly scratchPoint = new THREE.Vector3();
  private readonly scratchUp = new THREE.Vector3(0, 1, 0);
  private readonly blueprintsByEntity = new Map<string, SpellBlueprint>();
  private rainCooldown = 0;

  public constructor(params: {
    sim: SpellSimulation;
    vfx: SpellVfxRenderer;
    scene: THREE.Scene;
    audio: SpellAudioEngine;
    world: DestructibleWorldAdapter;
  }) {
    this.sim = params.sim;
    this.vfx = params.vfx;
    this.audio = params.audio;
    this.world = params.world;
    this.zones = new WorldZoneManager(24);
    this.zoneVfx = new WorldZoneVfxRenderer(params.scene);
  }

  public get activeSpellCount(): number {
    return this.sim.activeCount + this.zones.count;
  }

  public hasActiveTimeStop(): boolean {
    return this.zones.list().some((z) => z.kind === 'TIME_STOP_DOME');
  }

  public setQualityPreset(preset: QualityPreset): void {
    this.sim.setQualityPreset(preset);
    this.vfx.setQualityPreset(preset);
  }

  /**
   * Dispatches every spell across Small Magic's REAL volumetric GLSL VFX engines + persistent world zones!
   */
  public cast(blueprint: SpellBlueprint, origin: Vec3, direction: Vec3): void {
    this.audio.playSpellCast(blueprint);
    const targetPoint = this.traceAimPoint(origin, direction, 54);
    const groundPt: Vec3 = {
      x: targetPoint.x,
      y: this.world.getGroundHeight(targetPoint.x, targetPoint.z),
      z: targetPoint.z,
    };

    const isFiery =
      blueprint.tags.includes('BURNING') ||
      blueprint.tags.includes('HEAT') ||
      blueprint.tags.includes('MOLTEN');
    const isWaterOrIce =
      blueprint.tags.includes('WET') ||
      blueprint.tags.includes('FROZEN') ||
      blueprint.tags.includes('COLD');
    const isWind = blueprint.tags.includes('AERIAL') || blueprint.tags.includes('PUSH');

    switch (blueprint.archetype) {
      case 'BLINK': {
        this.zoneVfx.spawnNovaOrBlink(origin, blueprint, 'BLINK');
        this.world.teleportCaster?.(groundPt);
        this.zoneVfx.spawnNovaOrBlink(groundPt, blueprint, 'BLINK');
        this.world.spawnFxPuff?.(groundPt, blueprint.vfx.primaryColor, 14, 2.2);
        this.audio.playBlinkDash();
        return;
      }

      case 'BEAM': {
        this.world.fireVolumetricBeam?.(origin, targetPoint, blueprint);
        this.scratchPoint.set(targetPoint.x, targetPoint.y, targetPoint.z);
        const power = Math.max(12, Math.abs(blueprint.stats.forceImpulse) * 0.75);
        this.world.blast(this.scratchPoint, Math.max(2.6, blueprint.stats.radius * 2.8), power);
        this.world.flatten(this.scratchPoint, blueprint.stats.radius * 3.0);
        if (isFiery) {
          this.world.igniteVolumetricFire?.(targetPoint.x, targetPoint.z, 3.8, 0.9);
          this.world.markGround?.(targetPoint.x, targetPoint.z, 3.6, 'SCORCH');
        }
        this.world.spawnFxPuff?.(targetPoint, blueprint.vfx.primaryColor, 16, 2.8);
        this.audio.playSpellImpact(blueprint, power);
        return;
      }

      case 'SLASH': {
        this.world.triggerVolumetricCleave?.(origin, direction);
        if (isFiery) {
          this.world.igniteVolumetricFire?.(groundPt.x, groundPt.z, 4.0, 0.8);
        }
        this.spawnProjectileCarrier(blueprint, origin, direction);
        return;
      }

      case 'SINGULARITY': {
        const holePt = { x: groundPt.x, y: groundPt.y + 3.4, z: groundPt.z };
        this.world.triggerVolumetricHole?.(holePt);
        this.zones.spawnFromBlueprint(blueprint, holePt);
        return;
      }

      case 'TWISTER': {
        if (isFiery) {
          // Pre-ignite meadow under twister so Small Magic's twister automatically becomes a Firestorm Cyclone!
          this.world.igniteVolumetricFire?.(groundPt.x, groundPt.z, 4.5, 1.0);
        }
        this.world.triggerVolumetricTwister?.(groundPt);
        this.zones.spawnFromBlueprint(blueprint, groundPt);
        return;
      }

      case 'NOVA': {
        this.world.triggerVolumetricBlast?.(groundPt);
        this.zoneVfx.spawnNovaOrBlink(groundPt, blueprint, 'NOVA');
        const blastR = Math.max(4.8, blueprint.stats.radius * 4.0);
        if (isFiery) {
          this.world.igniteVolumetricFire?.(groundPt.x, groundPt.z, blastR, 1.0);
          this.world.markGround?.(groundPt.x, groundPt.z, blastR * 0.9, 'SCORCH');
        }
        this.zones.spawnFromBlueprint(blueprint, groundPt);
        return;
      }

      case 'WAVE': {
        this.zoneVfx.spawnWave(origin, direction, blueprint, (x, z) =>
          this.world.getGroundHeight(x, z)
        );
        if (isWaterOrIce) {
          this.world.quenchVolumetricFire?.(groundPt.x, groundPt.z, 6.0);
          this.world.markGround?.(groundPt.x, groundPt.z, 4.5, 'FROST');
        }
        if (isWind) {
          this.world.fanVolumetricFire?.(origin.x, origin.z, direction.x, direction.z, 6.0);
        }
        if (blueprint.tags.includes('MOLTEN')) {
          this.zones.spawnFromBlueprint(blueprint, groundPt);
          this.world.igniteVolumetricFire?.(groundPt.x, groundPt.z, 4.2, 1.0);
        }
        this.spawnProjectileCarrier(blueprint, origin, direction);
        return;
      }

      case 'RING_AOE':
      case 'DOME':
      case 'WALL':
      case 'RAIN': {
        const zone = this.zones.spawnFromBlueprint(blueprint, groundPt);
        const r = zone?.radius ?? 5.0;

        if (blueprint.archetype === 'WALL') {
          this.world.heave(groundPt.x, groundPt.z, 4.0, 1.5);
        }
        if (blueprint.tags.includes('VINES') || blueprint.vitalityMode === 'HEAL' || blueprint.vitalityMode === 'RESTORE') {
          this.world.regrowMeadow?.(groundPt.x, groundPt.z, r * 1.4);
          this.world.spawnFxPuff?.(groundPt, blueprint.vfx.primaryColor, 20, 3.0);
        }
        if (blueprint.vitalityMode === 'RESTORE') {
          this.world.restoreWorldNear?.(groundPt, r);
        }
        if (isFiery) {
          this.world.igniteVolumetricFire?.(groundPt.x, groundPt.z, r, 0.9);
          this.world.markGround?.(groundPt.x, groundPt.z, r * 0.85, 'SCORCH');
        }
        if (isWaterOrIce) {
          this.world.quenchVolumetricFire?.(groundPt.x, groundPt.z, r * 1.2);
          this.world.frostRealTrees?.(groundPt, r * 1.4);
          this.world.markGround?.(groundPt.x, groundPt.z, r * 0.9, 'FROST');
        }
        return;
      }
    }
  }

  public update(dt: number, casterPos?: Vec3): SimulationEvent[] {
    this.sim.step(dt, this.buildCollisionQuery());

    const expiredZones = this.zones.step(dt);
    for (const expired of expiredZones) {
      if (expired.kind === 'TIME_STOP_DOME') {
        this.zoneVfx.spawnNovaOrBlink(expired.position, expired.blueprint, 'NOVA');
        this.audio.playReaction();
      }
    }

    // Persistent Lava continuously fuels real volumetric flames; Sky Rift rains meteors/starlight!
    this.rainCooldown = Math.max(0, this.rainCooldown - dt);
    for (const zone of this.zones.list()) {
      if (zone.kind === 'LAVA_POOL' && Math.random() < dt * 2.5) {
        this.world.igniteVolumetricFire?.(zone.position.x, zone.position.z, zone.radius * 0.9, 0.5);
      } else if (zone.kind === 'OVERGROWTH_RING' || zone.kind === 'HEAL_RING') {
        if (Math.random() < dt * 4) {
          this.world.spawnFxPuff?.(zone.position, zone.blueprint.vfx.primaryColor, 2, 2.4);
        }
      } else if (zone.kind === 'GEYSER_RING') {
        this.scratchPoint.set(zone.position.x, zone.position.y, zone.position.z);
        this.world.puff(this.scratchPoint, zone.radius, 20);
        if (Math.random() < dt * 8) {
          this.world.spawnFxPuff?.(zone.position, '#E1F5FE', 3, 6.5);
        }
      } else if (zone.kind === 'SKY_RIFT' && this.rainCooldown <= 0) {
        this.rainCooldown = 0.34;
        const rx = zone.position.x + (Math.random() - 0.5) * zone.radius * 1.4;
        const rz = zone.position.z + (Math.random() - 0.5) * zone.radius * 1.4;
        this.spawnProjectileCarrier(
          zone.blueprint,
          { x: rx, y: zone.position.y - 0.5, z: rz },
          { x: (Math.random() - 0.5) * 0.15, y: -1, z: (Math.random() - 0.5) * 0.15 }
        );
      }
    }

    const entities = this.sim.listEntities();
    const events = this.sim.drainEvents();
    const forces = this.sim.drainRadialForces();

    for (const entity of entities) {
      if (!this.blueprintsByEntity.has(entity.entityId)) {
        this.blueprintsByEntity.set(entity.entityId, entity.blueprint);
      }
    }

    for (const force of forces) {
      this.scratchPoint.set(force.origin.x, force.origin.y, force.origin.z);
      if (force.strength < -2) {
        this.world.orbit(
          this.scratchPoint,
          Math.max(4, force.radius * 1.4),
          Math.max(1.5, force.radius * 0.5),
          dt
        );
      } else if (force.strength > 4) {
        this.world.puff(this.scratchPoint, force.radius * 1.5, Math.min(28, force.strength * 0.7));
      }
    }

    for (const evt of events) {
      if (evt.type === 'spell:impact') {
        this.handleImpactEvent(evt);
      } else if (evt.type === 'spell:reaction') {
        this.handleReactionEvent(evt);
      }
    }

    this.vfx.sync(entities, events, dt);
    this.zoneVfx.sync(this.zones.list(), dt, casterPos);

    const aliveIds = new Set(entities.map((e) => e.entityId));
    for (const id of this.blueprintsByEntity.keys()) {
      if (!aliveIds.has(id)) {
        this.blueprintsByEntity.delete(id);
      }
    }

    return events;
  }

  public clear(): void {
    this.sim.clear();
    this.zones.clear();
    this.zoneVfx.clear();
    this.blueprintsByEntity.clear();
  }

  public dispose(): void {
    this.clear();
    this.zoneVfx.dispose();
  }

  private spawnProjectileCarrier(blueprint: SpellBlueprint, origin: Vec3, direction: Vec3): void {
    const entity = this.sim.spawnSpell(blueprint, origin, direction, this.buildCollisionQuery());
    if (entity) {
      this.blueprintsByEntity.set(entity.entityId, blueprint);
    }
  }

  private traceAimPoint(origin: Vec3, direction: Vec3, maxDist: number): Vec3 {
    const len = Math.hypot(direction.x, direction.y, direction.z) || 1;
    const dx = direction.x / len;
    const dy = direction.y / len;
    const dz = direction.z / len;

    for (let dist = 3.5; dist <= maxDist; dist += 1.1) {
      const px = origin.x + dx * dist;
      const py = origin.y + dy * dist;
      const pz = origin.z + dz * dist;

      this.scratchPoint.set(px, py, pz);
      if (this.world.touchesDestructible(this.scratchPoint, 0.7)) {
        return { x: px, y: py, z: pz };
      }
      const gy = this.world.getGroundHeight(px, pz);
      if (py <= gy + 0.25) {
        return { x: px, y: gy, z: pz };
      }
    }

    const fx = origin.x + dx * 18;
    const fz = origin.z + dz * 18;
    return { x: fx, y: this.world.getGroundHeight(fx, fz), z: fz };
  }

  private buildCollisionQuery(): WorldCollisionQuery {
    return {
      getGroundHeight: (x, z) => this.world.getGroundHeight(x, z),
      isFrozenAt: (pos) => this.zones.isPositionFrozen(pos),
      raycastHit: (_from, to, radius) => {
        this.scratchPoint.set(to.x, to.y, to.z);
        if (this.world.touchesDestructible(this.scratchPoint, Math.max(0.35, radius))) {
          return {
            targetId: 'hamlet_structure',
            targetKind: 'DESTRUCTIBLE',
            point: { x: to.x, y: to.y, z: to.z },
            normal: { x: this.scratchUp.x, y: this.scratchUp.y, z: this.scratchUp.z },
            tags: ['PHYSICAL', 'SOLID'],
          };
        }
        return null;
      },
      findNearestTarget: (origin, maxRange) =>
        this.world.findNearestTarget ? this.world.findNearestTarget(origin, maxRange) : null,
    };
  }

  private handleImpactEvent(evt: SimulationEvent): void {
    const point = evt.payload['point'] as Vec3 | undefined;
    const entityId = String(evt.payload['entityId'] ?? '');
    const radius = Number(evt.payload['radius'] ?? 0.9);
    const forceImpulse = Number(evt.payload['forceImpulse'] ?? 20);
    if (!point) return;

    const blueprint = this.blueprintsByEntity.get(entityId);
    this.scratchPoint.set(point.x, point.y, point.z);

    const blastRadius = Math.max(2.2, radius * 3.0);
    const blastPower = Math.max(6, Math.min(36, Math.abs(forceImpulse) * 0.58));
    const isFiery = Boolean(
      blueprint?.tags.includes('BURNING') ||
        blueprint?.tags.includes('HEAT') ||
        blueprint?.tags.includes('MOLTEN')
    );

    this.world.blast(this.scratchPoint, blastRadius, blastPower);
    this.world.flatten(this.scratchPoint, blastRadius * 1.6);

    if (blueprint) {
      if (blueprint.tags.includes('HEAVY') || blueprint.tags.includes('PHYSICAL')) {
        this.world.heave(point.x, point.z, blastRadius * 0.9, Math.min(2.2, blastPower / 10));
      }
      if (blueprint.tags.includes('AERIAL') || blueprint.tags.includes('PUSH')) {
        this.world.puff(this.scratchPoint, blastRadius * 2.2, 22);
      }
      if (isFiery) {
        this.world.igniteVolumetricFire?.(point.x, point.z, blastRadius, 0.9);
        this.world.markGround?.(point.x, point.z, blastRadius * 0.95, 'SCORCH');
        if (blueprint.tags.includes('MOLTEN')) {
          this.zones.spawnFromBlueprint(blueprint, point);
        }
      } else if (blueprint.tags.includes('FROZEN') || blueprint.tags.includes('COLD')) {
        this.world.quenchVolumetricFire?.(point.x, point.z, blastRadius * 1.2);
        this.world.frostRealTrees?.(point, blastRadius * 1.4);
        this.world.markGround?.(point.x, point.z, blastRadius * 0.95, 'FROST');
      }
      this.audio.playSpellImpact(blueprint, forceImpulse);
    }
  }

  private handleReactionEvent(evt: SimulationEvent): void {
    const point = evt.payload['point'] as Vec3 | undefined;
    const bonusDamage = Number(evt.payload['bonusDamage'] ?? 15);
    const radiusMultiplier = Number(evt.payload['radiusMultiplier'] ?? 1.5);
    if (!point) return;

    this.scratchPoint.set(point.x, point.y, point.z);
    const reactionRadius = 3.2 * radiusMultiplier;
    this.world.blast(this.scratchPoint, reactionRadius, bonusDamage * 0.85);
    this.world.flatten(this.scratchPoint, reactionRadius * 1.2);
    this.world.spawnFxPuff?.(point, '#FFF9C4', 18, 4.0);
    this.audio.playReaction();
  }
}

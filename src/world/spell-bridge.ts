import * as THREE from 'three';
import type { SpellAudioEngine } from '../core/audio/spell-audio';
import type {
  SimulationEvent,
  SpellSimulation,
  WorldCollisionQuery,
} from '../core/simulation/spell-simulation';
import type { QualityPreset, SpellBlueprint, Vec3 } from '../core/types';
import type { SpellVfxRenderer } from '../core/vfx/spell-vfx-renderer';

export interface DestructibleWorldAdapter {
  getGroundHeight(x: number, z: number): number;
  touchesDestructible(point: THREE.Vector3, radius: number): boolean;
  blast(point: THREE.Vector3, radius: number, power: number): void;
  flatten(point: THREE.Vector3, radius: number): void;
  heave(x: number, z: number, radius: number, power: number): void;
  orbit(center: THREE.Vector3, reach: number, radius: number, dt: number): void;
  puff(point: THREE.Vector3, radius: number, speed: number): void;
  markGround?(x: number, z: number, radius: number, kind: 'SCORCH' | 'FROST'): void;
  findNearestTarget?(origin: Vec3, maxRange: number): Vec3 | null;
}

export class SpellBridge {
  private readonly sim: SpellSimulation;
  private readonly vfx: SpellVfxRenderer;
  private readonly audio: SpellAudioEngine;
  private readonly world: DestructibleWorldAdapter;
  private readonly scratchPoint = new THREE.Vector3();
  private readonly scratchUp = new THREE.Vector3(0, 1, 0);
  private readonly blueprintsByEntity = new Map<string, SpellBlueprint>();

  public constructor(params: {
    sim: SpellSimulation;
    vfx: SpellVfxRenderer;
    audio: SpellAudioEngine;
    world: DestructibleWorldAdapter;
  }) {
    this.sim = params.sim;
    this.vfx = params.vfx;
    this.audio = params.audio;
    this.world = params.world;
  }

  public get activeSpellCount(): number {
    return this.sim.activeCount;
  }

  public setQualityPreset(preset: QualityPreset): void {
    this.sim.setQualityPreset(preset);
    this.vfx.setQualityPreset(preset);
  }

  public cast(blueprint: SpellBlueprint, origin: Vec3, direction: Vec3): void {
    const entity = this.sim.spawnSpell(blueprint, origin, direction, this.buildCollisionQuery());
    if (entity) {
      this.blueprintsByEntity.set(entity.entityId, blueprint);
      this.audio.playSpellCast(blueprint);
    }
  }

  public update(dt: number): SimulationEvent[] {
    this.sim.step(dt, this.buildCollisionQuery());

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
    this.blueprintsByEntity.clear();
  }

  private buildCollisionQuery(): WorldCollisionQuery {
    return {
      getGroundHeight: (x, z) => this.world.getGroundHeight(x, z),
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
    const radius = Number(evt.payload['radius'] ?? 0.8);
    const forceImpulse = Number(evt.payload['forceImpulse'] ?? 20);
    if (!point) return;

    const blueprint = this.blueprintsByEntity.get(entityId);
    this.scratchPoint.set(point.x, point.y, point.z);

    const blastRadius = Math.max(2.0, radius * 3.0);
    const blastPower = Math.max(5, Math.min(35, Math.abs(forceImpulse) * 0.55));

    // Shatter buildings AND topple nearby trees!
    this.world.blast(this.scratchPoint, blastRadius, blastPower);
    this.world.flatten(this.scratchPoint, blastRadius * 1.65);

    if (blueprint) {
      if (blueprint.tags.includes('HEAVY') || blueprint.tags.includes('PHYSICAL')) {
        this.world.heave(point.x, point.z, blastRadius * 0.9, Math.min(2.2, blastPower / 10));
      }
      if (blueprint.tags.includes('AERIAL') || blueprint.tags.includes('PUSH')) {
        this.world.puff(this.scratchPoint, blastRadius * 2.2, 22);
      }
      if (blueprint.tags.includes('BURNING') || blueprint.tags.includes('HEAT')) {
        this.world.markGround?.(point.x, point.z, blastRadius * 0.95, 'SCORCH');
      } else if (blueprint.tags.includes('FROZEN') || blueprint.tags.includes('COLD')) {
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
    this.world.flatten(this.scratchPoint, reactionRadius * 1.1);
    this.audio.playReaction();
  }
}

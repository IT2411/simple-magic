import { vec3Clone, vec3Length, vec3Normalize, vec3Scale, vec3Sub } from '../math/vec3';
import type { SpellBlueprint, Vec3 } from '../types';

export type WorldZoneKind =
  | 'LAVA_POOL'
  | 'FIRE_PATCH'
  | 'TIME_STOP_DOME'
  | 'HEAL_RING'
  | 'DRAIN_RING'
  | 'OVERGROWTH_RING'
  | 'SINGULARITY'
  | 'TWISTER'
  | 'ZERO_G_DOME'
  | 'WALL_BARRIER'
  | 'GEYSER_RING'
  | 'SPIKE_RING'
  | 'SKY_RIFT';

export interface ActiveWorldZone {
  readonly id: string;
  readonly kind: WorldZoneKind;
  readonly blueprint: SpellBlueprint;
  position: Vec3;
  radius: number;
  age: number;
  maxLifetime: number;
  strength: number;
  isAlive: boolean;
}

export interface ZoneFieldSample {
  readonly force: Vec3;
  readonly frozen: boolean;
  readonly zeroGravity: boolean;
  readonly ignite: boolean;
  readonly healPerSec: number;
  readonly drainPerSec: number;
}

export class WorldZoneManager {
  private readonly zones = new Map<string, ActiveWorldZone>();
  private nextId = 1;
  private readonly maxZones: number;

  public constructor(maxZones = 32) {
    this.maxZones = maxZones;
  }

  public get count(): number {
    return this.zones.size;
  }

  public list(): ActiveWorldZone[] {
    return Array.from(this.zones.values());
  }

  public spawnZone(params: {
    kind: WorldZoneKind;
    blueprint: SpellBlueprint;
    position: Vec3;
    radius: number;
    lifetime: number;
    strength?: number;
  }): ActiveWorldZone {
    // Evict oldest zone if hitting performance cap
    if (this.zones.size >= this.maxZones) {
      const oldestKey = this.zones.keys().next().value;
      if (oldestKey) this.zones.delete(oldestKey);
    }

    const zone: ActiveWorldZone = {
      id: `zone_${this.nextId++}`,
      kind: params.kind,
      blueprint: params.blueprint,
      position: vec3Clone(params.position),
      radius: Math.max(0.8, params.radius),
      age: 0,
      maxLifetime: Math.max(0.5, params.lifetime),
      strength: params.strength ?? 1.0,
      isAlive: true,
    };
    this.zones.set(zone.id, zone);
    return zone;
  }

  /**
   * Automatically creates appropriate persistent world zones from a spell blueprint at impact/cast point.
   */
  public spawnFromBlueprint(blueprint: SpellBlueprint, position: Vec3): ActiveWorldZone | null {
    const r = Math.max(2.6, blueprint.stats.radius * 2.8);
    const life = Math.max(4.5, blueprint.stats.lifetime);

    // Time-Stop / Stasis domes actually freeze everything inside!
    if (
      blueprint.tags.includes('WORLD_STOP') ||
      blueprint.tags.includes('TIME_FREEZE') ||
      blueprint.tags.includes('STASIS')
    ) {
      return this.spawnZone({
        kind: 'TIME_STOP_DOME',
        blueprint,
        position,
        radius: Math.max(6.5, r * 2.0),
        lifetime: Math.max(5.5, life),
        strength: 1.0,
      });
    }

    // Persistent Lava stays burning & glowing on the meadow!
    if (blueprint.tags.includes('MOLTEN') || blueprint.matrixEntryId === 'MAGMA_FISSURE') {
      return this.spawnZone({
        kind: 'LAVA_POOL',
        blueprint,
        position,
        radius: Math.max(3.6, r * 1.25),
        lifetime: 28.0, // Persistent molten lava stays long in the world!
        strength: 1.2,
      });
    }

    if (blueprint.tags.includes('ZERO_G') || blueprint.tags.includes('LEVITATE')) {
      return this.spawnZone({
        kind: 'ZERO_G_DOME',
        blueprint,
        position,
        radius: Math.max(6.0, r * 1.7),
        lifetime: Math.max(6.0, life),
        strength: 1.0,
      });
    }

    if (blueprint.archetype === 'SINGULARITY') {
      return this.spawnZone({
        kind: 'SINGULARITY',
        blueprint,
        position,
        radius: Math.max(7.5, r * 2.2),
        lifetime: Math.max(6.0, life),
        strength: 1.5,
      });
    }

    if (blueprint.archetype === 'TWISTER') {
      return this.spawnZone({
        kind: 'TWISTER',
        blueprint,
        position,
        radius: Math.max(6.5, r * 1.8),
        lifetime: Math.max(6.5, life),
        strength: 1.35,
      });
    }

    if (blueprint.archetype === 'WALL') {
      return this.spawnZone({
        kind: 'WALL_BARRIER',
        blueprint,
        position,
        radius: Math.max(3.5, r * 1.15),
        lifetime: 16.0,
        strength: 1.0,
      });
    }

    if (blueprint.archetype === 'RAIN') {
      return this.spawnZone({
        kind: 'SKY_RIFT',
        blueprint,
        position: { x: position.x, y: position.y + 13, z: position.z },
        radius: Math.max(5.0, r * 1.5),
        lifetime: Math.max(4.5, life),
        strength: 1.2,
      });
    }

    if (blueprint.archetype === 'RING_AOE' || blueprint.archetype === 'DOME') {
      if (blueprint.tags.includes('VINES')) {
        return this.spawnZone({
          kind: 'OVERGROWTH_RING',
          blueprint,
          position,
          radius: Math.max(4.8, r * 1.5),
          lifetime: Math.max(8.0, life),
          strength: 1.0,
        });
      }
      if (blueprint.vitalityMode === 'HEAL' || blueprint.vitalityMode === 'RESTORE') {
        return this.spawnZone({
          kind: 'HEAL_RING',
          blueprint,
          position,
          radius: Math.max(4.5, r * 1.4),
          lifetime: Math.max(6.5, life),
          strength: Math.max(1.0, blueprint.stats.healAmount / 20),
        });
      }
      if (blueprint.vitalityMode === 'DRAIN') {
        return this.spawnZone({
          kind: 'DRAIN_RING',
          blueprint,
          position,
          radius: Math.max(5.0, r * 1.5),
          lifetime: Math.max(6.5, life),
          strength: Math.max(1.0, blueprint.stats.drainAmount / 18),
        });
      }
      if (blueprint.tags.includes('SHARP') || blueprint.tags.includes('FROZEN')) {
        return this.spawnZone({
          kind: 'SPIKE_RING',
          blueprint,
          position,
          radius: Math.max(4.2, r * 1.3),
          lifetime: Math.max(6.5, life),
          strength: 1.2,
        });
      }
      if (blueprint.tags.includes('STEAM') || blueprint.tags.includes('LAUNCH_UP')) {
        return this.spawnZone({
          kind: 'GEYSER_RING',
          blueprint,
          position,
          radius: Math.max(4.2, r * 1.3),
          lifetime: Math.max(4.0, life),
          strength: 1.4,
        });
      }
    }

    if (blueprint.tags.includes('BURNING') || blueprint.tags.includes('INFERNO')) {
      return this.spawnZone({
        kind: 'FIRE_PATCH',
        blueprint,
        position,
        radius: Math.max(3.2, r * 1.15),
        lifetime: 12.0,
        strength: 1.0,
      });
    }

    return null;
  }

  public isPositionFrozen(position: Vec3): boolean {
    for (const zone of this.zones.values()) {
      if (!zone.isAlive || zone.kind !== 'TIME_STOP_DOME') continue;
      const dist = vec3Length(vec3Sub(position, zone.position));
      if (dist <= zone.radius) {
        return true;
      }
    }
    return false;
  }

  /**
   * Computes combined physical forces, fire ignition, freezing, and heal/drain rates at any 3D point.
   */
  public sampleFieldAt(position: Vec3): ZoneFieldSample {
    let fx = 0;
    let fy = 0;
    let fz = 0;
    let frozen = false;
    let zeroGravity = false;
    let ignite = false;
    let healPerSec = 0;
    let drainPerSec = 0;

    for (const zone of this.zones.values()) {
      if (!zone.isAlive) continue;
      const toCenter = vec3Sub(zone.position, position);
      const dist = vec3Length(toCenter);
      if (dist > zone.radius) continue;

      const falloff = Math.max(0.15, 1 - dist / zone.radius);

      switch (zone.kind) {
        case 'TIME_STOP_DOME':
          frozen = true;
          break;
        case 'ZERO_G_DOME':
          zeroGravity = true;
          fy += 11.5 * falloff * zone.strength;
          break;
        case 'LAVA_POOL':
        case 'FIRE_PATCH':
          ignite = true;
          break;
        case 'HEAL_RING':
        case 'OVERGROWTH_RING':
          healPerSec += 12 * zone.strength * falloff;
          break;
        case 'DRAIN_RING':
          drainPerSec += 14 * zone.strength * falloff;
          if (zone.blueprint.tags.includes('BURNING') || zone.blueprint.tags.includes('CURSED_FLAME')) {
            ignite = true;
          }
          break;
        case 'GEYSER_RING':
          fy += 28 * falloff * zone.strength;
          break;
        case 'SINGULARITY': {
          // Strong inward pull + swirling tangential orbital pull!
          const dir = vec3Normalize(toCenter);
          const pull = vec3Scale(dir, 34 * falloff * zone.strength);
          const tangentX = -dir.z * 16 * falloff * zone.strength;
          const tangentZ = dir.x * 16 * falloff * zone.strength;
          fx += pull.x + tangentX;
          fy += pull.y + 5.5 * falloff;
          fz += pull.z + tangentZ;
          break;
        }
        case 'TWISTER': {
          // Upward lift + fast spiraling vortex around vertical axis
          const horiz = vec3Normalize({ x: toCenter.x, y: 0, z: toCenter.z });
          fx += horiz.x * 14 * falloff - horiz.z * 26 * falloff * zone.strength;
          fy += 24 * falloff * zone.strength;
          fz += horiz.z * 14 * falloff + horiz.x * 26 * falloff * zone.strength;
          if (zone.blueprint.tags.includes('BURNING')) ignite = true;
          break;
        }
        default:
          break;
      }
    }

    return {
      force: { x: fx, y: fy, z: fz },
      frozen,
      zeroGravity,
      ignite,
      healPerSec,
      drainPerSec,
    };
  }

  /**
   * Advances all zones and returns any zones that expired on this step
   * (e.g., when a TIME_STOP_DOME ends, stored momentum can burst out!).
   */
  public step(dt: number): ActiveWorldZone[] {
    const expired: ActiveWorldZone[] = [];
    for (const [id, zone] of this.zones.entries()) {
      zone.age += dt;
      if (zone.age >= zone.maxLifetime) {
        zone.isAlive = false;
        expired.push(zone);
        this.zones.delete(id);
      }
    }
    return expired;
  }

  public clear(): void {
    this.zones.clear();
  }
}

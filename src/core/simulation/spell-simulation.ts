import {
  vec3Add,
  vec3Clone,
  vec3Length,
  vec3Normalize,
  vec3Scale,
  vec3Sub,
} from '../math/vec3';
import type { SpellEngine } from '../spell-engine/spell-engine';
import type {
  QualityPreset,
  ReactionDefinition,
  SimulationWorldContext,
  SpellBlueprint,
  SpellEntityState,
  SpellHitInfo,
  Vec3,
} from '../types';

export interface SimulationEvent {
  readonly type: string;
  readonly time: number;
  readonly payload: Record<string, unknown>;
}

export interface RadialForceCommand {
  readonly origin: Vec3;
  readonly radius: number;
  readonly strength: number;
}

export interface WorldCollisionQuery {
  /** Returns ground elevation at (x, z); default is flat y = 0. */
  getGroundHeight?(x: number, z: number): number;
  /** Checks segment intersection against destructible buildings/targets. */
  raycastHit?(from: Vec3, to: Vec3, radius: number, entityId: string): SpellHitInfo | null;
  /** Returns targetable world positions (enemies, dummies, structures) for SEEK. */
  findNearestTarget?(origin: Vec3, maxRange: number, excludeId?: string): Vec3 | null;
  /** Returns true when a TIME_STOP / STASIS dome freezes entities at this 3D point. */
  isFrozenAt?(position: Vec3): boolean;
}

export interface SpellSimulationConfig {
  readonly qualityPreset?: QualityPreset;
  readonly maxActiveEntities?: number;
  readonly gravity?: number;
}

const ENTITY_BUDGET_BY_QUALITY: Record<QualityPreset, number> = {
  LOW: 48,
  MEDIUM: 128,
  HIGH: 256,
};

export class SpellSimulation {
  private readonly engine: SpellEngine;
  private readonly entities = new Map<string, SpellEntityState>();
  private readonly pendingSpawns: SpellEntityState[] = [];
  private readonly eventQueue: SimulationEvent[] = [];
  private readonly forceQueue: RadialForceCommand[] = [];
  private readonly reactionCooldowns = new Set<string>();
  private readonly gravity: number;
  private maxActiveEntities: number;
  private nextEntitySeq = 1;
  private elapsedTime = 0;

  public constructor(engine: SpellEngine, config: SpellSimulationConfig = {}) {
    this.engine = engine;
    const preset = config.qualityPreset ?? 'MEDIUM';
    this.maxActiveEntities = config.maxActiveEntities ?? ENTITY_BUDGET_BY_QUALITY[preset];
    this.gravity = config.gravity ?? 9.81;
  }

  public get time(): number {
    return this.elapsedTime;
  }

  public get activeCount(): number {
    return this.entities.size;
  }

  public setQualityPreset(preset: QualityPreset): void {
    this.maxActiveEntities = ENTITY_BUDGET_BY_QUALITY[preset];
  }

  public listEntities(): SpellEntityState[] {
    return Array.from(this.entities.values());
  }

  public getEntity(entityId: string): SpellEntityState | undefined {
    return this.entities.get(entityId);
  }

  public drainEvents(): SimulationEvent[] {
    const out = this.eventQueue.slice();
    this.eventQueue.length = 0;
    return out;
  }

  public drainRadialForces(): RadialForceCommand[] {
    const out = this.forceQueue.slice();
    this.forceQueue.length = 0;
    return out;
  }

  public spawnSpell(
    blueprint: SpellBlueprint,
    origin: Vec3,
    direction: Vec3,
    query?: WorldCollisionQuery
  ): SpellEntityState | null {
    if (this.entities.size + this.pendingSpawns.length >= this.maxActiveEntities) {
      this.pushEvent('simulation:budget_capped', {
        maxActiveEntities: this.maxActiveEntities,
      });
      return null;
    }

    const dir = vec3Normalize(direction);
    const launchDir = vec3Length(dir) > 0 ? dir : { x: 0, y: 0, z: -1 };
    const velocity = vec3Scale(launchDir, blueprint.stats.speed);

    const entity: SpellEntityState = {
      entityId: `ent_${this.nextEntitySeq++}`,
      blueprint,
      position: vec3Clone(origin),
      velocity,
      radius: blueprint.stats.radius,
      age: 0,
      maxLifetime: blueprint.stats.lifetime,
      remainingPierces: blueprint.stats.pierceCount,
      remainingBounces: blueprint.stats.bounceCount,
      phaseRemaining: blueprint.stats.phaseDuration,
      isDelayed: false,
      isAlive: true,
      customState: {},
    };

    this.entities.set(entity.entityId, entity);
    const worldCtx = this.createWorldContext(query);

    this.runSpawnHooks(entity, worldCtx);
    this.flushPendingSpawns();

    this.pushEvent('spell:spawned', {
      entityId: entity.entityId,
      spellId: blueprint.id,
      displayName: blueprint.displayName,
      position: vec3Clone(entity.position),
    });

    return entity;
  }

  public step(rawDt: number, query: WorldCollisionQuery = {}): void {
    const dt = Math.max(0, Math.min(rawDt, 0.05));
    if (dt === 0) return;

    this.elapsedTime += dt;
    const worldCtx = this.createWorldContext(query);
    const activeList = Array.from(this.entities.values());

    for (const entity of activeList) {
      if (!entity.isAlive) continue;

      // Real Time-Stop Dome: freeze spells dead in mid-air without consuming lifetime!
      if (query.isFrozenAt?.(entity.position)) {
        entity.customState["timeFrozen"] = true;
        continue;
      }
      entity.customState["timeFrozen"] = false;

      entity.age += dt;
      this.runTickHooks(entity, dt, worldCtx);

      if (!entity.isDelayed && entity.isAlive) {
        // Apply elemental gravity
        entity.velocity = {
          x: entity.velocity.x,
          y: entity.velocity.y - this.gravity * entity.blueprint.stats.gravityScale * dt,
          z: entity.velocity.z,
        };

        const prevPos = vec3Clone(entity.position);
        const nextPos = vec3Add(prevPos, vec3Scale(entity.velocity, dt));
        const hit = this.detectWorldHit(entity, prevPos, nextPos, query);

        if (hit) {
          this.handleCollision(entity, hit, worldCtx);
        } else {
          entity.position = nextPos;
        }
      }

      if (entity.isAlive && entity.age >= entity.maxLifetime) {
        entity.isAlive = false;
        this.runExpireHooks(entity, worldCtx);
        this.pushEvent('spell:expired', {
          entityId: entity.entityId,
          position: vec3Clone(entity.position),
        });
      }
    }

    // Spell-vs-Spell proximity clash & ReactionRegistry evaluation
    this.resolveSpellReactions(activeList, worldCtx);

    // Flush child entities spawned during tick/collide/expire
    this.flushPendingSpawns();

    // Remove dead entities
    for (const [id, entity] of this.entities.entries()) {
      if (!entity.isAlive) {
        this.entities.delete(id);
      }
    }
  }

  public clear(): void {
    this.entities.clear();
    this.pendingSpawns.length = 0;
    this.eventQueue.length = 0;
    this.forceQueue.length = 0;
    this.reactionCooldowns.clear();
    this.elapsedTime = 0;
  }

  private createWorldContext(query?: WorldCollisionQuery): SimulationWorldContext {
    return {
      time: this.elapsedTime,
      findNearestTarget: (origin, maxRange, excludeId) => {
        if (query?.findNearestTarget) {
          return query.findNearestTarget(origin, maxRange, excludeId);
        }
        return null;
      },
      spawnChildSpell: (parent, overrides) => {
        if (this.entities.size + this.pendingSpawns.length >= this.maxActiveEntities) {
          return;
        }
        const child: SpellEntityState = {
          entityId: `ent_${this.nextEntitySeq++}`,
          blueprint: parent.blueprint,
          position: vec3Clone(overrides.position ?? parent.position),
          velocity: vec3Clone(overrides.velocity ?? parent.velocity),
          radius: overrides.radius ?? parent.radius,
          age: 0,
          maxLifetime: overrides.maxLifetime ?? parent.maxLifetime,
          remainingPierces: overrides.remainingPierces ?? parent.remainingPierces,
          remainingBounces: overrides.remainingBounces ?? parent.remainingBounces,
          phaseRemaining: overrides.phaseRemaining ?? parent.phaseRemaining,
          isDelayed: overrides.isDelayed ?? false,
          isAlive: true,
          customState: { ...(overrides.customState ?? { isChild: true }) },
        };
        this.pendingSpawns.push(child);
        this.pushEvent('spell:child_spawned', {
          entityId: child.entityId,
          parentId: parent.entityId,
          position: vec3Clone(child.position),
        });
      },
      applyRadialForce: (origin, radius, strength) => {
        this.forceQueue.push({
          origin: vec3Clone(origin),
          radius,
          strength,
        });
      },
      emitEvent: (eventName, payload) => {
        this.pushEvent(eventName, payload);
      },
    };
  }

  private detectWorldHit(
    entity: SpellEntityState,
    prevPos: Vec3,
    nextPos: Vec3,
    query: WorldCollisionQuery
  ): SpellHitInfo | null {
    if (query.raycastHit) {
      const hit = query.raycastHit(prevPos, nextPos, entity.radius, entity.entityId);
      if (hit) return hit;
    }

    const groundY = query.getGroundHeight ? query.getGroundHeight(nextPos.x, nextPos.z) : 0;
    if (nextPos.y - entity.radius <= groundY) {
      return {
        targetId: 'terrain',
        targetKind: 'TERRAIN',
        point: { x: nextPos.x, y: groundY + entity.radius, z: nextPos.z },
        normal: { x: 0, y: 1, z: 0 },
        tags: ['PHYSICAL', 'GROUND'],
      };
    }

    return null;
  }

  private handleCollision(
    entity: SpellEntityState,
    hit: SpellHitInfo,
    worldCtx: SimulationWorldContext
  ): void {
    const piercesBefore = entity.remainingPierces;
    const bouncesBefore = entity.remainingBounces;
    const isPhasing = entity.phaseRemaining > 0;

    this.runCollideHooks(entity, hit, worldCtx);

    // Check environmental tag reactions on hit target
    if (hit.tags.length > 0) {
      const reactions = this.engine.registries.reactions.findReactions(
        entity.blueprint.tags,
        hit.tags
      );
      for (const reaction of reactions) {
        this.emitReaction(reaction, hit.point, entity.entityId, hit.targetId);
      }
    }

    if (isPhasing) {
      entity.position = vec3Add(hit.point, vec3Scale(vec3Normalize(entity.velocity), 0.15));
      return;
    }

    const bounced = entity.remainingBounces < bouncesBefore;
    const pierced = entity.remainingPierces < piercesBefore;

    if (bounced || pierced) {
      entity.position = vec3Add(hit.point, vec3Scale(hit.normal, 0.05));
      return;
    }

    // Solid terminal impact: push impact impulse & expire cleanly
    entity.position = vec3Clone(hit.point);
    entity.isAlive = false;

    this.forceQueue.push({
      origin: vec3Clone(hit.point),
      radius: Math.max(1.5, entity.radius * 3.2),
      strength: entity.blueprint.stats.forceImpulse,
    });

    this.pushEvent('spell:impact', {
      entityId: entity.entityId,
      spellId: entity.blueprint.id,
      targetId: hit.targetId,
      targetKind: hit.targetKind,
      point: vec3Clone(hit.point),
      normal: vec3Clone(hit.normal),
      damage: entity.blueprint.stats.damage,
      forceImpulse: entity.blueprint.stats.forceImpulse,
      radius: entity.radius,
    });
  }

  private resolveSpellReactions(
    entities: readonly SpellEntityState[],
    worldCtx: SimulationWorldContext
  ): void {
    for (let i = 0; i < entities.length; i++) {
      const a = entities[i];
      if (!a || !a.isAlive || a.isDelayed) continue;

      for (let j = i + 1; j < entities.length; j++) {
        const b = entities[j];
        if (!b || !b.isAlive || b.isDelayed) continue;

        const dist = vec3Length(vec3Sub(a.position, b.position));
        if (dist > a.radius + b.radius) continue;

        const pairKey = a.entityId < b.entityId ? `${a.entityId}:${b.entityId}` : `${b.entityId}:${a.entityId}`;
        if (this.reactionCooldowns.has(pairKey)) continue;
        this.reactionCooldowns.add(pairKey);

        const midpoint: Vec3 = {
          x: (a.position.x + b.position.x) * 0.5,
          y: (a.position.y + b.position.y) * 0.5,
          z: (a.position.z + b.position.z) * 0.5,
        };
        const normal = vec3Normalize(vec3Sub(a.position, b.position));

        // Notify spell-on-spell collision hooks (e.g., ABSORB / SWARM_SIPHON)
        this.runCollideHooks(
          a,
          {
            targetId: b.entityId,
            targetKind: 'SPELL',
            point: midpoint,
            normal,
            tags: b.blueprint.tags,
          },
          worldCtx
        );

        const reactions = this.engine.registries.reactions.findReactions(
          a.blueprint.tags,
          b.blueprint.tags
        );
        for (const reaction of reactions) {
          this.emitReaction(reaction, midpoint, a.entityId, b.entityId);
          this.forceQueue.push({
            origin: midpoint,
            radius: (a.radius + b.radius) * reaction.radiusMultiplier * 2,
            strength: reaction.bonusDamage * 1.5,
          });
        }
      }
    }
  }

  private emitReaction(
    reaction: ReactionDefinition,
    point: Vec3,
    sourceId: string,
    targetId: string
  ): void {
    this.pushEvent('spell:reaction', {
      reactionId: reaction.id,
      displayName: reaction.displayName,
      resultEffect: reaction.resultEffect,
      bonusDamage: reaction.bonusDamage,
      radiusMultiplier: reaction.radiusMultiplier,
      point: vec3Clone(point),
      sourceId,
      targetId,
    });
  }

  private runSpawnHooks(entity: SpellEntityState, world: SimulationWorldContext): void {
    for (const mod of entity.blueprint.modifiers) {
      this.engine.registries.modifiers.get(mod.id)?.onSpawn?.(entity, world, mod.intensity);
    }
    for (const hybridId of entity.blueprint.hybrids) {
      this.engine.registries.hybrids.getById(hybridId)?.onSpawn?.(entity, world, 1.0);
    }
  }

  private runTickHooks(entity: SpellEntityState, dt: number, world: SimulationWorldContext): void {
    for (const mod of entity.blueprint.modifiers) {
      this.engine.registries.modifiers.get(mod.id)?.onTick?.(entity, dt, world, mod.intensity);
    }
    for (const hybridId of entity.blueprint.hybrids) {
      this.engine.registries.hybrids.getById(hybridId)?.onTick?.(entity, dt, world, 1.0);
    }
  }

  private runCollideHooks(
    entity: SpellEntityState,
    hit: SpellHitInfo,
    world: SimulationWorldContext
  ): void {
    for (const mod of entity.blueprint.modifiers) {
      this.engine.registries.modifiers.get(mod.id)?.onCollide?.(entity, hit, world, mod.intensity);
    }
    for (const hybridId of entity.blueprint.hybrids) {
      this.engine.registries.hybrids.getById(hybridId)?.onCollide?.(entity, hit, world, 1.0);
    }
  }

  private runExpireHooks(entity: SpellEntityState, world: SimulationWorldContext): void {
    for (const mod of entity.blueprint.modifiers) {
      this.engine.registries.modifiers.get(mod.id)?.onExpire?.(entity, world, mod.intensity);
    }
    for (const hybridId of entity.blueprint.hybrids) {
      this.engine.registries.hybrids.getById(hybridId)?.onExpire?.(entity, world, 1.0);
    }
  }

  private flushPendingSpawns(): void {
    while (this.pendingSpawns.length > 0) {
      const child = this.pendingSpawns.shift();
      if (!child) continue;
      if (this.entities.size < this.maxActiveEntities) {
        this.entities.set(child.entityId, child);
      }
    }
  }

  private pushEvent(type: string, payload: Record<string, unknown>): void {
    this.eventQueue.push({
      type,
      time: this.elapsedTime,
      payload,
    });
  }
}

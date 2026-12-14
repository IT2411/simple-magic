/**
 * Core extensible domain types for Simple Magic.
 * Using `Core*Id | (string & {})` preserves strict autocomplete for built-in
 * elements/modifiers while allowing future content plugins without editing core types.
 */

export type CoreElementId =
  | 'SUN'
  | 'FIRE'
  | 'ICE'
  | 'WIND'
  | 'STORM'
  | 'VOID'
  | 'LIFE'
  | 'EARTH';

export type ElementId = CoreElementId | (string & {});

export type CoreModifierId =
  | 'EXPAND'
  | 'COLLAPSE'
  | 'ACCELERATE'
  | 'SLOW'
  | 'INVERT'
  | 'MULTIPLY'
  | 'SEEK'
  | 'PIERCE'
  | 'ROTATE'
  | 'SHATTER'
  | 'DELAY'
  | 'ABSORB'
  | 'REBOUND'
  | 'PHASE';

export type ModifierId = CoreModifierId | (string & {});

export type CoreHybridId =
  | 'PULSING_IMPLOSION'
  | 'TEMPORAL_SURGE'
  | 'RICOCHET_SHRED'
  | 'BURROW_BURST'
  | 'SWARM_SIPHON';

export type HybridId = CoreHybridId | (string & {});

export type InputMode = 'SEAL_WEAVING' | 'INCANTATION';
export type PlayMode = 'SANDBOX' | 'PROGRESSION' | 'PRACTICE' | 'DUEL';
export type QualityPreset = 'LOW' | 'MEDIUM' | 'HIGH';

export type ModifierCategory =
  | 'SPATIAL'
  | 'VELOCITY'
  | 'TRANSFORMATION'
  | 'BEHAVIOUR'
  | 'COLLISION'
  | 'TIMING';

export type DefaultSpellShape =
  | 'ORB'
  | 'BEAM'
  | 'SHARD'
  | 'GUST'
  | 'ARC'
  | 'SINGULARITY'
  | 'BLOOM'
  | 'BOULDER';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface VfxProfile {
  primaryColor: string;
  secondaryColor: string;
  coreColor: string;
  emissiveIntensity: number;
  shaderPreset: string;
  particlePreset: string;
  distortionStrength: number;
}

export interface AudioProfile {
  baseFrequencyHz: number;
  waveform: 'sine' | 'triangle' | 'sawtooth' | 'square' | 'noise';
  filterCutoffHz: number;
  attackMs: number;
  decayMs: number;
}

export interface ElementBaseStats {
  speed: number;
  radius: number;
  mass: number;
  damage: number;
  lifetime: number;
  gravityScale: number;
  forceImpulse: number;
}

export interface ElementDefinition {
  readonly id: ElementId;
  readonly displayName: string;
  readonly domain: string;
  readonly defaultKey: string;
  readonly invertTo: ElementId;
  readonly defaultShape: DefaultSpellShape;
  readonly tags: readonly string[];
  readonly baseStats: Readonly<ElementBaseStats>;
  readonly vfx: Readonly<VfxProfile>;
  readonly audio: Readonly<AudioProfile>;
}

export interface FusionDefinition {
  readonly id: string;
  readonly displayName: string;
  readonly pair: readonly [ElementId, ElementId];
  readonly bonusTags: readonly string[];
  readonly statMultipliers?: Partial<Record<keyof ElementBaseStats, number>>;
  readonly vfxOverride?: Partial<VfxProfile>;
  readonly description: string;
}

export interface CanonicalModifierInstance {
  readonly id: ModifierId;
  /** Bounded intensity scalar (1.0 = normal, up to 2.0 for boosted words like "giant"). */
  readonly intensity: number;
}

export interface CompiledSpellStats extends ElementBaseStats {
  angularVelocity: number;
  projectileCount: number;
  homingStrength: number;
  pierceCount: number;
  bounceCount: number;
  shatterCount: number;
  delaySeconds: number;
  pullForce: number;
  absorbRadius: number;
  phaseDuration: number;
}

/**
 * Runtime entity/world contracts used by modifier & hybrid lifecycle hooks.
 * Kept renderer-agnostic so simulation runs headlessly in Vitest and on servers.
 */
export interface SpellEntityState {
  readonly entityId: string;
  readonly blueprint: SpellBlueprint;
  position: Vec3;
  velocity: Vec3;
  radius: number;
  age: number;
  maxLifetime: number;
  remainingPierces: number;
  remainingBounces: number;
  phaseRemaining: number;
  isDelayed: boolean;
  isAlive: boolean;
  customState: Record<string, number | boolean | string>;
}

export interface SpellHitInfo {
  readonly targetId: string;
  readonly targetKind: 'TERRAIN' | 'DESTRUCTIBLE' | 'ENTITY' | 'SPELL';
  readonly point: Vec3;
  readonly normal: Vec3;
  readonly tags: readonly string[];
}

export interface SimulationWorldContext {
  readonly time: number;
  findNearestTarget(origin: Vec3, maxRange: number, excludeId?: string): Vec3 | null;
  spawnChildSpell(parent: SpellEntityState, overrides: Partial<SpellEntityState>): void;
  applyRadialForce(origin: Vec3, radius: number, strength: number): void;
  emitEvent(eventName: string, payload: Record<string, unknown>): void;
}

export interface ModifierLifecycleHooks {
  onCompile?(stats: CompiledSpellStats, tags: Set<string>, intensity: number): void;
  onSpawn?(entity: SpellEntityState, world: SimulationWorldContext, intensity: number): void;
  onTick?(
    entity: SpellEntityState,
    dt: number,
    world: SimulationWorldContext,
    intensity: number
  ): void;
  onCollide?(
    entity: SpellEntityState,
    hit: SpellHitInfo,
    world: SimulationWorldContext,
    intensity: number
  ): void;
  onExpire?(entity: SpellEntityState, world: SimulationWorldContext, intensity: number): void;
}

export interface ModifierDefinition extends ModifierLifecycleHooks {
  readonly id: ModifierId;
  readonly displayName: string;
  readonly category: ModifierCategory;
  readonly defaultKey: string;
  readonly executionPriority: number;
  readonly unlockStage: 'APPRENTICE' | 'ADEPT' | 'CONJURER' | 'ARCHMAGE';
  readonly description: string;
}

export interface HybridDefinition extends ModifierLifecycleHooks {
  readonly id: HybridId;
  readonly displayName: string;
  readonly pair: readonly [ModifierId, ModifierId];
  readonly bonusTags: readonly string[];
  readonly description: string;
}

export interface ReactionDefinition {
  readonly id: string;
  readonly displayName: string;
  readonly requiredTags: readonly [string, string];
  readonly resultEffect: string;
  readonly bonusDamage: number;
  readonly radiusMultiplier: number;
  readonly description: string;
}

export interface RawSpellIntent {
  /** 1 or 2 base elements (extra elements beyond 2 are ignored with a warning). */
  readonly elements: readonly ElementId[];
  readonly modifiers: readonly CanonicalModifierInstance[];
  readonly sourceMode: InputMode;
  readonly rawInput?: string;
  readonly seed?: number;
}

export interface SpellBlueprint {
  readonly id: string;
  readonly displayName: string;
  readonly elements: readonly [ElementId] | readonly [ElementId, ElementId];
  readonly originalElements: readonly [ElementId] | readonly [ElementId, ElementId];
  readonly fusionId: string | null;
  readonly modifiers: readonly CanonicalModifierInstance[];
  readonly hybrids: readonly HybridId[];
  readonly stats: Readonly<CompiledSpellStats>;
  readonly vfx: Readonly<VfxProfile>;
  readonly audio: Readonly<AudioProfile>;
  readonly tags: readonly string[];
  readonly seed: number;
  readonly warnings: readonly string[];
}

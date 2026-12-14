/**
 * Core extensible domain types for Simple Magic v2.5+.
 * Supports 8 ordered elements (8x8 = 64 combinations), 10 non-orb 3D archetypes,
 * and a continuous 16-axis semantic magic vector for generalized open-vocabulary casting.
 */

export type CoreElementId =
  | 'FIRE'
  | 'WATER'
  | 'WIND'
  | 'EARTH'
  | 'LIGHT'
  | 'DARK'
  | 'TIME'
  | 'SPACE';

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

export type SpellArchetype =
  | 'RING_AOE'
  | 'BEAM'
  | 'TWISTER'
  | 'WALL'
  | 'SLASH'
  | 'WAVE'
  | 'DOME'
  | 'SINGULARITY'
  | 'RAIN'
  | 'NOVA'
  | 'BLINK';

export type VitalityMode = 'DAMAGE' | 'HEAL' | 'DRAIN' | 'RESTORE' | 'BUFF';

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

/**
 * Continuous 16-axis semantic property vector.
 * Each axis is bounded in [-1, +1] (or [0, +1] for unsigned properties)
 * so ANY English word or embedding projection mutates real gameplay mechanics.
 */
export interface MagicAxisVector {
  scale: number;          // -1 tiny <-> +1 colossal
  speed: number;          // -1 slow/frozen <-> +1 supersonic
  spin: number;           // 0 linear <-> +1 violent cyclone
  homing: number;         // 0 straight <-> +1 relentless tracking
  radialForce: number;    // -1 inward implosion/pull <-> +1 outward blast
  liftForce: number;      // -1 crush/slam down <-> +1 levitate skyward
  multiplicity: number;   // 0 single <-> +1 swarm/volley
  fragmentation: number;  // 0 intact <-> +1 shatter on hit
  penetration: number;    // 0 solid <-> +1 pierce/phase through
  bounciness: number;     // 0 stop <-> +1 ricochet/boomerang
  delay: number;          // 0 instant <-> +1 delayed trap/mine
  duration: number;       // -1 brief flash <-> +1 lingering/eternal
  vitalityShift: number;  // -1 drain/lifesteal <-> +1 heal/restore
  shielding: number;      // 0 offensive <-> +1 defensive barrier/reflect
  mobility: number;       // 0 stationary <-> +1 blink/dash/teleport
  polarityFlip: number;   // 0 normal <-> +1 invert elements
}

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
  readonly singleHandGesture: string;
  readonly invertTo: ElementId;
  readonly defaultShape: DefaultSpellShape;
  readonly tags: readonly string[];
  readonly baseStats: Readonly<ElementBaseStats>;
  readonly vfx: Readonly<VfxProfile>;
  readonly audio: Readonly<AudioProfile>;
}

/**
 * Ordered Primary (Right Hand) + Secondary (Left Hand) entry in the 8x8 = 64 Spell Matrix.
 */
export interface OrderedSpellEntry {
  readonly id: string;
  readonly primary: ElementId;
  readonly secondary: ElementId;
  readonly displayName: string;
  readonly archetype: SpellArchetype;
  readonly vitalityMode: VitalityMode;
  readonly bonusTags: readonly string[];
  readonly statMultipliers?: Partial<Record<keyof ElementBaseStats, number>>;
  readonly vfxOverride?: Partial<VfxProfile>;
  readonly description: string;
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
  healAmount: number;
  drainAmount: number;
  liftImpulse: number;
}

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
  /**
   * Ordered [primary (Right Hand), secondary (Left Hand)].
   * Providing 1 element [X] automatically duplicates to [X, X] (pure empowered element).
   */
  readonly elements: readonly ElementId[];
  readonly modifiers: readonly CanonicalModifierInstance[];
  readonly axisDeltas?: Partial<MagicAxisVector>;
  readonly sourceMode: InputMode;
  readonly rawInput?: string;
  readonly seed?: number;
}

export interface SpellBlueprint {
  readonly id: string;
  readonly displayName: string;
  readonly elements: readonly [ElementId, ElementId];
  readonly originalElements: readonly [ElementId, ElementId];
  readonly matrixEntryId: string | null;
  readonly archetype: SpellArchetype;
  readonly vitalityMode: VitalityMode;
  readonly fusionId: string | null;
  readonly modifiers: readonly CanonicalModifierInstance[];
  readonly hybrids: readonly HybridId[];
  readonly axes: Readonly<MagicAxisVector>;
  readonly stats: Readonly<CompiledSpellStats>;
  readonly vfx: Readonly<VfxProfile>;
  readonly audio: Readonly<AudioProfile>;
  readonly tags: readonly string[];
  readonly seed: number;
  readonly warnings: readonly string[];
}

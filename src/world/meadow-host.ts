import * as THREE from 'three';
import { SpellAudioEngine } from '../core/audio/spell-audio';
import { SpellSimulation } from '../core/simulation/spell-simulation';
import type { SpellEngine } from '../core/spell-engine/spell-engine';
import type { QualityPreset, SpellBlueprint, Vec3 } from '../core/types';
import { SpellVfxRenderer } from '../core/vfx/spell-vfx-renderer';
import { createAir } from './small-magic/air.js';
import { createBeam, type SmallMagicBeam } from './small-magic/beam.js';
import { createBlast, type SmallMagicBlast } from './small-magic/blast.js';
import { createCleave, type SmallMagicCleave } from './small-magic/cleave.js';
import { createFire, type SmallMagicFire } from './small-magic/fire.js';
import { createFlames } from './small-magic/flames.js';
import { createFx, type SmallMagicFx } from './small-magic/fx.js';
import {
  setVegetationCounts,
  type SmallMagicGraphics,
} from './small-magic/graphics.js';
import { createHole, type SmallMagicHole } from './small-magic/hole.js';
import { createWorld, ground } from './small-magic/meadow/world.js';
import { createRuin, type SmallMagicRuin } from './small-magic/ruin.js';
import { createStaff, type SmallMagicStaff } from './small-magic/staff.js';
import { createTwister, type SmallMagicTwister } from './small-magic/twister.js';
import { type DestructibleWorldAdapter, SpellBridge } from './spell-bridge';
import { ValleyCliffs } from './valley-cliffs';

export interface MeadowHostCallbacks {
  onStatus?: (message: string) => void;
  onFpsUpdate?: (fps: number, activeSpells: number) => void;
  onReaction?: (name: string) => void;
  onVitalityChange?: (hp: number, maxHp: number) => void;
}

const EYE_HEIGHT = 1.66;
const MOVE_SPEED = 7.8;
const SPRINT_MULTIPLIER = 1.65;
const JUMP_VELOCITY = 6.2;
const GRAVITY = 18.0;

const MEADOW_PRESETS: Record<QualityPreset, { gfx: SmallMagicGraphics; pixelRatioCap: number }> = {
  LOW: {
    gfx: { grass: 18, flowers: 15, shadows: 0, samples: 0, rays: false, bloom: false },
    pixelRatioCap: 0.85,
  },
  MEDIUM: {
    gfx: { grass: 36, flowers: 30, shadows: 0, samples: 0, rays: false, bloom: false },
    pixelRatioCap: 1.0,
  },
  HIGH: {
    gfx: { grass: 70, flowers: 65, shadows: 1024, samples: 2, rays: true, bloom: false },
    pixelRatioCap: 1.25,
  },
};

function hexToRgbTuple(hex: string): [number, number, number] {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
}

export class MeadowHost {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly vfx: SpellVfxRenderer;
  private readonly audio: SpellAudioEngine;
  private readonly sim: SpellSimulation;
  private bridge: SpellBridge | null = null;
  private cliffs: ValleyCliffs | null = null;

  // Real Small Magic MIT v2.2.1 volumetric GLSL engines
  private air: ReturnType<typeof createAir> | null = null;
  private meadow: Awaited<ReturnType<typeof createWorld>> | null = null;
  private fx: SmallMagicFx | null = null;
  private fire: SmallMagicFire | null = null;
  private beam: SmallMagicBeam | null = null;
  private blast: SmallMagicBlast | null = null;
  private hole: SmallMagicHole | null = null;
  private twister: SmallMagicTwister | null = null;
  private cleave: SmallMagicCleave | null = null;
  private ruin: SmallMagicRuin | null = null;
  private staff: SmallMagicStaff | null = null;

  // Timers driving sustained volumetric effects (beam fade, blast gather->fire, hole hold->release, twister steer->release, cleave)
  private activeBeamTimer = 0;
  private beamFrom = new THREE.Vector3();
  private beamTo = new THREE.Vector3();
  private beamOuterRgb: [number, number, number] = [1, 0.85, 0.3];
  private beamCoreRgb: [number, number, number] = [1, 1, 1];
  private activeBlastTimer = 0;
  private activeHoleTimer = 0;
  private activeTwisterTimer = 0;
  private twisterTarget = new THREE.Vector3();
  private activeCleaveTimer = 0;
  private cleaveDir = new THREE.Vector3(0, 0, -1);

  private readonly feet = new THREE.Vector3(0, 0, 18);
  private readonly vel = new THREE.Vector3();
  private yaw = 0;
  private pitch = -0.04;
  private grounded = true;
  private readonly keysDown = new Set<string>();
  private pointerLocked = false;
  private inputBlocked = false;

  private playerHp = 80;
  private readonly maxHp = 100;
  private lastReportedHp = -1;

  private readonly previewColor = new THREE.Color('#FF5722');
  private castKick = 0;
  private readonly launchOrigin = new THREE.Vector3();
  private readonly launchDir = new THREE.Vector3();
  private readonly scratchUp = new THREE.Vector3(0, 1, 0);

  private rafId = 0;
  private lastFrameMs = 0;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private disposed = false;

  private readonly callbacks: MeadowHostCallbacks;
  private readonly engine: SpellEngine;
  private quality: QualityPreset;

  public constructor(
    container: HTMLElement,
    engine: SpellEngine,
    callbacks: MeadowHostCallbacks = {},
    initialQuality: QualityPreset = 'MEDIUM'
  ) {
    this.container = container;
    this.engine = engine;
    this.callbacks = callbacks;
    this.quality = initialQuality;

    const preset = MEADOW_PRESETS[this.quality];
    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, preset.pixelRatioCap));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = preset.gfx.shadows > 0;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.autoClear = false;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      68,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.12,
      1600
    );

    const hemi = new THREE.HemisphereLight(0xd4ecff, 0x4b6b3c, 1.15);
    const sunDir = new THREE.DirectionalLight(0xfff4d6, 1.05);
    sunDir.position.set(45, 75, 35);
    this.scene.add(hemi, sunDir);

    this.audio = new SpellAudioEngine();
    this.sim = new SpellSimulation(this.engine, { qualityPreset: this.quality });
    this.vfx = new SpellVfxRenderer(this.scene, this.quality);
  }

  public get audioEngine(): SpellAudioEngine {
    return this.audio;
  }

  public get qualityPreset(): QualityPreset {
    return this.quality;
  }

  public setInputBlocked(blocked: boolean): void {
    this.inputBlocked = blocked;
    if (blocked) this.keysDown.clear();
  }

  public setPreviewColor(hexColor: string): void {
    this.previewColor.set(hexColor);
  }

  public setQualityPreset(preset: QualityPreset): void {
    this.quality = preset;
    const cfg = MEADOW_PRESETS[preset];
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, cfg.pixelRatioCap));
    this.renderer.shadowMap.enabled = cfg.gfx.shadows > 0;
    if (this.meadow?.layers) {
      setVegetationCounts(this.meadow.layers, cfg.gfx);
    }
    this.bridge?.setQualityPreset(preset);
  }

  public async init(): Promise<void> {
    const say = (msg: string): void => this.callbacks.onStatus?.(msg);
    const turn = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

    say('Preparing sunlit meadow...');
    const presetCfg = MEADOW_PRESETS[this.quality];
    this.air = createAir();
    this.meadow = await createWorld({
      air: this.air,
      renderer: this.renderer,
      scene: this.scene,
      say,
      turn,
      graphics: presetCfg.gfx,
    });

    if (this.meadow.fov) this.camera.fov = this.meadow.fov;
    if (this.meadow.far) this.camera.far = this.meadow.far;
    this.camera.updateProjectionMatrix();

    // Physical unclimbable mountain cliffs ringing the lush meadow valley!
    this.cliffs = new ValleyCliffs(this.scene, (x, z) => this.sampleGround(x, z), {
      playableRadius: 78,
      cliffCount: 52,
    });

    say('Initializing volumetric fire, beam, black hole & twister shaders...');
    this.fx = createFx(this.air);
    if (this.fx.mesh) this.scene.add(this.fx.mesh);
    if (this.fx.group) this.scene.add(this.fx.group);

    const flames = createFlames(this.air, this.quality === 'LOW' ? 1400 : 2800);
    this.scene.add(flames.mesh);
    this.fire = createFire({ world: this.meadow, air: this.air, fx: this.fx, flames });

    this.beam = createBeam(this.air);
    this.scene.add(this.beam.mesh);

    say('Loading destructible hamlet...');
    this.ruin = await createRuin({
      air: this.air,
      meadow: this.meadow,
      scene: this.scene,
      fx: this.fx,
      say,
      turn,
    }).catch((err: unknown) => {
      console.warn('Destructible hamlet physics unavailable:', err);
      return null;
    });

    this.blast = createBlast({
      air: this.air,
      world: this.meadow,
      fx: this.fx,
      fire: this.fire,
      ruin: this.ruin,
      scene: this.scene,
    });
    this.hole = createHole({
      air: this.air,
      world: this.meadow,
      fx: this.fx,
      fire: this.fire,
      ruin: this.ruin,
      scene: this.scene,
    });
    this.twister = createTwister({
      air: this.air,
      world: this.meadow,
      fx: this.fx,
      fire: this.fire,
      ruin: this.ruin,
      scene: this.scene,
    });
    this.cleave = createCleave({
      air: this.air,
      world: this.meadow,
      ruin: this.ruin,
      fx: this.fx,
      scene: this.scene,
      camera: this.camera,
      heard: () => {},
    });

    try {
      this.staff = createStaff({ air: this.air, atlas: this.meadow.atlas });
      this.staff.resize?.(window.innerWidth / Math.max(1, window.innerHeight));
    } catch {
      this.staff = null;
    }

    if (this.meadow.start) {
      this.feet.set(
        this.meadow.start.x,
        this.sampleGround(this.meadow.start.x, this.meadow.start.z),
        this.meadow.start.z
      );
      this.yaw = this.meadow.start.yaw;
    } else {
      this.feet.set(0, this.sampleGround(0, 18), 18);
      this.yaw = 0;
    }
    this.pitch = -0.04;

    const adapter: DestructibleWorldAdapter = {
      getGroundHeight: (x, z) => this.sampleGround(x, z),
      touchesDestructible: (p, r) => (this.ruin ? this.ruin.touches(p, r) : false),
      blast: (p, r, power) => this.ruin?.blast(p, r, power),
      flatten: (p, r) => {
        this.ruin?.flatten(p, r);
      },
      heave: (x, z, r, power) => this.ruin?.heave(x, z, r, { power, up: 1.1 }),
      orbit: (c, reach, r, dt) => this.ruin?.orbit(c, this.scratchUp, reach, r, 0, dt),
      puff: (p, r, speed) => {
        this.ruin?.puff(p, 0, r, speed, r * 1.6);
      },
      markGround: (x, z, r, kind) => {
        this.meadow?.mark?.(x, z, r, kind === 'SCORCH' ? 0 : 1, 1);
      },
      igniteVolumetricFire: (x, z, r, strength = 0.85) => {
        this.fire?.ignite(x, z, r, strength);
        this.kindleRealMeadowTrees({ x, y: this.sampleGround(x, z), z }, r + 2.0);
      },
      quenchVolumetricFire: (x, z, r) => {
        if (this.fire?.quench(x, z, r)) {
          this.spawnFxPuffs({ x, y: this.sampleGround(x, z) + 0.5, z }, '#E1F5FE', 8, 2.8);
        }
      },
      fanVolumetricFire: (x, z, dx, dz, wide) => {
        this.fire?.fan(x, z, dx, dz, wide);
      },
      regrowMeadow: (x, z, r) => {
        this.fire?.regrow(x, z, r, 1.0);
      },
      frostRealTrees: (center, radius) => {
        this.frostRealMeadowTrees(center, radius);
      },
      fireVolumetricBeam: (origin, target, blueprint) => {
        this.beamFrom.set(origin.x, origin.y, origin.z);
        this.beamTo.set(target.x, target.y, target.z);
        this.beamOuterRgb = hexToRgbTuple(blueprint.vfx.primaryColor);
        this.beamCoreRgb = hexToRgbTuple(blueprint.vfx.coreColor);
        this.activeBeamTimer = 0.55;
      },
      triggerVolumetricBlast: (point) => {
        if (!this.blast) return;
        this.blast.cancel();
        this.blast.begin(new THREE.Vector3(point.x, point.y, point.z));
        this.activeBlastTimer = 0.45;
      },
      triggerVolumetricHole: (point) => {
        if (!this.hole) return;
        this.hole.release();
        this.hole.begin(new THREE.Vector3(point.x, point.y, point.z), this.camera.position.clone());
        this.activeHoleTimer = 4.2;
      },
      triggerVolumetricTwister: (point) => {
        if (!this.twister) return;
        this.twister.release();
        this.twisterTarget.set(point.x, point.y, point.z);
        this.twister.begin(this.twisterTarget.clone());
        this.activeTwisterTimer = 5.2;
      },
      triggerVolumetricCleave: (_origin, direction) => {
        if (!this.cleave) return;
        this.cleaveDir.set(direction.x, direction.y, direction.z).normalize();
        this.activeCleaveTimer = 0.75;
      },
      spawnFxPuff: (point, hex, count, lift = 2.4) => {
        this.spawnFxPuffs(point, hex, count, lift);
      },
      teleportCaster: (dest) => {
        this.feet.set(dest.x, this.sampleGround(dest.x, dest.z), dest.z);
        this.cliffs?.constrainFeet(this.feet);
        this.vel.set(0, 0, 0);
      },
      restoreWorldNear: () => {
        this.ruin?.reset();
        this.fire?.reset();
      },
      findNearestTarget: () => ({ x: 0, y: this.sampleGround(0, 0) + 3, z: 0 }),
    };

    this.bridge = new SpellBridge({
      sim: this.sim,
      vfx: this.vfx,
      scene: this.scene,
      audio: this.audio,
      world: adapter,
    });

    this.attachListeners();
    this.callbacks.onVitalityChange?.(this.playerHp, this.maxHp);
    say('Ready');

    this.lastFrameMs = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  public castSpell(blueprint: SpellBlueprint): void {
    if (!this.bridge) return;
    this.audio.unlock();
    this.camera.getWorldDirection(this.launchDir);

    if (this.staff?.tip) {
      this.staff.tip(this.camera, this.launchOrigin);
    } else {
      this.launchOrigin
        .copy(this.camera.position)
        .addScaledVector(this.launchDir, 1.35)
        .add(new THREE.Vector3(0.28, -0.24, 0));
    }

    this.castKick = 1.0;
    this.bridge.cast(
      blueprint,
      { x: this.launchOrigin.x, y: this.launchOrigin.y, z: this.launchOrigin.z },
      { x: this.launchDir.x, y: this.launchDir.y, z: this.launchDir.z }
    );
  }

  public resetMeadow(): void {
    this.bridge?.clear();
    this.fire?.reset();
    this.blast?.cancel();
    this.hole?.release();
    this.twister?.release();
    this.cleave?.clear();
    this.ruin?.reset();
    this.activeBeamTimer = 0;
    this.activeBlastTimer = 0;
    this.activeHoleTimer = 0;
    this.activeTwisterTimer = 0;
    this.activeCleaveTimer = 0;
    this.playerHp = this.maxHp;
    this.callbacks.onVitalityChange?.(this.playerHp, this.maxHp);
    this.callbacks.onStatus?.('Meadow structures & fires restored');
  }

  public requestPointerLock(): void {
    this.audio.unlock();
    this.renderer.domElement.requestPointerLock?.();
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('blur', this.clearHeldKeys);
    document.removeEventListener('visibilitychange', this.clearHeldKeys);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    this.cliffs?.dispose();
    this.bridge?.dispose();
    this.vfx.dispose();
    this.audio.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  private kindleRealMeadowTrees(center: Vec3, radius: number): void {
    const trees = this.meadow?.trees;
    if (!trees || !this.fire) return;
    for (let i = 1; i < trees.length; i++) {
      const tree = trees[i];
      if (!tree) continue;
      const hit = tree.clumps.some(
        ([x, y, z, cr]) => Math.hypot(x - center.x, y - center.y, z - center.z) < cr + radius
      );
      if (hit) {
        tree.frost = 0;
        this.fire.kindle(tree);
        this.meadow?.treeChanged?.(tree);
      }
    }
  }

  private frostRealMeadowTrees(center: Vec3, radius: number): void {
    const trees = this.meadow?.trees;
    if (!trees) return;
    for (let i = 1; i < trees.length; i++) {
      const tree = trees[i];
      if (!tree) continue;
      const hit = tree.clumps.some(
        ([x, y, z, cr]) => Math.hypot(x - center.x, y - center.y, z - center.z) < cr + radius
      );
      if (hit) {
        tree.frost = 1;
        this.meadow?.treeChanged?.(tree);
      }
    }
  }

  private spawnFxPuffs(point: Vec3, hexColor: string, count: number, lift: number): void {
    if (!this.fx?.spawn) return;
    const col = hexToRgbTuple(hexColor);
    for (let i = 0; i < count; i++) {
      this.fx.spawn({
        kind: 2,
        x: point.x + (Math.random() - 0.5) * 3.0,
        y: point.y + 0.3 + Math.random() * 0.8,
        z: point.z + (Math.random() - 0.5) * 3.0,
        vy: lift * (0.6 + Math.random() * 0.7),
        life: 1.4 + Math.random() * 0.8,
        size: [0.55, 2.0],
        colour: col,
        alpha: 0.55,
        wind: 0.4,
      });
    }
  }

  private sampleGround(x: number, z: number): number {
    try {
      return ground(x, z);
    } catch {
      return 0;
    }
  }

  private attachListeners(): void {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('blur', this.clearHeldKeys);
    document.addEventListener('visibilitychange', this.clearHeldKeys);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
  }

  private readonly clearHeldKeys = (): void => {
    this.keysDown.clear();
  };

  private readonly onResize = (): void => {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.staff?.resize?.(w / h);
  };

  private readonly onPointerLockChange = (): void => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    if (!this.pointerLocked) this.keysDown.clear();
  };

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (this.inputBlocked || e.metaKey || e.ctrlKey || e.altKey) return;
    this.keysDown.add(e.code);
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    this.keysDown.delete(e.code);
  };

  private readonly onMouseMove = (e: MouseEvent): void => {
    if (!this.pointerLocked || this.inputBlocked) return;
    const sensitivity = 0.0022;
    this.yaw -= e.movementX * sensitivity;
    this.pitch = Math.max(-1.42, Math.min(1.42, this.pitch - e.movementY * sensitivity));
  };

  private updateMovement(dt: number): number {
    let moveForward = 0;
    let moveRight = 0;

    if (!this.inputBlocked) {
      if (this.keysDown.has('KeyW')) moveForward += 1;
      if (this.keysDown.has('KeyS')) moveForward -= 1;
      if (this.keysDown.has('KeyD')) moveRight += 1;
      if (this.keysDown.has('KeyA')) moveRight -= 1;
    }

    const forwardX = -Math.sin(this.yaw);
    const forwardZ = -Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);

    let dirX = forwardX * moveForward + rightX * moveRight;
    let dirZ = forwardZ * moveForward + rightZ * moveRight;
    const len = Math.hypot(dirX, dirZ);
    if (len > 0) {
      dirX /= len;
      dirZ /= len;
    }

    const sprint = this.keysDown.has('ShiftLeft') || this.keysDown.has('ShiftRight');
    const speed = len > 0 ? MOVE_SPEED * (sprint ? SPRINT_MULTIPLIER : 1) : 0;

    this.feet.x += dirX * speed * dt;
    this.feet.z += dirZ * speed * dt;

    // Collide naturally against the physical rocky mountain cliff ring!
    this.cliffs?.constrainFeet(this.feet);

    if (this.grounded && !this.inputBlocked && this.keysDown.has('Space')) {
      this.vel.y = JUMP_VELOCITY;
      this.grounded = false;
    }

    this.vel.y -= GRAVITY * dt;
    this.feet.y += this.vel.y * dt;

    const floorY = this.sampleGround(this.feet.x, this.feet.z);
    if (this.feet.y <= floorY) {
      this.feet.y = floorY;
      this.vel.y = 0;
      this.grounded = true;
    }

    this.ruin?.block(this.feet);

    this.camera.position.set(this.feet.x, this.feet.y + EYE_HEIGHT, this.feet.z);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch;

    return speed;
  }

  private stepVolumetricEngines(dt: number, realDt: number, isTimeStopped: boolean): void {
    const simDt = isTimeStopped ? 0 : dt;

    // 1. Real volumetric tapering Beam
    if (this.beam) {
      if (this.activeBeamTimer > 0) {
        this.activeBeamTimer = Math.max(0, this.activeBeamTimer - realDt);
        const power = Math.min(1.4, (this.activeBeamTimer / 0.55) * 1.4);
        this.beam.set(
          this.beamFrom,
          this.beamTo,
          0,
          0.03,
          0.42,
          this.beamOuterRgb,
          this.beamCoreRgb,
          power
        );
      } else {
        this.beam.set(this.beamFrom, this.beamTo, 0, 0.01, 0.01, this.beamOuterRgb, this.beamCoreRgb, 0);
      }
    }

    // 2. Real volumetric Blast
    if (this.blast) {
      if (this.activeBlastTimer > 0 && !isTimeStopped) {
        this.activeBlastTimer -= dt;
        const ready = this.blast.gather(dt * 4.5);
        if (ready || this.activeBlastTimer <= 0) {
          this.blast.fire();
          this.activeBlastTimer = 0;
        }
      }
      this.blast.update(simDt, realDt, this.camera.position);
    }

    // 3. Real space-warping Black Hole
    if (this.hole) {
      if (this.activeHoleTimer > 0 && !isTimeStopped) {
        this.activeHoleTimer -= dt;
        const done = this.hole.hold(dt);
        if (done || this.activeHoleTimer <= 0) {
          this.hole.release();
          this.activeHoleTimer = 0;
        }
      }
      this.hole.update(simDt, realDt, this.camera.position);
    }

    // 4. Real towering Twister
    if (this.twister) {
      if (this.activeTwisterTimer > 0 && !isTimeStopped) {
        this.activeTwisterTimer -= dt;
        const done = this.twister.steer(this.twisterTarget, dt);
        if (done || this.activeTwisterTimer <= 0) {
          this.twister.release();
          this.activeTwisterTimer = 0;
        }
      }
      this.twister.update(simDt, realDt, this.camera.position);
    }

    // 5. Real Dimension Cleave
    if (this.cleave) {
      if (this.activeCleaveTimer > 0) {
        this.activeCleaveTimer = Math.max(0, this.activeCleaveTimer - realDt);
        this.cleave.hold(this.activeCleaveTimer > 0.15, this.camera.position, this.cleaveDir);
      } else if (this.cleave.phase !== 'idle') {
        this.cleave.hold(false, this.camera.position, this.cleaveDir);
      }
    }

    // 6. Real moving volumetric meadow flames + fx particle engine
    this.fire?.step(simDt, this.camera.position);
    this.fx?.update?.(simDt, realDt);
  }

  private updatePlayerVitality(dt: number): void {
    if (!this.bridge) return;
    const sample = this.bridge.zones.sampleFieldAt({
      x: this.feet.x,
      y: this.feet.y + 0.8,
      z: this.feet.z,
    });

    if (sample.healPerSec > 0) {
      this.playerHp = Math.min(this.maxHp, this.playerHp + sample.healPerSec * dt);
    }
    if (sample.ignite) {
      this.playerHp = Math.max(10, this.playerHp - 8 * dt);
    }
    const activeDrains = this.bridge.zones.list().filter((z) => z.kind === 'DRAIN_RING');
    if (activeDrains.length > 0) {
      this.playerHp = Math.min(this.maxHp, this.playerHp + activeDrains.length * 5 * dt);
    }

    const rounded = Math.round(this.playerHp);
    if (rounded !== this.lastReportedHp) {
      this.lastReportedHp = rounded;
      this.callbacks.onVitalityChange?.(rounded, this.maxHp);
    }
  }

  private readonly loop = (nowMs: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);

    const realDt = Math.min(0.04, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000));
    this.lastFrameMs = nowMs;

    const isTimeStopped = this.bridge?.hasActiveTimeStop() ?? false;
    const worldPace =
      (this.blast?.pace ?? 1) * (this.hole?.pace ?? 1) * (this.cleave?.pace ?? 1);
    const dt = isTimeStopped ? 0 : realDt * worldPace;

    if (this.air && !isTimeStopped) {
      this.air.uniforms.uNow.value += dt;
    }

    const moveSpeed = this.updateMovement(realDt);
    this.meadow?.update?.(isTimeStopped ? 0.0001 : dt, this.feet, this.camera, moveSpeed);

    if (!isTimeStopped) {
      this.ruin?.update(Math.min(dt, 1 / 60));
    }

    this.stepVolumetricEngines(dt, realDt, isTimeStopped);

    if (this.bridge) {
      const events = this.bridge.update(realDt, {
        x: this.feet.x,
        y: this.feet.y,
        z: this.feet.z,
      });
      this.updatePlayerVitality(realDt);

      for (const evt of events) {
        if (evt.type === 'spell:reaction') {
          this.callbacks.onReaction?.(String(evt.payload['displayName'] ?? 'Reaction'));
        }
      }
    }

    this.castKick = Math.max(0, this.castKick - realDt * 3.5);
    this.staff?.cast?.(this.previewColor, 1.0 + this.castKick * 0.8, 0, this.castKick, realDt, 0);

    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);

    if (this.staff?.scene && this.staff.camera) {
      this.renderer.clearDepth();
      this.renderer.render(this.staff.scene, this.staff.camera);
    } else if (this.staff?.render) {
      this.staff.render(this.renderer);
    }

    this.fpsAccum += realDt;
    this.fpsFrames++;
    if (this.fpsAccum >= 0.5) {
      const fps = Math.round(this.fpsFrames / this.fpsAccum);
      this.callbacks.onFpsUpdate?.(fps, this.bridge?.activeSpellCount ?? 0);
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }
  };
}

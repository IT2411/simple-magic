import * as THREE from 'three';
import { SpellAudioEngine } from '../core/audio/spell-audio';
import { SpellSimulation } from '../core/simulation/spell-simulation';
import type { SpellEngine } from '../core/spell-engine/spell-engine';
import type { QualityPreset, SpellBlueprint } from '../core/types';
import { SpellVfxRenderer } from '../core/vfx/spell-vfx-renderer';
import { createAir } from './small-magic/air.js';
import { createFx } from './small-magic/fx.js';
import { loadGraphics } from './small-magic/graphics.js';
import { createWorld, ground } from './small-magic/meadow/world.js';
import { createRuin, type SmallMagicRuin } from './small-magic/ruin.js';
import { createStaff, type SmallMagicStaff } from './small-magic/staff.js';
import { type DestructibleWorldAdapter, SpellBridge } from './spell-bridge';

export interface MeadowHostCallbacks {
  onStatus?: (message: string) => void;
  onFpsUpdate?: (fps: number, activeSpells: number) => void;
  onReaction?: (name: string) => void;
}

const EYE_HEIGHT = 1.66;
const MOVE_SPEED = 7.5;
const SPRINT_MULTIPLIER = 1.65;
const JUMP_VELOCITY = 6.2;
const GRAVITY = 18.0;

export class MeadowHost {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly vfx: SpellVfxRenderer;
  private readonly audio: SpellAudioEngine;
  private readonly sim: SpellSimulation;
  private bridge: SpellBridge | null = null;

  private air: ReturnType<typeof createAir> | null = null;
  private meadow: Awaited<ReturnType<typeof createWorld>> | null = null;
  private fx: ReturnType<typeof createFx> | null = null;
  private ruin: SmallMagicRuin | null = null;
  private staff: SmallMagicStaff | null = null;

  private readonly feet = new THREE.Vector3(0, 0, 18);
  private readonly vel = new THREE.Vector3();
  private yaw = 0;
  private pitch = -0.05;
  private grounded = true;
  private readonly keysDown = new Set<string>();
  private pointerLocked = false;
  private inputBlocked = false;

  private readonly previewColor = new THREE.Color('#FF5722');
  private castKick = 0;
  private readonly launchOrigin = new THREE.Vector3();
  private readonly launchDir = new THREE.Vector3();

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

    this.renderer = new THREE.WebGLRenderer({
      antialias: initialQuality === 'HIGH',
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, initialQuality === 'LOW' ? 1 : 1.5));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = initialQuality !== 'LOW';
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      68,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.08,
      360
    );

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
    if (blocked) {
      this.keysDown.clear();
    }
  }

  public setPreviewColor(hexColor: string): void {
    this.previewColor.set(hexColor);
  }

  public setQualityPreset(preset: QualityPreset): void {
    this.quality = preset;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, preset === 'LOW' ? 1 : 1.5));
    this.renderer.shadowMap.enabled = preset !== 'LOW';
    this.bridge?.setQualityPreset(preset);
  }

  public async init(): Promise<void> {
    const say = (msg: string): void => this.callbacks.onStatus?.(msg);
    const turn = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

    say('Preparing sunlit meadow...');
    const graphics = loadGraphics();
    this.air = createAir();
    this.meadow = await createWorld({
      air: this.air,
      renderer: this.renderer,
      scene: this.scene,
      say,
      turn,
      graphics,
    });

    this.fx = createFx(this.air);

    say('Loading destructible hamlet...');
    this.ruin = await createRuin({
      air: this.air,
      meadow: this.meadow,
      scene: this.scene,
      fx: this.fx,
      say,
      turn,
    }).catch((err: unknown) => {
      console.warn('Destructible hamlet physics unavailable (fallback to meadow terrain):', err);
      return null;
    });

    try {
      this.staff = createStaff({ air: this.air, atlas: this.meadow.atlas });
      this.staff.resize?.(window.innerWidth / Math.max(1, window.innerHeight));
    } catch (err) {
      console.warn('Staff overlay skipped:', err);
      this.staff = null;
    }

    // Place player on meadow ground looking toward the hamlet buildings
    const startY = this.sampleGround(this.feet.x, this.feet.z);
    this.feet.y = startY;
    this.yaw = 0;
    this.pitch = -0.04;

    const adapter: DestructibleWorldAdapter = {
      getGroundHeight: (x, z) => this.sampleGround(x, z),
      touchesDestructible: (p, r) => (this.ruin ? this.ruin.touches(p, r) : false),
      blast: (p, r, power) => this.ruin?.blast(p, r, power),
      heave: (x, z, r, power) => this.ruin?.heave(x, z, r, { power, up: 1.1 }),
      orbit: (c, reach, r, dt) =>
        this.ruin?.orbit(c, new THREE.Vector3(0, 1, 0), reach, r, 0, dt),
      puff: (p, r, speed) => {
        this.ruin?.puff(p, 0, r, speed, r * 1.6);
      },
      findNearestTarget: () => ({ x: 0, y: this.sampleGround(0, 0) + 3, z: 0 }),
    };

    this.bridge = new SpellBridge({
      sim: this.sim,
      vfx: this.vfx,
      audio: this.audio,
      world: adapter,
    });

    this.attachListeners();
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
        .addScaledVector(this.launchDir, 1.15)
        .add(new THREE.Vector3(0, -0.18, 0));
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
    this.ruin?.reset();
    this.callbacks.onStatus?.('Meadow structures restored');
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
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    this.vfx.dispose();
    this.audio.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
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
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
  }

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
  };

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (this.inputBlocked) return;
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

  private updateMovement(dt: number): void {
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
    const speed = MOVE_SPEED * (sprint ? SPRINT_MULTIPLIER : 1);

    this.feet.x += dirX * speed * dt;
    this.feet.z += dirZ * speed * dt;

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
  }

  private readonly loop = (nowMs: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);

    const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000));
    this.lastFrameMs = nowMs;

    if (this.air) {
      this.air.uniforms.uNow.value += dt;
    }

    this.updateMovement(dt);

    const horizSpeed = Math.hypot(this.vel.x, this.vel.z);
    this.meadow?.update?.(dt, this.feet, this.camera, horizSpeed);
    this.ruin?.update(dt);
    this.fx?.update?.(dt);

    if (this.bridge) {
      const events = this.bridge.update(dt);
      for (const evt of events) {
        if (evt.type === 'spell:reaction') {
          this.callbacks.onReaction?.(String(evt.payload['displayName'] ?? 'Reaction'));
        }
      }
    }

    this.castKick = Math.max(0, this.castKick - dt * 3.5);
    this.staff?.cast?.(this.previewColor, 1.0 + this.castKick * 0.8, 0, this.castKick, dt, 0);

    this.renderer.autoClear = true;
    this.renderer.render(this.scene, this.camera);

    if (this.staff?.scene && this.staff.camera) {
      this.renderer.autoClear = false;
      this.renderer.clearDepth();
      this.renderer.render(this.staff.scene, this.staff.camera);
      this.renderer.autoClear = true;
    } else if (this.staff?.render) {
      this.staff.render(this.renderer);
    }

    this.fpsAccum += dt;
    this.fpsFrames++;
    if (this.fpsAccum >= 0.5) {
      const fps = Math.round(this.fpsFrames / this.fpsAccum);
      this.callbacks.onFpsUpdate?.(fps, this.bridge?.activeSpellCount ?? 0);
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }
  };
}

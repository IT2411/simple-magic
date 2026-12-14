import { SpellAudioEngine } from '../core/audio/spell-audio';
import { SpellSimulation } from '../core/simulation/spell-simulation';
import type { SpellEngine } from '../core/spell-engine/spell-engine';
import type { QualityPreset, SpellBlueprint, Vec3 } from '../core/types';
import type { MeadowHostCallbacks } from './meadow-host';

interface BurstParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  color: string;
  size: number;
}

/**
 * Lightweight 2D Canvas fallback host used only when WebGL is disabled by the browser.
 * Runs the exact same SpellEngine, SpellSimulation, and SpellAudioEngine.
 */
export class Canvas2DFallbackHost {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly audio: SpellAudioEngine;
  private readonly sim: SpellSimulation;
  private readonly callbacks: MeadowHostCallbacks;
  private readonly particles: BurstParticle[] = [];

  private previewColor = '#FF5722';
  private aimX = 0;
  private aimY = 0;
  private rafId = 0;
  private lastMs = 0;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private disposed = false;

  public constructor(
    container: HTMLElement,
    engine: SpellEngine,
    callbacks: MeadowHostCallbacks = {},
    initialQuality: QualityPreset = 'MEDIUM'
  ) {
    this.callbacks = callbacks;
    this.audio = new SpellAudioEngine();
    this.sim = new SpellSimulation(engine, { qualityPreset: initialQuality, gravity: 0 });

    this.canvas = document.createElement('canvas');
    this.canvas.style.cssText = 'display:block;width:100%;height:100%;';
    container.appendChild(this.canvas);

    const ctx = this.canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not acquire 2D Canvas context.');
    }
    this.ctx = ctx;

    this.onResize();
    window.addEventListener('resize', this.onResize);
    window.addEventListener('mousemove', this.onMouseMove);
  }

  public get audioEngine(): SpellAudioEngine {
    return this.audio;
  }

  public async init(): Promise<void> {
    this.callbacks.onStatus?.(
      'WebGL disabled in browser — running 2D Fallback Arena (enable GPU acceleration in opera://flags for 3D meadow)'
    );
    this.lastMs = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  public setInputBlocked(_blocked: boolean): void {
    // Keyboard movement is not used in the 2D arena fallback
  }

  public setPreviewColor(hexColor: string): void {
    this.previewColor = hexColor;
  }

  public setQualityPreset(preset: QualityPreset): void {
    this.sim.setQualityPreset(preset);
  }

  public castSpell(blueprint: SpellBlueprint): void {
    this.audio.unlock();
    const cx = this.canvas.width * 0.5;
    const cy = this.canvas.height * 0.52;
    const dx = this.aimX - cx;
    const dz = this.aimY - cy;
    const len = Math.hypot(dx, dz) || 1;
    this.sim.spawnSpell(blueprint, { x: 0, y: 2, z: 0 }, { x: dx / len, y: 0, z: dz / len });
    this.audio.playSpellCast(blueprint);
  }

  public resetMeadow(): void {
    this.sim.clear();
    this.particles.length = 0;
  }

  public requestPointerLock(): void {
    this.audio.unlock();
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('mousemove', this.onMouseMove);
    this.audio.dispose();
    this.canvas.remove();
  }

  private readonly onResize = (): void => {
    this.canvas.width = window.innerWidth;
    this.canvas.height = window.innerHeight;
    if (this.aimX === 0 && this.aimY === 0) {
      this.aimX = this.canvas.width * 0.65;
      this.aimY = this.canvas.height * 0.45;
    }
  };

  private readonly onMouseMove = (e: MouseEvent): void => {
    this.aimX = e.clientX;
    this.aimY = e.clientY;
  };

  private readonly loop = (nowMs: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);

    const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastMs) / 1000));
    this.lastMs = nowMs;

    const scale = 18;
    const cx = this.canvas.width * 0.5;
    const cy = this.canvas.height * 0.52;
    const targetWorld: Vec3 = {
      x: (this.aimX - cx) / scale,
      y: 2,
      z: (this.aimY - cy) / scale,
    };

    this.sim.step(dt, {
      getGroundHeight: () => -10,
      findNearestTarget: () => targetWorld,
    });

    const events = this.sim.drainEvents();
    this.sim.drainRadialForces();

    for (const evt of events) {
      if (evt.type === 'spell:reaction') {
        this.callbacks.onReaction?.(String(evt.payload['displayName'] ?? 'Reaction'));
        this.audio.playReaction();
      }
    }

    // Draw dark arcane arena
    const ctx = this.ctx;
    ctx.fillStyle = '#0d1220';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    // Subtle meadow grid rings
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    for (const r of [100, 200, 320]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Wizard caster halo at center
    ctx.beginPath();
    ctx.arc(cx, cy, 14, 0, Math.PI * 2);
    ctx.fillStyle = this.previewColor;
    ctx.globalAlpha = 0.85;
    ctx.fill();
    ctx.globalAlpha = 1;

    // Render active spells & trail particles
    for (const entity of this.sim.listEntities()) {
      const sx = cx + entity.position.x * scale;
      const sy = cy + entity.position.z * scale;
      const r = Math.max(6, entity.radius * scale * 0.75);

      this.particles.push({
        x: sx + (Math.random() - 0.5) * r,
        y: sy + (Math.random() - 0.5) * r,
        vx: (Math.random() - 0.5) * 35,
        vy: (Math.random() - 0.5) * 35,
        age: 0,
        life: 0.4,
        color: entity.blueprint.vfx.primaryColor,
        size: Math.max(2, r * 0.35),
      });

      ctx.save();
      ctx.globalAlpha = entity.phaseRemaining > 0 ? 0.35 : 0.92;
      ctx.shadowColor = entity.blueprint.vfx.primaryColor;
      ctx.shadowBlur = 18;
      ctx.fillStyle = entity.blueprint.vfx.primaryColor;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = entity.blueprint.vfx.coreColor;
      ctx.beginPath();
      ctx.arc(sx, sy, r * 0.45, 0, Math.PI * 2);
      ctx.fill();

      if (entity.isDelayed) {
        ctx.strokeStyle = entity.blueprint.vfx.secondaryColor;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(sx, sy, r * 1.5, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Update & render particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      if (!p) continue;
      p.age += dt;
      if (p.age >= p.life) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      ctx.globalAlpha = 1 - p.age / p.life;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (1 - p.age / p.life), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    this.fpsAccum += dt;
    this.fpsFrames++;
    if (this.fpsAccum >= 0.5) {
      this.callbacks.onFpsUpdate?.(
        Math.round(this.fpsFrames / this.fpsAccum),
        this.sim.activeCount
      );
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }
  };
}

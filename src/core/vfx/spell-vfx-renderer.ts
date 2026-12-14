import * as THREE from 'three';
import type { SimulationEvent } from '../simulation/spell-simulation';
import type { QualityPreset, SpellEntityState, Vec3 } from '../types';

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  lifetime: number;
  size: number;
  color: THREE.Color;
}

interface ActiveSpellVisual {
  readonly group: THREE.Group;
  readonly coreMesh: THREE.Mesh;
  readonly haloMesh: THREE.Mesh;
  readonly delayRing: THREE.Mesh;
  readonly primaryColor: THREE.Color;
  readonly secondaryColor: THREE.Color;
  readonly pointLight: THREE.PointLight | null;
}

interface QualityBudget {
  readonly maxParticles: number;
  readonly maxLights: number;
  readonly trailSpawnRate: number;
  readonly burstParticles: number;
}

const VFX_BUDGETS: Record<QualityPreset, QualityBudget> = {
  LOW: { maxParticles: 300, maxLights: 0, trailSpawnRate: 14, burstParticles: 16 },
  MEDIUM: { maxParticles: 900, maxLights: 4, trailSpawnRate: 28, burstParticles: 32 },
  HIGH: { maxParticles: 2000, maxLights: 8, trailSpawnRate: 48, burstParticles: 56 },
};

export class SpellVfxRenderer {
  private readonly scene: THREE.Scene;
  private readonly rootGroup = new THREE.Group();
  private readonly activeVisuals = new Map<string, ActiveSpellVisual>();

  // Shared procedural geometries (zero per-cast geometry allocation)
  private readonly orbGeo = new THREE.IcosahedronGeometry(1, 2);
  private readonly shardGeo = new THREE.OctahedronGeometry(1, 0);
  private readonly haloGeo = new THREE.TorusGeometry(1.35, 0.08, 8, 24);
  private readonly delayRingGeo = new THREE.RingGeometry(1.4, 1.75, 24);
  private readonly particleGeo = new THREE.IcosahedronGeometry(0.14, 0);

  // Instanced particle system (1 single draw call for all particles)
  private readonly particleMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  private particleMesh: THREE.InstancedMesh;
  private particles: ParticleSlot[] = [];
  private particleCursor = 0;

  // Reusable scratch objects (zero GC churn inside animation frames)
  private readonly dummy = new THREE.Object3D();
  private readonly zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
  private readonly scratchColor = new THREE.Color();

  private budget: QualityBudget;
  private activeLightCount = 0;

  public constructor(scene: THREE.Scene, preset: QualityPreset = 'MEDIUM') {
    this.scene = scene;
    this.budget = VFX_BUDGETS[preset];
    this.rootGroup.name = 'SimpleMagicVfxRoot';
    this.scene.add(this.rootGroup);

    this.particleMesh = this.createInstancedParticles(this.budget.maxParticles);
    this.rootGroup.add(this.particleMesh);
  }

  public get maxParticles(): number {
    return this.budget.maxParticles;
  }

  public get activeVisualCount(): number {
    return this.activeVisuals.size;
  }

  public get activeParticleCount(): number {
    let count = 0;
    for (const p of this.particles) {
      if (p.active) count++;
    }
    return count;
  }

  public setQualityPreset(preset: QualityPreset): void {
    const next = VFX_BUDGETS[preset];
    if (next.maxParticles === this.budget.maxParticles && next.maxLights === this.budget.maxLights) {
      return;
    }
    this.budget = next;
    this.rootGroup.remove(this.particleMesh);
    this.particleMesh.dispose();
    this.particleMesh = this.createInstancedParticles(this.budget.maxParticles);
    this.rootGroup.add(this.particleMesh);
  }

  /**
   * Synchronizes visual meshes with live SpellSimulation entities and advances particles.
   */
  public sync(entities: readonly SpellEntityState[], events: readonly SimulationEvent[], dt: number): void {
    const seenIds = new Set<string>();

    for (const entity of entities) {
      seenIds.add(entity.entityId);
      let visual = this.activeVisuals.get(entity.entityId);
      if (!visual) {
        visual = this.createSpellVisual(entity);
        this.activeVisuals.set(entity.entityId, visual);
      }

      visual.group.position.set(entity.position.x, entity.position.y, entity.position.z);
      const scale = Math.max(0.18, entity.radius);
      visual.coreMesh.scale.setScalar(scale);

      const spinRate = Math.max(1.2, Math.abs(entity.blueprint.stats.angularVelocity) + 1.5);
      visual.coreMesh.rotation.y += spinRate * dt;
      visual.coreMesh.rotation.x += spinRate * 0.6 * dt;

      visual.haloMesh.scale.setScalar(scale);
      visual.haloMesh.rotation.z += spinRate * 1.4 * dt;
      visual.haloMesh.rotation.x += spinRate * 0.8 * dt;

      // Translucent shimmer while PHASE is active
      const coreMat = visual.coreMesh.material as THREE.MeshStandardMaterial;
      coreMat.opacity = entity.phaseRemaining > 0 ? 0.35 : 0.96;

      // Rotating arcane delay telegraph ring while suspended by DELAY
      visual.delayRing.visible = entity.isDelayed;
      if (entity.isDelayed) {
        visual.delayRing.scale.setScalar(scale * (1 + Math.sin(entity.age * 10) * 0.12));
        visual.delayRing.rotation.z -= 3.5 * dt;
      }

      // Emit trailing particles smoothly within quality budget
      const spawnProb = this.budget.trailSpawnRate * dt;
      const toSpawn = Math.floor(spawnProb) + (Math.random() < spawnProb % 1 ? 1 : 0);
      for (let i = 0; i < toSpawn; i++) {
        const useSecondary = entity.blueprint.elements.length > 1 && i % 2 === 1;
        this.spawnParticle(
          entity.position,
          {
            x: (Math.random() - 0.5) * 2.4 - entity.velocity.x * 0.08,
            y: (Math.random() - 0.5) * 2.4 + 0.6,
            z: (Math.random() - 0.5) * 2.4 - entity.velocity.z * 0.08,
          },
          useSecondary ? visual.secondaryColor : visual.primaryColor,
          scale * 0.55,
          0.35 + Math.random() * 0.3
        );
      }
    }

    // Handle impact & reaction particle bursts
    for (const evt of events) {
      if (evt.type === 'spell:impact') {
        const point = evt.payload['point'] as Vec3 | undefined;
        const entityId = String(evt.payload['entityId'] ?? '');
        const visual = this.activeVisuals.get(entityId);
        if (point) {
          this.spawnBurst(
            point,
            visual?.primaryColor ?? this.scratchColor.set('#FFAB00'),
            this.budget.burstParticles,
            8
          );
        }
      } else if (evt.type === 'spell:reaction') {
        const point = evt.payload['point'] as Vec3 | undefined;
        if (point) {
          this.spawnBurst(
            point,
            this.scratchColor.set('#FFFFFF'),
            Math.round(this.budget.burstParticles * 1.4),
            12
          );
        }
      }
    }

    // Remove expired spell visuals cleanly
    for (const [id, visual] of this.activeVisuals.entries()) {
      if (!seenIds.has(id)) {
        this.removeSpellVisual(id, visual);
      }
    }

    this.stepParticles(dt);
  }

  public spawnBurst(origin: Vec3, color: THREE.Color, count: number, speed: number): void {
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const v = speed * (0.4 + Math.random() * 0.8);
      this.spawnParticle(
        origin,
        {
          x: Math.sin(phi) * Math.cos(theta) * v,
          y: Math.abs(Math.cos(phi)) * v + 1.5,
          z: Math.sin(phi) * Math.sin(theta) * v,
        },
        color,
        0.45 + Math.random() * 0.45,
        0.4 + Math.random() * 0.4
      );
    }
  }

  public dispose(): void {
    for (const [id, visual] of this.activeVisuals.entries()) {
      this.removeSpellVisual(id, visual);
    }
    this.rootGroup.remove(this.particleMesh);
    this.particleMesh.dispose();
    this.orbGeo.dispose();
    this.shardGeo.dispose();
    this.haloGeo.dispose();
    this.delayRingGeo.dispose();
    this.particleGeo.dispose();
    this.particleMat.dispose();
    this.scene.remove(this.rootGroup);
  }

  private createInstancedParticles(maxCount: number): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(this.particleGeo, this.particleMat, maxCount);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;

    this.particles = [];
    this.particleCursor = 0;
    const white = new THREE.Color(0xffffff);

    for (let i = 0; i < maxCount; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        lifetime: 1,
        size: 0,
        color: new THREE.Color(0xffffff),
      });
      mesh.setMatrixAt(i, this.zeroMatrix);
      mesh.setColorAt(i, white);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    return mesh;
  }

  private createSpellVisual(entity: SpellEntityState): ActiveSpellVisual {
    const group = new THREE.Group();
    const { vfx, tags } = entity.blueprint;
    const primaryColor = new THREE.Color(vfx.primaryColor);
    const secondaryColor = new THREE.Color(vfx.secondaryColor);
    const coreColor = new THREE.Color(vfx.coreColor);

    const isSharp = tags.includes('SHARP') || tags.includes('PIERCING');
    const coreMat = new THREE.MeshStandardMaterial({
      color: coreColor,
      emissive: primaryColor,
      emissiveIntensity: Math.min(2.5, vfx.emissiveIntensity),
      roughness: 0.25,
      metalness: 0.1,
      transparent: true,
      opacity: 0.96,
    });
    const coreMesh = new THREE.Mesh(isSharp ? this.shardGeo : this.orbGeo, coreMat);
    group.add(coreMesh);

    const haloMat = new THREE.MeshBasicMaterial({
      color: secondaryColor,
      transparent: true,
      opacity: entity.blueprint.elements.length > 1 || tags.includes('VORTEX') ? 0.85 : 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const haloMesh = new THREE.Mesh(this.haloGeo, haloMat);
    group.add(haloMesh);

    const delayMat = new THREE.MeshBasicMaterial({
      color: primaryColor,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.8,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const delayRing = new THREE.Mesh(this.delayRingGeo, delayMat);
    delayRing.visible = entity.isDelayed;
    group.add(delayRing);

    let pointLight: THREE.PointLight | null = null;
    if (this.activeLightCount < this.budget.maxLights) {
      pointLight = new THREE.PointLight(primaryColor, 2.2, 12);
      group.add(pointLight);
      this.activeLightCount++;
    }

    this.rootGroup.add(group);

    return {
      group,
      coreMesh,
      haloMesh,
      delayRing,
      primaryColor,
      secondaryColor,
      pointLight,
    };
  }

  private removeSpellVisual(id: string, visual: ActiveSpellVisual): void {
    this.rootGroup.remove(visual.group);
    (visual.coreMesh.material as THREE.Material).dispose();
    (visual.haloMesh.material as THREE.Material).dispose();
    (visual.delayRing.material as THREE.Material).dispose();
    if (visual.pointLight) {
      this.activeLightCount = Math.max(0, this.activeLightCount - 1);
    }
    this.activeVisuals.delete(id);
  }

  private spawnParticle(
    origin: Vec3,
    velocity: Vec3,
    color: THREE.Color,
    size: number,
    lifetime: number
  ): void {
    if (this.particles.length === 0) return;
    const slot = this.particles[this.particleCursor];
    this.particleCursor = (this.particleCursor + 1) % this.particles.length;
    if (!slot) return;

    slot.active = true;
    slot.x = origin.x;
    slot.y = origin.y;
    slot.z = origin.z;
    slot.vx = velocity.x;
    slot.vy = velocity.y;
    slot.vz = velocity.z;
    slot.age = 0;
    slot.lifetime = Math.max(0.1, lifetime);
    slot.size = size;
    slot.color.copy(color);
  }

  private stepParticles(dt: number): void {
    let anyDirty = false;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p || !p.active) continue;

      p.age += dt;
      if (p.age >= p.lifetime) {
        p.active = false;
        this.particleMesh.setMatrixAt(i, this.zeroMatrix);
        anyDirty = true;
        continue;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vy -= 2.5 * dt;

      const lifeRatio = 1 - p.age / p.lifetime;
      const scale = Math.max(0.01, p.size * lifeRatio);
      this.dummy.position.set(p.x, p.y, p.z);
      this.dummy.scale.setScalar(scale);
      this.dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, this.dummy.matrix);
      this.particleMesh.setColorAt(i, p.color);
      anyDirty = true;
    }

    if (anyDirty) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) {
        this.particleMesh.instanceColor.needsUpdate = true;
      }
    }
  }
}

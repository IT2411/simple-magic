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
  r: number;
  g: number;
  b: number;
}

interface ShockwaveRing {
  readonly mesh: THREE.Mesh;
  readonly material: THREE.MeshBasicMaterial;
  age: number;
  duration: number;
  maxScale: number;
}

interface ActiveSpellVisual {
  readonly group: THREE.Group;
  readonly coreMesh: THREE.Mesh;
  readonly coreMat: THREE.ShaderMaterial;
  readonly auraMesh: THREE.Mesh;
  readonly auraMat: THREE.ShaderMaterial;
  readonly haloMesh: THREE.Mesh;
  readonly delayRing: THREE.Mesh;
  readonly lightningMesh: THREE.LineSegments | null;
  readonly primaryColor: THREE.Color;
  readonly secondaryColor: THREE.Color;
  readonly pointLight: THREE.PointLight | null;
}

interface QualityBudget {
  readonly maxParticles: number;
  readonly maxLights: number;
  readonly trailSpawnRate: number;
  readonly burstParticles: number;
  readonly particlePixelScale: number;
}

const VFX_BUDGETS: Record<QualityPreset, QualityBudget> = {
  LOW: { maxParticles: 240, maxLights: 0, trailSpawnRate: 16, burstParticles: 18, particlePixelScale: 24 },
  MEDIUM: { maxParticles: 650, maxLights: 2, trailSpawnRate: 30, burstParticles: 32, particlePixelScale: 28 },
  HIGH: { maxParticles: 1400, maxLights: 4, trailSpawnRate: 48, burstParticles: 52, particlePixelScale: 32 },
};

const CORE_VERTEX_SHADER = `
  uniform float uTime;
  uniform float uNoiseAmp;
  varying vec3 vNormalDir;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;
  varying float vNoise;

  float hash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  float noise3(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
          mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
          mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
      f.z
    );
  }

  void main() {
    float n1 = noise3(position * 2.6 + vec3(0.0, -uTime * 2.8, uTime * 1.4));
    float n2 = noise3(position * 5.2 - vec3(uTime * 3.1, 0.0, uTime * 2.0));
    float n = n1 * 0.65 + n2 * 0.35;
    vNoise = n;
    vLocalPos = position;

    vec3 displaced = position + normal * ((n - 0.5) * uNoiseAmp);
    vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);
    vNormalDir = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const CORE_FRAGMENT_SHADER = `
  uniform vec3 uPrimaryColor;
  uniform vec3 uSecondaryColor;
  uniform vec3 uCoreColor;
  uniform float uOpacity;
  uniform float uIsVoid;
  varying vec3 vNormalDir;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;
  varying float vNoise;

  void main() {
    float fresnel = pow(1.0 - max(dot(normalize(vNormalDir), normalize(vViewDir)), 0.0), 2.2);
    vec3 col;
    if (uIsVoid > 0.5) {
      // Dark gravitational singularity center with blazing glowing rim
      col = mix(vec3(0.02, 0.0, 0.05), uPrimaryColor * 1.8, smoothstep(0.28, 0.9, fresnel + vNoise * 0.28));
      col += uSecondaryColor * fresnel * 1.4;
    } else {
      vec3 swirl = mix(uPrimaryColor, uSecondaryColor, smoothstep(0.25, 0.8, vNoise));
      col = mix(uCoreColor * 1.25, swirl * 1.35, smoothstep(0.12, 0.72, fresnel + (1.0 - vNoise) * 0.35));
      col += uPrimaryColor * fresnel * 0.95;
    }
    gl_FragColor = vec4(col, uOpacity);
  }
`;

const AURA_VERTEX_SHADER = `
  varying vec3 vNormalDir;
  varying vec3 vViewDir;
  void main() {
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormalDir = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const AURA_FRAGMENT_SHADER = `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec3 vNormalDir;
  varying vec3 vViewDir;
  void main() {
    float rim = pow(1.0 - max(dot(normalize(vNormalDir), normalize(vViewDir)), 0.0), 2.6);
    gl_FragColor = vec4(uColor * 1.5, rim * uOpacity);
  }
`;

const PARTICLE_VERTEX_SHADER = `
  attribute float aSize;
  attribute vec3 aColor;
  attribute float aAlpha;
  uniform float uPixelScale;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vColor = aColor;
    vAlpha = aAlpha;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    float dist = max(1.0, -mvPosition.z);
    gl_PointSize = clamp((aSize * uPixelScale * 12.0) / dist, 2.0, 96.0);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const PARTICLE_FRAGMENT_SHADER = `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec2 centered = gl_PointCoord - vec2(0.5);
    float d = length(centered);
    if (d > 0.5) discard;
    float glow = pow(1.0 - d * 2.0, 2.0);
    vec3 brightCore = mix(vColor, vec3(1.0), glow * 0.45);
    gl_FragColor = vec4(brightCore, glow * vAlpha);
  }
`;

export class SpellVfxRenderer {
  private readonly scene: THREE.Scene;
  private readonly rootGroup = new THREE.Group();
  private readonly activeVisuals = new Map<string, ActiveSpellVisual>();
  private readonly shockwaves: ShockwaveRing[] = [];

  // Shared procedural geometries
  private readonly orbGeo = new THREE.IcosahedronGeometry(0.85, 3);
  private readonly shardGeo = new THREE.OctahedronGeometry(0.95, 0);
  private readonly boulderGeo = new THREE.DodecahedronGeometry(0.9, 1);
  private readonly auraGeo = new THREE.SphereGeometry(1.28, 20, 16);
  private readonly haloGeo = new THREE.TorusGeometry(1.38, 0.055, 8, 32);
  private readonly delayRingGeo = new THREE.RingGeometry(1.45, 1.75, 32);
  private readonly shockwaveGeo = new THREE.RingGeometry(0.75, 1.0, 32);

  // Soft glowing billboard Points particle system (1 single draw call!)
  private particlePoints!: THREE.Points;
  private particleGeo!: THREE.BufferGeometry;
  private particleMat!: THREE.ShaderMaterial;
  private positionsArr!: Float32Array;
  private colorsArr!: Float32Array;
  private sizesArr!: Float32Array;
  private alphasArr!: Float32Array;
  private particles: ParticleSlot[] = [];
  private particleCursor = 0;

  private readonly scratchColor = new THREE.Color();
  private budget: QualityBudget;
  private activeLightCount = 0;
  private elapsedTime = 0;

  public constructor(scene: THREE.Scene, preset: QualityPreset = 'MEDIUM') {
    this.scene = scene;
    this.budget = VFX_BUDGETS[preset];
    this.rootGroup.name = 'SimpleMagicVfxRoot';
    this.scene.add(this.rootGroup);

    this.initParticleSystem(this.budget.maxParticles);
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
    this.rootGroup.remove(this.particlePoints);
    this.particleGeo.dispose();
    this.particleMat.dispose();
    this.initParticleSystem(this.budget.maxParticles);
  }

  public sync(
    entities: readonly SpellEntityState[],
    events: readonly SimulationEvent[],
    dt: number
  ): void {
    this.elapsedTime += dt;
    const seenIds = new Set<string>();

    for (const entity of entities) {
      seenIds.add(entity.entityId);
      let visual = this.activeVisuals.get(entity.entityId);
      if (!visual) {
        visual = this.createSpellVisual(entity);
        this.activeVisuals.set(entity.entityId, visual);
      }

      visual.group.position.set(entity.position.x, entity.position.y, entity.position.z);
      const scale = Math.max(0.22, entity.radius);
      visual.group.scale.setScalar(scale);

      visual.coreMat.uniforms['uTime']!.value = this.elapsedTime;
      visual.coreMat.uniforms['uOpacity']!.value = entity.phaseRemaining > 0 ? 0.35 : 0.96;
      visual.auraMat.uniforms['uOpacity']!.value = entity.phaseRemaining > 0 ? 0.25 : 0.72;

      const spinRate = Math.max(1.5, Math.abs(entity.blueprint.stats.angularVelocity) + 1.8);
      visual.coreMesh.rotation.y += spinRate * dt;
      visual.coreMesh.rotation.x += spinRate * 0.55 * dt;

      visual.haloMesh.rotation.z += spinRate * 1.9 * dt;
      visual.haloMesh.rotation.x += spinRate * 0.9 * dt;

      visual.delayRing.visible = entity.isDelayed;
      if (entity.isDelayed) {
        visual.delayRing.scale.setScalar(1 + Math.sin(entity.age * 10) * 0.14);
        visual.delayRing.rotation.z -= 4.0 * dt;
      }

      if (visual.lightningMesh) {
        this.updateLightningArcs(visual.lightningMesh);
      }

      // Emit soft glowing trail particles
      const spawnProb = this.budget.trailSpawnRate * dt;
      const toSpawn = Math.floor(spawnProb) + (Math.random() < spawnProb % 1 ? 1 : 0);
      const isInward = entity.blueprint.tags.includes('PULL') || entity.blueprint.tags.includes('IMPLODING');

      for (let i = 0; i < toSpawn; i++) {
        const useSecondary = entity.blueprint.elements.length > 1 && i % 2 === 1;
        const col = useSecondary ? visual.secondaryColor : visual.primaryColor;
        const offsetX = (Math.random() - 0.5) * scale * 1.4;
        const offsetY = (Math.random() - 0.5) * scale * 1.4;
        const offsetZ = (Math.random() - 0.5) * scale * 1.4;

        this.spawnParticle(
          {
            x: entity.position.x + offsetX,
            y: entity.position.y + offsetY,
            z: entity.position.z + offsetZ,
          },
          isInward
            ? { x: -offsetX * 2.4, y: -offsetY * 2.4, z: -offsetZ * 2.4 }
            : {
                x: (Math.random() - 0.5) * 2.0 - entity.velocity.x * 0.06,
                y: (Math.random() - 0.5) * 1.8 + 0.8,
                z: (Math.random() - 0.5) * 2.0 - entity.velocity.z * 0.06,
              },
          col,
          scale * (0.45 + Math.random() * 0.45),
          0.32 + Math.random() * 0.28
        );
      }
    }

    // Impact & reaction bursts + expanding 3D shockwave rings
    for (const evt of events) {
      if (evt.type === 'spell:impact') {
        const point = evt.payload['point'] as Vec3 | undefined;
        const radius = Number(evt.payload['radius'] ?? 0.8);
        const entityId = String(evt.payload['entityId'] ?? '');
        const visual = this.activeVisuals.get(entityId);
        if (point) {
          const col = visual?.primaryColor ?? this.scratchColor.set('#FFAB00');
          this.spawnBurst(point, col, this.budget.burstParticles, 9);
          this.spawnShockwave(point, col, Math.max(2.4, radius * 4.5), 0.38);
        }
      } else if (evt.type === 'spell:reaction') {
        const point = evt.payload['point'] as Vec3 | undefined;
        if (point) {
          const col = this.scratchColor.set('#FFF9C4');
          this.spawnBurst(point, col, Math.round(this.budget.burstParticles * 1.5), 14);
          this.spawnShockwave(point, col, 6.5, 0.5);
        }
      }
    }

    for (const [id, visual] of this.activeVisuals.entries()) {
      if (!seenIds.has(id)) {
        this.removeSpellVisual(id, visual);
      }
    }

    this.stepParticles(dt);
    this.stepShockwaves(dt);
  }

  public spawnBurst(origin: Vec3, color: THREE.Color, count: number, speed: number): void {
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const v = speed * (0.35 + Math.random() * 0.85);
      this.spawnParticle(
        origin,
        {
          x: Math.sin(phi) * Math.cos(theta) * v,
          y: Math.abs(Math.cos(phi)) * v + 1.8,
          z: Math.sin(phi) * Math.sin(theta) * v,
        },
        color,
        0.55 + Math.random() * 0.65,
        0.38 + Math.random() * 0.35
      );
    }
  }

  public dispose(): void {
    for (const [id, visual] of this.activeVisuals.entries()) {
      this.removeSpellVisual(id, visual);
    }
    for (const ring of this.shockwaves) {
      this.rootGroup.remove(ring.mesh);
      ring.material.dispose();
    }
    this.shockwaves.length = 0;

    this.rootGroup.remove(this.particlePoints);
    this.particleGeo.dispose();
    this.particleMat.dispose();
    this.orbGeo.dispose();
    this.shardGeo.dispose();
    this.boulderGeo.dispose();
    this.auraGeo.dispose();
    this.haloGeo.dispose();
    this.delayRingGeo.dispose();
    this.shockwaveGeo.dispose();
    this.scene.remove(this.rootGroup);
  }

  private initParticleSystem(maxCount: number): void {
    this.positionsArr = new Float32Array(maxCount * 3);
    this.colorsArr = new Float32Array(maxCount * 3);
    this.sizesArr = new Float32Array(maxCount);
    this.alphasArr = new Float32Array(maxCount);

    this.particles = [];
    this.particleCursor = 0;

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
        r: 1,
        g: 1,
        b: 1,
      });
      this.positionsArr[i * 3 + 1] = -999;
      this.alphasArr[i] = 0;
    }

    this.particleGeo = new THREE.BufferGeometry();
    this.particleGeo.setAttribute('position', new THREE.BufferAttribute(this.positionsArr, 3));
    this.particleGeo.setAttribute('aColor', new THREE.BufferAttribute(this.colorsArr, 3));
    this.particleGeo.setAttribute('aSize', new THREE.BufferAttribute(this.sizesArr, 1));
    this.particleGeo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alphasArr, 1));

    this.particleMat = new THREE.ShaderMaterial({
      uniforms: {
        uPixelScale: { value: this.budget.particlePixelScale },
      },
      vertexShader: PARTICLE_VERTEX_SHADER,
      fragmentShader: PARTICLE_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.particlePoints = new THREE.Points(this.particleGeo, this.particleMat);
    this.particlePoints.frustumCulled = false;
    this.rootGroup.add(this.particlePoints);
  }

  private createSpellVisual(entity: SpellEntityState): ActiveSpellVisual {
    const group = new THREE.Group();
    const { vfx, tags } = entity.blueprint;
    const primaryColor = new THREE.Color(vfx.primaryColor);
    const secondaryColor = new THREE.Color(vfx.secondaryColor);
    const coreColor = new THREE.Color(vfx.coreColor);

    const isVoid = tags.includes('GRAVITY') || tags.includes('DARK');
    const isSharp = tags.includes('SHARP') || tags.includes('PIERCING');
    const isEarth = tags.includes('HEAVY') && tags.includes('PHYSICAL');
    const isElectric = tags.includes('ELECTRIC');

    const coreGeo = isSharp ? this.shardGeo : isEarth ? this.boulderGeo : this.orbGeo;
    const coreMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: this.elapsedTime },
        uNoiseAmp: { value: isEarth ? 0.18 : isSharp ? 0.14 : 0.34 },
        uPrimaryColor: { value: primaryColor.clone() },
        uSecondaryColor: { value: secondaryColor.clone() },
        uCoreColor: { value: coreColor.clone() },
        uOpacity: { value: 0.96 },
        uIsVoid: { value: isVoid ? 1.0 : 0.0 },
      },
      vertexShader: CORE_VERTEX_SHADER,
      fragmentShader: CORE_FRAGMENT_SHADER,
      transparent: true,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    group.add(coreMesh);

    const auraMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: (entity.blueprint.elements.length > 1 ? secondaryColor : primaryColor).clone() },
        uOpacity: { value: 0.72 },
      },
      vertexShader: AURA_VERTEX_SHADER,
      fragmentShader: AURA_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
    });
    const auraMesh = new THREE.Mesh(this.auraGeo, auraMat);
    group.add(auraMesh);

    const haloMat = new THREE.MeshBasicMaterial({
      color: secondaryColor,
      transparent: true,
      opacity: entity.blueprint.elements.length > 1 || tags.includes('VORTEX') || isVoid ? 0.75 : 0.3,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const haloMesh = new THREE.Mesh(this.haloGeo, haloMat);
    group.add(haloMesh);

    const delayMat = new THREE.MeshBasicMaterial({
      color: primaryColor,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const delayRing = new THREE.Mesh(this.delayRingGeo, delayMat);
    delayRing.visible = entity.isDelayed;
    group.add(delayRing);

    let lightningMesh: THREE.LineSegments | null = null;
    if (isElectric) {
      const boltGeo = new THREE.BufferGeometry();
      boltGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(24 * 3), 3));
      const boltMat = new THREE.LineBasicMaterial({
        color: coreColor,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
      });
      lightningMesh = new THREE.LineSegments(boltGeo, boltMat);
      this.updateLightningArcs(lightningMesh);
      group.add(lightningMesh);
    }

    let pointLight: THREE.PointLight | null = null;
    if (this.activeLightCount < this.budget.maxLights) {
      pointLight = new THREE.PointLight(primaryColor, 2.0, 10);
      group.add(pointLight);
      this.activeLightCount++;
    }

    this.rootGroup.add(group);

    return {
      group,
      coreMesh,
      coreMat,
      auraMesh,
      auraMat,
      haloMesh,
      delayRing,
      lightningMesh,
      primaryColor,
      secondaryColor,
      pointLight,
    };
  }

  private updateLightningArcs(lines: THREE.LineSegments): void {
    const pos = lines.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    for (let seg = 0; seg < 12; seg++) {
      const base = seg * 6;
      const a = Math.random() * Math.PI * 2;
      const b = Math.acos(2 * Math.random() - 1);
      const r1 = 0.65;
      const r2 = 1.65 + Math.random() * 0.65;
      arr[base] = Math.sin(b) * Math.cos(a) * r1;
      arr[base + 1] = Math.cos(b) * r1;
      arr[base + 2] = Math.sin(b) * Math.sin(a) * r1;
      arr[base + 3] = Math.sin(b) * Math.cos(a) * r2 + (Math.random() - 0.5) * 0.5;
      arr[base + 4] = Math.cos(b) * r2 + (Math.random() - 0.5) * 0.5;
      arr[base + 5] = Math.sin(b) * Math.sin(a) * r2 + (Math.random() - 0.5) * 0.5;
    }
    pos.needsUpdate = true;
  }

  private spawnShockwave(origin: Vec3, color: THREE.Color, maxScale: number, duration: number): void {
    const material = new THREE.MeshBasicMaterial({
      color: color.clone(),
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.shockwaveGeo, material);
    mesh.position.set(origin.x, origin.y + 0.08, origin.z);
    mesh.rotation.x = -Math.PI / 2;
    mesh.scale.setScalar(0.3);
    this.rootGroup.add(mesh);
    this.shockwaves.push({ mesh, material, age: 0, duration, maxScale });
  }

  private stepShockwaves(dt: number): void {
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const ring = this.shockwaves[i];
      if (!ring) continue;
      ring.age += dt;
      const t = ring.age / ring.duration;
      if (t >= 1) {
        this.rootGroup.remove(ring.mesh);
        ring.material.dispose();
        this.shockwaves.splice(i, 1);
        continue;
      }
      const easeOut = 1 - (1 - t) * (1 - t);
      ring.mesh.scale.setScalar(0.3 + ring.maxScale * easeOut);
      ring.material.opacity = (1 - t) * 0.85;
    }
  }

  private removeSpellVisual(id: string, visual: ActiveSpellVisual): void {
    this.rootGroup.remove(visual.group);
    visual.coreMat.dispose();
    visual.auraMat.dispose();
    (visual.haloMesh.material as THREE.Material).dispose();
    (visual.delayRing.material as THREE.Material).dispose();
    if (visual.lightningMesh) {
      visual.lightningMesh.geometry.dispose();
      (visual.lightningMesh.material as THREE.Material).dispose();
    }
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
    slot.r = color.r;
    slot.g = color.g;
    slot.b = color.b;
  }

  private stepParticles(dt: number): void {
    let anyDirty = false;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p || !p.active) continue;

      p.age += dt;
      if (p.age >= p.lifetime) {
        p.active = false;
        this.alphasArr[i] = 0;
        this.positionsArr[i * 3 + 1] = -999;
        anyDirty = true;
        continue;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vy -= 1.8 * dt;

      const lifeRatio = 1 - p.age / p.lifetime;
      this.positionsArr[i * 3] = p.x;
      this.positionsArr[i * 3 + 1] = p.y;
      this.positionsArr[i * 3 + 2] = p.z;
      this.colorsArr[i * 3] = p.r;
      this.colorsArr[i * 3 + 1] = p.g;
      this.colorsArr[i * 3 + 2] = p.b;
      this.sizesArr[i] = Math.max(0.05, p.size * (0.4 + lifeRatio * 0.8));
      this.alphasArr[i] = lifeRatio * 0.92;
      anyDirty = true;
    }

    if (anyDirty) {
      (this.particleGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
      (this.particleGeo.getAttribute('aColor') as THREE.BufferAttribute).needsUpdate = true;
      (this.particleGeo.getAttribute('aSize') as THREE.BufferAttribute).needsUpdate = true;
      (this.particleGeo.getAttribute('aAlpha') as THREE.BufferAttribute).needsUpdate = true;
    }
  }
}

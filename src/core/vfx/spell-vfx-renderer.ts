import * as THREE from 'three';
import type { SimulationEvent } from '../simulation/spell-simulation';
import type { ElementId, QualityPreset, SpellEntityState, Vec3 } from '../types';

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
  readonly bodyGroup: THREE.Group;
  readonly shaderMats: THREE.ShaderMaterial[];
  readonly basicMats: THREE.Material[];
  readonly extraGeos: THREE.BufferGeometry[];
  readonly delayRing: THREE.Mesh;
  readonly lightningMesh: THREE.LineSegments | null;
  readonly primaryColor: THREE.Color;
  readonly secondaryColor: THREE.Color;
  readonly alignToVelocity: boolean;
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
  LOW: { maxParticles: 240, maxLights: 0, trailSpawnRate: 18, burstParticles: 20, particlePixelScale: 24 },
  MEDIUM: { maxParticles: 650, maxLights: 2, trailSpawnRate: 34, burstParticles: 34, particlePixelScale: 28 },
  HIGH: { maxParticles: 1400, maxLights: 4, trailSpawnRate: 52, burstParticles: 54, particlePixelScale: 32 },
};

const MAGIC_VERTEX_SHADER = `
  uniform float uTime;
  uniform float uNoiseAmp;
  varying vec3 vNormalDir;
  varying vec3 vViewDir;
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
    float n1 = noise3(position * 2.8 + vec3(0.0, -uTime * 3.4, uTime * 1.8));
    float n2 = noise3(position * 5.6 - vec3(uTime * 3.2, 0.0, uTime * 2.4));
    float n = n1 * 0.65 + n2 * 0.35;
    vNoise = n;

    vec3 displaced = position + normal * ((n - 0.5) * uNoiseAmp);
    vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);
    vNormalDir = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const MAGIC_FRAGMENT_SHADER = `
  uniform vec3 uPrimaryColor;
  uniform vec3 uSecondaryColor;
  uniform vec3 uCoreColor;
  uniform float uOpacity;
  uniform float uMode; // 0 = flame/energy, 1 = void, 2 = crystal, 3 = stone
  varying vec3 vNormalDir;
  varying vec3 vViewDir;
  varying float vNoise;

  void main() {
    float ndv = max(dot(normalize(vNormalDir), normalize(vViewDir)), 0.0);
    float fresnel = pow(1.0 - ndv, 2.1);
    vec3 col;

    if (uMode > 2.5) {
      // Cracked jagged earthen stone with glowing molten veins if fused
      float crack = smoothstep(0.68, 0.85, vNoise);
      vec3 rock = mix(uSecondaryColor * 0.65, uPrimaryColor * 0.95, ndv * 0.7 + 0.3);
      col = mix(rock, uCoreColor * 1.3, crack * 0.55);
    } else if (uMode > 1.5) {
      // Faceted crystalline ice with bright cyan-white Fresnel edges
      col = mix(uSecondaryColor * 0.95, uPrimaryColor * 1.25, ndv * 0.5 + vNoise * 0.5);
      col = mix(col, uCoreColor * 1.4, fresnel * 0.85);
    } else if (uMode > 0.5) {
      // Void black-hole core with intense glowing rim
      col = mix(vec3(0.01, 0.0, 0.03), uPrimaryColor * 2.0, smoothstep(0.32, 0.9, fresnel + vNoise * 0.25));
      col += uSecondaryColor * fresnel * 1.5;
    } else {
      // Living flickering plasma / fire / radiant energy
      vec3 swirl = mix(uPrimaryColor, uSecondaryColor, smoothstep(0.22, 0.82, vNoise));
      col = mix(uCoreColor * 1.3, swirl * 1.35, smoothstep(0.1, 0.72, fresnel + (1.0 - vNoise) * 0.35));
      col += uPrimaryColor * fresnel * 0.9;
    }

    gl_FragColor = vec4(col, uOpacity);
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
    float glow = pow(1.0 - d * 2.0, 2.2);
    vec3 brightCore = mix(vColor, vec3(1.0), glow * 0.4);
    gl_FragColor = vec4(brightCore, glow * vAlpha);
  }
`;

export class SpellVfxRenderer {
  private readonly scene: THREE.Scene;
  private readonly rootGroup = new THREE.Group();
  private readonly activeVisuals = new Map<string, ActiveSpellVisual>();
  private readonly shockwaves: ShockwaveRing[] = [];

  // Shared non-orb procedural geometries
  private readonly flameConeGeo = new THREE.ConeGeometry(0.65, 2.1, 14, 6);
  private readonly icicleGeo = new THREE.ConeGeometry(0.32, 1.9, 5);
  private readonly rockGeo = new THREE.DodecahedronGeometry(0.75, 0);
  private readonly voidCoreGeo = new THREE.IcosahedronGeometry(0.62, 2);
  private readonly diskRingGeo = new THREE.RingGeometry(0.8, 1.75, 32);
  private readonly ribbonArcGeo = new THREE.TorusGeometry(1.15, 0.06, 6, 28, Math.PI * 1.45);
  private readonly flarePlaneGeo = new THREE.PlaneGeometry(2.6, 0.32);
  private readonly petalGeo = new THREE.ConeGeometry(0.38, 1.15, 4);
  private readonly delayRingGeo = new THREE.RingGeometry(1.45, 1.75, 32);
  private readonly shockwaveGeo = new THREE.RingGeometry(0.72, 1.0, 32);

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
  private readonly scratchDir = new THREE.Vector3();
  private readonly scratchQuat = new THREE.Quaternion();
  private readonly forwardAxis = new THREE.Vector3(0, 1, 0);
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
      const scale = Math.max(0.24, entity.radius);
      visual.group.scale.setScalar(scale);

      const opacity = entity.phaseRemaining > 0 ? 0.32 : 0.92;
      for (const mat of visual.shaderMats) {
        mat.uniforms['uTime']!.value = this.elapsedTime;
        mat.uniforms['uOpacity']!.value = opacity;
      }

      // Align directional shapes (Fire comet, Ice crystal lance) along flight velocity
      const speed = Math.hypot(entity.velocity.x, entity.velocity.y, entity.velocity.z);
      if (visual.alignToVelocity && speed > 0.5) {
        this.scratchDir.set(entity.velocity.x / speed, entity.velocity.y / speed, entity.velocity.z / speed);
        this.scratchQuat.setFromUnitVectors(this.forwardAxis, this.scratchDir);
        visual.bodyGroup.quaternion.slerp(this.scratchQuat, Math.min(1, dt * 14));
        visual.bodyGroup.rotateY((Math.abs(entity.blueprint.stats.angularVelocity) + 2.2) * dt);
      } else {
        const spinRate = Math.max(1.8, Math.abs(entity.blueprint.stats.angularVelocity) + 2.4);
        visual.bodyGroup.rotation.y += spinRate * dt;
        visual.bodyGroup.rotation.z += spinRate * 0.45 * dt;
      }

      visual.delayRing.visible = entity.isDelayed;
      if (entity.isDelayed) {
        visual.delayRing.scale.setScalar(1 + Math.sin(entity.age * 10) * 0.14);
        visual.delayRing.rotation.z -= 4.2 * dt;
      }

      if (visual.lightningMesh) {
        this.updateLightningArcs(visual.lightningMesh);
      }

      // Emit natural elemental trails (inward suction for VOID/COLLAPSE, rising embers for FIRE, swirling for WIND)
      const spawnProb = this.budget.trailSpawnRate * dt;
      const toSpawn = Math.floor(spawnProb) + (Math.random() < spawnProb % 1 ? 1 : 0);
      const isInward =
        entity.blueprint.tags.includes('PULL') || entity.blueprint.tags.includes('IMPLODING');
      const isFire = entity.blueprint.tags.includes('BURNING');

      for (let i = 0; i < toSpawn; i++) {
        const useSecondary = entity.blueprint.elements.length > 1 && i % 2 === 1;
        const col = useSecondary ? visual.secondaryColor : visual.primaryColor;
        const ox = (Math.random() - 0.5) * scale * 1.5;
        const oy = (Math.random() - 0.5) * scale * 1.5;
        const oz = (Math.random() - 0.5) * scale * 1.5;

        this.spawnParticle(
          { x: entity.position.x + ox, y: entity.position.y + oy, z: entity.position.z + oz },
          isInward
            ? { x: -ox * 2.8, y: -oy * 2.8, z: -oz * 2.8 }
            : {
                x: (Math.random() - 0.5) * 1.8 - entity.velocity.x * 0.08,
                y: isFire ? 2.4 + Math.random() * 1.6 : (Math.random() - 0.5) * 1.6 + 0.5,
                z: (Math.random() - 0.5) * 1.8 - entity.velocity.z * 0.08,
              },
          col,
          scale * (0.4 + Math.random() * 0.45),
          0.32 + Math.random() * 0.28
        );
      }
    }

    for (const evt of events) {
      if (evt.type === 'spell:impact') {
        const point = evt.payload['point'] as Vec3 | undefined;
        const radius = Number(evt.payload['radius'] ?? 0.8);
        const entityId = String(evt.payload['entityId'] ?? '');
        const visual = this.activeVisuals.get(entityId);
        if (point) {
          const col = visual?.primaryColor ?? this.scratchColor.set('#FFAB00');
          this.spawnBurst(point, col, this.budget.burstParticles, 9);
          this.spawnShockwave(point, col, Math.max(2.4, radius * 4.5), 0.36);
        }
      } else if (evt.type === 'spell:reaction') {
        const point = evt.payload['point'] as Vec3 | undefined;
        if (point) {
          const col = this.scratchColor.set('#FFF9C4');
          this.spawnBurst(point, col, Math.round(this.budget.burstParticles * 1.5), 14);
          this.spawnShockwave(point, col, 6.5, 0.48);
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
        0.5 + Math.random() * 0.6,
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
    this.flameConeGeo.dispose();
    this.icicleGeo.dispose();
    this.rockGeo.dispose();
    this.voidCoreGeo.dispose();
    this.diskRingGeo.dispose();
    this.ribbonArcGeo.dispose();
    this.flarePlaneGeo.dispose();
    this.petalGeo.dispose();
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
      uniforms: { uPixelScale: { value: this.budget.particlePixelScale } },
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

  private createMagicShader(
    primary: THREE.Color,
    secondary: THREE.Color,
    core: THREE.Color,
    mode: number,
    noiseAmp: number,
    additive = false
  ): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: this.elapsedTime },
        uNoiseAmp: { value: noiseAmp },
        uPrimaryColor: { value: primary.clone() },
        uSecondaryColor: { value: secondary.clone() },
        uCoreColor: { value: core.clone() },
        uOpacity: { value: 0.92 },
        uMode: { value: mode },
      },
      vertexShader: MAGIC_VERTEX_SHADER,
      fragmentShader: MAGIC_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: !additive,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
  }

  private createSpellVisual(entity: SpellEntityState): ActiveSpellVisual {
    const group = new THREE.Group();
    const bodyGroup = new THREE.Group();
    group.add(bodyGroup);

    const { vfx, tags } = entity.blueprint;
    const primaryEl: ElementId = entity.blueprint.elements[0];
    const primaryColor = new THREE.Color(vfx.primaryColor);
    const secondaryColor = new THREE.Color(vfx.secondaryColor);
    const coreColor = new THREE.Color(vfx.coreColor);

    const shaderMats: THREE.ShaderMaterial[] = [];
    const basicMats: THREE.Material[] = [];
    const extraGeos: THREE.BufferGeometry[] = [];
    let lightningMesh: THREE.LineSegments | null = null;
    let alignToVelocity = false;

    const addWindRibbons = (color: THREE.Color, count: number): void => {
      for (let i = 0; i < count; i++) {
        const mat = new THREE.MeshBasicMaterial({
          color: color.clone(),
          transparent: true,
          opacity: 0.62,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        basicMats.push(mat);
        const arc = new THREE.Mesh(this.ribbonArcGeo, mat);
        arc.rotation.set(i * 0.9, i * 1.3, i * 0.7);
        arc.scale.setScalar(0.75 + i * 0.22);
        bodyGroup.add(arc);
      }
    };

    const addLightning = (color: THREE.Color): void => {
      const boltGeo = new THREE.BufferGeometry();
      boltGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(36 * 3), 3));
      const boltMat = new THREE.LineBasicMaterial({
        color: color.clone(),
        transparent: true,
        opacity: 0.98,
        blending: THREE.AdditiveBlending,
      });
      extraGeos.push(boltGeo);
      basicMats.push(boltMat);
      lightningMesh = new THREE.LineSegments(boltGeo, boltMat);
      this.updateLightningArcs(lightningMesh);
      bodyGroup.add(lightningMesh);
    };

    // Build distinct natural non-orb silhouette per primary element
    switch (primaryEl) {
      case 'FIRE': {
        alignToVelocity = true;
        // Flickering comet flame plume (pointing backward along velocity tail)
        const outerMat = this.createMagicShader(primaryColor, secondaryColor, coreColor, 0, 0.45, true);
        const innerMat = this.createMagicShader(coreColor, primaryColor, coreColor, 0, 0.25, true);
        shaderMats.push(outerMat, innerMat);

        const outerPlume = new THREE.Mesh(this.flameConeGeo, outerMat);
        outerPlume.rotation.x = Math.PI; // cone tip trails behind!
        const innerPlume = new THREE.Mesh(this.flameConeGeo, innerMat);
        innerPlume.rotation.x = Math.PI;
        innerPlume.scale.set(0.55, 0.65, 0.55);
        innerPlume.position.y = 0.22;
        bodyGroup.add(outerPlume, innerPlume);
        break;
      }
      case 'WATER': {
        alignToVelocity = true;
        // 3-spike jagged crystalline icicle lance cluster
        const iceMat = this.createMagicShader(primaryColor, secondaryColor, coreColor, 2, 0.08, false);
        shaderMats.push(iceMat);
        const mainSpike = new THREE.Mesh(this.icicleGeo, iceMat);
        const leftSpike = new THREE.Mesh(this.icicleGeo, iceMat);
        leftSpike.scale.set(0.65, 0.72, 0.65);
        leftSpike.position.set(-0.32, -0.25, 0.14);
        leftSpike.rotation.z = 0.24;
        const rightSpike = new THREE.Mesh(this.icicleGeo, iceMat);
        rightSpike.scale.set(0.65, 0.72, 0.65);
        rightSpike.position.set(0.32, -0.25, -0.14);
        rightSpike.rotation.z = -0.24;
        bodyGroup.add(mainSpike, leftSpike, rightSpike);
        break;
      }
      case 'WIND': {
        // Pure hollow spiraling wind ribbons (zero solid ball!)
        addWindRibbons(primaryColor, 4);
        break;
      }
      case 'SPACE': {
        // Pure crackling 3D jagged lightning bolts + tiny electric spark core
        addLightning(coreColor);
        addWindRibbons(primaryColor, 2);
        break;
      }
      case 'DARK': {
        // Dark event horizon + tilted luminous accretion disk
        const voidMat = this.createMagicShader(primaryColor, secondaryColor, coreColor, 1, 0.22, false);
        shaderMats.push(voidMat);
        const core = new THREE.Mesh(this.voidCoreGeo, voidMat);
        const diskMat = new THREE.MeshBasicMaterial({
          color: primaryColor.clone(),
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        basicMats.push(diskMat);
        const disk = new THREE.Mesh(this.diskRingGeo, diskMat);
        disk.rotation.x = Math.PI * 0.42;
        bodyGroup.add(core, disk);
        break;
      }
      case 'LIGHT': {
        // Blazing starburst cross-flares (3 intersecting light beams)
        for (let i = 0; i < 3; i++) {
          const flareMat = new THREE.MeshBasicMaterial({
            color: (i === 0 ? coreColor : primaryColor).clone(),
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.9,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          });
          basicMats.push(flareMat);
          const flare = new THREE.Mesh(this.flarePlaneGeo, flareMat);
          flare.rotation.set(i * 1.04, i * 0.7, i * 1.04);
          bodyGroup.add(flare);
        }
        const sunMat = this.createMagicShader(primaryColor, secondaryColor, coreColor, 0, 0.3, true);
        shaderMats.push(sunMat);
        const heart = new THREE.Mesh(this.voidCoreGeo, sunMat);
        heart.scale.setScalar(0.65);
        bodyGroup.add(heart);
        break;
      }
      case 'TIME': {
        // Swirling cluster of organic glowing petals/vines
        const lifeMat = this.createMagicShader(primaryColor, secondaryColor, coreColor, 0, 0.16, false);
        shaderMats.push(lifeMat);
        for (let i = 0; i < 4; i++) {
          const angle = (Math.PI * 2 * i) / 4;
          const petal = new THREE.Mesh(this.petalGeo, lifeMat);
          petal.position.set(Math.cos(angle) * 0.45, 0, Math.sin(angle) * 0.45);
          petal.rotation.set(0.6, angle, 0.5);
          bodyGroup.add(petal);
        }
        break;
      }
      case 'EARTH':
      default: {
        // Tumbling jagged multi-chunk stone boulder cluster
        const stoneMat = this.createMagicShader(primaryColor, secondaryColor, coreColor, 3, 0.24, false);
        shaderMats.push(stoneMat);
        const mainRock = new THREE.Mesh(this.rockGeo, stoneMat);
        const chipA = new THREE.Mesh(this.rockGeo, stoneMat);
        chipA.scale.setScalar(0.45);
        chipA.position.set(0.75, 0.3, -0.3);
        const chipB = new THREE.Mesh(this.rockGeo, stoneMat);
        chipB.scale.setScalar(0.38);
        chipB.position.set(-0.68, -0.25, 0.42);
        bodyGroup.add(mainRock, chipA, chipB);
        break;
      }
    }

    // Layer secondary element & modifier visual signatures cleanly
    if (tags.includes('ELECTRIC') && !lightningMesh) {
      addLightning(secondaryColor);
    }
    if (tags.includes('VORTEX') || (entity.blueprint.elements.length > 1 && primaryEl !== 'WIND')) {
      addWindRibbons(secondaryColor, 2);
    }

    const delayMat = new THREE.MeshBasicMaterial({
      color: primaryColor.clone(),
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    basicMats.push(delayMat);
    const delayRing = new THREE.Mesh(this.delayRingGeo, delayMat);
    delayRing.visible = entity.isDelayed;
    group.add(delayRing);

    let pointLight: THREE.PointLight | null = null;
    if (this.activeLightCount < this.budget.maxLights) {
      pointLight = new THREE.PointLight(primaryColor, 2.0, 10);
      group.add(pointLight);
      this.activeLightCount++;
    }

    this.rootGroup.add(group);

    return {
      group,
      bodyGroup,
      shaderMats,
      basicMats,
      extraGeos,
      delayRing,
      lightningMesh,
      primaryColor,
      secondaryColor,
      alignToVelocity,
      pointLight,
    };
  }

  private updateLightningArcs(lines: THREE.LineSegments): void {
    const pos = lines.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    for (let seg = 0; seg < 18; seg++) {
      const base = seg * 6;
      const a = Math.random() * Math.PI * 2;
      const b = Math.acos(2 * Math.random() - 1);
      const r1 = 0.25 + Math.random() * 0.45;
      const r2 = 1.35 + Math.random() * 0.95;
      arr[base] = Math.sin(b) * Math.cos(a) * r1;
      arr[base + 1] = Math.cos(b) * r1;
      arr[base + 2] = Math.sin(b) * Math.sin(a) * r1;
      arr[base + 3] = Math.sin(b) * Math.cos(a) * r2 + (Math.random() - 0.5) * 0.65;
      arr[base + 4] = Math.cos(b) * r2 + (Math.random() - 0.5) * 0.65;
      arr[base + 5] = Math.sin(b) * Math.sin(a) * r2 + (Math.random() - 0.5) * 0.65;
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
    for (const m of visual.shaderMats) m.dispose();
    for (const m of visual.basicMats) m.dispose();
    for (const g of visual.extraGeos) g.dispose();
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
      p.vy -= 1.6 * dt;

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

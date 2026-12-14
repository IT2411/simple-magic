import * as THREE from 'three';
import type { ActiveWorldZone } from '../simulation/world-zones';
import type { SpellBlueprint, Vec3 } from '../types';

interface ZoneVisualEntry {
  readonly kind: ActiveWorldZone['kind'];
  readonly group: THREE.Group;
  readonly disposables: { dispose(): void }[];
  readonly animParts: THREE.Object3D[];
  readonly shaderMats: THREE.ShaderMaterial[];
  readonly tetherLines?: THREE.LineSegments;
}

interface TransientArchetypeEffect {
  readonly kind: 'WAVE' | 'NOVA' | 'BLINK';
  readonly group: THREE.Group;
  readonly disposables: { dispose(): void }[];
  age: number;
  duration: number;
  velocity?: Vec3;
  maxScale?: number;
  sampleGround?: (x: number, z: number) => number;
}

const LAVA_VERTEX_SHADER = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const LAVA_FRAGMENT_SHADER = `
  uniform float uTime;
  uniform float uOpacity;
  varying vec2 vUv;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }

  void main() {
    vec2 centered = (vUv - 0.5) * 2.0;
    float d = length(centered);
    if (d > 1.0) discard;
    float n1 = noise(vUv * 8.0 + vec2(uTime * 0.25, -uTime * 0.2));
    float n2 = noise(vUv * 16.0 - vec2(uTime * 0.45, uTime * 0.35));
    float flow = n1 * 0.65 + n2 * 0.35;
    vec3 crust = vec3(0.09, 0.03, 0.02);
    vec3 magma = mix(vec3(1.0, 0.22, 0.0), vec3(1.0, 0.88, 0.28), smoothstep(0.45, 0.82, flow));
    vec3 col = mix(crust, magma, smoothstep(0.32, 0.60, flow));
    float edgeAlpha = smoothstep(1.0, 0.68, d) * uOpacity;
    gl_FragColor = vec4(col, edgeAlpha);
  }
`;

const DOME_VERTEX_SHADER = `
  varying vec3 vNormalDir;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;
  void main() {
    vLocalPos = position;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormalDir = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const DOME_FRAGMENT_SHADER = `
  uniform vec3 uPrimary;
  uniform vec3 uSecondary;
  uniform float uTime;
  uniform float uOpacity;
  varying vec3 vNormalDir;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;

  void main() {
    float fresnel = pow(1.0 - abs(dot(normalize(vNormalDir), normalize(vViewDir))), 2.4);
    float scan = 0.5 + 0.5 * sin(vLocalPos.y * 10.0 - uTime * 3.5);
    vec3 col = mix(uPrimary, uSecondary, scan * 0.5 + fresnel * 0.5);
    float alpha = clamp((0.08 + fresnel * 0.68) * uOpacity, 0.0, 0.88);
    gl_FragColor = vec4(col * 1.35, alpha);
  }
`;

const RING_VERTEX_SHADER = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const RING_FRAGMENT_SHADER = `
  uniform vec3 uPrimary;
  uniform vec3 uSecondary;
  uniform float uTime;
  uniform float uOpacity;
  varying vec2 vUv;

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.0) discard;
    float angle = atan(p.y, p.x);

    float outerRing = smoothstep(0.06, 0.0, abs(r - 0.90));
    float innerRing = smoothstep(0.04, 0.0, abs(r - 0.62));
    float runeTicks = smoothstep(0.4, 0.9, sin(angle * 16.0 + uTime * 2.5)) * smoothstep(0.08, 0.0, abs(r - 0.76));
    float pulse = (0.5 + 0.5 * sin(r * 14.0 - uTime * 4.5)) * (1.0 - r) * 0.35;

    float intensity = outerRing + innerRing * 0.8 + runeTicks * 0.9 + pulse;
    vec3 col = mix(uPrimary, uSecondary, innerRing + runeTicks);
    gl_FragColor = vec4(col * 1.4, clamp(intensity, 0.0, 0.92) * uOpacity);
  }
`;

/**
 * Clean shader-driven renderer for persistent world zones (Glowing Runic AoE Rings,
 * Persistent GLSL Lava Pools, Shimmering Time-Stop Domes, Sky-Rift Portals & Waves).
 * Volumetric Fire, Beams, Blasts, Black Holes, Twisters & Slashes are handled directly
 * by Small Magic's real volumetric GLSL engines (and Effekseer in Sub-Phase 2.6B).
 */
export class WorldZoneVfxRenderer {
  private readonly scene: THREE.Scene;
  private readonly rootGroup = new THREE.Group();
  private readonly zoneVisuals = new Map<string, ZoneVisualEntry>();
  private readonly transients: TransientArchetypeEffect[] = [];
  private elapsedTime = 0;

  public constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.rootGroup.name = 'SimpleMagicShaderZoneVfx';
    this.scene.add(this.rootGroup);
  }

  public get activeZoneVisualCount(): number {
    return this.zoneVisuals.size;
  }

  public get activeTransientCount(): number {
    return this.transients.length;
  }

  public spawnWave(
    origin: Vec3,
    direction: Vec3,
    blueprint: SpellBlueprint,
    sampleGround: (x: number, z: number) => number
  ): void {
    const group = new THREE.Group();
    const disposables: { dispose(): void }[] = [];

    const radius = Math.max(3.6, blueprint.stats.radius * 3.2);
    const arcGeo = new THREE.RingGeometry(radius * 0.55, radius, 32, 1, -Math.PI * 0.45, Math.PI * 0.9);
    const arcMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(blueprint.vfx.primaryColor),
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    disposables.push(arcGeo, arcMat);

    const mesh = new THREE.Mesh(arcGeo, arcMat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.4;
    group.add(mesh);

    const groundY = sampleGround(origin.x, origin.z);
    group.position.set(origin.x, groundY, origin.z);
    group.rotation.y = Math.atan2(direction.x, direction.z) - Math.PI / 2;
    this.rootGroup.add(group);

    const flatLen = Math.hypot(direction.x, direction.z) || 1;
    const speed = Math.max(18, blueprint.stats.speed * 0.78);
    this.transients.push({
      kind: 'WAVE',
      group,
      disposables,
      age: 0,
      duration: 1.5,
      velocity: { x: (direction.x / flatLen) * speed, y: 0, z: (direction.z / flatLen) * speed },
      sampleGround,
    });
  }

  public spawnNovaOrBlink(
    origin: Vec3,
    blueprint: SpellBlueprint,
    kind: 'NOVA' | 'BLINK' = 'NOVA'
  ): void {
    const group = new THREE.Group();
    const disposables: { dispose(): void }[] = [];

    const ringGeo = new THREE.RingGeometry(0.68, 1.0, 40);
    const ringMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(blueprint.vfx.primaryColor),
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    disposables.push(ringGeo, ringMat);

    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.25;
    group.add(ring);

    group.position.set(origin.x, origin.y, origin.z);
    this.rootGroup.add(group);

    this.transients.push({
      kind,
      group,
      disposables,
      age: 0,
      duration: kind === 'BLINK' ? 0.35 : 0.65,
      maxScale: kind === 'BLINK' ? 3.5 : Math.max(6.0, blueprint.stats.radius * 5.0),
    });
  }

  public sync(zones: readonly ActiveWorldZone[], dt: number, casterPos?: Vec3): void {
    this.elapsedTime += dt;
    const seenIds = new Set<string>();

    for (const zone of zones) {
      // FIRE_PATCH, SINGULARITY, and TWISTER are rendered by Small Magic's real volumetric engines!
      if (zone.kind === 'FIRE_PATCH' || zone.kind === 'SINGULARITY' || zone.kind === 'TWISTER') {
        continue;
      }

      seenIds.add(zone.id);
      let entry = this.zoneVisuals.get(zone.id);
      if (!entry) {
        entry = this.createZoneVisual(zone);
        this.zoneVisuals.set(zone.id, entry);
      }

      const fade =
        zone.maxLifetime - zone.age < 0.8
          ? Math.max(0, (zone.maxLifetime - zone.age) / 0.8)
          : Math.min(1, zone.age / 0.3);

      for (const mat of entry.shaderMats) {
        if (mat.uniforms['uTime']) mat.uniforms['uTime'].value = this.elapsedTime;
        if (mat.uniforms['uOpacity']) mat.uniforms['uOpacity'].value = fade;
      }

      for (let i = 0; i < entry.animParts.length; i++) {
        const part = entry.animParts[i];
        if (!part) continue;
        if (zone.kind === 'WALL_BARRIER') {
          const grow = Math.min(1, zone.age / 0.5);
          part.scale.y = Math.max(0.05, (1 - (1 - grow) * (1 - grow)) * fade);
        } else {
          part.rotation.z += (i % 2 === 0 ? 1.4 : -1.8) * dt;
          part.rotation.y += 1.0 * dt;
        }
      }

      if (zone.kind === 'DRAIN_RING' && entry.tetherLines && casterPos) {
        this.updateDrainTethers(entry.tetherLines, zone.position, casterPos, zone.radius);
      }
    }

    for (const [id, entry] of this.zoneVisuals.entries()) {
      if (!seenIds.has(id)) {
        this.rootGroup.remove(entry.group);
        for (const d of entry.disposables) d.dispose();
        this.zoneVisuals.delete(id);
      }
    }

    for (let i = this.transients.length - 1; i >= 0; i--) {
      const fx = this.transients[i];
      if (!fx) continue;
      fx.age += dt;
      const t = fx.age / fx.duration;
      if (t >= 1) {
        this.rootGroup.remove(fx.group);
        for (const d of fx.disposables) d.dispose();
        this.transients.splice(i, 1);
        continue;
      }
      if (fx.velocity) {
        fx.group.position.x += fx.velocity.x * dt;
        fx.group.position.z += fx.velocity.z * dt;
        if (fx.sampleGround) {
          fx.group.position.y = fx.sampleGround(fx.group.position.x, fx.group.position.z);
        }
      }
      if (fx.maxScale) {
        const ease = 1 - (1 - t) * (1 - t);
        fx.group.scale.setScalar(0.3 + fx.maxScale * ease);
      }
      fx.group.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshBasicMaterial) {
          obj.material.opacity = Math.max(0, (1 - t) * 0.88);
        }
      });
    }
  }

  public clear(): void {
    for (const entry of this.zoneVisuals.values()) {
      this.rootGroup.remove(entry.group);
      for (const d of entry.disposables) d.dispose();
    }
    this.zoneVisuals.clear();
    for (const fx of this.transients) {
      this.rootGroup.remove(fx.group);
      for (const d of fx.disposables) d.dispose();
    }
    this.transients.length = 0;
  }

  public dispose(): void {
    this.clear();
    this.scene.remove(this.rootGroup);
  }

  private createZoneVisual(zone: ActiveWorldZone): ZoneVisualEntry {
    const group = new THREE.Group();
    group.position.set(zone.position.x, zone.position.y, zone.position.z);

    const disposables: { dispose(): void }[] = [];
    const animParts: THREE.Object3D[] = [];
    const shaderMats: THREE.ShaderMaterial[] = [];
    let tetherLines: THREE.LineSegments | undefined;

    const primary = new THREE.Color(zone.blueprint.vfx.primaryColor);
    const secondary = new THREE.Color(zone.blueprint.vfx.secondaryColor);
    const r = zone.radius;

    const addRunicGroundCircle = (): void => {
      const geo = new THREE.PlaneGeometry(r * 2.1, r * 2.1);
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uPrimary: { value: primary.clone() },
          uSecondary: { value: secondary.clone() },
          uTime: { value: 0 },
          uOpacity: { value: 1 },
        },
        vertexShader: RING_VERTEX_SHADER,
        fragmentShader: RING_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });
      disposables.push(geo, mat);
      shaderMats.push(mat);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = 0.16;
      group.add(mesh);
    };

    switch (zone.kind) {
      case 'LAVA_POOL': {
        const lavaGeo = new THREE.CircleGeometry(r, 36);
        const lavaMat = new THREE.ShaderMaterial({
          uniforms: { uTime: { value: 0 }, uOpacity: { value: 1 } },
          vertexShader: LAVA_VERTEX_SHADER,
          fragmentShader: LAVA_FRAGMENT_SHADER,
          transparent: true,
          depthWrite: false,
        });
        disposables.push(lavaGeo, lavaMat);
        shaderMats.push(lavaMat);
        const mesh = new THREE.Mesh(lavaGeo, lavaMat);
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.y = 0.16;
        group.add(mesh);
        break;
      }

      case 'TIME_STOP_DOME':
      case 'ZERO_G_DOME': {
        const domeGeo = new THREE.SphereGeometry(r, 28, 20);
        const domeMat = new THREE.ShaderMaterial({
          uniforms: {
            uPrimary: { value: primary.clone() },
            uSecondary: { value: secondary.clone() },
            uTime: { value: 0 },
            uOpacity: { value: 1 },
          },
          vertexShader: DOME_VERTEX_SHADER,
          fragmentShader: DOME_FRAGMENT_SHADER,
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
        });
        disposables.push(domeGeo, domeMat);
        shaderMats.push(domeMat);
        group.add(new THREE.Mesh(domeGeo, domeMat));

        for (let i = 0; i < 2; i++) {
          const ringGeo = new THREE.TorusGeometry(r * 0.99, 0.06, 8, 48);
          const ringMat = new THREE.MeshBasicMaterial({
            color: (i === 0 ? primary : secondary).clone(),
            transparent: true,
            opacity: 0.78,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          });
          disposables.push(ringGeo, ringMat);
          const ring = new THREE.Mesh(ringGeo, ringMat);
          ring.rotation.set(i * 1.2, i * 0.8, 0);
          group.add(ring);
          animParts.push(ring);
        }
        break;
      }

      case 'DRAIN_RING': {
        addRunicGroundCircle();
        const tetherGeo = new THREE.BufferGeometry();
        tetherGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(20 * 3), 3));
        const tetherMat = new THREE.LineBasicMaterial({
          color: new THREE.Color('#FF5252'),
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
        });
        disposables.push(tetherGeo, tetherMat);
        tetherLines = new THREE.LineSegments(tetherGeo, tetherMat);
        group.add(tetherLines);
        break;
      }

      case 'WALL_BARRIER': {
        // Faceted granite/obsidian/prism slab rising out of the earth
        const wallGeo = new THREE.DodecahedronGeometry(1, 1);
        const wallMat = new THREE.MeshLambertMaterial({
          color: primary.clone(),
          flatShading: true,
        });
        disposables.push(wallGeo, wallMat);
        const slab = new THREE.Mesh(wallGeo, wallMat);
        slab.scale.set(r * 1.1, 2.4, 0.9);
        slab.position.y = 1.6;
        group.add(slab);
        animParts.push(slab);
        break;
      }

      case 'SKY_RIFT': {
        const portalGeo = new THREE.PlaneGeometry(r * 2.2, r * 2.2);
        const portalMat = new THREE.ShaderMaterial({
          uniforms: {
            uPrimary: { value: primary.clone() },
            uSecondary: { value: secondary.clone() },
            uTime: { value: 0 },
            uOpacity: { value: 1 },
          },
          vertexShader: RING_VERTEX_SHADER,
          fragmentShader: RING_FRAGMENT_SHADER,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
        });
        disposables.push(portalGeo, portalMat);
        shaderMats.push(portalMat);
        const portal = new THREE.Mesh(portalGeo, portalMat);
        portal.rotation.x = Math.PI / 2;
        group.add(portal);
        break;
      }

      default: {
        // OVERGROWTH_RING, HEAL_RING, SPIKE_RING, GEYSER_RING -> crisp GLSL runic ground circle!
        // (Effekseer .efkefc particle bursts layer directly on top in Sub-Phase 2.6B!)
        addRunicGroundCircle();
        break;
      }
    }

    this.rootGroup.add(group);
    return { kind: zone.kind, group, disposables, animParts, shaderMats, tetherLines };
  }

  private updateDrainTethers(
    lines: THREE.LineSegments,
    zonePos: Vec3,
    casterPos: Vec3,
    radius: number
  ): void {
    const pos = lines.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    const dx = casterPos.x - zonePos.x;
    const dy = casterPos.y + 1.2 - zonePos.y;
    const dz = casterPos.z - zonePos.z;

    for (let i = 0; i < 10; i++) {
      const base = i * 6;
      const angle = (Math.PI * 2 * i) / 10 + this.elapsedTime * 1.4;
      const r = radius * (0.45 + 0.35 * Math.sin(this.elapsedTime * 3 + i));
      arr[base] = Math.cos(angle) * r;
      arr[base + 1] = 0.2;
      arr[base + 2] = Math.sin(angle) * r;
      arr[base + 3] = dx;
      arr[base + 4] = dy;
      arr[base + 5] = dz;
    }
    pos.needsUpdate = true;
  }
}

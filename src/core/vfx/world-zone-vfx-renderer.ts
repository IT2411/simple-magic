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
  readonly kind: 'BEAM' | 'SLASH' | 'WAVE' | 'NOVA' | 'BLINK';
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

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  void main() {
    vec2 centered = (vUv - 0.5) * 2.0;
    float d = length(centered);
    if (d > 1.0) discard;

    float n1 = noise(vUv * 7.0 + vec2(uTime * 0.25, -uTime * 0.18));
    float n2 = noise(vUv * 15.0 - vec2(uTime * 0.4, uTime * 0.3));
    float flow = n1 * 0.65 + n2 * 0.35;

    // Dark cooled volcanic crust cracked open with blazing orange-yellow magma veins
    vec3 crust = vec3(0.11, 0.04, 0.03);
    vec3 magma = mix(vec3(1.0, 0.22, 0.0), vec3(1.0, 0.85, 0.25), smoothstep(0.48, 0.82, flow));
    vec3 col = mix(crust, magma, smoothstep(0.34, 0.62, flow));

    float edgeAlpha = smoothstep(1.0, 0.72, d) * uOpacity;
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
    float fresnel = pow(1.0 - abs(dot(normalize(vNormalDir), normalize(vViewDir))), 2.2);
    float scan = 0.5 + 0.5 * sin(vLocalPos.y * 12.0 - uTime * 4.0);
    vec3 col = mix(uPrimary, uSecondary, scan * 0.5 + fresnel * 0.5);
    float alpha = clamp((0.12 + fresnel * 0.72) * uOpacity, 0.0, 0.92);
    gl_FragColor = vec4(col * 1.35, alpha);
  }
`;

/**
 * Renders all 10 non-orb 3D archetypes:
 * - Persistent Zones: Overgrowth Vine Rings, Heal/Drain AoE Rings, Persistent Lava Pools,
 *   Clockwork Time-Stop Domes, Black Hole Singularities, Towering Twisters, Stone/Crystal Walls,
 *   Ice/Obsidian Spike Rings, Steam Geysers, and Sky-Rift Portals.
 * - Instant/Travelling Archetypes: Full-Length Beams, Wide Crescent Slashes, Cresting Waves, Novas & Blinks.
 */
export class WorldZoneVfxRenderer {
  private readonly scene: THREE.Scene;
  private readonly rootGroup = new THREE.Group();
  private readonly zoneVisuals = new Map<string, ZoneVisualEntry>();
  private readonly transients: TransientArchetypeEffect[] = [];
  private elapsedTime = 0;

  public constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.rootGroup.name = 'SimpleMagicArchetypeVfx';
    this.scene.add(this.rootGroup);
  }

  public get activeZoneVisualCount(): number {
    return this.zoneVisuals.size;
  }

  public get activeTransientCount(): number {
    return this.transients.length;
  }

  /**
   * Spawns a full-length 3D directional Beam stretching from staff tip to hit point.
   */
  public spawnBeam(origin: Vec3, target: Vec3, blueprint: SpellBlueprint): void {
    const group = new THREE.Group();
    const disposables: { dispose(): void }[] = [];

    const start = new THREE.Vector3(origin.x, origin.y, origin.z);
    const end = new THREE.Vector3(target.x, target.y, target.z);
    const dir = new THREE.Vector3().subVectors(end, start);
    const length = Math.max(2, dir.length());
    const midpoint = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);

    const beamRadius = Math.max(0.18, blueprint.stats.radius * 0.34);
    const coreGeo = new THREE.CylinderGeometry(beamRadius * 0.45, beamRadius * 0.45, length, 10, 1, true);
    const outerGeo = new THREE.CylinderGeometry(beamRadius, beamRadius * 1.25, length, 12, 1, true);
    const coreMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(blueprint.vfx.coreColor),
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const outerMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(blueprint.vfx.primaryColor),
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    disposables.push(coreGeo, outerGeo, coreMat, outerMat);

    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    const outerMesh = new THREE.Mesh(outerGeo, outerMat);
    group.add(coreMesh, outerMesh);

    group.position.copy(midpoint);
    group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    this.rootGroup.add(group);

    this.transients.push({
      kind: 'BEAM',
      group,
      disposables,
      age: 0,
      duration: 0.48,
    });
  }

  /**
   * Spawns a wide 6-meter glowing crescent Dimension / Gale / Shadow Slash travelling forward.
   */
  public spawnSlash(origin: Vec3, direction: Vec3, blueprint: SpellBlueprint): void {
    const group = new THREE.Group();
    const disposables: { dispose(): void }[] = [];

    const radius = Math.max(2.6, blueprint.stats.radius * 2.4);
    const bladeGeo = new THREE.RingGeometry(radius * 0.62, radius, 28, 1, -Math.PI * 0.42, Math.PI * 0.84);
    const bladeMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(blueprint.vfx.primaryColor),
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const edgeGeo = new THREE.RingGeometry(radius * 0.88, radius * 1.04, 28, 1, -Math.PI * 0.38, Math.PI * 0.76);
    const edgeMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(blueprint.vfx.coreColor),
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    disposables.push(bladeGeo, bladeMat, edgeGeo, edgeMat);

    const blade = new THREE.Mesh(bladeGeo, bladeMat);
    const edge = new THREE.Mesh(edgeGeo, edgeMat);
    blade.rotation.x = -Math.PI / 2;
    edge.rotation.x = -Math.PI / 2;
    group.add(blade, edge);

    group.position.set(origin.x, origin.y, origin.z);
    const yaw = Math.atan2(direction.x, direction.z);
    group.rotation.y = yaw - Math.PI / 2;
    // Slight stylish diagonal tilt for anime dimension cleave look!
    group.rotation.z = (Math.random() - 0.5) * 0.45;
    this.rootGroup.add(group);

    const speed = Math.max(24, blueprint.stats.speed * 1.1);
    this.transients.push({
      kind: 'SLASH',
      group,
      disposables,
      age: 0,
      duration: 0.95,
      velocity: { x: direction.x * speed, y: direction.y * speed * 0.25, z: direction.z * speed },
    });
  }

  /**
   * Spawns a wide ground-hugging cresting Tidal / Magma / Obsidian Wave rolling across terrain.
   */
  public spawnWave(
    origin: Vec3,
    direction: Vec3,
    blueprint: SpellBlueprint,
    sampleGround: (x: number, z: number) => number
  ): void {
    const group = new THREE.Group();
    const disposables: { dispose(): void }[] = [];

    const width = Math.max(4.5, blueprint.stats.radius * 3.8);
    const height = Math.max(2.2, blueprint.stats.radius * 1.8);
    const waveGeo = new THREE.CylinderGeometry(height * 0.55, height * 0.9, width, 12, 1, true, 0, Math.PI);
    const waveMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(blueprint.vfx.primaryColor),
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.84,
      blending: blueprint.elements[0] === 'WATER' ? THREE.NormalBlending : THREE.AdditiveBlending,
      depthWrite: false,
    });
    const foamGeo = new THREE.TorusGeometry(width * 0.48, 0.22, 6, 20, Math.PI);
    const foamMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(blueprint.vfx.coreColor),
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    disposables.push(waveGeo, waveMat, foamGeo, foamMat);

    const crest = new THREE.Mesh(waveGeo, waveMat);
    crest.rotation.z = Math.PI / 2;
    crest.position.y = height * 0.45;
    const foam = new THREE.Mesh(foamGeo, foamMat);
    foam.position.y = height * 0.85;
    group.add(crest, foam);

    const groundY = sampleGround(origin.x, origin.z);
    group.position.set(origin.x, groundY, origin.z);
    group.rotation.y = Math.atan2(direction.x, direction.z);
    this.rootGroup.add(group);

    const flatLen = Math.hypot(direction.x, direction.z) || 1;
    const speed = Math.max(16, blueprint.stats.speed * 0.72);
    this.transients.push({
      kind: 'WAVE',
      group,
      disposables,
      age: 0,
      duration: 1.8,
      velocity: { x: (direction.x / flatLen) * speed, y: 0, z: (direction.z / flatLen) * speed },
      sampleGround,
    });
  }

  /**
   * Spawns a massive expanding radial Nova or Teleport Blink flash.
   */
  public spawnNovaOrBlink(
    origin: Vec3,
    blueprint: SpellBlueprint,
    kind: 'NOVA' | 'BLINK' = 'NOVA'
  ): void {
    const group = new THREE.Group();
    const disposables: { dispose(): void }[] = [];

    const ringGeo = new THREE.RingGeometry(0.6, 1.0, 36);
    const ringMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(blueprint.vfx.primaryColor),
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sphereGeo = new THREE.SphereGeometry(0.8, 16, 12);
    const sphereMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(blueprint.vfx.coreColor),
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    disposables.push(ringGeo, ringMat, sphereGeo, sphereMat);

    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.25;
    const sphere = new THREE.Mesh(sphereGeo, sphereMat);
    group.add(ring, sphere);

    group.position.set(origin.x, origin.y, origin.z);
    this.rootGroup.add(group);

    this.transients.push({
      kind,
      group,
      disposables,
      age: 0,
      duration: kind === 'BLINK' ? 0.35 : 0.7,
      maxScale: kind === 'BLINK' ? 3.5 : Math.max(6.5, blueprint.stats.radius * 5.2),
    });
  }

  /**
   * Syncs persistent world zones (Overgrowth Vine Rings, Heal/Drain Rings, Lava Pools,
   * Time-Stop Domes, Black Holes, Twisters, Walls, Spikes, Sky Rifts) and steps transient archetypes.
   */
  public sync(
    zones: readonly ActiveWorldZone[],
    dt: number,
    casterPos?: Vec3
  ): void {
    this.elapsedTime += dt;
    const seenIds = new Set<string>();

    for (const zone of zones) {
      seenIds.add(zone.id);
      let entry = this.zoneVisuals.get(zone.id);
      if (!entry) {
        entry = this.createZoneVisual(zone);
        this.zoneVisuals.set(zone.id, entry);
      }

      const fade =
        zone.maxLifetime - zone.age < 0.8
          ? Math.max(0, (zone.maxLifetime - zone.age) / 0.8)
          : Math.min(1, zone.age / 0.35);

      for (const mat of entry.shaderMats) {
        if (mat.uniforms['uTime']) mat.uniforms['uTime'].value = this.elapsedTime;
        if (mat.uniforms['uOpacity']) mat.uniforms['uOpacity'].value = fade;
      }

      // Per-zone dynamic growth / spinning animations
      const growT = Math.min(1, zone.age / 0.75);
      const easeGrow = 1 - (1 - growT) * (1 - growT);

      if (zone.kind === 'OVERGROWTH_RING' || zone.kind === 'SPIKE_RING' || zone.kind === 'WALL_BARRIER') {
        for (const part of entry.animParts) {
          part.scale.y = Math.max(0.05, easeGrow * fade);
        }
      } else if (zone.kind === 'TWISTER') {
        for (let i = 0; i < entry.animParts.length; i++) {
          const part = entry.animParts[i];
          if (part) part.rotation.y += (5.5 + i * 1.4) * dt;
        }
      } else if (zone.kind === 'SINGULARITY' || zone.kind === 'TIME_STOP_DOME' || zone.kind === 'SKY_RIFT') {
        for (let i = 0; i < entry.animParts.length; i++) {
          const part = entry.animParts[i];
          if (part) {
            part.rotation.z += (i % 2 === 0 ? 1.8 : -2.2) * dt;
            part.rotation.y += 1.2 * dt;
          }
        }
      } else if (zone.kind === 'HEAL_RING' || zone.kind === 'DRAIN_RING' || zone.kind === 'GEYSER_RING') {
        for (const part of entry.animParts) {
          part.rotation.y += 1.6 * dt;
        }
        // Animate crimson-violet Soul Drain siphon streams flowing back toward caster!
        if (zone.kind === 'DRAIN_RING' && entry.tetherLines && casterPos) {
          this.updateDrainTethers(entry.tetherLines, zone.position, casterPos, zone.radius);
        }
      }
    }

    // Dispose expired zones
    for (const [id, entry] of this.zoneVisuals.entries()) {
      if (!seenIds.has(id)) {
        this.rootGroup.remove(entry.group);
        for (const d of entry.disposables) d.dispose();
        this.zoneVisuals.delete(id);
      }
    }

    // Advance transient beams, slashes, waves, novas, blinks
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
        fx.group.position.y += fx.velocity.y * dt;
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
          obj.material.opacity = Math.max(0, (1 - t) * 0.9);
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
    const core = new THREE.Color(zone.blueprint.vfx.coreColor);
    const r = zone.radius;

    const addGroundRing = (color: THREE.Color, outerR: number, width = 0.25): THREE.Mesh => {
      const geo = new THREE.RingGeometry(Math.max(0.2, outerR - width), outerR, 40);
      const mat = new THREE.MeshBasicMaterial({
        color: color.clone(),
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      disposables.push(geo, mat);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = 0.14;
      group.add(mesh);
      return mesh;
    };

    switch (zone.kind) {
      case 'OVERGROWTH_RING': {
        // Glowing emerald ground ring + 8 twisting 3D procedural vines erupting upward!
        addGroundRing(primary, r, 0.35);
        addGroundRing(secondary, r * 0.65, 0.18);

        const vineContainer = new THREE.Group();
        const vineMat = new THREE.MeshLambertMaterial({ color: new THREE.Color('#2E7D32') });
        const blossomMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#AED581') });
        const blossomGeo = new THREE.OctahedronGeometry(0.35, 0);
        disposables.push(vineMat, blossomMat, blossomGeo);

        for (let i = 0; i < 8; i++) {
          const angle = (Math.PI * 2 * i) / 8;
          const dist = r * (0.48 + (i % 2) * 0.32);
          const bx = Math.cos(angle) * dist;
          const bz = Math.sin(angle) * dist;
          const h = 3.8 + (i % 3) * 1.4;

          const curve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(bx, 0, bz),
            new THREE.Vector3(bx * 0.88 + Math.sin(angle) * 0.7, h * 0.38, bz * 0.88 - Math.cos(angle) * 0.7),
            new THREE.Vector3(bx * 0.72 - Math.sin(angle) * 0.6, h * 0.72, bz * 0.72 + Math.cos(angle) * 0.6),
            new THREE.Vector3(bx * 0.58, h, bz * 0.58),
          ]);
          const tubeGeo = new THREE.TubeGeometry(curve, 14, 0.16, 6, false);
          disposables.push(tubeGeo);
          const vineMesh = new THREE.Mesh(tubeGeo, vineMat);
          vineContainer.add(vineMesh);

          const tip = new THREE.Mesh(blossomGeo, blossomMat);
          tip.position.set(bx * 0.58, h, bz * 0.58);
          vineContainer.add(tip);
        }

        vineContainer.scale.y = 0.05;
        group.add(vineContainer);
        animParts.push(vineContainer);
        break;
      }

      case 'HEAL_RING': {
        // Luminous double aqua-gold healing ring + translucent rising sanctuary column
        const outer = addGroundRing(primary, r, 0.35);
        const inner = addGroundRing(secondary, r * 0.58, 0.2);
        const cylGeo = new THREE.CylinderGeometry(r * 0.92, r * 0.92, 4.2, 28, 1, true);
        const cylMat = new THREE.MeshBasicMaterial({
          color: primary.clone(),
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.24,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        disposables.push(cylGeo, cylMat);
        const aura = new THREE.Mesh(cylGeo, cylMat);
        aura.position.y = 2.1;
        group.add(aura);
        animParts.push(outer, inner, aura);
        break;
      }

      case 'DRAIN_RING': {
        // Pulsing crimson-violet AoE ring + live health-siphon tether streams!
        const outer = addGroundRing(primary, r, 0.4);
        const inner = addGroundRing(secondary, r * 0.55, 0.24);
        const poolGeo = new THREE.CircleGeometry(r * 0.96, 32);
        const poolMat = new THREE.MeshBasicMaterial({
          color: primary.clone(),
          transparent: true,
          opacity: 0.25,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const tetherGeo = new THREE.BufferGeometry();
        tetherGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(24 * 3), 3));
        const tetherMat = new THREE.LineBasicMaterial({
          color: new THREE.Color('#FF5252'),
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
        });
        disposables.push(poolGeo, poolMat, tetherGeo, tetherMat);

        const pool = new THREE.Mesh(poolGeo, poolMat);
        pool.rotation.x = -Math.PI / 2;
        pool.position.y = 0.1;
        tetherLines = new THREE.LineSegments(tetherGeo, tetherMat);
        group.add(pool, tetherLines);
        animParts.push(outer, inner);
        break;
      }

      case 'LAVA_POOL': {
        // Persistent glowing molten lava fissure with animated GLSL crust & magma veins!
        const lavaGeo = new THREE.CircleGeometry(r, 32);
        const lavaMat = new THREE.ShaderMaterial({
          uniforms: { uTime: { value: 0 }, uOpacity: { value: 1 } },
          vertexShader: LAVA_VERTEX_SHADER,
          fragmentShader: LAVA_FRAGMENT_SHADER,
          transparent: true,
          depthWrite: false,
        });
        disposables.push(lavaGeo, lavaMat);
        shaderMats.push(lavaMat);

        const lavaMesh = new THREE.Mesh(lavaGeo, lavaMat);
        lavaMesh.rotation.x = -Math.PI / 2;
        lavaMesh.position.y = 0.16;
        group.add(lavaMesh);
        break;
      }

      case 'FIRE_PATCH': {
        addGroundRing(primary, r, 0.28);
        const flameGeo = new THREE.ConeGeometry(0.45, 2.0, 6);
        const flameMat = new THREE.MeshBasicMaterial({
          color: primary.clone(),
          transparent: true,
          opacity: 0.78,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        disposables.push(flameGeo, flameMat);
        for (let i = 0; i < 6; i++) {
          const angle = (Math.PI * 2 * i) / 6;
          const cone = new THREE.Mesh(flameGeo, flameMat);
          cone.position.set(Math.cos(angle) * r * 0.45, 1.0, Math.sin(angle) * r * 0.45);
          group.add(cone);
          animParts.push(cone);
        }
        break;
      }

      case 'TIME_STOP_DOME':
      case 'ZERO_G_DOME': {
        // Giant shimmering translucent dome + 3 counter-rotating clockwork/spatial meridian rings!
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

        const domeMesh = new THREE.Mesh(domeGeo, domeMat);
        group.add(domeMesh);

        for (let i = 0; i < 3; i++) {
          const ringGeo = new THREE.TorusGeometry(r * 0.98, 0.08, 8, 48);
          const ringMat = new THREE.MeshBasicMaterial({
            color: (i % 2 === 0 ? primary : secondary).clone(),
            transparent: true,
            opacity: 0.85,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          });
          disposables.push(ringGeo, ringMat);
          const ringMesh = new THREE.Mesh(ringGeo, ringMat);
          ringMesh.rotation.set(i * 1.05, i * 0.7, 0);
          group.add(ringMesh);
          animParts.push(ringMesh);
        }
        break;
      }

      case 'SINGULARITY': {
        // Pitch-black gravitational event horizon + blazing accretion disk!
        const holeGeo = new THREE.SphereGeometry(Math.max(1.2, r * 0.24), 24, 18);
        const holeMat = new THREE.MeshBasicMaterial({ color: 0x050009 });
        const diskGeo = new THREE.RingGeometry(Math.max(1.4, r * 0.28), Math.max(3.2, r * 0.65), 40);
        const diskMat = new THREE.MeshBasicMaterial({
          color: primary.clone(),
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        disposables.push(holeGeo, holeMat, diskGeo, diskMat);

        const hole = new THREE.Mesh(holeGeo, holeMat);
        const disk = new THREE.Mesh(diskGeo, diskMat);
        disk.rotation.x = Math.PI * 0.42;
        group.add(hole, disk);
        animParts.push(disk);
        break;
      }

      case 'TWISTER': {
        // Towering 14-meter swirling funnel tornado!
        const funnelHeight = 14;
        const coneGeo = new THREE.CylinderGeometry(r * 0.85, r * 0.2, funnelHeight, 20, 6, true);
        const coneMat = new THREE.MeshBasicMaterial({
          color: primary.clone(),
          transparent: true,
          opacity: 0.38,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        disposables.push(coneGeo, coneMat);
        const funnel = new THREE.Mesh(coneGeo, coneMat);
        funnel.position.y = funnelHeight * 0.5;
        group.add(funnel);
        animParts.push(funnel);

        for (let i = 0; i < 6; i++) {
          const y = 1.5 + i * 2.1;
          const ringR = r * (0.25 + i * 0.12);
          const ringGeo = new THREE.TorusGeometry(ringR, 0.11, 6, 28, Math.PI * 1.6);
          const ringMat = new THREE.MeshBasicMaterial({
            color: (i % 2 === 0 ? primary : secondary).clone(),
            transparent: true,
            opacity: 0.72,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          });
          disposables.push(ringGeo, ringMat);
          const ribbon = new THREE.Mesh(ringGeo, ringMat);
          ribbon.rotation.x = Math.PI / 2;
          ribbon.position.y = y;
          group.add(ribbon);
          animParts.push(ribbon);
        }
        break;
      }

      case 'WALL_BARRIER': {
        // Rising 3D stone / obsidian / crystal prism rampart!
        const wallContainer = new THREE.Group();
        const wallGeo = new THREE.BoxGeometry(r * 2.1, 4.4, 1.35);
        const isPrism = zone.blueprint.elements[0] === 'LIGHT';
        const wallMat = isPrism
          ? new THREE.MeshBasicMaterial({
              color: primary.clone(),
              transparent: true,
              opacity: 0.65,
              blending: THREE.AdditiveBlending,
            })
          : new THREE.MeshLambertMaterial({ color: primary.clone() });
        disposables.push(wallGeo, wallMat);

        const mainWall = new THREE.Mesh(wallGeo, wallMat);
        mainWall.position.y = 2.1;
        wallContainer.add(mainWall);
        wallContainer.scale.y = 0.05;
        group.add(wallContainer);
        animParts.push(wallContainer);
        break;
      }

      case 'SPIKE_RING': {
        // Erupting crystal ice or obsidian spikes!
        addGroundRing(primary, r, 0.3);
        const spikeContainer = new THREE.Group();
        const spikeGeo = new THREE.ConeGeometry(0.55, 4.2, 5);
        const spikeMat = new THREE.MeshLambertMaterial({ color: primary.clone(), emissive: secondary.clone(), emissiveIntensity: 0.45 });
        disposables.push(spikeGeo, spikeMat);

        for (let i = 0; i < 9; i++) {
          const angle = (Math.PI * 2 * i) / 9;
          const dist = r * (0.32 + (i % 2) * 0.42);
          const spike = new THREE.Mesh(spikeGeo, spikeMat);
          spike.position.set(Math.cos(angle) * dist, 1.9, Math.sin(angle) * dist);
          spike.rotation.z = (Math.random() - 0.5) * 0.35;
          spike.rotation.x = (Math.random() - 0.5) * 0.35;
          spikeContainer.add(spike);
        }
        spikeContainer.scale.y = 0.05;
        group.add(spikeContainer);
        animParts.push(spikeContainer);
        break;
      }

      case 'GEYSER_RING': {
        addGroundRing(primary, r, 0.35);
        const colGeo = new THREE.CylinderGeometry(r * 0.45, r * 0.65, 11, 18, 1, true);
        const colMat = new THREE.MeshBasicMaterial({
          color: core.clone(),
          transparent: true,
          opacity: 0.62,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        disposables.push(colGeo, colMat);
        const jet = new THREE.Mesh(colGeo, colMat);
        jet.position.y = 5.5;
        group.add(jet);
        animParts.push(jet);
        break;
      }

      case 'SKY_RIFT': {
        // Overhead glowing sky-portal raining meteors / starlight / stone slabs!
        const portalGeo = new THREE.RingGeometry(r * 0.45, r, 36);
        const portalMat = new THREE.MeshBasicMaterial({
          color: primary.clone(),
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const coreDiskGeo = new THREE.CircleGeometry(r * 0.46, 32);
        const coreDiskMat = new THREE.MeshBasicMaterial({
          color: secondary.clone(),
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.72,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        disposables.push(portalGeo, portalMat, coreDiskGeo, coreDiskMat);
        const portal = new THREE.Mesh(portalGeo, portalMat);
        portal.rotation.x = Math.PI / 2;
        const disk = new THREE.Mesh(coreDiskGeo, coreDiskMat);
        disk.rotation.x = Math.PI / 2;
        group.add(portal, disk);
        animParts.push(portal);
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

    for (let i = 0; i < 12; i++) {
      const base = i * 6;
      const angle = (Math.PI * 2 * i) / 12 + this.elapsedTime * 1.4;
      const r = radius * (0.45 + 0.35 * Math.sin(this.elapsedTime * 3 + i));
      arr[base] = Math.cos(angle) * r;
      arr[base + 1] = 0.25;
      arr[base + 2] = Math.sin(angle) * r;
      arr[base + 3] = dx;
      arr[base + 4] = dy;
      arr[base + 5] = dz;
    }
    pos.needsUpdate = true;
  }
}

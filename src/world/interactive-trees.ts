import * as THREE from 'three';
import type { WorldZoneManager } from '../core/simulation/world-zones';
import type { Vec3 } from '../core/types';

export type TreeHealthState = 'INTACT' | 'BURNING' | 'CHARRED';

export interface InteractiveTree {
  readonly id: string;
  readonly group: THREE.Group;
  readonly trunkMesh: THREE.Mesh;
  readonly canopyMesh: THREE.Mesh;
  readonly fireGlowMesh: THREE.Mesh;
  readonly originPos: Vec3;
  position: Vec3;
  velocity: Vec3;
  angularVelocity: Vec3;
  uprooted: boolean;
  frozen: boolean;
  burnProgress: number; // 0 = lush green, 0..1 = blazing fiery red/orange, >=1 = charred black
  healthState: TreeHealthState;
}

const LUSH_GREEN = new THREE.Color('#4CAF50');
const BURNING_RED = new THREE.Color('#FF3D00');
const CHARRED_BLACK = new THREE.Color('#1B1715');
const TRUNK_BROWN = new THREE.Color('#5D4037');

export class InteractiveTreeField {
  private readonly scene: THREE.Scene;
  private readonly rootGroup = new THREE.Group();
  private readonly trees: InteractiveTree[] = [];
  private readonly sampleGround: (x: number, z: number) => number;

  private readonly trunkGeo = new THREE.CylinderGeometry(0.24, 0.38, 3.4, 7);
  private readonly canopyGeo = new THREE.DodecahedronGeometry(1.75, 1);
  private readonly fireGeo = new THREE.ConeGeometry(1.4, 3.0, 8);
  private readonly scratchColor = new THREE.Color();

  public constructor(
    scene: THREE.Scene,
    sampleGround: (x: number, z: number) => number,
    positions?: readonly { x: number; z: number }[]
  ) {
    this.scene = scene;
    this.sampleGround = sampleGround;
    this.rootGroup.name = 'InteractiveLivingTrees';
    this.scene.add(this.rootGroup);

    const coords = positions ?? this.generateMeadowGroveCoords();
    coords.forEach((pt, idx) => this.createTree(`tree_${idx + 1}`, pt.x, pt.z));
  }

  public get list(): readonly InteractiveTree[] {
    return this.trees;
  }

  public applyBlast(center: Vec3, radius: number, power: number, ignite = false): number {
    let affected = 0;
    for (const tree of this.trees) {
      const dx = tree.position.x - center.x;
      const dy = tree.position.y + 1.5 - center.y;
      const dz = tree.position.z - center.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > radius + 1.8) continue;

      affected++;
      if (ignite) {
        this.igniteTree(tree);
      }

      if (power >= 4) {
        tree.uprooted = true;
        const falloff = Math.max(0.25, 1 - dist / (radius + 2.0));
        const inv = 1 / Math.max(0.3, dist);
        const speed = Math.min(26, power * 0.7 * falloff);
        tree.velocity.x += dx * inv * speed;
        tree.velocity.y += Math.max(4.5, speed * 0.65);
        tree.velocity.z += dz * inv * speed;
        tree.angularVelocity.x += (Math.random() - 0.5) * 4.5;
        tree.angularVelocity.z += (Math.random() - 0.5) * 4.5;
      }
    }
    return affected;
  }

  public igniteInRadius(center: Vec3, radius: number): number {
    let lit = 0;
    for (const tree of this.trees) {
      const dist = Math.hypot(tree.position.x - center.x, tree.position.z - center.z);
      if (dist <= radius + 1.6) {
        this.igniteTree(tree);
        lit++;
      }
    }
    return lit;
  }

  public update(dt: number, zones: WorldZoneManager): void {
    const clampedDt = Math.min(dt, 0.05);

    for (const tree of this.trees) {
      const sample = zones.sampleFieldAt({
        x: tree.position.x,
        y: tree.position.y + 1.4,
        z: tree.position.z,
      });

      // Real Time-Stop Dome freezes trees mid-air and mid-burn!
      tree.frozen = sample.frozen;
      if (sample.frozen) {
        continue;
      }

      if (sample.ignite && tree.healthState === 'INTACT') {
        this.igniteTree(tree);
      }

      // Strong singularity / twister / geyser / zero-G forces uproot intact trees!
      const forceMag = Math.hypot(sample.force.x, sample.force.y, sample.force.z);
      if (forceMag > 10) {
        tree.uprooted = true;
      }

      // Advance fire burning state (lush green -> bright orange-red flames -> charred black!)
      if (tree.healthState === 'BURNING') {
        tree.burnProgress = Math.min(1, tree.burnProgress + clampedDt * 0.22);
        const canopyMat = tree.canopyMesh.material as THREE.MeshLambertMaterial;
        const trunkMat = tree.trunkMesh.material as THREE.MeshLambertMaterial;

        if (tree.burnProgress < 0.55) {
          const t = tree.burnProgress / 0.55;
          canopyMat.color.copy(this.scratchColor.copy(LUSH_GREEN).lerp(BURNING_RED, t));
        } else {
          const t = (tree.burnProgress - 0.55) / 0.45;
          canopyMat.color.copy(this.scratchColor.copy(BURNING_RED).lerp(CHARRED_BLACK, t));
          trunkMat.color.copy(this.scratchColor.copy(TRUNK_BROWN).lerp(CHARRED_BLACK, t));
        }

        tree.fireGlowMesh.visible = tree.burnProgress < 0.92;
        tree.fireGlowMesh.scale.setScalar(0.85 + Math.sin(performance.now() * 0.02 + tree.originPos.x) * 0.2);

        // Heavily burned tree weakens and topples over naturally!
        if (tree.burnProgress >= 0.72 && !tree.uprooted) {
          tree.uprooted = true;
          tree.angularVelocity.x = 1.4;
          tree.angularVelocity.z = 0.9;
        }
        if (tree.burnProgress >= 1) {
          tree.healthState = 'CHARRED';
          tree.fireGlowMesh.visible = false;
        }
      }

      // Integrate uprooted tree 3D physics (flying into black holes, swirling in twisters, falling!)
      if (tree.uprooted) {
        const grav = sample.zeroGravity ? 0 : -15.5;
        tree.velocity.x += sample.force.x * clampedDt;
        tree.velocity.y += (sample.force.y + grav) * clampedDt;
        tree.velocity.z += sample.force.z * clampedDt;

        // Air drag
        const drag = Math.max(0.8, 1 - 0.45 * clampedDt);
        tree.velocity.x *= drag;
        tree.velocity.y *= drag;
        tree.velocity.z *= drag;

        tree.position.x += tree.velocity.x * clampedDt;
        tree.position.y += tree.velocity.y * clampedDt;
        tree.position.z += tree.velocity.z * clampedDt;

        const floorY = this.sampleGround(tree.position.x, tree.position.z);
        if (tree.position.y <= floorY + 0.4) {
          tree.position.y = floorY + 0.4;
          if (tree.velocity.y < 0) tree.velocity.y *= -0.25;
          tree.velocity.x *= 0.75;
          tree.velocity.z *= 0.75;
          tree.angularVelocity.x *= 0.8;
          tree.angularVelocity.z *= 0.8;
        }

        tree.group.position.set(tree.position.x, tree.position.y, tree.position.z);
        tree.group.rotation.x += tree.angularVelocity.x * clampedDt;
        tree.group.rotation.y += tree.angularVelocity.y * clampedDt;
        tree.group.rotation.z += tree.angularVelocity.z * clampedDt;
      }
    }
  }

  public reset(): void {
    for (const tree of this.trees) {
      tree.position = { ...tree.originPos };
      tree.velocity = { x: 0, y: 0, z: 0 };
      tree.angularVelocity = { x: 0, y: 0, z: 0 };
      tree.uprooted = false;
      tree.frozen = false;
      tree.burnProgress = 0;
      tree.healthState = 'INTACT';
      tree.fireGlowMesh.visible = false;
      (tree.canopyMesh.material as THREE.MeshLambertMaterial).color.copy(LUSH_GREEN);
      (tree.trunkMesh.material as THREE.MeshLambertMaterial).color.copy(TRUNK_BROWN);
      tree.group.position.set(tree.originPos.x, tree.originPos.y, tree.originPos.z);
      tree.group.rotation.set(0, 0, 0);
    }
  }

  public dispose(): void {
    for (const tree of this.trees) {
      (tree.trunkMesh.material as THREE.Material).dispose();
      (tree.canopyMesh.material as THREE.Material).dispose();
      (tree.fireGlowMesh.material as THREE.Material).dispose();
    }
    this.trunkGeo.dispose();
    this.canopyGeo.dispose();
    this.fireGeo.dispose();
    this.scene.remove(this.rootGroup);
  }

  private igniteTree(tree: InteractiveTree): void {
    if (tree.healthState === 'CHARRED') return;
    tree.healthState = 'BURNING';
    tree.fireGlowMesh.visible = true;
  }

  private createTree(id: string, x: number, z: number): void {
    const y = this.sampleGround(x, z);
    const group = new THREE.Group();
    group.position.set(x, y, z);

    const trunkMat = new THREE.MeshLambertMaterial({ color: TRUNK_BROWN.clone() });
    const trunkMesh = new THREE.Mesh(this.trunkGeo, trunkMat);
    trunkMesh.position.y = 1.7;

    const canopyMat = new THREE.MeshLambertMaterial({ color: LUSH_GREEN.clone() });
    const canopyMesh = new THREE.Mesh(this.canopyGeo, canopyMat);
    canopyMesh.position.y = 3.9;
    canopyMesh.scale.set(1.05, 1.15, 1.05);

    const fireMat = new THREE.MeshBasicMaterial({
      color: 0xff5722,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const fireGlowMesh = new THREE.Mesh(this.fireGeo, fireMat);
    fireGlowMesh.position.y = 4.2;
    fireGlowMesh.visible = false;

    group.add(trunkMesh, canopyMesh, fireGlowMesh);
    this.rootGroup.add(group);

    this.trees.push({
      id,
      group,
      trunkMesh,
      canopyMesh,
      fireGlowMesh,
      originPos: { x, y, z },
      position: { x, y, z },
      velocity: { x: 0, y: 0, z: 0 },
      angularVelocity: { x: 0, y: 0, z: 0 },
      uprooted: false,
      frozen: false,
      burnProgress: 0,
      healthState: 'INTACT',
    });
  }

  private generateMeadowGroveCoords(): { x: number; z: number }[] {
    const coords: { x: number; z: number }[] = [];
    // Ring of interactive physics trees right around the hamlet & meadow paths
    const rings = [
      { radius: 14, count: 6, offset: 0.3 },
      { radius: 26, count: 10, offset: 0.7 },
      { radius: 42, count: 10, offset: 1.1 },
    ];
    for (const ring of rings) {
      for (let i = 0; i < ring.count; i++) {
        const angle = (Math.PI * 2 * i) / ring.count + ring.offset;
        coords.push({
          x: Math.round(Math.cos(angle) * ring.radius * 10) / 10,
          z: Math.round(Math.sin(angle) * ring.radius * 10) / 10,
        });
      }
    }
    return coords;
  }
}

import * as THREE from 'three';

export interface ValleyCliffConfig {
  readonly playableRadius?: number;
  readonly cliffCount?: number;
}

/**
 * Generates a continuous ring of towering, unclimbable craggy granite cliff walls
 * & mossy foothills physically surrounding the playable meadow valley—replacing
 * any invisible wall with real natural mountain rock faces.
 */
export class ValleyCliffs {
  public readonly playableRadius: number;
  private readonly scene: THREE.Scene;
  private readonly group = new THREE.Group();
  private readonly disposables: { dispose(): void }[] = [];

  public constructor(
    scene: THREE.Scene,
    sampleGround: (x: number, z: number) => number,
    config: ValleyCliffConfig = {}
  ) {
    this.scene = scene;
    this.playableRadius = config.playableRadius ?? 78;
    const cliffCount = config.cliffCount ?? 52;
    this.group.name = 'PhysicalValleyMountainCliffs';

    this.buildCliffRing(sampleGround, cliffCount);
    this.scene.add(this.group);
  }

  /**
   * Slides player feet smoothly along the physical rock cliff wall so they cannot climb past it.
   */
  public constrainFeet(feet: THREE.Vector3): boolean {
    const dist = Math.hypot(feet.x, feet.z);
    if (dist <= this.playableRadius) return false;
    const ratio = this.playableRadius / dist;
    feet.x *= ratio;
    feet.z *= ratio;
    return true;
  }

  public dispose(): void {
    this.scene.remove(this.group);
    for (const d of this.disposables) d.dispose();
    this.disposables.length = 0;
  }

  private buildCliffRing(
    sampleGround: (x: number, z: number) => number,
    cliffCount: number
  ): void {
    // Shared craggy rock geometry with deterministic vertex displacement
    const baseGeo = new THREE.DodecahedronGeometry(1, 2);
    const pos = baseGeo.getAttribute('position') as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);

    const lowMoss = new THREE.Color('#4c6b45');
    const midGranite = new THREE.Color('#6f7985');
    const highStone = new THREE.Color('#9aa6b5');
    const snowCap = new THREE.Color('#dce6f2');
    const scratch = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);

      // Jagged cliff striations + faceted crags
      const ridge =
        Math.sin(vx * 4.3 + vz * 3.1) * 0.16 +
        Math.cos(vy * 6.0 + vx * 2.7) * 0.12;
      const nx = vx * (1 + ridge);
      const ny = vy > 0 ? vy * (1.2 + ridge * 0.5) : vy * 0.85;
      const nz = vz * (1 + ridge);
      pos.setXYZ(i, nx, ny, nz);

      // Height-based natural painterly rock shading (moss base -> slate granite -> sunlit peaks)
      const h = (ny + 1) * 0.5;
      if (h < 0.35) {
        scratch.copy(lowMoss).lerp(midGranite, h / 0.35);
      } else if (h < 0.78) {
        scratch.copy(midGranite).lerp(highStone, (h - 0.35) / 0.43);
      } else {
        scratch.copy(highStone).lerp(snowCap, Math.min(1, (h - 0.78) / 0.22));
      }
      colors[i * 3] = scratch.r;
      colors[i * 3 + 1] = scratch.g;
      colors[i * 3 + 2] = scratch.b;
    }

    baseGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    baseGeo.computeVertexNormals();

    const rockMat = new THREE.MeshLambertMaterial({
      vertexColors: true,
      flatShading: true,
    });
    this.disposables.push(baseGeo, rockMat);

    // Single InstancedMesh draw call for ALL 104 inner cliffs + outer mountain peaks (fast 60 FPS!)
    const totalInstances = cliffCount * 2;
    const instanced = new THREE.InstancedMesh(baseGeo, rockMat, totalInstances);
    const dummy = new THREE.Object3D();

    for (let i = 0; i < cliffCount; i++) {
      const angle = (Math.PI * 2 * i) / cliffCount;
      const jitter = Math.sin(i * 12.9898) * 3.5;

      // Inner steep unclimbable cliff wall right along the playable boundary
      const innerR = this.playableRadius + 10 + jitter * 0.5;
      const ix = Math.cos(angle) * innerR;
      const iz = Math.sin(angle) * innerR;
      const iy = sampleGround(ix, iz);
      const width = 10.5 + Math.abs(Math.sin(i * 3.7)) * 6.5;
      const height = 18 + Math.abs(Math.cos(i * 2.3)) * 16;

      dummy.position.set(ix, iy + height * 0.38, iz);
      dummy.rotation.set(0.08 * Math.sin(i), angle + i * 0.5, 0.06 * Math.cos(i));
      dummy.scale.set(width, height, width * 0.82);
      dummy.updateMatrix();
      instanced.setMatrixAt(i, dummy.matrix);

      // Outer towering mountain peaks behind the cliff wall for rich skyline depth
      const outerR = this.playableRadius + 28 + Math.sin(i * 5.1) * 6;
      const ox = Math.cos(angle + 0.06) * outerR;
      const oz = Math.sin(angle + 0.06) * outerR;
      const oy = sampleGround(ox, oz);
      const peakW = 18 + Math.abs(Math.cos(i * 4.1)) * 12;
      const peakH = 34 + Math.abs(Math.sin(i * 1.9)) * 28;

      dummy.position.set(ox, oy + peakH * 0.36, oz);
      dummy.rotation.set(0, angle * 1.7, 0);
      dummy.scale.set(peakW, peakH, peakW * 0.9);
      dummy.updateMatrix();
      instanced.setMatrixAt(cliffCount + i, dummy.matrix);
    }

    instanced.instanceMatrix.needsUpdate = true;
    this.group.add(instanced);
  }
}

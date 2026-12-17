import * as THREE from 'three';
import { guardTextures } from './guardTextures.ts';

/** Bake wear into the model so it survives export without custom shaders. */
export function weatherGuard(root: THREE.Group): void {
  root.updateWorldMatrix(true, true);
  const worldToGuard = root.matrixWorld.clone().invert();
  const modelMatrix = new THREE.Matrix4();
  const point = new THREE.Vector3();
  const materials = new Map<THREE.MeshStandardMaterial, Map<string, THREE.MeshStandardMaterial>>();
  const textures = new Map<string, ReturnType<typeof guardTextures>>();

  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh) || !(object.material instanceof THREE.MeshStandardMaterial)) return;
    const material = object.material;
    const geometry: THREE.BufferGeometry = object.geometry;
    const position = geometry.getAttribute('position');
    const previous = geometry.getAttribute('color');
    if (!position) return;

    modelMatrix.multiplyMatrices(worldToGuard, object.matrixWorld);
    const channels = previous?.itemSize === 4 ? 4 : 3;
    const colors = new Float32Array(position.count * channels);
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i).applyMatrix4(modelMatrix);
      const { x, y, z } = point;
      const red = previous?.getX(i) ?? 1;
      const green = previous?.getY(i) ?? 1;
      const blue = previous?.getZ(i) ?? 1;
      const metallic = material.metalness > .25;
      const gold = metallic && red * material.color.r > 1.35 * blue * material.color.b;
      const mottling = Math.sin(57 * x + 23 * z + 2 * Math.cos(66 * y))
        * Math.cos(70 * y - 31 * z);
      const grain = Math.sin(251 * x + 99 * z) * Math.sin(233 * y - 131 * z);
      const streak = Math.max(0, Math.cos(225 * x - 143 * y + 97 * z)) ** 8;
      const wear = metallic ? .94 + .16 * mottling + .055 * grain - .095 * streak
        : .96 + .105 * mottling + .07 * grain;
      const tarnish = gold ? .045 * (1 - mottling) : 0;
      const offset = i * channels;
      colors[offset] = Math.min(1, red * (wear - tarnish));
      colors[offset + 1] = Math.min(1, green * wear);
      colors[offset + 2] = Math.min(1, blue * (wear + tarnish));
      if (channels === 4) colors[offset + 3] = previous.getW(i);
    }

    // Paint stays in vertex colors, so the existing heraldic designs remain intact.
    // The soft body and mantle use fabric; dark brown props and boots use hide.
    const surface = material.metalness > .25 ? 'steel'
      : object.name.includes('Leather') || object.name.includes('boot')
        || (material.color.r > material.color.g * 1.35 && material.color.g > material.color.b * 1.15
          && material.color.r < .3) ? 'leather' : 'fabric';

    // Leave shared source geometry and its paint intact for other models.
    object.geometry = geometry.clone();
    // At collapsed lathe poles a zero-length normal is invalid in glTF.
    const normals = object.geometry.getAttribute('normal');
    for (let i=0;i<normals.count;i++) {
      point.fromBufferAttribute(normals,i);
      if (point.lengthSq() < 1e-10) normals.setXYZ(i,0,position.getY(i) < 0 ? -1 : 1,0);
    }
    object.geometry.setAttribute('color', new THREE.BufferAttribute(colors, channels));
    if (!object.geometry.getAttribute('uv')) {
      // Custom cloak/helm meshes lack UVs. Project in local space at a consistent
      // physical scale; this also works on skinned meshes without changing weights.
      const uv = new Float32Array(position.count * 2);
      for (let i = 0; i < position.count; i++) {
        uv[i * 2] = position.getX(i) / .3;
        uv[i * 2 + 1] = position.getY(i) / .3;
      }
      object.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    }
    let finishes = materials.get(material);
    if (!finishes) {
      finishes = new Map();
      materials.set(material, finishes);
    }
    let finish = finishes.get(surface);
    if (!finish) {
      finish = material.clone();
      finish.vertexColors = true;
      if (object.name !== 'Face in visor') {
        const pair = textures.get(surface) ?? guardTextures(surface);
        textures.set(surface, pair);
        finish.map = pair.map;
        finish.normalMap = pair.normalMap;
        // glTF convention for meshes using derivative rather than authored tangents.
        finish.normalScale.y = -1;
      }
      finishes.set(surface, finish);
    }
    object.material = finish;
  });
}

/** A tapered, open skirt of staggered oval links. The top is at +height/2. */
export function mailGeometry(top: number, bottom: number, height: number): THREE.BufferGeometry {
  const columns = 46;
  const rows = 6;
  const ringSegments = 8;
  const wireSegments = 4;
  const linkHalfHeight = .58;
  const wireThickness = .10;
  const rowPitch = height / (rows - 1 + 2 * (linkHalfHeight + wireThickness));
  const wireRadius = rowPitch * wireThickness;
  const positions: number[] = [];
  const indices: number[] = [];

  for (let row = 0; row < rows; row++) {
    const y = ((rows - 1) / 2 - row) * rowPitch;
    const radius = THREE.MathUtils.lerp(top, bottom, .5 - y / height);
    // Opposite inclinations let alternating rows cross through their neighbors.
    const tilt = row % 2 ? -.43 : .43;
    for (let column = 0; column < columns; column++) {
      const angle = 2 * Math.PI * (column + (row % 2) * .5) / columns;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const halfWidth = 2 * Math.PI * radius * .59 / columns;
      const halfHeight = rowPitch * linkHalfHeight;
      const base = positions.length / 3;

      for (let ring = 0; ring < ringSegments; ring++) {
        const u = 2 * Math.PI * ring / ringSegments;
        const along = Math.cos(u);
        const up = Math.sin(u);
        for (let wire = 0; wire < wireSegments; wire++) {
          const v = 2 * Math.PI * wire / wireSegments;
          const spread = wireRadius * Math.cos(v);
          const tangent = (halfWidth + spread) * along;
          const radial = radius + tilt * (halfHeight + spread) * up + wireRadius * Math.sin(v);
          positions.push(cos * radial - sin * tangent, y + (halfHeight + spread) * up,
            .78 * (sin * radial + cos * tangent));
          const a = base + ring * wireSegments + wire;
          const b = base + ring * wireSegments + (wire + 1) % wireSegments;
          const c = base + ((ring + 1) % ringSegments) * wireSegments + wire;
          const d = base + ((ring + 1) % ringSegments) * wireSegments + (wire + 1) % wireSegments;
          indices.push(a, b, c, b, d, c);
        }
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

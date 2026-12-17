import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/** A sunken cloister garden. Keep the planting and masonry low on all four
 * sides so rotating the camera never puts a tall backdrop in front of play. */
export function addCourtyard(scene: THREE.Scene) {
  // Repeat the same garden across restarts without consuming gameplay rolls.
  let seed = 127;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const pick = (palette: number[]) => palette[Math.floor(random() * palette.length)];
  const limestone = [0x807e71, 0x939083, 0x858678, 0x8e8a7a];
  const paving = [0x545e5d, 0x5e6865, 0x646a64, 0x515e60, 0x5b6461];
  const leaves = [0x2d553f, 0x416643, 0x547842, 0x315e4b, 0x6a8141];
  const flowers = [0xe3af63, 0xb488af, 0xe9d8b5, 0xd3886e];

  // Batch by shape, not by garden feature: a few draw calls for the whole
  // setting. Place each side in local coordinates (+z points outwards).
  const batches: Array<() => void> = [];
  const stamp = new THREE.Object3D();
  const side = new THREE.Matrix4();
  function batch(geometry: THREE.BufferGeometry, material: THREE.Material, castsShadow = true) {
    const instances: { matrix: THREE.Matrix4; color: number }[] = [];
    batches.push(() => {
      const mesh = new THREE.InstancedMesh(geometry, material, instances.length);
      instances.forEach(({ matrix, color }, index) => {
        mesh.setMatrixAt(index, matrix);
        mesh.setColorAt(index, new THREE.Color(color));
      });
      mesh.castShadow = castsShadow;
      mesh.receiveShadow = true;
      scene.add(mesh);
    });
    return (x: number, y: number, z: number, w: number, h: number, d: number, color: number, yaw = 0) => {
      stamp.position.set(x, y, z);
      stamp.scale.set(w, h, d);
      stamp.rotation.y = yaw;
      stamp.updateMatrix();
      instances.push({ matrix: stamp.matrix.clone().premultiply(side), color });
    };
  }
  const stone = batch(new RoundedBoxGeometry(1, 1, 1, 1, .055), new THREE.MeshStandardMaterial());
  const slab = batch(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial(), false);
  const shrub = batch(new THREE.IcosahedronGeometry(.5), new THREE.MeshStandardMaterial());
  const bronze = batch(new THREE.CylinderGeometry(.5, .5, 1, 8),
    new THREE.MeshStandardMaterial({ metalness: .48, roughness: .42 }));
  const glass = batch(new THREE.CylinderGeometry(.5, .4, 1, 8), new THREE.MeshBasicMaterial(), false);

  function lantern(x: number, z: number) {
    stone(x, -.12, z, .81, .3, .81, 0x515c58);
    stone(x, .12, z, .63, .21, .63, 0x73776b);
    stone(x, .255, z, .78, .1, .78, 0xa39b81);
    bronze(x, .34, z, .55, .08, .55, 0x8c6238);
    glass(x, .5, z, .4, .26, .4, 0xffcd72);
    for (let i = 0; i < 4; i++) {
      const angle = i * Math.PI / 2;
      bronze(x + .19 * Math.cos(angle), .5, z + .19 * Math.sin(angle), .036, .28, .036, 0x553f2a);
    }
    bronze(x, .65, z, .52, .07, .52, 0x725336);
    bronze(x, .705, z, .35, .05, .35, 0xc49b50);
    bronze(x, .76, z, .12, .09, .12, 0x765633);
  }

  function planting(x: number, z: number) {
    const tint = pick(flowers);
    for (let i = 0; i < 9; i++) {
      const dx = x + random() * .74 - .37;
      const dz = z + random() * .54 - .27;
      const size = .32 + random() * .38;
      shrub(dx, -.06, dz, size, size, size, pick(leaves), random() * Math.PI);
      if (i % 3 === 0) {
        for (let bud = 0; bud < 4; bud++) {
          shrub(dx + random() * .2 - .1, size * .42, dz + random() * .2 - .1,
            .095, .09 + random() * .12, .095, tint);
        }
      }
    }
  }

  slab(0, -.62, 0, 64, .48, 64, 0x253933);
  for (let edge = 0; edge < 4; edge++) {
    side.makeRotationY(edge * Math.PI / 2);
    // Mitred corners: each run starts flush with its neighbour's end.
    for (let row = 0; row < 7; row++) {
      const count = 16 + row * 2;
      for (let i = 0; i < count; i++) {
        const x = (i - count / 2) * .6;
        const z = 4.8 + row * .6;
        const color = Math.abs(x) < 1.2 ? pick(limestone) : pick(paving);
        stone(x, -.325 + random() * .009, z, .595, .15, .595, color);
      }
    }
    // Shallow steps, flanked by pairs of ornamental lamps and flower beds.
    // Leave the two side runs clear for the captured-piece trays.
    if (edge % 2 === 0) for (let step = 0; step < 3; step++) {
      stone(0, -.175 - step * .055, 4.69 + step * .38, 2.26, .2, .375, pick(limestone));
    }
    for (const sign of [-1, 1]) {
      if (edge % 2 === 0) {
        lantern(sign * 1.57, 5.38);
        slab(sign * 3.43, -.17, 5.38, 2.85, .2, 1, 0x283b31);
        for (let i = 0; i < 4; i++) {
          const x = sign * (2.37 + i * .71);
          stone(x, -.125, 4.84, .7, .27, .18, pick(limestone));
          stone(x, -.125, 5.92, .7, .27, .18, pick(limestone));
          planting(x, 5.38);
        }
      }
      // Low outer hedges continue behind the perimeter stonework.
      for (let i = 0; i < 10; i++) {
        const x = sign * (1.55 + i * .72);
        shrub(x, -.12, 7.43, 1.4, .62 + random() * .52, 1.35, pick(leaves), random());
        shrub(x, -.05, 9.18, 2, 1 + random(), 2.2, pick(leaves), random());
      }
    }
    lantern(5.38, 5.38);
    for (let i = -8; i < 8; i++) {
      const x = i + .5;
      stone(x, -.05, 8.25, .99, .56, .54, 0x555f5d);
      stone(x, .265, 8.25, .99, .12, .68, pick(limestone));
      if (i % 4 === 0) {
        stone(i, .09, 8.25, .75, .83, .75, 0x73786d);
        stone(i, .545, 8.25, .92, .14, .92, 0x969282);
      }
    }
  }
  batches.forEach(build => build());
}

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { registerMiniatureLimbs } from './miniatureRig.ts';
import type { Color } from '../game/pieceTypes';

const pieceSegments = 16;

/** A mounted, armored cavalry miniature sharing the guard's steel, heraldry and brass palette. */
export function createKnight(color: Color): THREE.Group {
  const root = new THREE.Group();
  root.name = `Knight-${color}`;
  root.userData.role = 'knight';
  root.userData.assetQuality = 'mounted-cavalry';

  const sun = color === 'white';
  const cloth = new THREE.MeshStandardMaterial({ color: sun ? 0x315e9d : 0x9b3432, roughness: 0.77 });
  const trim = new THREE.MeshStandardMaterial({ color: sun ? 0xe9c87d : 0xd7b16a, metalness: 0.62, roughness: 0.36 });
  const steel = new THREE.MeshStandardMaterial({ color: sun ? 0xc3d0d2 : 0x858b90, metalness: 0.68, roughness: 0.38 });
  const darkSteel = new THREE.MeshStandardMaterial({ color: sun ? 0x56646c : 0x42494f, metalness: 0.65, roughness: 0.43 });
  const horseCoat = new THREE.MeshStandardMaterial({ color: sun ? 0x655047 : 0x352e30, roughness: 0.82 });
  const leather = new THREE.MeshStandardMaterial({ color: 0x50372b, roughness: 0.82 });
  const shadow = new THREE.MeshStandardMaterial({ color: 0x20262b, roughness: 0.88 });
  const face = new THREE.MeshStandardMaterial({ color: sun ? 0xd7a67d : 0xb87d61, roughness: 0.88 });
  const meshes: THREE.Mesh[] = [];

  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, parent: THREE.Object3D,
    position: THREE.Vector3Tuple, scale?: THREE.Vector3Tuple, rotation?: [number, number, number]) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...position);
    if (scale) mesh.scale.set(...scale);
    if (rotation) mesh.rotation.set(rotation[0], rotation[1], rotation[2]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    meshes.push(mesh);
    return mesh;
  };
  const sphere = (parent: THREE.Object3D, material: THREE.Material, position: THREE.Vector3Tuple,
    scale: THREE.Vector3Tuple, segments = pieceSegments) => add(
    new THREE.SphereGeometry(1, segments, Math.max(8, Math.floor(segments * 0.65))), material, parent, position, scale,
  );
  const box = (parent: THREE.Object3D, material: THREE.Material, position: THREE.Vector3Tuple,
    scale: THREE.Vector3Tuple, rz = 0) => add(new THREE.BoxGeometry(1, 1, 1), material, parent, position, scale, [0, 0, rz]);
  const cylinder = (parent: THREE.Object3D, material: THREE.Material, position: THREE.Vector3Tuple,
    radiusTop: number, radiusBottom: number, height: number, radialSegments = 12) => add(
    new THREE.CylinderGeometry(radiusTop, radiusBottom, height, radialSegments), material, parent, position,
  );
  const link = (parent: THREE.Object3D, material: THREE.Material, start: THREE.Vector3Tuple,
    end: THREE.Vector3Tuple, radius: number, radialSegments = 10) => {
    const a = new THREE.Vector3(...start);
    const b = new THREE.Vector3(...end);
    const direction = b.clone().sub(a);
    const mesh = add(new THREE.CylinderGeometry(radius * 0.85, radius, direction.length(), radialSegments),
      material, parent, a.add(b).multiplyScalar(0.5).toArray());
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
    return mesh;
  };

  cylinder(root, shadow, [0, 0.025, 0], 0.42, 0.44, 0.05, 32);
  cylinder(root, trim, [0, 0.057, 0], 0.408, 0.42, 0.018, 32);
  cylinder(root, darkSteel, [0, 0.071, 0], 0.365, 0.39, 0.012, 32);

  const horse = new THREE.Group();
  horse.name = 'Horse';
  root.add(horse);
  sphere(horse, horseCoat, [0, 0.68, 0.015], [0.285, 0.31, 0.52], 20);
  sphere(horse, horseCoat, [0, 0.83, -0.34], [0.20, 0.34, 0.27], 18);
  sphere(horse, horseCoat, [0, 1.08, -0.48], [0.145, 0.20, 0.22], 18);
  sphere(horse, horseCoat, [0, 1.005, -0.635], [0.13, 0.105, 0.19], 16);
  sphere(horse, darkSteel, [0, 0.94, -0.70], [0.132, 0.055, 0.115], 16);
  for (const side of [-1, 1]) {
    sphere(horse, shadow, [side * 0.116, 1.12, -0.59], [0.018, 0.026, 0.012], 10);
    sphere(horse, trim, [side * 0.116, 1.125, -0.602], [0.008, 0.009, 0.006], 8);
    box(horse, darkSteel, [side * 0.092, 1.255, -0.48], [0.045, 0.13, 0.055], side * -0.25);
    sphere(horse, horseCoat, [side * 0.093, 1.31, -0.49], [0.034, 0.07, 0.033], 10);
  }
  sphere(horse, darkSteel, [0, 0.96, -0.39], [0.205, 0.23, 0.12], 16);
  for (let index = 0; index < 5; index++) {
    const z = -0.46 + index * 0.09;
    sphere(horse, leather, [0, 1.12 + index * 0.035, z], [0.055, 0.075, 0.105], 10);
  }
  sphere(horse, shadow, [0, 0.77, 0.54], [0.085, 0.16, 0.18], 12);
  for (const side of [-1, 1]) {
    link(horse, leather, [side * 0.13, 1.02, -0.50], [side * 0.14, 0.91, -0.44], 0.018);
    link(horse, leather, [side * 0.14, 0.91, -0.44], [side * 0.15, 0.91, -0.18], 0.014);
    box(horse, trim, [side * 0.15, 0.88, -0.30], [0.034, 0.045, 0.045]);
  }

  for (const front of [true, false]) for (const side of [-1, 1]) {
    const z = front ? -0.34 : 0.34;
    const x = side * (front ? 0.18 : 0.19);
    const hipY = front ? 0.55 : 0.54;
    const kneeY = front ? 0.30 : 0.32;
    const kneeZ = z + (front ? -0.02 : 0.03);
    link(horse, horseCoat, [x, hipY, z], [x, kneeY, kneeZ], 0.065, 12);
    link(horse, horseCoat, [x, kneeY, kneeZ], [x * 0.98, 0.095, kneeZ - 0.012], 0.043, 10);
    box(horse, darkSteel, [x * 0.98, 0.075, kneeZ - 0.025], [0.13, 0.09, 0.18], side * 0.04);
    box(horse, trim, [x, 0.145, kneeZ], [0.085, 0.035, 0.09]);
    sphere(horse, trim, [x, 0.29, kneeZ], [0.072, 0.055, 0.065], 10);
  }

  // Layered horse blanket, saddle and articulated-looking barding panels.
  box(horse, leather, [0, 0.91, 0.04], [0.46, 0.09, 0.50]);
  box(horse, cloth, [0, 0.865, 0.13], [0.52, 0.12, 0.51]);
  box(horse, trim, [0, 0.80, 0.13], [0.535, 0.035, 0.50]);
  box(horse, cloth, [0, 0.73, 0.49], [0.43, 0.34, 0.14]);
  box(horse, trim, [0, 0.56, 0.49], [0.43, 0.035, 0.15]);
  for (const side of [-1, 1]) {
    sphere(horse, steel, [side * 0.255, 0.68, -0.20], [0.065, 0.24, 0.27], 16);
    link(horse, trim, [side * 0.297, 0.51, -0.31], [side * 0.297, 0.82, -0.31], 0.012, 8);
    link(horse, trim, [side * 0.29, 0.51, -0.09], [side * 0.29, 0.82, -0.09], 0.012, 8);
    for (let index = 0; index < 4; index++) {
      sphere(horse, trim, [side * 0.309, 0.57 + index * 0.07, -0.28], [0.018, 0.018, 0.018], 8);
    }
  }
  box(horse, darkSteel, [0, 0.96, -0.33], [0.36, 0.10, 0.10]);
  for (let index = 0; index < 3; index++) {
    box(horse, trim, [0, 0.91 + index * 0.045, -0.397], [0.31 - index * 0.035, 0.018, 0.025]);
  }

  // Rider's boots and legs remain distinct groups for reuse and future combat posing.
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.15, 0.91, 0.03);
  horse.add(leftLeg);
  link(leftLeg, leather, [0, 0, 0], [-0.12, -0.16, -0.01], 0.075, 12);
  box(leftLeg, darkSteel, [-0.13, -0.20, -0.045], [0.10, 0.19, 0.13], -0.15);
  box(leftLeg, leather, [-0.16, -0.30, -0.085], [0.12, 0.09, 0.19], -0.08);
  const rightLeg = leftLeg.clone();
  rightLeg.position.x = 0.15;
  rightLeg.scale.x = -1;
  horse.add(rightLeg);
  rightLeg.traverse(child => { if (child instanceof THREE.Mesh) meshes.push(child); });

  box(root, leather, [0, 1.03, 0.02], [0.32, 0.12, 0.30]);
  box(root, trim, [0, 1.005, -0.15], [0.34, 0.035, 0.06]);
  sphere(root, cloth, [0, 1.19, 0.01], [0.22, 0.28, 0.18], 18);
  box(root, steel, [0, 1.20, -0.115], [0.30, 0.31, 0.075]);
  box(root, trim, [0, 1.19, -0.16], [0.20, 0.035, 0.022]);
  box(root, trim, [0, 1.33, -0.16], [0.20, 0.035, 0.022]);
  box(root, leather, [0, 1.015, -0.115], [0.34, 0.055, 0.05]);
  box(root, trim, [0, 1.015, -0.147], [0.07, 0.06, 0.018]);

  sphere(root, face, [0, 1.48, 0.005], [0.115, 0.145, 0.11], 16);
  sphere(root, darkSteel, [0, 1.49, -0.02], [0.135, 0.13, 0.13], 16);
  box(root, steel, [0, 1.47, -0.135], [0.22, 0.075, 0.04]);
  box(root, darkSteel, [0, 1.425, -0.137], [0.20, 0.027, 0.035]);
  box(root, trim, [0, 1.555, -0.02], [0.25, 0.045, 0.24]);
  sphere(root, steel, [0, 1.58, 0], [0.13, 0.13, 0.13], 16);
  box(root, cloth, [0, 1.67, 0.01], [0.085, 0.16, 0.09], -0.12);
  sphere(root, trim, [0, 1.75, 0.025], [0.035, 0.05, 0.04], 10);

  const leftArm = new THREE.Group();
  leftArm.position.set(-0.20, 1.31, -0.005);
  root.add(leftArm);
  sphere(leftArm, steel, [0, 0, 0], [0.105, 0.105, 0.105], 12);
  link(leftArm, steel, [0, -0.02, 0], [-0.13, -0.10, -0.08], 0.065, 12);
  box(leftArm, darkSteel, [-0.14, -0.105, -0.10], [0.11, 0.10, 0.11], -0.32);
  sphere(leftArm, face, [-0.17, -0.17, -0.15], [0.055, 0.055, 0.05], 10);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.20, 1.31, -0.005);
  root.add(rightArm);
  sphere(rightArm, steel, [0, 0, 0], [0.105, 0.105, 0.105], 12);
  link(rightArm, steel, [0, -0.02, 0], [0.14, -0.08, -0.08], 0.065, 12);
  box(rightArm, darkSteel, [0.15, -0.09, -0.10], [0.11, 0.10, 0.11], 0.25);
  sphere(rightArm, leather, [0.18, -0.13, -0.15], [0.055, 0.055, 0.05], 10);

  const shieldGeometry = (depth: number, inset: number) => {
    const shape = new THREE.Shape();
    shape.moveTo(-0.16 * inset, 0.19 * inset);
    shape.lineTo(0.16 * inset, 0.19 * inset);
    shape.lineTo(0.17 * inset, -0.06 * inset);
    shape.lineTo(0.11 * inset, -0.18 * inset);
    shape.lineTo(0, -0.26 * inset);
    shape.lineTo(-0.11 * inset, -0.18 * inset);
    shape.lineTo(-0.17 * inset, -0.06 * inset);
    shape.closePath();
    return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSegments: 1, steps: 1,
      bevelSize: 0.012, bevelThickness: 0.012, curveSegments: 2 });
  };
  const shield = add(shieldGeometry(0.045, 1.08), trim, root, [-0.38, 1.10, -0.26], undefined, [0, Math.PI, 0]);
  shield.name = 'Knight-shield-rim';
  add(shieldGeometry(0.035, 0.90), cloth, root, [-0.38, 1.10, -0.27], undefined, [0, Math.PI, 0]);
  sphere(root, trim, [-0.38, 1.14, -0.325], [0.075, 0.075, 0.035], 12);
  for (let index = 0; index < 8; index++) {
    const angle = index * Math.PI / 4;
    box(root, trim, [-0.38 + Math.cos(angle) * 0.095, 1.14 + Math.sin(angle) * 0.095, -0.347],
      [0.022, 0.062, 0.018], -angle);
  }
  for (const x of [-0.49, -0.27]) for (const y of [1.01, 1.27]) {
    sphere(root, trim, [x, y, -0.328], [0.017, 0.017, 0.009], 8);
  }

  // Lance, counterweight and heraldic pennon form the tall, readable cavalry silhouette.
  cylinder(root, leather, [0.34, 1.27, -0.12], 0.019, 0.024, 1.05, 10);
  cylinder(root, trim, [0.34, 0.76, -0.12], 0.034, 0.034, 0.055, 10);
  add(new THREE.ConeGeometry(0.045, 0.17, 6), steel, root, [0.34, 1.88, -0.12]);
  sphere(root, trim, [0.34, 1.79, -0.12], [0.03, 0.035, 0.03], 10);
  const pennant = new THREE.Shape();
  pennant.moveTo(0, 0.10);
  pennant.lineTo(0.22, 0.08);
  pennant.lineTo(0.15, -0.01);
  pennant.lineTo(0.22, -0.13);
  pennant.lineTo(0, -0.09);
  pennant.closePath();
  const pennantGeometry = new THREE.ShapeGeometry(pennant, 1);
  add(pennantGeometry, cloth, root, [0.36, 1.70, -0.12], undefined, [0, Math.PI, 0]);
  link(root, trim, [0.37, 1.78, -0.12], [0.37, 1.62, -0.12], 0.008, 6);

  // Merge rigid geometry by material and immediate parent so animated arms remain articulated.
  root.updateMatrixWorld(true);
  const byParent = new Map<THREE.Object3D, Map<THREE.Material, THREE.BufferGeometry[]>>();
  for (const mesh of meshes) {
    if (Array.isArray(mesh.material)) throw new Error('Knight detail meshes must have one material');
    const parent = mesh.parent === leftArm || mesh.parent === rightArm ? mesh.parent : root;
    let geometry = mesh.geometry.clone();
    if (geometry.index) {
      const nonIndexed = geometry.toNonIndexed();
      geometry.dispose();
      geometry = nonIndexed;
    }
    const relativeMatrix = parent.matrixWorld.clone().invert().multiply(mesh.matrixWorld);
    geometry.applyMatrix4(relativeMatrix);
    let byMaterial = byParent.get(parent);
    if (!byMaterial) byParent.set(parent, byMaterial = new Map());
    const bucket = byMaterial.get(mesh.material) ?? [];
    bucket.push(geometry);
    byMaterial.set(mesh.material, bucket);
  }
  for (const mesh of meshes) {
    mesh.parent?.remove(mesh);
    mesh.geometry.dispose();
  }
  for (const [parent, byMaterial] of byParent) for (const [material, geometries] of byMaterial) {
    const geometry = mergeGeometries(geometries, false);
    geometries.forEach(item => item.dispose());
    if (!geometry) throw new Error('Knight geometry could not be merged by material');
    const merged = new THREE.Mesh(geometry, material);
    merged.name = `Knight-merged-${material.name || 'material'}`;
    merged.castShadow = true;
    merged.receiveShadow = true;
    parent.add(merged);
  }

  const limb = (name: string, x: number, y: number) => {
    const pivot = new THREE.Group();
    pivot.name = name;
    pivot.position.set(x, y, 0);
    root.add(pivot);
    return pivot;
  };
  registerMiniatureLimbs(root, {
    leftArm,
    rightArm,
    leftLeg: limb('Left-leg-pivot', -0.15, 0.91),
    rightLeg: limb('Right-leg-pivot', 0.15, 0.91),
  });
  return root;
}

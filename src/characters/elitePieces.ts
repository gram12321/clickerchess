import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { registerMiniatureLimbs } from './miniatureRig.ts';
import type { Color, PieceType } from '../game/pieceTypes.ts';

type CourtPiece = Extract<PieceType, 'bishop' | 'rook' | 'queen' | 'king'>;

/** Detailed chess-role miniatures sharing the guard's two-faction plate and heraldry. */
export function createCourtPiece(type: CourtPiece, color: Color): THREE.Group {
  const root = new THREE.Group();
  const label = type[0].toUpperCase() + type.slice(1);
  root.name = `${color === 'white' ? 'Sun' : 'Dusk'}-${label}`;
  root.userData.role = type;
  root.userData.assetQuality = 'armored-court-miniature';
  const sun = color === 'white';
  const cloth = new THREE.MeshStandardMaterial({ color: sun ? 0x315e9d : 0x9b3432, roughness: .76 });
  const trim = new THREE.MeshStandardMaterial({ color: sun ? 0xe9c87d : 0xd7b16a, metalness: .64, roughness: .34 });
  const steel = new THREE.MeshStandardMaterial({ color: sun ? 0xc3d0d2 : 0x858b90, metalness: .72, roughness: .37 });
  const darkSteel = new THREE.MeshStandardMaterial({ color: sun ? 0x59666e : 0x43494e, metalness: .62, roughness: .42 });
  const leather = new THREE.MeshStandardMaterial({ color: 0x50372b, roughness: .82 });
  const shadow = new THREE.MeshStandardMaterial({ color: 0x20262b, roughness: .86 });
  const skin = new THREE.MeshStandardMaterial({ color: sun ? 0xd7a67d : 0xb87d61, roughness: .87 });
  const meshes: THREE.Mesh[] = [];
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, parent: THREE.Object3D,
    position: THREE.Vector3Tuple, scale?: THREE.Vector3Tuple, rotation?: THREE.Vector3Tuple) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...position);
    if (scale) mesh.scale.set(...scale);
    if (rotation) mesh.rotation.set(...rotation);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    meshes.push(mesh);
    return mesh;
  };
  const sphere = (p: THREE.Object3D, m: THREE.Material, at: THREE.Vector3Tuple,
    size: THREE.Vector3Tuple, detail = 16) => add(new THREE.SphereGeometry(1, detail, Math.max(8, detail * 2 / 3)), m, p, at, size);
  const box = (p: THREE.Object3D, m: THREE.Material, at: THREE.Vector3Tuple,
    size: THREE.Vector3Tuple, rz = 0) => add(new THREE.BoxGeometry(1, 1, 1), m, p, at, size, [0, 0, rz]);
  const cyl = (p: THREE.Object3D, m: THREE.Material, at: THREE.Vector3Tuple,
    top: number, bottom: number, height: number, segments = 14) => add(
    new THREE.CylinderGeometry(top, bottom, height, segments), m, p, at,
  );
  const link = (p: THREE.Object3D, m: THREE.Material, from: THREE.Vector3Tuple,
    to: THREE.Vector3Tuple, radius: number, segments = 10) => {
    const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), delta = b.clone().sub(a);
    const mesh = add(new THREE.CylinderGeometry(radius * .86, radius, delta.length(), segments), m, p,
      a.add(b).multiplyScalar(.5).toArray());
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
    return mesh;
  };

  const base = type === 'king' ? .39 : .37;
  cyl(root, shadow, [0, .025, 0], base, base + .018, .05, 32);
  cyl(root, trim, [0, .057, 0], base - .018, base, .018, 32);
  cyl(root, darkSteel, [0, .071, 0], base - .045, base - .018, .012, 32);

  const leftLeg = new THREE.Group(); leftLeg.position.set(-.115, .34, .015); root.add(leftLeg);
  const rightLeg = new THREE.Group(); rightLeg.position.set(.115, .34, .015); root.add(rightLeg);
  for (const [leg, side] of [[leftLeg, -1], [rightLeg, 1]] as const) {
    link(leg, leather, [0, 0, 0], [side * .018, -.14, .01], .072, 12);
    box(leg, darkSteel, [side * .018, -.205, -.035], [.105, .18, .12], side * -.08);
    box(leg, leather, [side * .025, -.285, -.08], [.13, .085, .18], side * -.035);
    box(leg, trim, [0, -.14, -.1], [.095, .024, .012]);
  }

  const robe = type === 'bishop' || type === 'queen';
  if (robe) {
    cyl(root, cloth, [0, .37, 0], .15, .255, .53, 18);
    cyl(root, trim, [0, .12, 0], .255, .26, .035, 20);
    cyl(root, leather, [0, .58, 0], .17, .18, .055, 18);
    box(root, trim, [0, .38, -.215], [.037, .39, .018]);
  } else {
    cyl(root, cloth, [0, .46, 0], .19, .235, .28, 16);
    cyl(root, leather, [0, .59, 0], .22, .23, .07, 16);
    cyl(root, trim, [0, .59, -.006], .225, .225, .026, 16);
    box(root, trim, [0, .46, -.197], [.035, .25, .025]);
  }
  sphere(root, cloth, [0, .75, 0], [type === 'king' ? .235 : .205, .245, .18], 18);
  if (type !== 'bishop') {
    sphere(root, steel, [0, .76, -.115], [type === 'king' ? .215 : .19, .20, .095], 18);
    box(root, trim, [0, .76, -.202], [.035, .17, .018]);
    box(root, trim, [0, .76, -.203], [.145, .026, .018]);
  } else {
    box(root, cloth, [0, .75, -.165], [.065, .25, .025]);
    box(root, trim, [0, .75, -.184], [.036, .19, .018]);
    box(root, trim, [0, .75, -.187], [.16, .035, .02]);
  }
  const shoulder = type === 'king' || type === 'rook' ? .145 : .12;
  for (const side of [-1, 1]) {
    sphere(root, steel, [side * .205, .865, 0], [shoulder, .13, .13], 14);
    sphere(root, trim, [side * .205, .89, -.11], [.035, .035, .025], 10);
    box(root, darkSteel, [side * .215, .76, -.105], [.11, .15, .095], side * .1);
  }

  const leftArm = new THREE.Group(); leftArm.name = 'Left-arm-pivot'; leftArm.position.set(-.22, .86, 0); root.add(leftArm);
  sphere(leftArm, steel, [0, 0, 0], [.115, .12, .12], 14);
  link(leftArm, steel, [0, -.035, 0], [-.08, -.15, -.045], .067, 12);
  box(leftArm, darkSteel, [-.085, -.16, -.065], [.115, .11, .12], -.2);
  sphere(leftArm, leather, [-.09, -.22, -.08], [.06, .055, .06], 10);

  const rightArm = new THREE.Group(); rightArm.name = 'Right-arm-pivot'; rightArm.position.set(.22, .86, 0); root.add(rightArm);
  sphere(rightArm, steel, [0, 0, 0], [.115, .12, .12], 14);
  link(rightArm, steel, [0, -.035, 0], [.08, -.15, -.045], .067, 12);
  box(rightArm, darkSteel, [.085, -.16, -.065], [.115, .11, .12], .2);
  sphere(rightArm, leather, [.09, -.22, -.08], [.06, .055, .06], 10);

  if (type === 'rook') {
    const shield = new THREE.Group(); shield.position.set(-.16, -.04, -.14); leftArm.add(shield);
    const outer = new THREE.Shape();
    outer.moveTo(-.14, .20); outer.lineTo(-.09, .20); outer.lineTo(-.09, .14); outer.lineTo(0, .14);
    outer.lineTo(0, .20); outer.lineTo(.09, .20); outer.lineTo(.09, .14); outer.lineTo(.15, .14);
    outer.lineTo(.15, -.10); outer.lineTo(.10, -.22); outer.lineTo(0, -.30);
    outer.lineTo(-.10, -.22); outer.lineTo(-.15, -.10); outer.closePath();
    add(new THREE.ExtrudeGeometry(outer, { depth: .045, bevelEnabled: true, bevelSegments: 1,
      steps: 1, bevelSize: .01, bevelThickness: .01 }), trim, shield, [0, 0, 0], undefined, [0, Math.PI, 0]);
    const field = new THREE.Shape();
    field.moveTo(-.115, .13); field.lineTo(-.07, .13); field.lineTo(-.07, .085); field.lineTo(.015, .085);
    field.lineTo(.015, .13); field.lineTo(.095, .13); field.lineTo(.095, .02); field.lineTo(.105, -.085);
    field.lineTo(.07, -.18); field.lineTo(0, -.235); field.lineTo(-.07, -.18); field.lineTo(-.105, -.085); field.closePath();
    add(new THREE.ExtrudeGeometry(field, { depth: .03, bevelEnabled: false }), cloth, shield,
      [0, 0, -.01], undefined, [0, Math.PI, 0]);
    for (const x of [-.105, 0, .105]) sphere(shield, trim, [x, .015, -.045], [.017, .017, .01], 8);
    box(rightArm, leather, [.12, -.29, -.04], [.045, .18, .045]);
    box(rightArm, trim, [.12, -.20, -.04], [.16, .035, .04]);
    box(rightArm, steel, [.12, -.08, -.04], [.20, .15, .16], .1);
    box(rightArm, trim, [.12, -.075, -.04], [.22, .025, .18]);
  } else if (type === 'bishop') {
    const staff = new THREE.Group(); staff.name = 'Bishop-crosier'; rightArm.add(staff);
    cyl(staff, leather, [.10, .05, -.02], .018, .02, .84, 10);
    cyl(staff, trim, [.10, .38, -.02], .027, .027, .055, 10);
    cyl(staff, steel, [.10, .42, -.02], .04, .04, .09, 10);
    sphere(staff, trim, [.10, .49, -.02], [.065, .065, .065], 12);
    add(new THREE.TorusGeometry(.06, .014, 8, 16, Math.PI * 1.65), trim, staff,
      [.10, .54, -.02], undefined, [0, 0, Math.PI * .25]);
  } else if (type === 'queen') {
    const cape = new THREE.Shape();
    cape.moveTo(-.16, .25); cape.lineTo(.16, .25); cape.lineTo(.23, -.07); cape.lineTo(.15, -.34);
    cape.lineTo(0, -.27); cape.lineTo(-.15, -.34); cape.lineTo(-.23, -.07); cape.closePath();
    add(new THREE.ExtrudeGeometry(cape, { depth: .035, bevelEnabled: true, bevelSegments: 1,
      bevelSize: .01, bevelThickness: .01 }), cloth, root, [0, .90, .13], undefined, [0, Math.PI, 0]);
    const scepter = new THREE.Group(); scepter.name = 'Queen-scepter'; rightArm.add(scepter);
    cyl(scepter, trim, [.11, .12, -.02], .019, .021, .56, 10);
    sphere(scepter, steel, [.11, .42, -.02], [.065, .065, .065], 12);
    sphere(scepter, trim, [.11, .43, -.02], [.038, .038, .038], 12);
    for (const side of [-1, 1]) box(root, trim, [side * .09, 1.10, -.13], [.025, .11, .02], side * .3);
  } else if (type === 'king') {
    const sword = new THREE.Group(); sword.name = 'King-sword'; rightArm.add(sword);
    cyl(sword, leather, [.10, .04, -.02], .02, .023, .70, 10);
    box(sword, trim, [.10, .39, -.02], [.22, .035, .045]);
    const blade = new THREE.Shape();
    blade.moveTo(-.035, 0); blade.lineTo(.035, 0); blade.lineTo(.025, .31); blade.lineTo(0, .42);
    blade.lineTo(-.025, .31); blade.closePath();
    add(new THREE.ExtrudeGeometry(blade, { depth: .018, bevelEnabled: true, bevelSegments: 1,
      bevelSize: .006, bevelThickness: .006 }), steel, sword, [.10, .40, -.02], undefined, [0, Math.PI, 0]);
    box(sword, leather, [.10, -.31, -.02], [.055, .12, .055]);
  }

  sphere(root, skin, [0, 1.055, .01], [.105, .13, .105], 16);
  sphere(root, darkSteel, [0, 1.075, 0], [.132, .135, .13], 16);
  box(root, steel, [0, 1.04, -.122], [.21, .07, .035]);
  box(root, darkSteel, [0, 1.0, -.122], [.19, .025, .03]);
  if (type === 'bishop') {
    cyl(root, cloth, [0, 1.23, 0], .035, .15, .26, 12);
    cyl(root, trim, [0, 1.11, 0], .14, .15, .035, 16);
    box(root, trim, [0, 1.22, -.13], [.035, .18, .025]);
    sphere(root, trim, [0, 1.36, 0], [.04, .065, .045], 12);
  } else if (type === 'rook') {
    cyl(root, darkSteel, [0, 1.20, 0], .14, .13, .20, 12);
    cyl(root, trim, [0, 1.30, 0], .145, .145, .035, 12);
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3;
      box(root, steel, [Math.cos(a) * .105, 1.35, Math.sin(a) * .105], [.045, .10, .045]);
    }
    box(root, cloth, [0, 1.23, -.14], [.12, .075, .018]);
  } else {
    cyl(root, trim, [0, 1.19, 0], .145, .13, .05, 18);
    sphere(root, steel, [0, 1.22, 0], [.105, .105, .105], 14);
    const spikes = type === 'king' ? 7 : 6;
    for (let i = 0; i < spikes; i++) {
      const a = i * Math.PI * 2 / spikes, x = Math.cos(a) * .11, z = Math.sin(a) * .11;
      link(root, trim, [x, 1.205, z], [x * 1.15, 1.33 + (i % 2) * .06, z * 1.15], .022, 6);
      sphere(root, trim, [x * 1.15, 1.33 + (i % 2) * .06, z * 1.15], [.026, .026, .026], 8);
    }
  }

  const animated = new Set<THREE.Object3D>([leftArm, rightArm, leftLeg, rightLeg]);
  root.updateMatrixWorld(true);
  const batches = new Map<THREE.Object3D, Map<THREE.Material, THREE.BufferGeometry[]>>();
  for (const mesh of meshes) {
    let target: THREE.Object3D = mesh.parent ?? root;
    while (target !== root && !animated.has(target)) target = target.parent ?? root;
    if (Array.isArray(mesh.material)) throw new Error(`${label} must have one material per detail mesh`);
    let geometry = mesh.geometry.clone();
    if (geometry.index) {
      const nonIndexed = geometry.toNonIndexed();
      geometry.dispose();
      geometry = nonIndexed;
    }
    geometry.applyMatrix4(target.matrixWorld.clone().invert().multiply(mesh.matrixWorld));
    let materials = batches.get(target);
    if (!materials) batches.set(target, materials = new Map());
    const group = materials.get(mesh.material) ?? [];
    group.push(geometry);
    materials.set(mesh.material, group);
  }
  for (const mesh of meshes) {
    mesh.parent?.remove(mesh);
    mesh.geometry.dispose();
  }
  for (const [parent, materials] of batches) for (const [material, geometries] of materials) {
    const geometry = mergeGeometries(geometries, false);
    geometries.forEach(item => item.dispose());
    if (!geometry) throw new Error(`${label} detail geometry could not be merged`);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = `${label}-detail`;
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
  }

  registerMiniatureLimbs(root, { leftArm, rightArm, leftLeg, rightLeg });
  return root;
}

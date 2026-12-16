import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Three independent rigid meshes. The palm is the attachment point for props. */
export function createArm(body: THREE.Group, side: number, light: boolean) {
  const suffix = side < 0 ? '.L' : '.R';
  const steel = light ? 0xb9cddc : 0x424553;
  const bevel = light ? 0xe7f4ff : 0x85818e;
  const brass = light ? 0xffc66b : 0xab7152;
  const wool = light ? 0x17458d : 0x8e122c;
  const seam = 0x192030;
  const hide = 0x48291f;
  const finish = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: .46, roughness: .41 });
  const parts: THREE.BufferGeometry[] = [];

  function tint(shape: THREE.BufferGeometry, color: number) {
    const rgb = new THREE.Color(color);
    const data = new THREE.BufferAttribute(new Float32Array(shape.attributes.position.count * 3), 3);
    for (let i = 0; i < data.count; i++) data.setXYZ(i, rgb.r, rgb.g, rgb.b);
    parts.push(shape.setAttribute('color', data));
  }
  function shell(color: number, ...profile: [number, number][]) {
    tint(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 16), color);
  }
  function shoulderPlate(color: number, flare: number, ...profile: [number, number][]) {
    const shape = new THREE.LatheGeometry(profile.map(([radius, y]) => new THREE.Vector2(radius, y)), 24);
    const positions = shape.getAttribute('position');
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i), y = positions.getY(i), z = positions.getZ(i);
      const angle = Math.atan2(z, x * side);
      const outer = Math.max(0, Math.cos(angle));
      const radius = Math.hypot(x, z);
      const rolledEdge = outer ** (light ? 2 : 12) * radius * flare;
      const fluting = light ? 1 : 1 + .06 * Math.cos(angle * 6);
      positions.setXYZ(i, x * fluting + side * rolledEdge,
        y + rolledEdge * (light ? -.28 : .95), z * fluting * (light ? 1.12 : 1.03));
    }
    shape.computeVertexNormals();
    tint(shape, color);
  }
  function oval(color: number, x: number, y: number, z: number, w: number, h: number, d: number) {
    tint(new THREE.SphereGeometry(1, 10, 7).scale(w, h, d).translate(side * x, y, z), color);
  }
  function joint(parent: THREE.Group, name: string, x: number, y: number) {
    const pivot = new THREE.Group();
    pivot.name = name + suffix;
    pivot.position.set(x, y, 0);
    const mesh = new THREE.Mesh(mergeGeometries(parts), finish);
    mesh.castShadow = mesh.receiveShadow = true;
    parts.length = 0;
    pivot.add(mesh);
    parent.add(pivot);
    return pivot;
  }

  // The bell-shaped silver shell overlaps its sliding lames. The dark shoulder
  // lifts the outer edge into a crest, with a higher guard on the shield side.
  oval(wool, 0, -.118, 0, .068, .135, .071);
  const crest = light ? .16 : side < 0 ? .62 : .34;
  shoulderPlate(steel, crest, [.066,-.042],[.101,-.048],[.109,-.035],[.107,-.004],
    [.097,.025],[.076,.054],[.04,.071],[0,.077]);
  shoulderPlate(bevel, crest, [.101,-.049],[.107,-.047],[.112,-.04],[.109,-.033]);
  for (let i = 0; i < 3; i++) {
    const radius = .099 - i * .008;
    const y = -.079 - i * .032;
    const flare = light ? .11 : crest * (.66 - i * .14);
    shoulderPlate(seam, flare, [radius - .021,y - .002],[radius,y - .002],[radius,y + .006]);
    shoulderPlate(steel, flare, [radius,y],[radius + .002,y + .007],
      [radius - .001,y + .021],[radius - .009,y + .043]);
    shoulderPlate(bevel, flare, [radius + .001,y],[radius + .003,y + .004],
      [radius + .002,y + .008]);
    for (const z of [-1, 1]) {
      oval(brass, radius * .62, y + .015, z * radius * (light ? .88 : .84), .006, .006, .006);
    }
  }
  if (light) {
    oval(brass, .126, 0, 0, .008, .019, .019);
    oval(wool, .133, 0, 0, .005, .012, .012);
  }
  shell(hide, [.058, -.192], [.065, -.173]);
  const shoulder = joint(body, 'Arm', side * .205, .33);

  oval(seam, 0, 0, 0, .057, .059, .054);
  oval(steel, .027, 0, .012, .044, .065, .058);
  oval(brass, .07, 0, .012, .006, .011, .011);
  shell(steel, [.037, -.181], [.044, -.123], [.058, -.072], [.06, -.044], [.048, -.034]);
  shell(brass, [.06, -.06], [.062, -.049]);
  shell(bevel, [.049, -.121], [.057, -.093], [.052, -.09]);
  shell(hide, [0, -.221], [.04, -.204], [.04, -.154]);
  shell(steel, [.042, -.19], [.054, -.149], [.041, -.148]);
  shell(brass, [.053, -.159], [.056, -.15]);
  const elbow = joint(shoulder, 'Elbow', 0, -.235);

  // Fingers curl around a vertical grip; the thumb crosses the index finger.
  oval(hide, .012, 0, .008, .039, .05, .044);
  oval(steel, .033, 0, .01, .022, .047, .043);
  for (let i = 0; i < 4; i++) {
    const y = .031 - .021 * i;
    oval(seam, .002, y, -.027, .041, .012, .021);
    oval(steel, .022, y, -.03, .025, .01, .021);
    oval(bevel, -.009, y, -.037, .02, .009, .012);
    oval(hide, -.03, y, -.019, .011, .01, .023);
  }
  oval(hide, -.028, .028, .007, .018, .021, .034);
  oval(steel, -.037, .027, -.007, .013, .016, .026);
  const hand = joint(elbow, 'Hand', 0, -.22);
  return { shoulder, elbow, hand };
}

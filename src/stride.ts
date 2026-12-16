import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Neutral rig: both segments point down, toes face -Z, sole is 0.07 below the ankle. */
export function createLeg(parent: THREE.Object3D, side: number, light: boolean) {
  function joint(owner: THREE.Object3D, name: string, x: number, y: number) {
    const pivot = new THREE.Bone();
    pivot.name = name + (side < 0 ? '.L' : '.R');
    pivot.position.set(x, y, 0);
    owner.add(pivot);
    return pivot;
  }
  const hip = joint(parent, 'Hip', side * .094, 0);
  const knee = joint(hip, 'Knee', 0, -.30);
  const ankle = joint(knee, 'Ankle', 0, -.30);

  const steel = light ? 0xb5c9da : 0x555c71;
  const edge = light ? 0xe8eff5 : 0x969fb2;
  const brass = 0xe5ac54;
  const lining = 0x212336;
  const leather = 0x48291f;
  const armor = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: .46, roughness: .39 });
  const soft = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .87 });
  const parts: THREE.BufferGeometry[] = [];

  function add(shape: THREE.BufferGeometry, color: number) {
    const tint = new THREE.Color(color);
    const count = shape.getAttribute('position').count;
    const colors = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
    for (let i = 0; i < count; i++) colors.setXYZ(i, tint.r, tint.g, tint.b);
    shape.setAttribute('color', colors);
    if (!shape.index) shape.setIndex(Array.from({ length: count }, (_, i) => i));
    parts.push(shape);
  }
  function finish(pivot: THREE.Object3D, material: THREE.Material, name: string) {
    const mesh = new THREE.Mesh(mergeGeometries(parts), material);
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    pivot.add(mesh);
    parts.length = 0;
  }

  // Variable cross sections let the calf bulge behind a relatively straight shin.
  // Each row gives height, half-width, half-depth and optional rearward offset.
  type Section = [number, number, number, number?];
  function form(color: number, ...rows: Section[]) {
    const segments = 16;
    const geometry = new THREE.LatheGeometry(rows.map(([y, r]) => new THREE.Vector2(r, y)), segments);
    const positions = geometry.getAttribute('position');
    for (let i = 0; i < positions.count; i++) {
      const [, , depth, offset = 0] = rows[i % rows.length];
      const angle = Math.floor(i / rows.length) * 2 * Math.PI / segments;
      positions.setZ(i, Math.cos(angle) * depth + offset);
    }
    geometry.computeVertexNormals();
    add(geometry, color);
  }
  function stud(x: number, y: number, z: number) {
    add(new THREE.SphereGeometry(.006, 8, 6).translate(x, y, z), brass);
  }

  form(leather, [-.24,.063,.071],[-.218,.066,.075]);
  finish(hip, soft, 'Leather thigh strap');
  form(steel, [-.21,.061,.071],[-.195,.071,.082],[-.138,.082,.094],
    [-.112,.084,.098],[-.102,.078,.09]);
  form(brass, [-.196,.072,.083],[-.187,.074,.085]);
  stud(side * .056,-.164,-.059);
  finish(hip, armor, 'Cuisses');

  form(leather, [-.305,.037,.045],[-.24,.036,.045],[-.133,.051,.059,.009],[-.025,.05,.058]);
  finish(knee, soft, 'Leather boot');
  // Overlapping floating knee cup, flared outer wing and hinge pin.
  const cup = new THREE.SphereGeometry(1, 24, 16);
  const points = cup.attributes.position;
  for (let i=0; i<points.count; i++) {
    const x = points.getX(i), y = points.getY(i), z = points.getZ(i);
    const ridge = Math.max(0,-z) * Math.exp(-Math.abs(x)*6);
    points.setXYZ(i,.068*x*(1+.18*y),.071*y-.013*ridge,-.035+.045*z-.019*ridge);
  }
  cup.computeVertexNormals();
  add(cup, steel);
  add(new THREE.OctahedronGeometry(1).scale(.022,.061,.055).translate(side*.063,0,-.012), edge);
  stud(side*.083,0,-.012);
  for (const sign of [-1,1]) stud(sign*.043,.008,-.077);
  form(steel, [-.272,.044,.054],[-.252,.041,.051],[-.208,.044,.054],
    [-.146,.057,.068,.009],[-.104,.063,.078,.014],[-.066,.062,.071,.006],[-.047,.055,.063]);
  form(brass, [-.273,.045,.055],[-.261,.044,.054]);
  form(edge, [-.079,.064,.075,.009],[-.068,.064,.073,.006]);
  add(new THREE.OctahedronGeometry(1).scale(.013,.094,.009).translate(0,-.158,-.058), edge);
  finish(knee, armor, 'Poleyn and greave');

  form(lining, [-.07,0,0,-.052],[-.07,.059,.119,-.052],[-.055,.06,.12,-.052],
    [-.031,.057,.111,-.048],[.008,.046,.065,-.009],[.034,.041,.044],[.034,0,0]);
  finish(ankle, soft, 'Leather sole and instep');
  form(steel, [-.055,.061,.122,-.053],[-.036,.061,.121,-.053],
    [-.021,.057,.111,-.047],[-.011,.052,.086,-.029],[.017,.046,.057,-.005],[.018,0,0]);
  // Raised transverse seams mark the overlapping toe plates.
  for (const [y,z] of [[-.027,-.116],[-.016,-.086],[-.005,-.059]]) {
    add(new THREE.TorusGeometry(.051,.0035,6,12,Math.PI).scale(1,.38,1).translate(0,y,z), edge);
  }
  finish(ankle, armor, 'Sabaton');
  return { hip, knee, ankle };
}


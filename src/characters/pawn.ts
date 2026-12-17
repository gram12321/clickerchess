import { fitGuardSkin } from './guardSkin.ts';
import { cuirass, surcoat } from './torso.ts';
import { mailGeometry, weatherGuard } from './surfaces.ts';
import { createLeg } from './stride.ts';
import { createArm } from './sleeve.ts';
import * as THREE from 'three';
import type { Piece } from '../game/pieceTypes';
import { fitHelm } from './helm.ts';
import { fitMantle } from './mantle.ts';

/** Feet on Y=0, forward -Z. Named bones also survive GLB export. */
export function createPawn(piece: Piece) {
  const root = new THREE.Group();
  const light = piece.color === 'white';
  root.name = light ? 'Sun Guard' : 'Dusk Guard';
  function joint(parent: THREE.Object3D, name: string, x: number, y: number, z = 0) {
    const group = new THREE.Bone();
    group.name = name;
    group.position.set(x,y,z);
    parent.add(group);
    return group;
  }
  function finish(color: number, metalness = 0, roughness = .78) {
    return new THREE.MeshStandardMaterial({ color, metalness, roughness });
  }
  const cloth = finish(light ? 0x17458d : 0x8e122c);
  const clothLight = finish(light ? 0x398aed : 0xe63240);
  const edge = finish(light ? 0xe2b76d : 0xb67e4e, .52, .31);
  const metal = finish(light ? 0xb0bec7 : 0x494654, .58, .34);
  const leather = finish(0x48291f);
  const dark = finish(0x192030);
  function add(parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number) {
    const mesh = new THREE.Mesh(geometry,material);
    mesh.position.set(x,y,z);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  const sphere = (p: THREE.Object3D,m: THREE.Material,r:number,x:number,y:number,z:number) =>
    add(p,new THREE.SphereGeometry(r,12,8),m,x,y,z);
  const cylinder = (p: THREE.Object3D,m: THREE.Material,a:number,b:number,h:number,x:number,y:number,z:number) =>
    add(p,new THREE.CylinderGeometry(a,b,h,24),m,x,y,z);
  const box = (p: THREE.Object3D,m: THREE.Material,w:number,h:number,d:number,x:number,y:number,z:number) =>
    add(p,new THREE.BoxGeometry(w,h,d),m,x,y,z);

  // Elliptical sections, ordered from hem to collar.
  function shell(parent: THREE.Object3D, material: THREE.Material, depth: number, ...profile: [number,number][]) {
    const shape = new THREE.LatheGeometry(profile.map(([r,y]) => new THREE.Vector2(r,y)),24);
    return add(parent,shape,material,0,0,0).scale.set(1,1,depth);
  }
  const pelvis = joint(root,'Pelvis',0,.64);
  const body = joint(pelvis,'Torso',0,0);
  body.scale.set(.885,1.05,.94);
  const head = joint(body,'Head',0,.436);
  head.scale.setScalar(.78);
  fitHelm(head,light);
  const cape = joint(body,'Cloak',0,.39);
  const lining = joint(cape,'Drape',0,-.39);
  const mantle = fitMantle(lining,light);
  const mail = add(body,mailGeometry(.197,.21,.115),finish(light ? 0x747981 : 0x494954,.62,.49),0,-.103,0);
  mail.name = 'Riveted mail';
  const plate = finish(0xffffff,.64,.37);
  plate.vertexColors = true;
  plate.side = THREE.DoubleSide;
  add(body,cuirass(light),plate,0,0,0).name = 'Fluted cuirass';
  shell(body,leather,.8,[.175,.083],[.166,.14]);
  box(body,edge,.076,.056,.025,0,.112,-.139);
  box(body,dark,.044,.031,.026,0,.112,-.14);
  shell(body,edge,.78,[.165,.143],[.172,.159]);
  // The waist plates dip over each hip and arch up above the moving thighs.
  function waist(material: THREE.Material, r: number, h: number, height: number) {
    const shape = new THREE.CylinderGeometry(r - height*.32,r,height,64,3,true);
    const p = shape.attributes.position;
    for (let i=0; i<p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), a = Math.atan2(x,z);
      const tuck = Math.max(0, -Math.cos(a));
      const flare = Math.cos(4*a)*.012 + .006*Math.cos(8*a);
      const fall = (.1-h)*(.095*Math.cos(2*a) + .11*tuck**14);
      p.setXYZ(i,x*(1+flare),h+p.getY(i)+height/2+fall,z*(.775+flare));
    }
    shape.computeVertexNormals();
    add(body,shape,material,0,0,0);
  }
  for (let i=0;i<3;i++) {
    const y = .344+i*.022, radius = .158-i*.022;
    shell(body,metal,.93,[radius,y],[radius-.032,y+.035],[0,y+.041]);
    shell(body,edge,.94,[radius+.002,y],[radius-.003,y+.005]);
    const r = .224-i*.012, h = -.066+i*.045;
    waist(metal,r,h,.058);
    waist(edge,r+.002,h,.006);
  }
  shell(body,cloth,.95,[.096,.397],[.097,.421],[0,.43]);
  const tabard = joint(body,'Surcoat',0,.091,-.128);
  const wool = finish(0xffffff);
  wool.vertexColors = true;
  wool.side = THREE.DoubleSide;
  add(tabard,surcoat(light),wool,0,0,0);
  for (const side of [-1,1]) {
    const chain = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side*.14,.345,-.10),new THREE.Vector3(side*.088,.287,-.163),
      new THREE.Vector3(0,.248,-.191)
    ]);
    add(body,new THREE.TubeGeometry(chain,12,.006,6),edge,0,0,0);
    sphere(body,edge,.026,side*.138,.344,-.106);
  }
  sphere(body,edge,.036,0,.248,-.191).scale.z=.45;
  sphere(body,clothLight,.024,0,.248,-.20).scale.z=.42;
  const legs = [createLeg(pelvis,-1,light),createLeg(pelvis,1,light)];
  const arms = [createArm(body,-1,light),createArm(body,1,light)];
  for (const { shoulder } of arms) {
    shoulder.position.x *= .91;
    shoulder.scale.set(.87,1,.92);
  }
  const shield = joint(arms[0].hand,'Heraldry',0,0,-.084);
  shield.rotation.set(-.12,.42,-.09);
  // A convex heater shield, with a second inset surface for the enamel.
  function enamel(scale: number, offset: number, finish: THREE.Material) {
    const outline = new THREE.Shape();
    outline.moveTo(-.159,.18);
    outline.quadraticCurveTo(0,.15,.159,.18);
    outline.bezierCurveTo(.16,-.05,.125,-.127,0,-.241);
    outline.bezierCurveTo(-.125,-.127,-.16,-.05,-.159,.18);
    const geometry = new THREE.ExtrudeGeometry(outline,{depth:.014,bevelThickness:.004,bevelSize:.004,bevelSegments:2});
    const v = geometry.attributes.position;
    for (let i=0;i<v.count;i++) {
      v.setZ(i,v.getZ(i)+1.55*(v.getX(i)*scale)**2);
      geometry.attributes.uv.setXY(i, v.getX(i)*6, v.getY(i)*6);
    }
    geometry.computeVertexNormals();
    // The extrusion cap is triangulated across the entire shield; shade it
    // with the normal of the curved surface rather than individual facets.
    const normals = geometry.attributes.normal;
    for (let i=0; i<v.count; i++) {
      const sign = Math.sign(normals.getZ(i));
      if (Math.abs(normals.getZ(i)) < .83) continue;
      const slope = 3.1*v.getX(i)*scale**2;
      const nz = sign/Math.hypot(slope,1);
      normals.setXYZ(i,-slope*nz,0,nz);
    }
    add(shield,geometry,finish,0,0,offset).scale.set(scale,scale,1);
  }
  enamel(1,0,edge);
  enamel(.905,-.009,finish(light ? 0x154182 : 0x801029,.39,.45));
  const badge = new THREE.Shape();
  const rays = light ? 12 : 4;
  for (let i=0;i<2*rays;i++) {
    const angle = Math.PI*i/rays;
    const r = i%2 ? .034 : i%4 ? .072 : .10;
    const x = Math.sin(angle)*r, y = Math.cos(angle)*r*1.3;
    if (!i) badge.moveTo(x,y); else badge.lineTo(x,y);
  }
  add(shield,new THREE.ExtrudeGeometry(badge,{depth:.01,bevelEnabled:false}),edge,0,0,-.021);
  sphere(shield,edge,.035,0,0,-.019).scale.z=.52;
  for (const x of [-.126,.126]) {
    for (const y of [.133,.048,-.037]) sphere(shield,edge,.008,x,y,.011);
  }
  const staff = joint(arms[1].hand,'Standard',0,0,0);
  cylinder(staff,leather,.012,.014,1.02,0,.135,0);
  cylinder(staff,edge,.02,.018,.12,0,.588,0);
  add(staff,new THREE.OctahedronGeometry(.044),edge,0,.698,0).scale.set(.8,1.65,.8);
  const pennon = joint(staff,'Pennon',0,.615,0);
  const flag = new THREE.PlaneGeometry(.175,.118,12,4);
  const points = flag.attributes.position;
  for (let i=0;i<points.count;i++) {
    const u = points.getX(i)+.0875;
    points.setXYZ(i,u,points.getY(i)*(1-4*u)-.058-.22*u,.022*Math.sin(u*32));
  }
  flag.computeVertexNormals();
  clothLight.side = THREE.DoubleSide;
  add(pennon,flag,clothLight,0,0,0);

  fitGuardSkin(root, light);
  weatherGuard(root);
  const rig = { feet: [new THREE.Vector3(), new THREE.Vector3()], mantle, tabard, pelvis, body, head, cape, arms, legs, pennon };
  rigs.set(root,rig);
  animatePawn(root,0,null);
  return root;
}

type Rig = {
  feet: THREE.Vector3[];
  mantle: ReturnType<typeof fitMantle>; tabard: THREE.Bone;
  pelvis: THREE.Bone; body: THREE.Bone; head: THREE.Bone; cape: THREE.Bone;
  arms: ReturnType<typeof createArm>[]; legs: ReturnType<typeof createLeg>[]; pennon: THREE.Bone;
};
const rigs = new WeakMap<THREE.Group,Rig>();

/** Progress is distance travelled, not clock time. Alternate planted feet, then close the stance. */
export function animatePawn(model: THREE.Group, seconds: number, progress: number | null, distance = 1) {
  const rig = rigs.get(model);
  if (!rig) return false;
  const { mantle, tabard, pelvis, body, head, cape, arms, legs, pennon } = rig;
  const t = progress ?? 0;
  const steps = Math.ceil(distance/.35)+1;
  const phase = t*steps;
  const weight = Math.sin(Math.PI*t);
  const twist = Math.sin(Math.PI*phase)*weight;
  const breath = Math.sin(seconds*2.35 + model.position.x);
  pelvis.position.y = .638 + breath*.003 - .031*weight - .019*Math.sin(Math.PI*phase)**2;
  const rest = 1-weight;
  const sway = Math.sin(seconds*1.19+model.position.x)*rest;
  pelvis.position.x = -.025*twist + .019*rest + .005*sway;
  body.rotation.set(-.091-.13*weight+.015*breath,-.24*rest+.16*twist,-.043*rest-.058*twist);
  head.rotation.set(.048+.096*weight,.26*rest-.13*twist+.075*Math.sin(seconds*1.3),.038*rest);
  cape.rotation.x = -.026-.19*weight-.027*twist;
  const ripple = Math.sin(phase*Math.PI-.75)*weight;
  mantle.middle.rotation.x = -.105*weight+.065*ripple+.028*Math.sin(seconds*2.1);
  mantle.hem.rotation.x = -.16*weight-.11*twist+.047*Math.sin(seconds*2.1-.8);
  mantle.hem.rotation.y = .065*Math.sin(seconds*1.6)+.13*ripple;
  tabard.rotation.x = .055+.32*weight+.17*Math.abs(twist);
  tabard.rotation.z = .085*twist;
  pennon.rotation.y = .22*Math.sin(seconds*3.1)+weight*.83;
  // Land ahead of the center of mass. Both feet constrain pelvis height
  // through double support so a change of stance cannot snap the torso.
  for (let i=0;i<2;i++) {
    const side = i*2-1;
    const start = 2*Math.floor((phase-i)/2)+i;
    const u = THREE.MathUtils.clamp(phase-start,0,1);
    const from = start < 2 ? 0 : start >= steps ? distance : (start-.5)*distance/steps;
    const to = start < 0 ? 0 : start >= steps-2 ? distance : (start+1.5)*distance/steps;
    const reach = THREE.MathUtils.lerp(from,to,u*u*(3-2*u))-t*distance-side*.062;
    const lift = .104*Math.sin(Math.PI*u)**2;
    const lateral = side*.043-pelvis.position.x;
    rig.feet[i].set(lateral,lift,reach);
    const extension = Math.sqrt(Math.max(0,.599**2-reach**2-lateral**2));
    const limit = .07+lift+extension;
    const blend = Math.max(0,.045-Math.abs(pelvis.position.y-limit));
    pelvis.position.y = Math.min(pelvis.position.y,limit)-blend*blend/.18;
  }
  for (let i=0;i<2;i++) {
    const side = i*2-1;
    const { hip,knee,ankle } = legs[i];
    const { x:lateral, y:lift, z:reach } = rig.feet[i];
    const down = pelvis.position.y-.07-lift;

    hip.rotation.order = "ZXY";
    hip.rotation.z = Math.atan2(lateral,down);
    ankle.rotation.z = -hip.rotation.z;
    const bend = Math.acos(Math.min(1,Math.hypot(down,lateral,reach)/.6));
    hip.rotation.x = Math.atan2(reach,Math.hypot(down,lateral))+bend;
    knee.rotation.x = -2*bend;
    ankle.rotation.x = -hip.rotation.x-knee.rotation.x-.28*lift/.104;
    const { shoulder,elbow,hand } = arms[i];
    const spread = i ? .24 : .32;
    shoulder.rotation.set((i ? -.24 : .12)+side*.23*twist,-side*.09,side*spread);
    elbow.rotation.x = (i ? 1.12 : 1.38)+.13*weight+.035*breath;
    hand.rotation.z = -side*spread + (i ? .07 : -.04)*rest;
    hand.rotation.x = -elbow.rotation.x-shoulder.rotation.x+.045*twist+.06*rest;
  }
  return true;
}

import { createPawn } from './pawn.ts';
export { animatePawn } from './pawn.ts';
import * as THREE from 'three';
import type { Piece } from '../game/pieceTypes';

type Limbs = {
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
};

const limbs = new WeakMap<THREE.Group, Limbs>();

export function miniatureLimbs(model: THREE.Group): Limbs {
  const rig = limbs.get(model);
  if (!rig) throw new Error('Expected an articulated non-pawn miniature');
  return rig;
}

/** A deliberately stylised, replaceable battlefield miniature. Faces toward -Z. */
export function createCharacter(piece: Piece): THREE.Group {
  if (piece.type === 'pawn') return createPawn(piece);
  const root = new THREE.Group();
  const light = piece.color === 'white';
  const cloth = new THREE.MeshStandardMaterial({ color: light ? 0x315e9d : 0x9b3432, roughness: .8 });
  const trim = new THREE.MeshStandardMaterial({ color: light ? 0xe9c87d : 0xd7b16a, metalness: .65, roughness: .35 });
  const metal = new THREE.MeshStandardMaterial({ color: light ? 0xb9cbd0 : 0x777e81, metalness: .72, roughness: .38 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x252d33, roughness: .8 });
  const skin = new THREE.MeshStandardMaterial({ color: light ? 0xe5b78b : 0xc98d68, roughness: .9 });
  const leather = new THREE.MeshStandardMaterial({ color: 0x64432d, roughness: .9 });
  const add = (parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number, rx = 0, rz = 0) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z); mesh.rotation.set(rx, 0, rz); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh;
  };
  const box = (p: THREE.Object3D, m: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, rz = 0) => add(p, new THREE.BoxGeometry(w,h,d), m,x,y,z,0,rz);
  const ball = (p: THREE.Object3D, m: THREE.Material, r: number, x: number, y: number, z: number) => add(p,new THREE.SphereGeometry(r,12,8),m,x,y,z);
  const cyl = (p: THREE.Object3D, m: THREE.Material, top: number, bottom: number, h: number, x: number, y: number, z: number) => add(p,new THREE.CylinderGeometry(top,bottom,h,10),m,x,y,z);
  // Subtle unit base makes the occupied square readable without looking like a chess token.
  cyl(root, dark, .24, .26, .055, 0,.027,0);
  cyl(root, trim, .23, .24, .025, 0,.065,0);
  const leg = (side: number) => {
    const pivot = new THREE.Group(); pivot.position.set(side*.09,.43,0); root.add(pivot);
    box(pivot, dark,.105,.29,.12,0,-.14,0);
    box(pivot, leather,.13,.09,.19,0,-.31,-.035);
    return pivot;
  };
  const leftLeg = leg(-1), rightLeg = leg(1);
  const robe = piece.type === 'queen' || piece.type === 'bishop' || piece.type === 'king';
  if (robe) {
    cyl(root, cloth,.14,.26,.43,0,.37,0);
    cyl(root, trim,.25,.26,.035,0,.17,0);
    box(root,trim,.035,.3,.012,0,.38,-.205);
  } else {
    cyl(root, cloth,.19,.15,.23,0,.48,0);
    box(root, trim,.31,.045,.19,0,.5,0);
  }
  // Body, belt and breastplate.
  box(root,cloth,.3,.31,.19,0,.69,0);
  if (!robe || piece.type === 'king') {
    box(root,metal,.28,.22,.035,0,.72,-.11);
    box(root,trim,.035,.2,.043,0,.72,-.133);
    box(root,trim,.22,.025,.04,0,.74,-.133);
  } else {
    box(root,trim,.035,.25,.025,0,.7,-.105);
  }
  box(root,leather,.31,.045,.205,0,.54,0);
  box(root,trim,.065,.055,.025,0,.54,-.115);
  const arm = (side: number) => {
    const pivot = new THREE.Group(); pivot.position.set(side*.2,.8,0); root.add(pivot);
    ball(pivot, metal,.09,0,0,0);
    box(pivot,cloth,.11,.24,.11,side*.025,-.13,0,side*.12);
    box(pivot,metal,.115,.11,.115,side*.045,-.26,0);
    ball(pivot,skin,.05,side*.05,-.32,0);
    return pivot;
  };
  const leftArm=arm(-1), rightArm=arm(1);
  // Face and hair are slightly visible below the helmet/crown.
  cyl(root,skin,.055,.06,.09,0,.89,0);
  ball(root,skin,.115,0,1.005,0);
  ball(root,dark,.012,-.04,1.02,-.103); ball(root,dark,.012,.04,1.02,-.103);
  if (piece.type === 'queen') {
    cyl(root,cloth,.11,.15,.15,0,1.08,.025);
    cyl(root,trim,.12,.105,.075,0,1.115,0);
    for (let i=0;i<5;i++) { const a=i*Math.PI*2/5; ball(root,trim,.025,Math.cos(a)*.1,1.17,Math.sin(a)*.1); }
  } else if (piece.type === 'bishop') {
    cyl(root,cloth,.035,.13,.24,0,1.14,0);
    cyl(root,trim,.11,.12,.028,0,1.075,0);
    box(root,trim,.022,.13,.02,0,1.15,-.09);
  } else {
    // Rounded helmet with nasal guard and colored crest.
    const helmet = add(root,new THREE.SphereGeometry(.125,12,8,0,Math.PI*2,0,Math.PI*.52),metal,0,1.035,0);
    helmet.scale.y=.8;
    box(root,metal,.025,.11,.025,0,1.015,-.115);
    if (piece.type === 'king') {
      cyl(root,trim,.135,.12,.055,0,1.11,0);
      for(let i=0;i<6;i++) { const a=i*Math.PI/3; box(root,trim,.035,.07,.035,Math.cos(a)*.11,1.17,Math.sin(a)*.11); }
    } else {
      box(root,cloth,.055,.1,.22,0,1.15,.015);
    }
  }
  // Role-specific equipment makes every rank distinguishable at board scale.
  if (piece.type === 'rook') {
    const shield = add(leftArm,new THREE.CylinderGeometry(.13,.13,.04,6),trim,-.06,-.21,-.10,Math.PI/2);
    shield.scale.y=1.15;
    ball(leftArm,trim,.035,-.06,-.21,-.13);
    box(rightArm,leather,.035,.38,.035,.06,-.1,-.03);
    box(rightArm,metal,.17,.13,.13,.06,.13,-.03);
  } else if (piece.type === 'bishop') {
    cyl(rightArm,leather,.018,.018,.66,.06,-.08,-.03);
    ball(rightArm,trim,.07,.06,.3,-.03);
  } else if (piece.type === 'queen') {
    cyl(rightArm,trim,.014,.014,.45,.06,-.14,-.03);
    ball(rightArm,trim,.045,.06,.11,-.03);
  } else {
    box(rightArm,leather,.035,.14,.035,.06,-.26,-.04);
    box(rightArm,trim,.16,.025,.03,.06,-.19,-.04);
    box(rightArm,metal,.055,.37,.025,.06,.005,-.04);
    add(rightArm,new THREE.ConeGeometry(.04,.11,4),metal,.06,.245,-.04);
  }
  if (piece.type === 'knight') {
    // Horse-head standard on the shoulder signifies cavalry without occupying adjacent tiles.
    const horse = new THREE.Group(); horse.position.set(-.19,.67,.15); root.add(horse);
    box(horse,leather,.11,.27,.12,0,0,0,-.25);
    box(horse,leather,.12,.1,.2,-.01,.14,-.05,-.15);
    box(horse,dark,.04,.16,.09,.02,.15,.07);
    ball(horse,trim,.015,-.065,.16,-.12);
  }
  limbs.set(root, { leftArm, rightArm, leftLeg, rightLeg });
  return root;
}

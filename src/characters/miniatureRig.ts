import * as THREE from 'three';

export type MiniatureLimbs = {
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
};

const rigs = new WeakMap<THREE.Group, MiniatureLimbs>();

export function registerMiniatureLimbs(model: THREE.Group, rig: MiniatureLimbs) {
  rigs.set(model, rig);
}

export function getMiniatureLimbs(model: THREE.Group): MiniatureLimbs | undefined {
  return rigs.get(model);
}

import * as THREE from 'three';
import { animatePawn } from './pawn.ts';

/** Bake local joint transforms, leaving root travel to the board. */
export function clips(pawn: THREE.Group) {
  const joints: THREE.Object3D[] = [];
  pawn.traverse(node => {
    if ((node instanceof THREE.Group || node instanceof THREE.Bone) && node !== pawn) joints.push(node);
  });
  // Baking must not change the pose currently displayed in the atelier.
  const original = joints.map(node => ({
    position: node.position.clone(), quaternion: node.quaternion.clone(),
    scale: node.scale.clone(), order: node.rotation.order,
  }));
  try {
    return ['Idle', 'March'].map((name, index) => {
      const duration = index ? 1.5 : 4;
      const times = Array.from({ length: 121 }, (_, i) => duration * i / 120);
      const tracks: THREE.KeyframeTrack[] = [];
      const samples = joints.map(() => ({ positions: [] as number[], rotations: [] as number[] }));
      for (const time of times) {
        const fraction = time / duration;
        // All clock-driven secondary motion has the same smooth, periodic clock.
        const seconds = duration * Math.sin(2 * Math.PI * fraction) / (2 * Math.PI);
        // Come to rest at both ends of a complete step sequence before repeating it.
        const progress = fraction * fraction * (3 - 2 * fraction);
        animatePawn(pawn, seconds, index ? progress : null);
        joints.forEach((node, i) => {
          samples[i].positions.push(...node.position.toArray());
          samples[i].rotations.push(...node.quaternion.toArray());
        });
      }
      joints.forEach((node, i) => {
        const { positions, rotations } = samples[i];
        if (positions.some((n, k) => Math.abs(n - positions[k % 3]) > 1e-10))
          tracks.push(new THREE.VectorKeyframeTrack(node.uuid + '.position', times, positions));
        if (rotations.some((n, k) => Math.abs(n - rotations[k % 4]) > 1e-10))
          tracks.push(new THREE.QuaternionKeyframeTrack(node.uuid + '.quaternion', times, rotations));
      });
      return new THREE.AnimationClip(name, duration, tracks);
    });
  } finally {
    joints.forEach((node, i) => {
      const pose = original[i];
      node.position.copy(pose.position);
      node.rotation.order = pose.order;
      node.quaternion.copy(pose.quaternion);
      node.scale.copy(pose.scale);
    });
  }
}

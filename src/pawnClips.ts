import * as THREE from 'three';
import { animatePawn } from './pawn.ts';

/** Bake local joint transforms, leaving root travel to the board. */
export function clips(pawn: THREE.Group) {
  return ['Idle','March'].map((name,index) => {
    const duration = index ? 1.5 : 4;
    const times = Array.from({length:61},(_,i) => duration*i/60);
    const tracks: THREE.KeyframeTrack[] = [];
    const joints: THREE.Object3D[] = [];
    pawn.traverse(node => {
      if ((node instanceof THREE.Group || node instanceof THREE.Bone) && node !== pawn) joints.push(node);
    });
    const samples = joints.map(() => ({positions: [] as number[], rotations: [] as number[]}));
    for (const time of times) {
      const sample = time === duration ? 0 : time;
      animatePawn(pawn,sample,index ? sample/duration : null);
      joints.forEach((node,i) => {
        samples[i].positions.push(...node.position.toArray());
        samples[i].rotations.push(...node.quaternion.toArray());
      });
    }
    joints.forEach((node,i) => {
      const {positions,rotations} = samples[i];
      if (positions.some((n,k) => n !== positions[k%3]))
        tracks.push(new THREE.VectorKeyframeTrack(node.uuid+'.position',times,positions));
      if (rotations.some((n,k) => n !== rotations[k%4]))
        tracks.push(new THREE.QuaternionKeyframeTrack(node.uuid+'.quaternion',times,rotations));
    });
    return new THREE.AnimationClip(name,duration,tracks);
  });
}

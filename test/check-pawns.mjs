import '../node-pawn-images.mjs';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createPawn, animatePawn } from '../src/characters/pawn.ts';
import { clips } from '../src/characters/pawnClips.ts';

for (const color of ['white', 'black']) {
  const pawn = createPawn({ color, type: 'pawn' });
  const bones = [];
  const skins = [];
  pawn.traverse(node => {
    if (node.isBone) bones.push(node);
    if (node.isSkinnedMesh) skins.push(node);
  });
  for (const name of ['Pelvis', 'Torso', 'Head', 'Hip.L', 'Knee.L', 'Ankle.L', 'Hip.R', 'Knee.R', 'Ankle.R'])
    assert(bones.some(bone => bone.name === name), `${color}: missing bone ${name}`);
  const body = skins.find(mesh => mesh.skeleton.bones.some(bone => bone.name === 'Hip.L'));
  assert(body, `${color}: missing skinned body`);
  const indices = body.geometry.getAttribute('skinIndex');
  const weights = body.geometry.getAttribute('skinWeight');
  const positions = body.geometry.getAttribute('position');
  assert(indices && weights && positions && positions.count === weights.count);
  let blended = 0;
  for (let i = 0; i < weights.count; i++) {
    let total = 0, influences = 0;
    for (let j = 0; j < 4; j++) {
      const weight = weights.getComponent(i, j);
      const bone = indices.getComponent(i, j);
      assert(Number.isFinite(weight) && weight >= 0 && bone >= 0 && bone < body.skeleton.bones.length);
      total += weight;
      if (weight > 1e-4) influences++;
    }
    assert(Math.abs(total - 1) < 1e-4, `${color}: unnormalized skin weights`);
    if (influences > 1) blended++;
  }
  assert(blended > 0, `${color}: no blended body vertices`);
  pawn.updateMatrixWorld(true);
  const before = Array.from({ length: positions.count }, (_, i) => body.applyBoneTransform(i, new THREE.Vector3().fromBufferAttribute(positions, i)));
  animatePawn(pawn, .3, .4, 1);
  pawn.updateMatrixWorld(true);
  let changed = 0;
  for (let i = 0; i < positions.count; i++) {
    const after = body.applyBoneTransform(i, new THREE.Vector3().fromBufferAttribute(positions, i));
    assert(after.toArray().every(Number.isFinite));
    if (after.distanceTo(before[i]) > .001) changed++;
  }
  assert(changed > 0, `${color}: body does not deform`);

  const pose = [];
  pawn.traverse(node => pose.push([node, node.position.clone(), node.quaternion.clone(), node.scale.clone(), node.rotation.order]));
  const baked = clips(pawn);
  for (const [node, position, quaternion, scale, order] of pose) {
    assert(node.position.equals(position) && node.quaternion.equals(quaternion) && node.scale.equals(scale) && node.rotation.order === order,
      `${color}: baking changed ${node.name}`);
  }
  for (const distance of [1, Math.SQRT2, 2]) {
    let previous = null, maxHeight = 0;
    for (let i = 0; i <= 1000; i++) {
      const progress = i / 1000;
      animatePawn(pawn, 0, progress, distance);
      pawn.updateMatrixWorld(true);
      const ankles = ['Ankle.L', 'Ankle.R'].map(name => pawn.getObjectByName(name).getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0, -progress * distance)));
      for (const ankle of ankles) {
        assert(ankle.y >= .0699 && ankle.y <= .1741, color + ': ankle height out of bounds at distance ' + distance);
        maxHeight = Math.max(maxHeight, ankle.y);
      }
      for (const node of bones) assert([...node.position.toArray(), ...node.quaternion.toArray()].every(Number.isFinite));
      if (previous) for (let j = 0; j < 2; j++) {
        if (ankles[j].y < .072 && previous[j].y < .072)
          assert(ankles[j].distanceTo(previous[j]) < .004, `${color}: planted ankle slipped at distance ${distance}`);
      }
      previous = ankles;
    }
    assert(maxHeight > .16, color + ': no foot lift at distance ' + distance);
  }
  const buffer = await new GLTFExporter().parseAsync(pawn, { binary: true, animations: baked });
  const loaded = await new GLTFLoader().parseAsync(buffer, '');
  const textures = new Set();
  let reloadedBody;
  loaded.scene.traverse(node => {
    if (!node.isMesh) return;
    if (node.isSkinnedMesh && node.skeleton.bones.length === 15) reloadedBody = node;
    for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
      for (const map of [material.map, material.normalMap]) {
        if (map?.image?.data?.length) textures.add(map);
      }
    }
  });
  assert.equal(textures.size, 6, color + ': missing material textures');
  assert(reloadedBody, color + ': missing humanoid skeleton after reload');
  for (const name of ['Idle', 'March']) {
    const clip = loaded.animations.find(item => item.name === name);
    assert(clip && clip.tracks.length, `${color}: missing exported ${name} animation`);
    for (const track of clip.tracks) {
      assert([...track.values].every(Number.isFinite));
      const size = track.getValueSize();
      for (let j = 0; j < size; j++)
        assert(Math.abs(track.values[j] - track.values[track.values.length - size + j]) < 1e-4,
          `${color}: ${name} ${track.name} snaps at loop`);
    }
  }
  console.log(`${color}: ${bones.length} bones, ${blended} blended body vertices, deformation, planting and exported loops verified`);
}

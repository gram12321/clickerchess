import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createCharacter, miniatureLimbs } from '../src/characters/characters3d.ts';

const roles = ['rook', 'bishop', 'queen', 'king'];

function inspect(color, type) {
  const model = createCharacter({ color, type });
  model.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(model);
  const size = bounds.getSize(new THREE.Vector3());
  const meshes = [];
  const colors = new Set();
  let triangles = 0;
  model.traverse(node => {
    if (!node.isMesh) return;
    meshes.push(node);
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    for (const material of materials) colors.add(material.color?.getHex());
    triangles += (node.geometry.index?.count ?? node.geometry.getAttribute('position').count) / 3;
  });
  return { model, size, bounds, meshes, colors, triangles };
}

test('rook, bishop, queen and king have detailed faction-specific battlefield models', () => {
  for (const type of roles) {
    const sun = inspect('white', type);
    const dusk = inspect('black', type);
    for (const piece of [sun, dusk]) {
      assert.equal(piece.model.userData.role, type);
      assert.equal(piece.model.userData.assetQuality, 'armored-court-miniature');
      assert(piece.bounds.min.y >= -0.01, `${type} falls below its base`);
      assert(piece.size.y > 1.2 && piece.size.y < 1.7, `${type} has unexpected height ${piece.size.y}`);
      assert(piece.size.x < 1.2 && piece.size.z < 1.2,
        `${type} exceeds a board square (${piece.size.x} × ${piece.size.z})`);
      assert(piece.triangles > 2_500, `${type} is missing the detail pass (${piece.triangles} triangles)`);
      assert(piece.meshes.length <= 24, `${type} has too many material batches (${piece.meshes.length})`);
      assert(piece.colors.size >= 5, `${type} is missing its shared faction material palette`);
      const rig = miniatureLimbs(piece.model);
      assert.equal(new Set(Object.values(rig)).size, 4);
      assert(rig.leftArm.children.some(child => child.isMesh), `${type} left arm is not animated geometry`);
      assert(rig.rightArm.children.some(child => child.isMesh), `${type} right arm is not animated geometry`);
    }
    assert.notDeepEqual([...sun.colors].sort(), [...dusk.colors].sort(), `${type} factions should differ`);
  }
});

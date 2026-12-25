import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createCharacter, miniatureLimbs } from '../src/characters/characters3d.ts';

function inspect(color) {
  const model = createCharacter({ color, type: 'knight' });
  model.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(model);
  const size = bounds.getSize(new THREE.Vector3());
  const meshes = [];
  const materialColors = new Set();
  let triangles = 0;
  model.traverse(node => {
    if (!node.isMesh) return;
    meshes.push(node);
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    for (const material of materials) materialColors.add(material.color?.getHex());
    const geometry = node.geometry;
    triangles += (geometry.index?.count ?? geometry.getAttribute('position').count) / 3;
  });
  return { model, bounds, size, meshes, materialColors, triangles };
}

test('knight is a mounted, board-scale cavalry miniature with a compact draw-call footprint', () => {
  const sun = inspect('white');
  const dusk = inspect('black');
  for (const unit of [sun, dusk]) {
    assert.equal(unit.model.userData.role, 'knight');
    assert.equal(unit.model.userData.assetQuality, 'mounted-cavalry');
    assert(unit.bounds.min.y >= -0.01, `Knight extends below its base: ${unit.bounds.min.y}`);
    assert(unit.size.y > 1.7 && unit.size.y < 2.1, `Unexpected knight height ${unit.size.y}`);
    assert(unit.size.x <= 1.2, `Knight footprint is wider than a board square: ${unit.size.x}`);
    assert(unit.triangles > 2_000, `Knight is missing modeled detail: ${unit.triangles} triangles`);
    assert(unit.meshes.length <= 16, `Knight has too many material batches: ${unit.meshes.length}`);
    assert(unit.materialColors.size >= 6, 'Knight should use the guard-aligned mixed material palette');
  }
  assert.notEqual(sun.model, dusk.model);
  assert.notEqual([...sun.materialColors].sort().join(','), [...dusk.materialColors].sort().join(','));
});

test('knight pivots remain resettable by the battlefield motion and reuse systems', () => {
  const unit = createCharacter({ color: 'white', type: 'knight' });
  const rig = miniatureLimbs(unit);
  assert(rig.leftArm.children.some(child => child.isMesh), 'Knight left arm should have articulated geometry');
  assert(rig.rightArm.children.some(child => child.isMesh), 'Knight right arm should have articulated geometry');
  assert.equal(new Set(Object.values(rig)).size, 4);
  for (const pivot of Object.values(rig)) {
    pivot.rotation.x = 0.4;
    pivot.rotation.x = 0;
    assert.equal(pivot.rotation.x, 0);
  }
});

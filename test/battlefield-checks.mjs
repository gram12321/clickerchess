// Scene-local model ownership, without a WebGL renderer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Group } from 'three';
import { createPiecePool } from '../src/battlefield/piecePool.ts';
import { miniatureLimbs } from '../src/characters/characters3d.ts';

test('reuse restores pose, isolates factions and roles, and disposes idle models once', () => {
  const pieces = new Group();
  const disposed = [];
  const pool = createPiecePool(pieces, model => disposed.push(model));
  const knight = { color: 'black', type: 'knight' };
  const model = pool.place(knight);
  model.rotation.set(.1, .2, .3, 'YXZ');
  model.scale.setScalar(.1);
  model.visible = false;
  miniatureLimbs(model).rightArm.rotation.x = .5;
  pool.clear();
  assert.equal(pieces.children.length, 0);
  assert.notEqual(pool.place({ ...knight, color: 'white' }), model);
  assert.notEqual(pool.place({ ...knight, type: 'rook' }), model);
  assert.equal(pool.place(knight), model);
  assert.deepEqual(model.rotation.toArray(), [0, Math.PI, 0, 'XYZ']);
  assert.equal(model.scale.x, 1);
  assert.equal(model.visible, true);
  assert.equal(miniatureLimbs(model).rightArm.rotation.x, 0);
  pool.dispose();
  assert.equal(new Set(disposed).size, 3);
  assert.equal(disposed.length, 3);
});

test('a model transferred to the animation layer is no longer owned by the pool', () => {
  const pieces = new Group();
  const effects = new Group();
  const pool = createPiecePool(pieces, () => assert.fail('animation owns the transient model'));
  const model = pool.place({ color: 'white', type: 'bishop' });
  effects.add(model);
  pool.clear();
  pool.dispose();
  assert.equal(model.parent, effects);
});

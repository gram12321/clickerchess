// Run with Node's TypeScript type stripping: node --test action-cursor-checks.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createActionCursor, resolveTargetActions } from './src/battlefield/actionCursor.ts';

const action = (kind, to, extra = {}) => ({ kind, from: 'a1', to, ...extra });

test('automatic targeting prefers melee damage when both attacks reach the same square', () => {
  const melee = action('melee', 'a3');
  const ranged = action('ranged', 'a3');
  const other = action('ranged', 'b2');
  assert.deepEqual(resolveTargetActions([melee, ranged, other], 'a3', 'auto'), [melee]);
  assert.deepEqual(resolveTargetActions([melee, ranged], 'a3', 'move'), [melee]);
  assert.deepEqual(resolveTargetActions([melee, ranged], 'a3', 'ranged'), [ranged]);
});

test('automatic targeting prefers full-damage melee when both attacks reach the occupied square', () => {
  const melee = action('melee', 'a3');
  const ranged = action('ranged', 'a3');
  assert.deepEqual(resolveTargetActions([ranged, melee], 'a3', 'auto'), [melee]);
  assert.deepEqual(resolveTargetActions([melee, ranged], 'a3', 'ranged'), [ranged]);
  assert.deepEqual(resolveTargetActions([melee, ranged], 'a3', 'move'), [melee]);
});

test('automatic targeting falls back to physical actions and preserves promotion choices', () => {
  const moves = ['queen', 'rook', 'bishop', 'knight'].map(promotion => action('move', 'a8', { promotion }));
  assert.deepEqual(resolveTargetActions(moves, 'a8', 'auto'), moves);
  assert.deepEqual(resolveTargetActions(moves, 'a8', 'ranged'), []);
  assert.deepEqual(resolveTargetActions(moves, 'b8', 'auto'), []);
});

test('cursor changes with the chosen action and restores the original on disposal', () => {
  const canvas = { style: { cursor: 'grab' } };
  const cursor = createActionCursor(canvas);
  cursor.set('melee');
  assert.match(canvas.style.cursor, /data:image\/svg\+xml/);
  const meleeStyle = canvas.style.cursor;
  cursor.set('ranged');
  assert.notEqual(canvas.style.cursor, meleeStyle);
  cursor.set('default');
  assert.equal(canvas.style.cursor, 'default');
  cursor.dispose();
  assert.equal(canvas.style.cursor, 'grab');
});

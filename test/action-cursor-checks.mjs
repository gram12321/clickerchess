// Run with Node's TypeScript type stripping: node --test test/action-cursor-checks.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createActionCursor } from '../src/battlefield/actionCursor.ts';
import { actionMark, groupTargets } from '../src/board/targeting.ts';

const action = (kind, to, extra = {}) => ({ kind, from: 'a1', to, ...extra });

test('Auto prefers ranged attacks except for face-to-face melee', () => {
  const melee = action('melee', 'a3');
  const ranged = action('ranged', 'a3');
  const other = action('ranged', 'b2');
  const move = action('move', 'a2');
  for (const pair of [[melee, ranged], [ranged, melee]]) {
    const actions = [...pair, other, move];
    assert.deepEqual([...groupTargets(actions, 'auto')], [['a3', [ranged]], ['b2', [other]], ['a2', [move]]]);
    assert.deepEqual([...groupTargets(actions, 'move')], [['a3', [melee]], ['a2', [move]]]);
    assert.deepEqual([...groupTargets(actions, 'ranged')], [['a3', [ranged]], ['b2', [other]]]);
  }

  const adjacentMelee = action('melee', 'a4', { from: 'a3' });
  const adjacentRanged = action('ranged', 'a4', { from: 'a3' });
  assert.deepEqual([...groupTargets([adjacentRanged, adjacentMelee], 'auto')], [['a4', [adjacentMelee]]]);
});

test('promotion choices retain their order and filtered destinations disappear', () => {
  for (const kind of ['move', 'melee']) {
    const choices = ['queen', 'rook', 'bishop', 'knight'].map(promotion => action(kind, 'a8', { promotion }));
    assert.deepEqual(groupTargets(choices, 'auto').get('a8'), choices);
    assert.deepEqual(groupTargets(choices, 'move').get('a8'), choices);
    assert.equal(groupTargets(choices, 'ranged').has('a8'), false);
  }
});

test('special actions share the same previews on both boards', () => {
  const capture = action('enPassant', 'b6');
  const castle = action('castle', 'g1');
  assert.equal(actionMark(capture.kind), 'melee');
  assert.equal(actionMark(castle.kind), 'move');
  assert.deepEqual([...groupTargets([capture, castle], 'auto')], [['b6', [capture]], ['g1', [castle]]]);
  assert.equal(groupTargets([capture, castle], 'ranged').size, 0);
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

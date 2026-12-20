import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialGame, getLegalActions } from '../src/game/rpg.ts';
import { evaluatePosition, WIN_SCORE } from '../src/ai/evaluate.ts';

const initial = createInitialGame();
const unit = (square, changes = {}) => ({ ...initial.board[square], ...changes });
const position = board => ({ ...initial, board, positionCounts: {} });
const kings = () => ({ a1: unit('e1'), h8: unit('e8') });

test('health valuation discounts partial damage without increasing full unit value', () => {
  const pawn = unit('a2');
  const material = game => evaluatePosition(game, 'white') - 2 * (
    getLegalActions({ ...game, turn: 'white' }).length - getLegalActions({ ...game, turn: 'black' }).length
  );
  const baseline = material(position(kings()));
  const valueAt = hp => material(position({ ...kings(), c2: { ...pawn, hp } })) - baseline;

  assert.equal(valueAt(pawn.maxHp), 100);
  assert.equal(valueAt(pawn.maxHp / 2), 75);
  assert.equal(valueAt(pawn.maxHp / 4), 43.75);
});

test('evaluation values full-health HP and melee upgrades even when mobility is unchanged', () => {
  const pawn = unit('a2');
  const base = position({ ...kings(), c2: pawn });
  const healthier = position({ ...base.board, c2: { ...pawn, hp: pawn.hp + 100, maxHp: pawn.maxHp + 100 } });
  const stronger = position({ ...base.board, c2: { ...pawn, damage: pawn.damage + 100 } });
  assert.ok(evaluatePosition(healthier, 'white') > evaluatePosition(base, 'white'));
  assert.ok(evaluatePosition(stronger, 'white') > evaluatePosition(base, 'white'));
  assert.equal(evaluatePosition(stronger, 'white'), -evaluatePosition(stronger, 'black'));
});

test('evaluation values ranged damage and range and keeps terminal wins dominant', () => {
  const queen = unit('d1');
  const base = position({ ...kings(), d2: queen });
  const stronger = position({ ...base.board, d2: { ...queen, rangedDamage: queen.rangedDamage + 100 } });
  const farther = position({ ...base.board, d2: { ...queen, range: queen.range + 1 } });
  assert.ok(evaluatePosition(stronger, 'white') > evaluatePosition(base, 'white'));
  assert.ok(evaluatePosition(farther, 'white') > evaluatePosition(base, 'white'));
  const superQueen = { ...queen, hp: 9900, maxHp: 9900, damage: 9900, rangedDamage: 9900, range: 1e9 };
  const army = Object.fromEntries([...('abcdefgh')].flatMap(file => [1, 2, 3].map(rank => [`${file}${rank}`, superQueen])));
  const extreme = position({ ...army, a1: unit('e1'), h8: unit('e8') });
  const extremeScore = evaluatePosition(extreme, 'white');
  assert.ok(extremeScore > 0 && extremeScore <= WIN_SCORE / 4);
  assert.ok(evaluatePosition({ ...extreme, status: 'won', winner: 'white' }, 'white') > extremeScore);
});

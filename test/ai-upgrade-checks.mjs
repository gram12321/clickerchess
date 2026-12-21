import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialGame, getLegalActions } from '../src/game/rpg.ts';
import { evaluatePosition, WIN_SCORE } from '../src/ai/evaluate.ts';

const initial = createInitialGame();
const unit = (square, changes = {}) => ({ ...initial.board[square], ...changes });
const position = board => ({ ...initial, board, positionCounts: {} });
const kings = () => ({ a1: unit('e1'), h8: unit('e8') });
const material = game => evaluatePosition(game, 'white') - 2 * (
  getLegalActions({ ...game, turn: 'white' }).length - getLegalActions({ ...game, turn: 'black' }).length
);

test('health valuation discounts partial damage without increasing full unit value', () => {
  const pawn = unit('a2');
  const baseline = material(position(kings()));
  const valueAt = hp => material(position({ ...kings(), c2: { ...pawn, hp } })) - baseline;

  assert.equal(valueAt(pawn.maxHp), 100);
  assert.equal(valueAt(pawn.maxHp / 2), 75);
  assert.equal(valueAt(pawn.maxHp / 4), 43.75);
});

for (const [label, source, ability, target] of [
  ['bishop ranged', 'c1', 'ranged', 'c2'],
  ['rook ranged', 'a1', 'ranged', 'c2'],
  ['knight double damage', 'b1', 'doubleDamage', 'c2'],
  ['king evasion', 'e1', 'evade', 'a1'],
]) {
  test(`evaluation values ${label} independent of mobility, symmetrically and with health scaling`, () => {
    const piece = unit(source);
    const board = { ...kings(), [target]: piece };
    const base = position(board);
    const upgraded = position({ ...board, [target]: { ...piece, [ability]: true } });
    const half = position({ ...board, [target]: { ...piece, hp: piece.maxHp / 2 } });
    const halfUpgraded = position({ ...board, [target]: { ...piece, hp: piece.maxHp / 2, [ability]: true } });
    const fullBonus = material(upgraded) - material(base);
    const halfBonus = material(halfUpgraded) - material(half);
    assert.ok(fullBonus > 0, `${label} should have a positive static value`);
    assert.ok(Math.abs(halfBonus - fullBonus * 0.75) < 1e-8);
    assert.equal(evaluatePosition(upgraded, 'white'), -evaluatePosition(upgraded, 'black'));

    const blackTarget = target === 'a1' ? 'h8' : 'f7';
    const withOpponent = { ...board, [blackTarget]: { ...piece, color: 'black', id: 'black-test' } };
    const neither = position(withOpponent);
    const both = position({ ...withOpponent,
      [target]: { ...piece, [ability]: true },
      [blackTarget]: { ...withOpponent[blackTarget], [ability]: true },
    });
    assert.ok(Math.abs(material(both) - material(neither)) < 1e-8);
  });
}

test('baseline queen retains its existing full-health material value', () => {
  const baseline = material(position(kings()));
  assert.equal(material(position({ ...kings(), d2: unit('d1') })) - baseline, 900);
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

import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialGame, defaultSetup, getLegalActions, applyAction } from '../src/game/rpg.ts';

test('side and type upgrades affect both bishops, ranged rules and fixed point damage', () => {
  const setup = defaultSetup();
  setup.white.bishopRanged = true;
  setup.white.stats.bishop = { hp: 1, melee: 2, ranged: 1, range: 1 };
  const game = createInitialGame(setup);
  for (const square of ['c1', 'f1']) {
    const bishop = game.board[square];
    assert.deepEqual([bishop.hp, bishop.maxHp, bishop.damage, bishop.rangedDamage, bishop.range], [510, 510, 220, 110, 3]);
  }
  assert.equal(game.board.c8.maxHp, 500);
  const state = { ...game, board: { a1: game.board.e1, h8: game.board.e8, c1: game.board.c1, f4: game.board.a8 } };
  assert.ok(getLegalActions(state, 'c1').some(a => a.kind === 'ranged' && a.to === 'f4'));
  const next = applyAction(state, { kind: 'ranged', from: 'c1', to: 'f4' });
  assert.equal(next.board.f4.hp, 490);
});

test('stat caps, isolated snapshots and promotion use the promoted type settings', () => {
  const setup = defaultSetup();
  setup.white.stats.rook = { hp: 10000, melee: 10000, ranged: 10000, range: 40 };
  setup.white.rookRanged = true;
  const game = createInitialGame(setup);
  assert.deepEqual([game.board.a1.hp, game.board.a1.damage, game.board.a1.rangedDamage, game.board.a1.range], [9900, 9900, 9900, 42]);
  setup.white.stats.rook.hp = 0;
  assert.equal(game.setup.white.stats.rook.hp, 10000);
  const state = { ...game, board: { e1: game.board.e1, e8: game.board.e8, a7: { ...game.board.a2, moved: true } } };
  const next = applyAction(state, { kind: 'move', from: 'a7', to: 'a8', promotion: 'rook' });
  assert.equal(next.board.a8.hp, 9900);
  assert.equal(next.board.a8.rangedDamage, 9900);
  assert.equal(next.board.a8.ranged, true);
});

test('fractional ranged attacks use exact integer health through repeated hits', () => {
  const setup = defaultSetup();
  setup.white.stats.queen.ranged = 1;
  const game = createInitialGame(setup);
  const state = { ...game, board: { a1: game.board.e1, h8: game.board.e8, d1: game.board.d1, d3: game.board.a8 } };
  const next = applyAction(state, { kind: 'ranged', from: 'd1', to: 'd3' });
  assert.equal(next.board.d3.hp, 490);
  assert.equal(next.history.at(-1).events.find(e => e.type === 'damage').amount, 110);
  const again = applyAction({ ...next, turn: 'white' }, { kind: 'ranged', from: 'd1', to: 'd3' });
  assert.equal(again.board.d3.hp, 380);
});

test('upgraded ranged threats use effective damage and extended range', async () => {
  const { getCheckThreats } = await import('../src/game/actions.ts');
  const setup = defaultSetup();
  setup.black.rookRanged = true;
  setup.black.stats.rook = { hp: 0, melee: 0, ranged: 1, range: 1 };
  const game = createInitialGame(setup);
  const state = { ...game, board: { e1: { ...game.board.e1, hp: 110 }, h8: game.board.e8, e4: game.board.a8 } };
  const threat = getCheckThreats(state).find(t => t.kind === 'ranged');
  assert.equal(threat.damage, 110);
  assert.equal(threat.lethal, true);
  assert.equal(getCheckThreats({ ...state, board: { ...state.board, e2: game.board.a2 } }).length, 0);
});

test('position identity includes combat stats and promotion configuration', async () => {
  const { positionKey } = await import('../src/game/position.ts');
  const game = createInitialGame();
  const changedAttack = { ...game, board: { ...game.board, d1: { ...game.board.d1, rangedDamage: 110 } } };
  assert.notEqual(positionKey(game), positionKey(changedAttack));
  const changedPromotion = structuredClone(game);
  changedPromotion.setup.white.stats.queen.hp = 1;
  assert.notEqual(positionKey(game), positionKey(changedPromotion));
});

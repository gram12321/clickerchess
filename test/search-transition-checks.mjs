// Run with a Node version that supports TypeScript type stripping:
// node --test test/search-transition-checks.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyAction,
  applyActionAssumingLegalForSearch,
  createInitialGame,
  getLegalActions,
} from '../src/game/rpg.ts';
import { positionKey } from '../src/game/position.ts';
import { EVADE_CHANCE, KNIGHT_DOUBLE_DAMAGE_CHANCE, REPETITION_DRAW_COUNT } from '../src/game/rules.ts';

const initial = createInitialGame();
const unit = (square, changes = {}) => ({ ...initial.board[square], ...changes });
const makeGame = (board, changes = {}) => ({
  ...createInitialGame(),
  board,
  positionCounts: {},
  ...changes,
});

test('a sliding attacker defeated by retaliation is not moved or recreated', () => {
  const game = makeGame({ e1: unit('e1'), e8: unit('e8'), a1: unit('a1', { hp: 50 }), a4: unit('a7') });
  const next = applyActionAssumingLegalForSearch(game, { kind: 'melee', from: 'a1', to: 'a4' }, () => 1);
  assert.equal(next.board.a1, undefined);
  assert.equal(next.board.a3, undefined);
  assert.equal(next.board.a4.hp, 100);
});

function createFixtures() {
  const repetitionBase = makeGame({
    e1: unit('e1'),
    e8: unit('e8'),
    b1: unit('b1'),
    b8: unit('b8'),
  });
  const repetitionAction = { kind: 'move', from: 'b1', to: 'c3' };
  const repetitionNext = applyAction(repetitionBase, repetitionAction, () => {
    throw new Error('A knight move must not request randomness.');
  });
  const repetition = {
    ...repetitionBase,
    positionCounts: { [positionKey(repetitionNext)]: REPETITION_DRAW_COUNT - 1 },
  };

  return {
    positions: [
      ['opening', createInitialGame()],
      ['combat', makeGame({
        e1: unit('e1'),
        h8: unit('e8'),
        a1: unit('a1', { ranged: true }),
        a3: unit('a8', { id: 'black-a3', hp: 400 }),
        b1: unit('b1'),
        c3: unit('c7', { id: 'black-c3' }),
      })],
      ['check response', makeGame({
        e1: unit('e1'),
        h8: unit('e8'),
        d2: unit('d7'),
        e3: unit('a8'),
        e2: unit('a2'),
      })],
      ['white castling', makeGame({
        e1: unit('e1'),
        e8: unit('e8'),
        a1: unit('a1'),
        h1: unit('h1'),
      })],
      ['black castling', makeGame({
        e1: unit('e1'),
        e8: unit('e8'),
        a8: unit('a8'),
        h8: unit('h8'),
      }, { turn: 'black' })],
      ['white en passant', makeGame({
        e1: unit('e1'),
        e8: unit('e8'),
        e5: unit('e2', { moved: true }),
        d5: unit('d7', { moved: true, hp: 300, maxHp: 300 }),
      }, { enPassant: { target: 'd6', pawn: 'd5' } })],
      ['black en passant', makeGame({
        e1: unit('e1'),
        e8: unit('e8'),
        e4: unit('e7', { moved: true }),
        d4: unit('d2', { moved: true }),
      }, { turn: 'black', enPassant: { target: 'd3', pawn: 'd4' } })],
      ['white promotion', makeGame({
        e1: unit('e1'),
        e8: unit('e8'),
        a7: unit('a2', { moved: true }),
      })],
      ['black promotion', makeGame({
        e1: unit('e1'),
        e8: unit('e8'),
        a2: unit('a7', { moved: true }),
      }, { turn: 'black' })],
      ['promotion capture', makeGame({
        e1: unit('e1'),
        e8: unit('e8'),
        b7: unit('b2', { moved: true }),
        a8: unit('a8', { hp: 100 }),
      })],
      ['ranged evasion', makeGame({
        a1: unit('e1'),
        e2: unit('d1'),
        e3: unit('e8', { evade: true }),
      })],
      ['knight critical hit', makeGame({
        e1: unit('e1'),
        h8: unit('e8'),
        b1: unit('b1', { doubleDamage: true }),
        d2: unit('a8', { id: 'black-target', hp: 500 }),
      })],
      ['king defeat', makeGame({
        a1: unit('e1'),
        e2: unit('d1'),
        e3: unit('e8', { hp: 100 }),
      })],
      ['repetition draw', repetition],
      ['no-reply draw', makeGame({
        a1: unit('a1'),
        h1: unit('h7', { moved: true }),
      })],
    ],
    repetition,
  };
}

function targetOf(game, action) {
  return game.board[action.kind === 'enPassant' ? game.enPassant?.pawn ?? '' : action.to];
}

function consumesRandomness(game, action) {
  const attacker = game.board[action.from];
  const defender = targetOf(game, action);
  return (action.kind === 'ranged' && defender?.evade === true) ||
    (action.kind === 'melee' && attacker?.type === 'knight' && attacker.doubleDamage);
}

function outcomeRolls(game, action) {
  if (action.kind === 'ranged' && targetOf(game, action)?.evade) {
    return [EVADE_CHANCE / 2, EVADE_CHANCE];
  }
  if (action.kind === 'melee' && game.board[action.from]?.type === 'knight' && game.board[action.from]?.doubleDamage) {
    return [KNIGHT_DOUBLE_DAMAGE_CHANCE / 2, KNIGHT_DOUBLE_DAMAGE_CHANCE];
  }
  return [0.5];
}

function actionLabel(name, action, roll) {
  const promotion = action.promotion ? `=${action.promotion}` : '';
  return `${name}: ${action.kind} ${action.from}-${action.to}${promotion} (roll ${roll})`;
}

test('trusted search transition matches public applyAction for all generated legal actions', () => {
  const { positions, repetition } = createFixtures();
  const kinds = new Set();
  const promotions = new Set();
  let evadeOutcomes = 0;
  let criticalOutcomes = 0;

  for (const [name, game] of positions) {
    const actions = getLegalActions(game);
    assert.ok(actions.length > 0, `${name} should have legal actions`);

    for (const action of actions) {
      kinds.add(action.kind);
      if (action.promotion) promotions.add(action.promotion);
      const rolls = outcomeRolls(game, action);
      if (action.kind === 'ranged' && targetOf(game, action)?.evade) evadeOutcomes += rolls.length;
      if (action.kind === 'melee' && game.board[action.from]?.type === 'knight' && game.board[action.from]?.doubleDamage) {
        criticalOutcomes += rolls.length;
      }

      for (const roll of rolls) {
        let publicRolls = 0;
        let trustedRolls = 0;
        const expected = applyAction(game, action, () => {
          publicRolls += 1;
          return roll;
        });
        const actual = applyActionAssumingLegalForSearch(game, action, () => {
          trustedRolls += 1;
          return roll;
        });
        const label = actionLabel(name, action, roll);

        assert.deepEqual(actual, expected, label);
        assert.equal(trustedRolls, publicRolls, `${label}: RNG call count differs`);
        assert.equal(publicRolls, consumesRandomness(game, action) ? 1 : 0, `${label}: unexpected RNG calls`);
      }
    }
  }

  assert.deepEqual([...kinds].sort(), ['castle', 'enPassant', 'melee', 'move', 'ranged'].sort());
  assert.deepEqual([...promotions].sort(), ['bishop', 'knight', 'queen', 'rook'].sort());
  assert.equal(evadeOutcomes, 2, 'both ranged evade outcomes should be compared');
  assert.equal(criticalOutcomes, 2, 'both knight damage outcomes should be compared');

  const repeatedAction = getLegalActions(repetition).find(action => action.from === 'b1' && action.to === 'c3');
  assert.ok(repeatedAction);
  assert.equal(applyActionAssumingLegalForSearch(repetition, repeatedAction, () => 0.5).status, 'draw');
});

test('stochastic search transitions preserve evade and critical-hit branches', () => {
  const { positions } = createFixtures();
  const evadeGame = positions.find(([name]) => name === 'ranged evasion')[1];
  const evadeAction = getLegalActions(evadeGame).find(action => action.kind === 'ranged');
  assert.ok(evadeAction);
  const evaded = applyActionAssumingLegalForSearch(evadeGame, evadeAction, () => EVADE_CHANCE / 2);
  const hit = applyActionAssumingLegalForSearch(evadeGame, evadeAction, () => EVADE_CHANCE);
  assert.equal(evaded.history.at(-1).events[0].type, 'evade');
  assert.equal(hit.history.at(-1).events[0].type, 'damage');

  const criticalGame = positions.find(([name]) => name === 'knight critical hit')[1];
  const criticalAction = getLegalActions(criticalGame).find(action => action.kind === 'melee' && action.from === 'b1' && action.to === 'd2');
  assert.ok(criticalAction);
  const critical = applyActionAssumingLegalForSearch(criticalGame, criticalAction, () => KNIGHT_DOUBLE_DAMAGE_CHANCE / 2);
  const normal = applyActionAssumingLegalForSearch(criticalGame, criticalAction, () => KNIGHT_DOUBLE_DAMAGE_CHANCE);
  const criticalDamage = critical.history.at(-1).events.find(event => event.type === 'damage').amount;
  const normalDamage = normal.history.at(-1).events.find(event => event.type === 'damage').amount;
  assert.equal(criticalDamage, 400);
  assert.equal(normalDamage, 200);
});

test('public applyAction continues rejecting invalid actions without consuming randomness', () => {
  const game = createInitialGame();
  const invalidActions = [
    { kind: 'move', from: 'z9', to: 'a1' },
    { kind: 'move', from: 'e2', to: 'e5' },
    { kind: 'move', from: 'e7', to: 'e6' },
    { kind: 'move', from: 'e2', to: 'e3', promotion: 'queen' },
  ];
  let randomCalls = 0;

  for (const action of invalidActions) {
    assert.strictEqual(applyAction(game, action, () => {
      randomCalls += 1;
      return 0;
    }), game);
  }

  assert.equal(randomCalls, 0);
});

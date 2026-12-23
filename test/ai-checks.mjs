// Run with a Node version that supports TypeScript type stripping:
// node --test test/ai-checks.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { applyAction, getLegalActions, createInitialGame } from '../src/game/rpg.ts';
import { evaluatePosition, evaluatePositionWithCurrentLegalActions } from '../src/ai/evaluate.ts';
import { findBestAction } from '../src/ai/search.ts';

const initial = createInitialGame();
const unit = (square, changes = {}) => ({ ...initial.board[square], ...changes });
const position = (board, changes = {}) => ({ ...createInitialGame(), board, positionCounts: {}, ...changes });
const kings = () => ({ e1: unit('e1'), e8: unit('e8') });

test('evaluation is symmetric and assigns terminal win, loss, and draw scores', () => {
  const state = position({ ...kings(), a2: unit('a2'), h7: unit('h7', { color: 'black', hp: 100 }) });
  const whiteScore = evaluatePosition(state, 'white');
  const blackScore = evaluatePosition(state, 'black');
  assert.equal(whiteScore + blackScore, 0);

  const whiteWin = { ...state, status: 'won', winner: 'white' };
  const blackWin = { ...state, status: 'won', winner: 'black' };
  const draw = { ...state, status: 'draw', winner: undefined };
  assert.ok(evaluatePosition(whiteWin, 'white') > 0);
  assert.ok(evaluatePosition(whiteWin, 'black') < 0);
  assert.ok(evaluatePosition(blackWin, 'white') < 0);
  assert.equal(evaluatePosition(draw, 'white'), 0);
});

test('evaluation reuses current-turn actions without changing mobility or terminal scores', () => {
  const state = position({ ...kings(), a2: unit('a2') }, { turn: 'black' });
  const currentActions = getLegalActions(state);
  const whiteActions = getLegalActions({ ...state, turn: 'white' });
  assert.notEqual(currentActions.length, whiteActions.length);

  for (const perspective of ['white', 'black']) {
    assert.equal(
      evaluatePositionWithCurrentLegalActions(state, perspective, currentActions),
      evaluatePosition(state, perspective),
    );
  }

  const won = { ...state, status: 'won', winner: 'black' };
  assert.equal(
    evaluatePositionWithCurrentLegalActions(won, 'white', currentActions),
    evaluatePosition(won, 'white'),
  );
  const actionless = position({}, { turn: 'black' });
  assert.equal(evaluatePositionWithCurrentLegalActions(actionless, 'white', []), evaluatePosition(actionless, 'white'));
  assert.equal(evaluatePosition(actionless, 'white'), 0);
});

test('search chooses an immediate king-defeat win', () => {
  const state = position({
    e1: unit('e1'),
    e3: unit('e8', { color: 'black', hp: 100 }),
    e2: unit('d1'),
  });
  const result = findBestAction(state, { maxDepth: 1 });

  assert.ok(result.action);
  assert.ok(getLegalActions(state).some(action =>
    action.kind === result.action.kind && action.from === result.action.from && action.to === result.action.to,
  ));
  const after = applyAction(state, result.action, () => {
    throw new Error('randomness must not be used by deterministic search');
  });
  assert.equal(after.status, 'won');
  assert.equal(after.winner, 'white');
  assert.ok(result.depth >= 1);
});

test('depth-two search avoids an immediate king defeat when a safe action exists', () => {
  const state = position({
    e1: unit('e1', { hp: 300 }),
    e8: unit('e8', { color: 'black' }),
    e2: unit('d1', { color: 'black', hp: 100 }),
    a2: unit('d1'),
  });
  const result = findBestAction(state, { maxDepth: 2 });

  assert.ok(result.action);
  assert.ok(result.depth >= 2);
  const after = applyAction(state, result.action, () => {
    throw new Error('randomness must not be used by deterministic search');
  });
  assert.equal(after.status, 'playing');
  for (const reply of getLegalActions(after)) {
    const replyState = applyAction(after, reply, () => {
      throw new Error('randomness must not be used by deterministic search');
    });
    assert.equal(replyState.status === 'won' && replyState.winner === 'black', false);
  }
});

test('search supports positions with evade-enabled units when no random attack is being considered', () => {
  const state = position({
    e1: unit('e1'),
    e8: unit('e8', { evade: true }),
  });
  const result = findBestAction(state);
  assert.notEqual(result.status, 'unsupported');
  assert.ok(result.action);
});

test('terminal and actionless roots return no action with the existing outcome score', () => {
  const won = position({ ...kings() }, { status: 'won', winner: 'black' });
  const terminal = findBestAction(won);
  assert.equal(terminal.status, 'terminal');
  assert.equal(terminal.action, undefined);
  assert.ok(terminal.score < 0);

  const blocked = position({ a1: unit('a1'), h1: unit('h7', { moved: true }) }, { turn: 'black' });
  const noAction = findBestAction(blocked);
  assert.equal(noAction.status, 'terminal');
  assert.equal(noAction.action, undefined);
  assert.equal(noAction.score, 0);
});

test('search leaves its input unchanged, returns a legal action, and repeats deterministically', () => {
  const state = createInitialGame();
  const before = structuredClone(state);
  const first = findBestAction(state, { maxDepth: 2 });
  const second = findBestAction(state, { maxDepth: 2 });

  assert.deepEqual(state, before);
  assert.ok(first.action);
  assert.ok(getLegalActions(state).some(action =>
    action.kind === first.action.kind && action.from === first.action.from && action.to === first.action.to && action.promotion === first.action.promotion,
  ));
  assert.deepEqual(
    [first.action, first.score, first.depth, first.nodes, first.principalVariation],
    [second.action, second.score, second.depth, second.nodes, second.principalVariation],
  );
});

test('search respects its configured node limit and returns a legal fallback', () => {
  const state = createInitialGame();
  const limit = 50;
  const result = findBestAction(state, { maxDepth: 8, maxNodes: limit });

  assert.ok(result.nodes <= limit);
  assert.ok(result.action);
  assert.ok(getLegalActions(state).some(action =>
    action.kind === result.action.kind && action.from === result.action.from && action.to === result.action.to && action.promotion === result.action.promotion,
  ));
  assert.ok(result.depth < 8);
});

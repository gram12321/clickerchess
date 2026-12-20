// Run with a Node version that supports TypeScript type stripping:
// node --test evaluation-display-checks.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { applyAction, createInitialGame } from './src/game/rpg.ts';
import { WIN_SCORE } from './src/ai/evaluate.ts';
import { findBestAction } from './src/ai/search.ts';
import { presentEvaluation } from './src/game-ui/evaluationDisplay.ts';

const initial = createInitialGame();
const search = (changes = {}) => ({
  status: 'searched', score: 100, depth: 2, nodes: 100, elapsedMs: 1,
  principalVariation: [], ...changes,
});

test('scores are white-relative regardless of whose turn it is', () => {
  const whiteTurn = presentEvaluation(initial, search());
  const blackTurn = presentEvaluation({ ...initial, turn: 'black' }, search({ score: -100 }));
  const blackAdvantage = presentEvaluation({ ...initial, turn: 'black' }, search());

  assert.equal(whiteTurn.label, '+1.0');
  assert.equal(blackTurn.label, '+1.0');
  assert.equal(blackAdvantage.label, '−1.0');
  assert.equal(whiteTurn.whiteShare, blackTurn.whiteShare);
  assert.ok(whiteTurn.whiteShare > 0.5);
  assert.ok(blackAdvantage.whiteShare < 0.5);
  assert.equal(presentEvaluation(initial, search({ score: -1 })).label, '0.0');
});

test('bar shares are bounded display values with a neutral midpoint', () => {
  const neutral = presentEvaluation(initial, search({ score: 0 }));
  const largeWhite = presentEvaluation(initial, search({ score: 100_000 }));
  const largeBlack = presentEvaluation(initial, search({ score: -100_000 }));
  assert.equal(neutral.whiteShare, 0.5);
  assert.ok(largeWhite.whiteShare <= 0.95);
  assert.ok(largeBlack.whiteShare >= 0.05);
});

test('unsupported evasion displays no misleading neutral score or bar', () => {
  const display = presentEvaluation(initial, search({ status: 'unsupported', reason: 'random-evasion', score: 0, depth: 0 }));
  assert.equal(display.kind, 'unsupported');
  assert.equal(display.label, 'Unavailable');
  assert.match(display.detail, /evasion/i);
  assert.equal(display.whiteShare, undefined);
});

test('game outcomes take precedence over unsupported search and show a result', () => {
  const unsupported = search({ status: 'unsupported', reason: 'random-evasion', score: 0, depth: 0 });
  const whiteWin = presentEvaluation({ ...initial, status: 'won', winner: 'white' }, unsupported);
  const blackWin = presentEvaluation({ ...initial, status: 'won', winner: 'black' }, unsupported);
  const draw = presentEvaluation({ ...initial, status: 'draw' }, unsupported);
  assert.deepEqual([whiteWin.kind, whiteWin.label, whiteWin.whiteShare], ['terminal', 'White wins', 1]);
  assert.deepEqual([blackWin.kind, blackWin.label, blackWin.whiteShare], ['terminal', 'Black wins', 0]);
  assert.deepEqual([draw.kind, draw.label, draw.whiteShare], ['terminal', 'Draw', 0.5]);
});

test('an actionless terminal search is shown as a draw', () => {
  const display = presentEvaluation(initial, search({ status: 'terminal', score: 0, depth: 0 }));
  assert.equal(display.kind, 'terminal');
  assert.equal(display.label, 'Draw');
  assert.equal(display.whiteShare, 0.5);
});

test('real searched wins describe a line, not a finished game or chess mate', () => {
  const whitePosition = {
    ...initial,
    board: { e1: initial.board.e1, e3: { ...initial.board.e8, hp: 1 }, e2: initial.board.d1 },
    positionCounts: {},
  };
  const blackPosition = {
    ...initial,
    turn: 'black',
    board: { e8: initial.board.e8, e6: { ...initial.board.e1, hp: 1 }, e7: initial.board.d8 },
    positionCounts: {},
  };
  const whiteSearch = findBestAction(whitePosition, { maxDepth: 1 });
  const blackSearch = findBestAction(blackPosition, { maxDepth: 1 });
  assert.equal(whiteSearch.score, WIN_SCORE - 1);
  assert.equal(blackSearch.score, WIN_SCORE - 1);
  assert.equal(applyAction(whitePosition, whiteSearch.action).winner, 'white');
  assert.equal(applyAction(blackPosition, blackSearch.action).winner, 'black');
  const whiteLine = presentEvaluation(whitePosition, whiteSearch);
  const blackLine = presentEvaluation(blackPosition, blackSearch);
  assert.deepEqual([whiteLine.kind, whiteLine.label], ['decisive', 'White winning line']);
  assert.deepEqual([blackLine.kind, blackLine.label], ['decisive', 'Black winning line']);
  assert.match(whiteLine.detail, /depth 1/i);
});

test('search detail distinguishes completed, node-limited, and static results', () => {
  const complete = presentEvaluation(initial, search());
  const limited = presentEvaluation(initial, search({ status: 'limited' }));
  const staticEstimate = presentEvaluation(initial, search({ status: 'limited', depth: 0 }));
  assert.match(complete.detail, /depth 2/i);
  assert.doesNotMatch(complete.detail, /limit/i);
  assert.match(limited.detail, /depth 2/i);
  assert.match(limited.detail, /limit/i);
  assert.match(staticEstimate.detail, /static/i);
  assert.match(staticEstimate.detail, /no completed search/i);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { applyAction, createInitialGame, getLegalActions } from '../src/game/rpg.ts';
import { evaluatePosition, WIN_SCORE } from '../src/ai/evaluate.ts';
import { findTopActions } from '../src/ai/analysis.ts';
import { findBestAction } from '../src/ai/search.ts';

const initial = createInitialGame();
const unit = (square, changes = {}) => ({ ...initial.board[square], ...changes });
const position = (board, changes = {}) => ({ ...createInitialGame(), board, positionCounts: {}, ...changes });
const apply = (game, action) => applyAction(game, action, () => { throw new Error('random outcome'); });
const key = action => `${action.kind}\0${action.from}\0${action.to}\0${action.promotion ?? ''}`;

test('top lines are distinct, legal, deterministic and ranked by exact minimax scores', () => {
  const game = position({ e1: unit('e1'), e8: unit('e8'), a2: unit('a2'), h7: unit('h7'), d2: unit('d1') });
  const original = structuredClone(game);
  const result = findTopActions(game, { maxDepth: 2 });
  assert.equal(result.status, 'searched');
  assert.equal(result.depth, 2);
  assert.equal(result.lines.length, 3);
  assert.equal(new Set(result.lines.map(line => key(line.action))).size, 3);
  const expected = getLegalActions(game).map(action => {
    const next = apply(game, action);
    const replies = getLegalActions(next);
    const score = next.status === 'won' ? WIN_SCORE - 1 : next.status === 'draw' || !replies.length ? 0
      : Math.min(...replies.map(reply => {
        const after = apply(next, reply);
        return after.status === 'won' ? -WIN_SCORE + 2 : after.status === 'draw' ? 0 : evaluatePosition(after, game.turn);
      }));
    return { action, score };
  }).sort((a, b) => b.score - a.score || (key(a.action) < key(b.action) ? -1 : key(a.action) > key(b.action) ? 1 : 0)).slice(0, 3);
  assert.deepEqual(result.lines.map(({ action, score }) => ({ action, score })), expected);
  for (const line of result.lines) {
    assert.deepEqual(line.principalVariation[0], line.action);
    let state = game;
    for (const action of line.principalVariation) {
      assert.ok(getLegalActions(state).some(candidate => key(candidate) === key(action)));
      state = apply(state, action);
    }
  }
  const again = findTopActions(game, { maxDepth: 2 });
  assert.deepEqual(again.lines, result.lines);
  assert.deepEqual(game, original);
});

test('only complete iterations are presented, with no fabricated depth-zero ranking', () => {
  const game = createInitialGame();
  const shallow = findTopActions(game, { maxDepth: 1 });
  const limited = findTopActions(game, { maxDepth: 3, maxNodes: shallow.nodes + 1 });
  assert.equal(limited.status, 'limited');
  assert.equal(limited.depth, 1);
  assert.deepEqual(limited.lines, shallow.lines);
  const none = findTopActions(game, { maxNodes: 0 });
  assert.equal(none.status, 'limited');
  assert.equal(none.depth, 0);
  assert.deepEqual(none.lines, []);
});

test('analysis handles wins, fewer choices, terminal states and random evasion', () => {
  const win = position({ e1: unit('e1'), e3: unit('e8', { hp: 100 }), e2: unit('d1') });
  const winning = findTopActions(win, { maxDepth: 1 });
  assert.equal(apply(win, winning.lines[0].action).winner, 'white');
  assert.equal(winning.lines[0].score, WIN_SCORE - 1);
  const one = position({ a2: unit('a2', { moved: true }), h8: unit('e8') });
  assert.equal(findTopActions(one, { maxDepth: 1 }).lines.length, 1);
  const finished = findTopActions({ ...one, status: 'draw' });
  assert.equal(finished.status, 'terminal');
  assert.deepEqual(finished.lines, []);
  const chanceGame = position({ e1: unit('e1'), e3: unit('e8', { evade: true, hp: 100 }), e2: unit('d1') });
  const chance = findTopActions(chanceGame, { maxDepth: 1 });
  const ranged = chance.lines.find(line => line.action.kind === 'ranged' && line.action.to === 'e3');
  assert.ok(ranged);
  const evaded = applyAction(chanceGame, ranged.action, () => 0);
  assert.equal(ranged.score, 0.1 * evaluatePosition(evaded, 'white') + 0.9 * (WIN_SCORE - 1));
});

test('top choice agrees with the existing engine for either side and evasion', () => {
  const games = [
    position({ e1: unit('e1'), e8: unit('e8'), a2: unit('a2'), h7: unit('h7'), d2: unit('d1') }, { turn: 'black' }),
    position({ e1: unit('e1'), e3: unit('e8', { evade: true, hp: 100 }), e2: unit('d1') }),
  ];
  for (const game of games) {
    const best = findBestAction(game, { maxDepth: 2 });
    const analysis = findTopActions(game, { maxDepth: 2 });
    assert.equal(best.depth, 2);
    assert.equal(analysis.depth, 2);
    assert.deepEqual(analysis.lines[0].action, best.action);
    assert.equal(analysis.lines[0].score, best.score);
  }
});

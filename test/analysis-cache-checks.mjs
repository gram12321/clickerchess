import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialGame } from '../src/game/rpg.ts';
import { addEntry, addPartialLines, bestEntry, gameKey, hasSufficientEntry, makeEntry, partialForLine } from '../src/ai/analysisCache.ts';
import { findTopActions } from '../src/ai/analysis.ts';

const options = { maxDepth: 3, maxTimeMs: 3000, continueAfterTime: false, maxLines: 1 };
const result = { status: 'searched', depth: 3, nodes: 100, elapsedMs: 20, lines: [] };

test('completed work is reused for identical positions and compatible settings', () => {
  const game = createInitialGame();
  const key = gameKey(game);
  addEntry(key, { result, lines: 1, options, finished: true });
  assert.equal(gameKey(structuredClone(game)), key);
  assert.equal(hasSufficientEntry(key, { ...options, maxDepth: 2, maxTimeMs: 1000 }), true);
  assert.equal(hasSufficientEntry(key, { ...options, maxDepth: 4 }), false);
  assert.equal(hasSufficientEntry(key, { ...options, maxLines: 2 }), false);
});

test('limited searches need more work only for a stronger request', () => {
  const game = createInitialGame();
  game.board.a2.hp -= 1;
  const key = gameKey(game);
  addEntry(key, { result: { ...result, status: 'limited', depth: 2 }, lines: 1, options, finished: true });
  assert.equal(hasSufficientEntry(key, options), true);
  assert.equal(hasSufficientEntry(key, { ...options, maxTimeMs: 5000 }), false);
  assert.equal(hasSufficientEntry(key, { ...options, continueAfterTime: true }), false);
  addEntry(key, { result: { ...result, status: 'limited', depth: 0 }, lines: 1, options: { ...options, maxTimeMs: 5000 }, finished: true });
  assert.equal(bestEntry(key, 1).result.depth, 2);
});

test('repetition counts and unit state distinguish otherwise identical positions', () => {
  const game = createInitialGame();
  const differentCount = structuredClone(game);
  differentCount.positionCounts[Object.keys(differentCount.positionCounts)[0]]++;
  const differentUnit = structuredClone(game);
  differentUnit.board.a2.hp--;
  assert.notEqual(gameKey(game), gameKey(differentCount));
  assert.notEqual(gameKey(game), gameKey(differentUnit));
});

test('a completed one-line search is retained but cannot satisfy a wider request', () => {
  const game = createInitialGame();
  const key = `${gameKey(game)}-one-line`;
  const search = findTopActions(game, { maxDepth: 1, maxLines: 1 });
  assert.equal(search.lines.length, 1);
  addEntry(key, makeEntry(search, 1, { ...options, maxDepth: 1 }));
  assert.equal(hasSufficientEntry(key, { ...options, maxDepth: 1, maxLines: 5 }), false);
  const cached = bestEntry(key, 5);
  assert.deepEqual(cached.result.lines, search.lines);
  assert.equal(cached.result.lines.length, 1);
});

test('a smaller ranking cannot satisfy a larger request, while a wider one satisfies a smaller request', () => {
  const game = createInitialGame();
  game.board.a2.hp -= 2;
  const key = gameKey(game);
  const oneLine = { action: { kind: 'move', from: 'a2', to: 'a3' }, score: 0, principalVariation: [] };
  const completed = { ...result, lines: [oneLine], rankedLines: [oneLine] };
  addEntry(key, makeEntry(completed, 1, options));
  assert.equal(hasSufficientEntry(key, { ...options, maxLines: 10 }), false);
  const widerKey = `${key}-wider`;
  addEntry(widerKey, makeEntry(completed, 10, { ...options, maxLines: 10 }));
  assert.equal(hasSufficientEntry(widerKey, { ...options, maxLines: 5 }), true);
  const childKey = `${key}-child`;
  addEntry(childKey, makeEntry({ ...result, lines: [oneLine] }, 1));
  assert.equal(hasSufficientEntry(childKey, { ...options, maxLines: 2 }), false);
});

test('partial deeper lines are retained independently without changing the completed ranking', () => {
  const game = createInitialGame();
  const key = `${gameKey(game)}-partial`;
  const search = findTopActions(game, { maxDepth: 1, maxLines: 5 });
  addEntry(key, makeEntry(search, 5, { ...options, maxDepth: 1 }));
  const first = search.lines[0];
  const deeper = { ...first, score: first.score + 50 };
  addPartialLines(key, { depth: 2, lines: [deeper] });
  assert.deepEqual(bestEntry(key, 5).result.lines.slice(0, 5), search.lines);
  assert.equal(hasSufficientEntry(key, { ...options, maxDepth: 2, maxLines: 5 }), false);
  assert.deepEqual(partialForLine(key, first.action, 1, 3), { depth: 2, line: deeper });
  assert.equal(partialForLine(key, first.action, 2, 3), undefined);
  assert.equal(partialForLine(key, first.action, 1, 1), undefined);
  addPartialLines(key, { depth: 1, lines: [first] });
  assert.deepEqual(partialForLine(key, first.action, 1, 3), { depth: 2, line: deeper });
});

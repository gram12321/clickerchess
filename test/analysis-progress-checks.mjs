import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialGame } from '../src/game/rpg.ts';
import { findTopActions } from '../src/ai/analysis.ts';

test('worker streams individually completed moves without changing the last full ranking', async () => {
  const initial = createInitialGame();
  const game = { ...initial, board: { e1: initial.board.e1, e8: initial.board.e8, a2: initial.board.a2, h7: initial.board.h7, d2: initial.board.d1 }, positionCounts: {} };
  const shallow = findTopActions(game, { maxDepth: 1, maxLines: 5 });
  const messages = [];
  let finish;
  const complete = new Promise(resolve => { finish = resolve; });
  const mockWorker = { postMessage(message) { messages.push(structuredClone(message)); if (!message.progress) finish(); } };
  const previousSelf = globalThis.self;
  globalThis.self = mockWorker;
  try {
    await import('../src/ai/analysis.worker.ts');
    mockWorker.onmessage({ data: { game, maxDepth: 2, maxTimeMs: 10000, maxLines: 5, continueAfterTime: false } });
    await complete;
  } finally {
    if (previousSelf === undefined) delete globalThis.self;
    else globalThis.self = previousSelf;
  }
  const partial = messages.find(message => message.partialLines?.depth === 2);
  assert.ok(partial);
  assert.equal(partial.depth, 1);
  assert.deepEqual(partial.rankedLines, shallow.rankedLines);
  assert.equal(partial.partialLines.lines.length, 1);
  assert.deepEqual(partial.partialLines.lines[0].action, shallow.lines[0].action);
  assert.equal(messages.at(-1).depth, 2);
  assert.equal(messages.at(-1).partialLines, undefined);
});

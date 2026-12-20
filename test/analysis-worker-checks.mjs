import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialGame } from '../src/game/rpg.ts';
import { startAnalysis } from '../src/game-ui/analysisWorker.ts';

function fixture() {
  const game = createInitialGame();
  const worker = { onmessage: null, onerror: null, onmessageerror: null, terminated: 0, posted: null,
    terminate() { this.terminated++; }, postMessage(value) { this.posted = value; } };
  const completed = [];
  const cancel = startAnalysis(game, () => worker, value => completed.push(value));
  return { game, worker, completed, cancel };
}

test('analysis publishes once and terminates its worker', () => {
  const f = fixture();
  const result = { status: 'searched', depth: 1, nodes: 10, elapsedMs: 1, lines: [] };
  assert.equal(f.worker.posted, f.game);
  f.worker.onmessage({ data: result });
  f.worker.onmessage({ data: result });
  assert.deepEqual(f.completed, [{ status: 'ready', result }]);
  assert.equal(f.worker.terminated, 1);
});

test('closing or changing position ignores late worker replies', () => {
  const f = fixture();
  f.cancel();
  f.worker.onmessage({ data: { status: 'searched', lines: [] } });
  assert.deepEqual(f.completed, []);
  assert.equal(f.worker.terminated, 1);
});

test('worker and construction failures produce one error', () => {
  const f = fixture();
  let prevented = false;
  f.worker.onerror({ preventDefault() { prevented = true; } });
  f.worker.onmessageerror();
  assert.equal(prevented, true);
  assert.deepEqual(f.completed, [{ status: 'error' }]);
  const errors = [];
  startAnalysis(f.game, () => { throw new Error('unavailable'); }, value => errors.push(value));
  assert.deepEqual(errors, [{ status: 'error' }]);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { startAiTurn } from '../src/game-ui/aiTurn.ts';
import { createInitialGame, getLegalActions } from '../src/game/rpg.ts';

function fixture() {
  const game = { ...createInitialGame(), turn: 'black' };
  const worker = {
    onmessage: null, onerror: null, onmessageerror: null,
    terminated: 0, posted: null,
    terminate() { this.terminated++; },
    postMessage(value) { this.posted = value; },
  };
  const successes = [], failures = [];
  const cancel = startAiTurn(game, () => worker, next => successes.push(next), error => failures.push(error));
  return { game, worker, successes, failures, cancel };
}

test('a limited search commits one legal action and ignores duplicate replies', () => {
  const f = fixture();
  const action = getLegalActions(f.game)[0];
  assert.equal(f.worker.posted.game, f.game);
  assert.equal(f.worker.posted.maxDepth, 3);
  assert.equal(f.worker.posted.maxTimeMs, 3000);
  f.worker.onmessage({ data: { status: 'limited', action } });
  f.worker.onmessage({ data: { status: 'limited', action } });
  assert.equal(f.successes.length, 1);
  assert.equal(f.successes[0].turn, 'white');
  assert.equal(f.successes[0].history.length, f.game.history.length + 1);
  assert.deepEqual(f.failures, []);
  assert.equal(f.worker.terminated, 1);
});

test('cancellation discards a late response and terminates the worker', () => {
  const f = fixture();
  f.cancel();
  f.worker.onmessage({ data: { status: 'searched', action: getLegalActions(f.game)[0] } });
  assert.equal(f.worker.terminated, 1);
  assert.deepEqual(f.successes, []);
  assert.deepEqual(f.failures, []);
});

test('unsupported, missing, and illegal results fail without committing', () => {
  for (const [result, expected] of [
    [{ status: 'unsupported' }, 'unsupported'],
    [{ status: 'terminal' }, 'error'],
    [{ status: 'searched', action: { kind: 'move', from: 'a1', to: 'a8' } }, 'error'],
  ]) {
    const f = fixture();
    f.worker.onmessage({ data: result });
    assert.deepEqual(f.failures, [expected]);
    assert.deepEqual(f.successes, []);
    assert.equal(f.worker.terminated, 1);
  }
});

test('worker errors and creation failure are reported once', () => {
  const f = fixture();
  let prevented = false;
  f.worker.onerror({ preventDefault() { prevented = true; } });
  f.worker.onmessageerror();
  assert.equal(prevented, true);
  assert.deepEqual(f.failures, ['error']);
  assert.equal(f.worker.terminated, 1);
  const failures = [];
  startAiTurn(f.game, () => { throw new Error('unavailable'); }, () => assert.fail(), error => failures.push(error));
  assert.deepEqual(failures, ['error']);
});

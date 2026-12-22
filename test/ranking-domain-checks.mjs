import test from 'node:test';
import assert from 'node:assert/strict';
import { HUMAN_ID, NPCS, initialParticipants, createMatchRecord, getRecord, ratingDelta } from '../src/ranking/domain.ts';

test('rating changes are zero-sum and account for pre-match differences', () => {
  assert.equal(ratingDelta(1000, 1000, 1), 16);
  assert.equal(ratingDelta(1000, 1000, 0), -16);
  assert.equal(ratingDelta(1000, 1000, 0.5), 0);
  assert.equal(ratingDelta(1000, 1200, 1), 24);
  assert.equal(ratingDelta(1000, 1200, 0), -8);
  assert.equal(ratingDelta(1000, 1200, 0.5), 8);
  assert.equal(ratingDelta(1200, 1000, 0.5), -8);
});

test('record captures both sides and histories derive W-L-D from the same matches', () => {
  const start = { id: 'm1', white: { id: HUMAN_ID, name: 'Player', rating: 1000 }, black: { id: NPCS[0].id, name: NPCS[0].name, rating: 800 } };
  const match = createMatchRecord(start, 'black', '2026-01-01T00:00:00.000Z');
  assert.equal(match.whiteDelta, -24);
  assert.equal(match.blackDelta, 24);
  assert.deepEqual(getRecord(HUMAN_ID, [match]), { wins: 0, losses: 1, draws: 0 });
  assert.deepEqual(getRecord(NPCS[0].id, [match]), { wins: 1, losses: 0, draws: 0 });
  assert.equal(initialParticipants().find(person => person.id === HUMAN_ID).rating, 1000);
  assert.equal(initialParticipants().length, NPCS.length + 1);
});

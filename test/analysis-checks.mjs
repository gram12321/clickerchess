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

test('completed root moves stream exact deeper lines in preferred order before the iteration finishes', () => {
  const game = position({ e1: unit('e1'), e8: unit('e8'), a2: unit('a2'), h7: unit('h7'), d2: unit('d1') });
  const shallow = findTopActions(game, { maxDepth: 1 });
  const deep = findTopActions(game, { maxDepth: 2, maxNodes: 200000 });
  const allDeep = findTopActions(game, { maxDepth: 2, maxLines: 100, maxNodes: 200000 });
  const events = [];
  findTopActions(game, { maxDepth: 2, startDepth: 2, maxNodes: 200000,
    preferredActions: shallow.rankedLines.map(line => line.action),
    onPartial: partial => events.push(structuredClone(partial)) });
  assert.ok(events.length >= 1);
  assert.deepEqual(events[0].lines[0].action, shallow.lines[0].action);
  assert.equal(events[0].depth, 2);
  assert.equal(events.at(-1).lines.length, 1);
  assert.deepEqual(events.at(-1).lines[0], deep.rankedLines[0]);
  for (const event of events) for (const line of event.lines) {
    assert.deepEqual(line, allDeep.rankedLines.find(candidate => key(candidate.action) === key(line.action)));
  }
});

test('an interrupted depth retains both the complete ranking and completed individual moves', () => {
  const game = position({ e1: unit('e1'), e8: unit('e8'), a2: unit('a2'), h7: unit('h7'), d2: unit('d1') });
  const shallow = findTopActions(game, { maxDepth: 1 });
  const deep = findTopActions(game, { maxDepth: 2, maxNodes: 200000 });
  const limited = findTopActions(game, { maxDepth: 2, maxNodes: Math.floor((shallow.nodes + deep.nodes) / 2) });
  assert.equal(limited.status, 'limited');
  assert.equal(limited.depth, 1);
  assert.deepEqual(limited.rankedLines, shallow.rankedLines);
  assert.equal(limited.partialLines.depth, 2);
  assert.ok(limited.partialLines.lines.length > 0);
  assert.ok(limited.partialLines.lines.length <= 1);
  for (const line of limited.partialLines.lines) {
    assert.ok(getLegalActions(game).some(action => key(action) === key(line.action)));
    assert.equal(line.principalVariation[0] && key(line.principalVariation[0]), key(line.action));
  }
});

test('one-line analysis returns the exact best line using fewer nodes than ten lines', () => {
  const game = position({ e1: unit('e1'), e8: unit('e8'), a2: unit('a2'), h7: unit('h7'), d2: unit('d1') });
  const many = findTopActions(game, { maxDepth: 3, maxLines: 10, maxNodes: 200000 });
  const one = findTopActions(game, { maxDepth: 3, maxLines: 1, maxNodes: 200000 });
  assert.equal(one.depth, 3);
  assert.equal(many.depth, 3);
  assert.equal(one.lines.length, 1);
  assert.equal(one.rankedLines.length, 1);
  assert.deepEqual(one.lines, many.lines.slice(0, 1));
  assert.ok(one.nodes < many.nodes, `one line used ${one.nodes} nodes, ten used ${many.nodes}`);
});

test('top lines are distinct, legal, deterministic and ranked by exact minimax scores', () => {
  const game = position({ e1: unit('e1'), e8: unit('e8'), a2: unit('a2'), h7: unit('h7'), d2: unit('d1') });
  const original = structuredClone(game);
  const result = findTopActions(game, { maxDepth: 2, maxLines: 3 });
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
  const again = findTopActions(game, { maxDepth: 2, maxLines: 3 });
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
  assert.deepEqual(limited.rankedLines, shallow.rankedLines);
  const none = findTopActions(game, { maxNodes: 0 });
  assert.equal(none.status, 'limited');
  assert.equal(none.depth, 0);
  assert.deepEqual(none.lines, []);
  assert.equal(none.rankedLines, undefined);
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
  const chanceProgress = [];
  const chance = findTopActions(chanceGame, { maxDepth: 1, maxLines: 20, onPartial: partial => chanceProgress.push(partial) });
  const ranged = chance.lines.find(line => line.action.kind === 'ranged' && line.action.to === 'e3');
  assert.ok(ranged);
  const evaded = applyAction(chanceGame, ranged.action, () => 0);
  assert.equal(ranged.score, 0.1 * evaluatePosition(evaded, 'white') + 0.9 * (WIN_SCORE - 1));
  assert.deepEqual(chanceProgress.at(-1).lines.find(line => key(line.action) === key(ranged.action)), ranged);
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

test('AI and analysis agree at equal depths in the reported position', () => {
  let game = createInitialGame();
  for (const [from, to] of [['e2', 'e3'], ['e7', 'e6'], ['d1', 'g4'], ['d8', 'e7'], ['g4', 'g7']]) {
    const action = getLegalActions(game).find(candidate => candidate.from === from && candidate.to === to);
    assert.ok(action);
    game = applyAction(game, action, () => 1);
  }
  for (const depth of [2, 3]) {
    const ai = findBestAction(game, { maxDepth: depth, maxNodes: 500000 });
    const analysis = findTopActions(game, { maxDepth: depth, maxLines: 2, maxNodes: 500000, maxTimeMs: 120000 });
    assert.equal(ai.depth, depth);
    assert.equal(analysis.depth, depth);
    assert.deepEqual(ai.action, analysis.lines[0].action);
    assert.equal(ai.score, analysis.lines[0].score);
  }
});

test('reusable successors agree with independent searches, including chance outcomes', () => {
  const game = position({ a1: unit('e1'), h8: unit('e8'), e2: unit('d1'), e4: unit('a7', { evade: true, hp: 1000, maxHp: 1000 }) });
  const result = findTopActions(game, { maxDepth: 2, maxLines: 20, maxNodes: 200000 });
  assert.equal(result.depth, 2);
  const ranged = getLegalActions(game).find(action => action.kind === 'ranged' && action.to === 'e4');
  assert.ok(ranged);
  for (const roll of [0, 1]) {
    const successor = applyAction(game, ranged, () => roll);
    const entry = result.children.find(child => JSON.stringify(child.game) === JSON.stringify(successor));
    assert.ok(entry, `missing successor for roll ${roll}`);
    const fresh = findTopActions(successor, { maxDepth: 1 });
    assert.deepEqual(entry.result.lines, fresh.lines);
  }
  for (const child of result.children) {
    const fresh = findTopActions(child.game, { maxDepth: child.result.depth });
    assert.deepEqual(child.result.lines, fresh.lines);
  }
});

test('successors with visited wins are not reused with root-relative mate distances', () => {
  const game = position({ e1: unit('e1', { hp: 100 }), e2: unit('e8', { hp: 100 }), h7: unit('h7'), a3: unit('d1') }, { turn: 'black' });
  const result = findTopActions(game, { maxDepth: 2, maxNodes: 200000 });
  const kingMove = getLegalActions(game).find(action => action.from === 'e2' && action.to === 'f2' && action.kind === 'move');
  assert.ok(kingMove);
  const afterMove = apply(game, kingMove);
  const winningReply = findTopActions(afterMove, { maxDepth: 1 });
  assert.ok(winningReply.lines[0].score >= WIN_SCORE - 1);
  assert.ok(!result.children.some(child => JSON.stringify(child.game) === JSON.stringify(afterMove)));
  for (const child of result.children) {
    const fresh = findTopActions(child.game, { maxDepth: child.result.depth });
    assert.deepEqual(child.result.lines, fresh.lines);
  }
});

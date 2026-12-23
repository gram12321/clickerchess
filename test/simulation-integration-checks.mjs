import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultSetup, createInitialGame } from '../src/game/setup.ts';
import { applyAction, getLegalActions } from '../src/game/rpg.ts';
import { NPCS, ratingDelta } from '../src/ranking/domain.ts';
import { runExperiment, runSweep } from '../src/simulation/experiment.ts';
import { createScenario } from '../src/simulation/scenarios.ts';

function config() {
  return {
    npcIds: [NPCS[0].id, NPCS[1].id],
    gamesPerColor: 1,
    includeSelfPlay: false,
    seed: 42,
    maxPlies: 4,
    maxNodes: 1,
    openingPlies: 4,
    baseline: defaultSetup(),
    variant: defaultSetup(),
  };
}

test('paired tournaments reproduce games without global randomness or mutating input', () => {
  const settings = config();
  const before = structuredClone(settings);
  const progress = [];
  const originalRandom = Math.random;
  try {
    Math.random = () => { throw new Error('simulation used global randomness'); };
    const first = runExperiment(settings, value => progress.push(value));
    const second = runExperiment(settings);
    assert.deepEqual(first, second);
    assert.deepEqual(settings, before);
    assert.equal(first.baseline.matches.length, 2);
    assert.equal(first.variant.matches.length, 2);
    assert.deepEqual(progress.at(-1), { completed: 4, total: 4 });
    assert.equal(first.comparison.pairedMatches, 2);
    assert.equal(first.comparison.firstActionChanges, 0);
    assert.equal(first.comparison.anyActionChanges, 0);
    for (let index = 0; index < 2; index += 1) {
      const baseline = first.baseline.matches[index];
      const variant = first.variant.matches[index];
      assert.deepEqual(baseline, variant);
      assert.equal(baseline.result, 'unfinished');
      assert.equal(baseline.termination, 'max-plies');
      assert.equal(baseline.game.history.length, 4);
      let replay = createInitialGame(baseline.spec.setup);
      for (const action of baseline.game.history) {
        assert.ok(getLegalActions(replay).some(legal => legal.kind === action.kind && legal.from === action.from && legal.to === action.to && legal.promotion === action.promotion));
        replay = applyAction(replay, action, () => { throw new Error('unexpected random attack in opening replay'); });
      }
      assert.deepEqual(replay, baseline.game);
    }
    const [firstGame, returnGame] = first.baseline.matches;
    assert.equal(firstGame.spec.whiteNpcId, returnGame.spec.blackNpcId);
    assert.equal(firstGame.spec.blackNpcId, returnGame.spec.whiteNpcId);
    assert.equal(first.baseline.draws, 0);
    assert.equal(first.baseline.unfinished, 2);
    assert.ok(first.baseline.ratings.every(rating => rating.games === 0));
  } finally {
    Math.random = originalRandom;
  }
});

test('existing setup upgrades change the variant while baseline games remain unchanged', () => {
  const settings = config();
  settings.openingPlies = 0;
  settings.maxPlies = 1;
  settings.variant.white.stats.pawn.hp = 5;
  settings.variant.white.bishopRanged = true;
  const report = runExperiment(settings);
  for (const match of report.baseline.matches) {
    const whitePawn = Object.values(match.game.board).find(unit => unit?.id === 'white-a2');
    assert.equal(whitePawn.maxHp, 100);
    assert.equal(match.game.setup.white.bishopRanged, false);
  }
  for (const match of report.variant.matches) {
    const whitePawn = Object.values(match.game.board).find(unit => unit?.id === 'white-a2');
    assert.equal(whitePawn.maxHp, 150);
    assert.equal(match.game.setup.white.bishopRanged, true);
    assert.equal(match.search.calls, 1);
    assert.equal(match.search.fallbackTurns, 1);
  }
});

test('curated positions reuse existing ability and promotion rules with scenario setup', () => {
  const baseline = defaultSetup();
  const upgraded = defaultSetup();
  upgraded.white.bishopRanged = true;
  upgraded.white.stats.queen.hp = 5;
  const normal = createScenario('bishop-pressure', baseline);
  const ranged = createScenario('bishop-pressure', upgraded);
  const bishopRanged = action => action.from === 'c4' && action.to === 'e6' && action.kind === 'ranged';
  assert.equal(getLegalActions(normal).some(bishopRanged), false);
  assert.equal(getLegalActions(ranged).some(bishopRanged), true);

  const race = createScenario('pawn-race', upgraded);
  const promotion = getLegalActions(race).find(action => action.promotion === 'queen');
  assert.ok(promotion, 'the curated pawn race must expose a legal queen promotion');
  const after = applyAction(race, promotion);
  assert.equal(after.board[promotion.to].type, 'queen');
  assert.equal(after.board[promotion.to].maxHp, 550);
});

test('parameter sweeps retain paired seeds, selected scenario, and per-NPC statistics', () => {
  const experiment = config();
  experiment.scenario = 'bishop-pressure';
  experiment.maxPlies = 2;
  experiment.openingPlies = 0;
  experiment.maxNodes = 1;
  const target = { side: 'both', piece: 'pawn', stat: 'hp', levels: [0, 5] };
  const sweep = { experiment, target };
  const original = structuredClone(sweep);
  const progress = [];
  const result = runSweep(sweep, value => progress.push(value));
  assert.deepEqual(sweep, original);
  assert.deepEqual(result.results.map(item => item.level), [0, 5]);
  assert.deepEqual(progress.at(-1), { completed: 8, total: 8 });
  const [zero, five] = result.results.map(item => item.report);
  assert.deepEqual(zero.baseline, five.baseline);
  for (const [index, match] of five.variant.matches.entries()) {
    assert.equal(match.spec.scenario, 'bishop-pressure');
    assert.equal(match.spec.seed, five.baseline.matches[index].spec.seed);
    assert.equal(match.spec.setup.white.stats.pawn.hp, 5);
    assert.equal(match.spec.setup.black.stats.pawn.hp, 5);
    assert.equal(match.search.byColor.white.calls, 1);
    assert.equal(match.search.byColor.black.calls, 1);
  }
  for (const npc of five.variant.npcs) {
    assert.equal(npc.seats, 2);
    assert.equal(npc.search.calls, 2);
    const actions = Object.values(npc.pieces).reduce((sum, stats) => sum + stats.actions, 0);
    assert.equal(actions, 2);
  }
});

test('completed engine draws contribute to isolated offline ratings, not capped-game counts', () => {
  const settings = config();
  settings.maxNodes = 0;
  settings.maxPlies = 60;
  settings.openingPlies = 0;
  const report = runExperiment(settings);
  assert.equal(report.baseline.draws, 2);
  assert.equal(report.baseline.unfinished, 0);
  assert.ok(report.baseline.matches.every(match => match.result === 'draw' && match.termination === 'rules-draw'));
  let first = NPCS[0].initialRating;
  let second = NPCS[1].initialRating;
  const firstDelta = ratingDelta(first, second, 0.5);
  first += firstDelta;
  second -= firstDelta;
  const secondDelta = ratingDelta(second, first, 0.5);
  second += secondDelta;
  first -= secondDelta;
  assert.deepEqual(report.baseline.ratings.map(item => [item.rating, item.games, item.draws]), [[first, 2, 2], [second, 2, 2]]);
  assert.equal(report.comparison.completedPairs, 2);
  assert.equal(report.comparison.averagePlyDifference, 0);
});

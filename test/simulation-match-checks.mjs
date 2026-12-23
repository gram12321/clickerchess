// Run with a Node version that supports TypeScript type stripping:
// node --test test/simulation-match-checks.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { applyAction, createInitialGame, defaultSetup, getLegalActions } from '../src/game/rpg.ts';
import { findBestAction } from '../src/ai/search.ts';
import { positionKey } from '../src/game/position.ts';
import { NPCS } from '../src/ranking/domain.ts';
import { runMatch } from '../src/simulation/match.ts';
import { createScenario, SCENARIOS } from '../src/simulation/scenarios.ts';

const makeSpec = (overrides = {}) => ({
  whiteNpcId: NPCS[0].id,
  blackNpcId: NPCS[0].id,
  setup: defaultSetup(),
  seed: 0,
  maxPlies: 3,
  maxNodes: 0,
  openingPlies: 1,
  ...overrides,
});

const actionKey = ({ kind, from, to, promotion }) => `${kind}\u0000${from}\u0000${to}\u0000${promotion ?? ''}`;
const searchFields = ['calls', 'nodes', 'completedDepthTotal', 'limitedTurns', 'resignationCheckLimitedTurns', 'fallbackTurns'];

function setupWithStochasticUpgrades() {
  const setup = defaultSetup();
  setup.white.knightDoubleDamage = true;
  setup.black.knightDoubleDamage = true;
  setup.white.kingEvade = true;
  setup.black.kingEvade = true;
  for (const color of ['white', 'black']) {
    for (const [piece, baseHp] of Object.entries({ pawn: 100, knight: 300, bishop: 500, rook: 600, queen: 500, king: 800 })) {
      setup[color].stats[piece].hp = (9900 - baseHp) / 10;
    }
  }
  return setup;
}

function assertScenarioGame(game) {
  assert.equal(game.turn, 'white');
  assert.equal(game.status, 'playing');
  assert.equal(game.history.length, 0);
  assert.equal(Object.keys(game.positionCounts).length, 1);
  assert.equal(game.positionCounts[positionKey(game)], 1);
  for (const color of ['white', 'black']) {
    assert.ok(Object.values(game.board).some(unit => unit?.color === color && unit.type === 'king'));
  }
  assert.ok(getLegalActions(game).length > 0);
}

function assertAggregateSearch(search) {
  for (const field of searchFields) {
    assert.equal(search[field], search.byColor.white[field] + search.byColor.black[field]);
  }
}

test('seed zero reproduces the complete match and records fallback diagnostics', () => {
  const spec = makeSpec();
  const before = structuredClone(spec.setup);
  const first = runMatch(spec);
  const second = runMatch(spec);

  assert.deepEqual(first, second);
  assert.deepEqual(spec.setup, before);
  assert.equal(first.spec.seed, 0);
  assert.equal(first.game.history.length, 3);
  assert.deepEqual(first.search, {
    calls: 2,
    nodes: 0,
    completedDepthTotal: 0,
    limitedTurns: 2,
    resignationCheckLimitedTurns: 0,
    fallbackTurns: 2,
    byColor: {
      white: { calls: 1, nodes: 0, completedDepthTotal: 0, limitedTurns: 1, resignationCheckLimitedTurns: 0, fallbackTurns: 1 },
      black: { calls: 1, nodes: 0, completedDepthTotal: 0, limitedTurns: 1, resignationCheckLimitedTurns: 0, fallbackTurns: 1 },
    },
  });
  assertAggregateSearch(first.search);
  assert.equal(first.spec.scenario, 'starting-position');
  assert.equal(first.result, 'unfinished');
  assert.equal(first.termination, 'max-plies');
});

test('node limits count completed depth separately from depth-zero fallbacks', () => {
  const match = runMatch(makeSpec({ maxPlies: 1, maxNodes: 25, openingPlies: 0 }));

  assert.deepEqual(match.search, {
    calls: 1,
    nodes: 25,
    completedDepthTotal: 1,
    limitedTurns: 1,
    resignationCheckLimitedTurns: 0,
    fallbackTurns: 0,
    byColor: {
      white: { calls: 1, nodes: 25, completedDepthTotal: 1, limitedTurns: 1, resignationCheckLimitedTurns: 0, fallbackTurns: 0 },
      black: { calls: 0, nodes: 0, completedDepthTotal: 0, limitedTurns: 0, resignationCheckLimitedTurns: 0, fallbackTurns: 0 },
    },
  });
  assertAggregateSearch(match.search);
});

test('different seeds diversify optional openings while retaining legal actions', () => {
  const first = runMatch(makeSpec({ seed: 1, maxPlies: 4, openingPlies: 4 }));
  const second = runMatch(makeSpec({ seed: 2, maxPlies: 4, openingPlies: 4 }));
  const firstActions = first.game.history.map(actionKey);
  const secondActions = second.game.history.map(actionKey);

  assert.notDeepEqual(firstActions, secondActions);
  assert.equal(first.search.calls, 0);
  assert.equal(second.search.calls, 0);
  assert.equal(first.game.history.length, 4);
  assert.equal(second.game.history.length, 4);
});

test('the ply cap returns an unfinished match rather than a draw', () => {
  const match = runMatch(makeSpec({ maxPlies: 1, openingPlies: 1 }));

  assert.equal(match.result, 'unfinished');
  assert.equal(match.termination, 'max-plies');
  assert.equal(match.game.status, 'playing');
  assert.equal(match.game.history.length, 1);
  assert.equal(match.search.calls, 0);
});

test('every recorded move is legal and replays through the real game engine', () => {
  const spec = makeSpec({ seed: 47, maxPlies: 5, maxNodes: 2, openingPlies: 1 });
  const match = runMatch(spec);
  let replay = createInitialGame(spec.setup);

  for (const record of match.game.history) {
    const legal = getLegalActions(replay);
    assert.ok(legal.some(action => actionKey(action) === actionKey(record)));
    replay = applyAction(replay, record, () => {
      throw new Error('default setup should not use stochastic combat outcomes');
    });
  }

  assert.deepEqual(replay, match.game);
  assert.ok(match.search.nodes <= match.search.calls * spec.maxNodes);
  assert.ok(match.game.history.length <= spec.maxPlies);
});

test('seeded combat outcomes are reproducible when stochastic upgrades are enabled', () => {
  const spec = makeSpec({ setup: setupWithStochasticUpgrades(), seed: 2, maxPlies: 100, maxNodes: 0, openingPlies: 100 });
  const first = runMatch(spec);
  const second = runMatch(spec);
  const stochasticOutcome = first.game.history.some(record =>
    record.events.some(event => event.type === 'evade' || (
      record.kind === 'melee' && record.actor === 'knight' &&
      event.type === 'damage' && event.amount === 400
    )),
  );

  assert.ok(stochasticOutcome, 'the seeded opening should exercise an existing stochastic combat outcome');
  assert.deepEqual(first, second);
});

test('opening draws do not shift independent seeded combat outcomes', () => {
  const spec = makeSpec({
    setup: setupWithStochasticUpgrades(),
    seed: 14,
    maxPlies: 25,
    maxNodes: 0,
    openingPlies: 24,
  });
  const searchMove = runMatch(spec);
  const openingMove = runMatch({ ...spec, openingPlies: 25 });

  assert.equal(searchMove.search.calls, 1);
  assert.equal(openingMove.search.calls, 0);
  assert.deepEqual(searchMove.game, openingMove.game);
  const finalEvents = searchMove.game.history.at(-1).events;
  assert.ok(finalEvents.some(event => event.type === 'damage' && event.amount === 400));
});

test('invalid NPCs, numeric limits, and malformed setups fail clearly', () => {
  assert.throws(() => runMatch(makeSpec({ whiteNpcId: 'unknown-npc' })), /whiteNpcId/i);
  assert.throws(() => runMatch(makeSpec({ seed: 0.5 })), /seed/i);
  assert.throws(() => runMatch(makeSpec({ maxNodes: -1 })), /maxNodes/i);
  assert.throws(() => runMatch(makeSpec({ maxPlies: 2, openingPlies: 3 })), /openingPlies/i);
  assert.throws(() => runMatch(makeSpec({ scenario: 'unknown-scenario' })), /scenario/i);
  assert.throws(() => createScenario('unknown-scenario', defaultSetup()), /scenario/i);

  const setup = defaultSetup();
  setup.white.stats.pawn.hp = -1;
  assert.throws(() => runMatch(makeSpec({ setup })), /setup\.white\.stats\.pawn\.hp/i);
});

test('scenario metadata and omitted scenario normalize to the existing start', () => {
  assert.deepEqual(SCENARIOS.map(({ id }) => id), ['starting-position', 'bishop-pressure', 'pawn-race']);
  assert.ok(SCENARIOS.every(scenario => scenario.label.length > 0 && scenario.description.length > 0));

  const game = createScenario('starting-position', defaultSetup());
  assertScenarioGame(game);
  const match = runMatch(makeSpec({ maxPlies: 0, openingPlies: 0 }));
  assert.equal(match.spec.scenario, 'starting-position');
  assert.equal(match.game.history.length, 0);
  assert.deepEqual(match.game, game);
});

test('bishop pressure exposes the existing ranged upgrade at distance two', () => {
  const baseline = defaultSetup();
  const upgraded = defaultSetup();
  upgraded.white.bishopRanged = true;

  const normal = createScenario('bishop-pressure', baseline);
  const ranged = createScenario('bishop-pressure', upgraded);
  assertScenarioGame(normal);
  assertScenarioGame(ranged);
  assert.equal(ranged.board.c4.type, 'bishop');
  assert.equal(ranged.board.e6.type, 'rook');
  assert.equal(ranged.board.e6.color, 'black');
  const bishopRanged = action => action.from === 'c4' && action.to === 'e6' && action.kind === 'ranged';
  assert.equal(getLegalActions(normal).some(bishopRanged), false);
  assert.equal(getLegalActions(ranged).some(bishopRanged), true);

  const spec = makeSpec({ setup: upgraded, scenario: 'bishop-pressure', maxPlies: 2, openingPlies: 2, seed: 27 });
  const first = runMatch(spec);
  const second = runMatch(spec);
  assert.deepEqual(first, second);
  assert.equal(first.spec.scenario, 'bishop-pressure');
});

test('pawn race permits immediate promotion with the setup-upgraded promoted unit', () => {
  const setup = defaultSetup();
  setup.white.stats.queen.hp = 5;
  setup.white.stats.queen.melee = 3;
  setup.white.stats.queen.ranged = 2;
  setup.white.stats.queen.range = 1;
  const game = createScenario('pawn-race', setup);
  assertScenarioGame(game);
  assert.equal(game.board.a7.type, 'pawn');
  assert.equal(game.board.h2.type, 'pawn');

  const promotion = getLegalActions(game).find(action =>
    action.from === 'a7' && action.to === 'a8' && action.promotion === 'queen',
  );
  assert.ok(promotion, 'White must be able to promote on its first move');
  const after = applyAction(game, promotion, () => {
    throw new Error('promotion should not use stochastic combat outcomes');
  });
  assert.equal(after.board.a8.type, 'queen');
  assert.equal(after.board.a8.maxHp, 550);
  assert.equal(after.board.a8.hp, 550);
  assert.equal(after.board.a8.damage, 330);
  assert.equal(after.board.a8.rangedDamage, 120);
  assert.equal(after.board.a8.range, 3);
  assert.ok(getLegalActions(after).some(action =>
    action.from === 'h2' && action.to === 'h1' && action.promotion === 'queen',
  ));
});

test('reports a node-limited resignation check separately from completed search depth', () => {
  const setup = defaultSetup();
  const position = createScenario('bishop-pressure', setup);
  const constrained = findBestAction(position, { maxDepth: 2, maxNodes: 60 });
  const unrestricted = findBestAction(position, { maxDepth: 2, maxNodes: 300 });
  assert.equal(constrained.depth, 2);
  assert.equal(constrained.status, 'searched');
  assert.equal(constrained.resignationCheckLimited, true);
  assert.equal(unrestricted.resignationCheckLimited, undefined);
  assert.ok(unrestricted.nodes < 300);
  const match = runMatch(makeSpec({ scenario: 'bishop-pressure', setup, maxPlies: 1, maxNodes: 60, openingPlies: 0 }));
  assert.equal(match.search.limitedTurns, 0);
  assert.equal(match.search.resignationCheckLimitedTurns, 1);
  assert.equal(match.search.byColor.white.resignationCheckLimitedTurns, 1);
  assert.equal(match.search.byColor.black.resignationCheckLimitedTurns, 0);
});

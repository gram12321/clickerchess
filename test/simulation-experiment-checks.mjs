import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { createInitialGame, defaultSetup } from '../src/game/setup.ts';
import {
  EVADE_CHANCE,
  KNIGHT_DOUBLE_DAMAGE_CHANCE,
  MAX_STAT,
  PIECE_STATS,
  RANGED_DAMAGE,
  RANGED_RANGE,
  REPETITION_DRAW_COUNT,
  STAT_SCALE,
  STAT_STEP,
} from '../src/game/rules.ts';
import { NPCS, ratingDelta } from '../src/ranking/domain.ts';
import { runExperiment, runExperimentWithMatchRunner, runSweep } from '../src/simulation/experiment.ts';

const npcA = NPCS[0].id;
const npcB = NPCS[1].id;

function makeConfig(overrides = {}) {
  const baseline = defaultSetup();
  const variant = defaultSetup();
  variant.white.knightDoubleDamage = true;
  variant.black.knightDoubleDamage = true;
  return {
    npcIds: [npcA, npcB],
    gamesPerColor: 1,
    includeSelfPlay: false,
    seed: 70,
    maxPlies: 8,
    maxNodes: 20,
    openingPlies: 0,
    baseline,
    variant,
    ...overrides,
  };
}

function makeMatch(spec, result, history = []) {
  const game = createInitialGame(spec.setup);
  game.history = history;
  game.status = result === 'unfinished' ? 'playing' : result === 'draw' ? 'draw' : 'won';
  game.winner = result === 'white' || result === 'black' ? result : undefined;
  game.endReason = result === 'unfinished' ? undefined
    : result === 'draw' ? undefined : 'king-defeated';
  const byColor = {
    white: { calls: 1, nodes: 3, completedDepthTotal: 1, limitedTurns: 0, resignationCheckLimitedTurns: 1, fallbackTurns: 0 },
    black: { calls: 2, nodes: 5, completedDepthTotal: 2, limitedTurns: 1, resignationCheckLimitedTurns: 0, fallbackTurns: 1 },
  };
  return {
    spec,
    result,
    termination: result === 'unfinished' ? 'max-plies'
      : result === 'draw' ? 'rules-draw' : 'king-defeated',
    game,
    search: {
      calls: byColor.white.calls + byColor.black.calls,
      nodes: byColor.white.nodes + byColor.black.nodes,
      completedDepthTotal: byColor.white.completedDepthTotal + byColor.black.completedDepthTotal,
      limitedTurns: byColor.white.limitedTurns + byColor.black.limitedTurns,
      resignationCheckLimitedTurns: byColor.white.resignationCheckLimitedTurns + byColor.black.resignationCheckLimitedTurns,
      fallbackTurns: byColor.white.fallbackTurns + byColor.black.fallbackTurns,
      byColor,
    },
  };
}

function action(kind, from, to, actor, color, events = [], promotion) {
  return {
    kind, from, to, actor, color, description: `${color} ${kind}`,
    events,
    ...(promotion ? { promotion } : {}),
  };
}

function fixtureHistory(spec) {
  const game = createInitialGame(spec.setup);
  const whiteRook = game.board.a1;
  const blackRook = game.board.a8;
  const whiteKing = game.board.e1;
  const whiteCastleRook = game.board.h1;
  const blackPawn = game.board.a7;
  const blackQueen = game.board.d8;
  const variant = spec.setup.white.knightDoubleDamage;
  const history = [
    action('melee', 'a1', variant ? 'a7' : 'a8', 'rook', 'white', [
      { type: 'damage', square: 'a8', amount: blackRook.hp, unit: { ...blackRook, hp: 0 } },
      { type: 'defeat', square: 'a8', unit: blackRook },
      { type: 'move', from: 'a1', to: 'a8', unit: whiteRook },
    ]),
    action('castle', 'e1', 'g1', 'king', 'white', [
      { type: 'move', from: 'e1', to: 'g1', unit: whiteKing },
      { type: 'move', from: 'h1', to: 'f1', unit: whiteCastleRook },
    ]),
    action('move', 'a7', 'a8', 'pawn', 'black', [
      { type: 'move', from: 'a7', to: 'a8', unit: blackPawn },
      { type: 'promotion', square: 'a8', unit: blackQueen },
    ], 'queen'),
    action('ranged', 'd1', 'd8', 'queen', 'white', [
      { type: 'damage', square: 'd8', amount: 123, unit: { ...blackQueen, hp: blackQueen.hp - 123 } },
    ]),
    action('enPassant', 'e5', 'd6', 'pawn', 'black', [
      { type: 'damage', square: 'd5', amount: 40, unit: { ...blackPawn, hp: blackPawn.hp - 40 } },
    ]),
  ];
  return variant ? history.slice(0, -1) : history;
}

test('pairs both color orders with shared seeds and reports each completed simulation', () => {
  const config = makeConfig({
    npcIds: [npcA, npcB, NPCS[2].id],
    gamesPerColor: 2,
    includeSelfPlay: true,
  });
  const calls = [];
  const progress = [];
  const run = spec => {
    calls.push(spec);
    return makeMatch(spec, 'unfinished');
  };
  const report = runExperimentWithMatchRunner(config, run, value => progress.push(value));

  const pairedMatches = 3 * 2 * config.gamesPerColor + config.npcIds.length * config.gamesPerColor;
  assert.equal(report.comparison.pairedMatches, pairedMatches);
  assert.equal(report.baseline.matches.length, pairedMatches);
  assert.equal(report.variant.matches.length, pairedMatches);
  assert.equal(calls.length, pairedMatches * 2);
  assert.deepEqual(progress, Array.from({ length: calls.length }, (_, index) => ({
    completed: index + 1,
    total: calls.length,
  })));

  for (let index = 0; index < pairedMatches; index++) {
    const baseline = report.baseline.matches[index].spec;
    const variant = report.variant.matches[index].spec;
    assert.equal(baseline.whiteNpcId, variant.whiteNpcId);
    assert.equal(baseline.blackNpcId, variant.blackNpcId);
    assert.equal(baseline.seed, variant.seed);
    assert.equal(baseline.maxPlies, variant.maxPlies);
    assert.equal(baseline.maxNodes, variant.maxNodes);
    assert.equal(baseline.openingPlies, variant.openingPlies);
    assert.deepEqual(baseline.setup, config.baseline);
    assert.deepEqual(variant.setup, config.variant);
  }

  for (let index = 0; index < 3 * 2 * config.gamesPerColor; index += 2) {
    const whiteFirst = report.baseline.matches[index].spec;
    const blackFirst = report.baseline.matches[index + 1].spec;
    assert.equal(whiteFirst.whiteNpcId, blackFirst.blackNpcId);
    assert.equal(whiteFirst.blackNpcId, blackFirst.whiteNpcId);
    assert.equal(whiteFirst.seed, blackFirst.seed);
    assert.deepEqual(whiteFirst.setup, config.baseline);
    assert.deepEqual(blackFirst.setup, config.baseline);
  }
  assert.ok(report.baseline.matches.slice(3 * 2 * config.gamesPerColor).every(match =>
    match.spec.whiteNpcId === match.spec.blackNpcId));
});

test('aggregates recorded actions, fixed-point damage, kills, deaths and promotions', () => {
  const config = makeConfig();
  const report = runExperimentWithMatchRunner(config, spec =>
    makeMatch(spec, 'unfinished', fixtureHistory(spec)));
  const pieces = report.baseline.pieces;

  assert.deepEqual(pieces.white.rook, {
    actions: 2, moves: 0, meleeAttacks: 2, rangedAttacks: 0,
    damageDealt: 1200, kills: 2, deaths: 0, promotions: 0,
  });
  assert.equal(pieces.black.rook.deaths, 2);
  assert.equal(pieces.white.king.moves, 2);
  assert.equal(pieces.white.rook.moves, 0);
  assert.equal(pieces.black.pawn.actions, 4);
  assert.equal(pieces.black.pawn.moves, 2);
  assert.equal(pieces.black.pawn.meleeAttacks, 2);
  assert.equal(pieces.black.pawn.promotions, 2);
  assert.equal(pieces.black.pawn.damageDealt, 80);
  assert.equal(pieces.white.queen.rangedAttacks, 2);
  assert.equal(pieces.white.queen.damageDealt, 246);
  assert.equal(report.baseline.unfinished, 2);
  assert.equal(report.baseline.draws, 0);
  assert.equal(report.baseline.averagePlies, null);
});

test('normalizes scenarios and aggregates unfinished seats, pieces and search per NPC', () => {
  const config = makeConfig();
  const original = structuredClone(config);
  const seen = [];
  const report = runExperimentWithMatchRunner(config, spec => {
    seen.push(spec.scenario);
    return makeMatch(spec, 'unfinished', fixtureHistory(spec));
  });

  assert.equal(report.config.scenario, 'starting-position');
  assert.deepEqual(seen, [
    'starting-position', 'starting-position', 'starting-position', 'starting-position',
  ]);
  assert.deepEqual(config, original);
  assert.deepEqual(report.metadata.npcProfiles, NPCS.slice(0, 2).map(npc => ({
    npcId: npc.id,
    name: npc.name,
    initialRating: npc.initialRating,
    maxDepth: npc.aiOptions.maxDepth,
    liveMaxTimeMs: npc.aiOptions.maxTimeMs,
  })));
  assert.deepEqual(report.metadata.ruleParameters.pieceStats, PIECE_STATS);
  assert.deepEqual(report.metadata.ruleParameters, {
    pieceStats: PIECE_STATS,
    statScale: STAT_SCALE,
    statStep: STAT_STEP,
    maxStat: MAX_STAT,
    rangedDamage: RANGED_DAMAGE,
    rangedRange: RANGED_RANGE,
    evadeChance: EVADE_CHANCE,
    knightDoubleDamageChance: KNIGHT_DOUBLE_DAMAGE_CHANCE,
    repetitionDrawCount: REPETITION_DRAW_COUNT,
  });
  assert.notStrictEqual(report.metadata.npcProfiles[0], NPCS[0]);
  assert.notStrictEqual(report.metadata.ruleParameters.pieceStats, PIECE_STATS);
  assert.notStrictEqual(report.metadata.ruleParameters.pieceStats.pawn, PIECE_STATS.pawn);
  for (const npc of report.baseline.npcs) {
    assert.equal(npc.seats, 2);
    assert.deepEqual(npc.search, {
      calls: 3, nodes: 8, completedDepthTotal: 3, limitedTurns: 1, resignationCheckLimitedTurns: 1, fallbackTurns: 1,
    });
    assert.equal(npc.pieces.rook.kills, 1);
    assert.equal(npc.pieces.rook.deaths, 1);
    assert.equal(npc.pieces.pawn.promotions, 1);
    assert.equal(Object.values(npc.pieces).reduce((sum, stats) => sum + stats.actions, 0), 5);
    assert.equal(Object.values(npc.pieces).reduce((sum, stats) => sum + stats.damageDealt, 0), 763);
  }

  const selfPlay = runExperimentWithMatchRunner(
    makeConfig({ npcIds: [npcA], includeSelfPlay: true }),
    spec => makeMatch(spec, 'unfinished'),
  );
  assert.equal(selfPlay.baseline.npcs[0].seats, 2);
  assert.equal(selfPlay.baseline.npcs[0].search.calls, 3);

  const curated = runExperimentWithMatchRunner(
    makeConfig({ scenario: 'bishop-pressure' }),
    spec => makeMatch(spec, 'unfinished'),
  );
  assert.equal(curated.config.scenario, 'bishop-pressure');
  assert.ok(curated.baseline.matches.every(match => match.spec.scenario === 'bishop-pressure'));
  assert.throws(() => runExperimentWithMatchRunner(
    makeConfig({ scenario: 'unknown-scenario' }), spec => makeMatch(spec, 'unfinished'),
  ), /scenario/i);
});

test('updates provisional ratings in schedule order, excluding self-play and unfinished games', () => {
  const config = makeConfig({ includeSelfPlay: true });
  const report = runExperimentWithMatchRunner(config, spec => {
    const isVariant = spec.setup.white.knightDoubleDamage;
    const result = spec.whiteNpcId === npcA && spec.blackNpcId === npcB
      ? isVariant ? 'black' : 'white'
      : spec.whiteNpcId === npcB && spec.blackNpcId === npcA
        ? isVariant ? 'unfinished' : 'black'
        : 'draw';
    return makeMatch(spec, result, fixtureHistory(spec));
  });

  const baselineA = report.baseline.ratings.find(rating => rating.npcId === npcA);
  const baselineB = report.baseline.ratings.find(rating => rating.npcId === npcB);
  let expectedA = NPCS[0].initialRating;
  let expectedB = NPCS[1].initialRating;
  let delta = ratingDelta(expectedA, expectedB, 1);
  expectedA += delta;
  expectedB -= delta;
  delta = ratingDelta(expectedB, expectedA, 0);
  expectedB += delta;
  expectedA -= delta;
  assert.equal(baselineA.rating, expectedA);
  assert.equal(baselineB.rating, expectedB);
  assert.deepEqual(
    [baselineA.games, baselineA.wins, baselineA.losses, baselineA.draws],
    [2, 2, 0, 0],
  );
  assert.deepEqual(
    [baselineB.games, baselineB.wins, baselineB.losses, baselineB.draws],
    [2, 0, 2, 0],
  );

  const variantA = report.variant.ratings.find(rating => rating.npcId === npcA);
  const variantB = report.variant.ratings.find(rating => rating.npcId === npcB);
  assert.deepEqual(
    [variantA.games, variantA.wins, variantA.losses, variantA.draws],
    [1, 0, 1, 0],
  );
  assert.deepEqual(
    [variantB.games, variantB.wins, variantB.losses, variantB.draws],
    [1, 1, 0, 0],
  );
  assert.equal(report.baseline.draws, 2);
  assert.equal(report.variant.draws, 2);
  assert.equal(report.variant.unfinished, 1);
  assert.equal(report.comparison.pairedMatches, 4);
  assert.equal(report.comparison.completedPairs, 3);
  assert.equal(report.comparison.outcomeChanges, 1);
  assert.equal(report.comparison.averagePlyDifference, -1);
  assert.equal(report.comparison.firstActionChanges, 4);
  assert.equal(report.comparison.anyActionChanges, 4);
});

test('compares action fields only and handles unequal histories', () => {
  const config = makeConfig();
  const report = runExperimentWithMatchRunner(config, spec => {
    const game = createInitialGame(spec.setup);
    const variant = spec.setup.white.knightDoubleDamage;
    const history = [
      {
        kind: 'move', from: 'a2', to: 'a3', actor: variant ? 'knight' : 'pawn',
        color: variant ? 'black' : 'white', description: variant ? 'different text' : 'same text',
        events: variant
          ? [{ type: 'damage', square: 'a3', amount: 10, unit: game.board.a2 }]
          : [{ type: 'move', from: 'a2', to: 'a3', unit: game.board.a2 }],
      },
    ];
    if (!variant || spec.whiteNpcId === npcA) {
      history.push({
        kind: 'move', from: 'b2', to: 'b3', actor: 'pawn', color: 'white',
        description: 'another action', events: [],
      });
    }
    game.history = history;
    return makeMatch(spec, 'unfinished', history);
  });

  assert.equal(report.comparison.firstActionChanges, 0);
  assert.equal(report.comparison.anyActionChanges, 1);
  assert.equal(report.comparison.completedPairs, 0);
  assert.equal(report.comparison.averagePlyDifference, null);
});

test('sweeps edit only the chosen variant stat, keep baselines paired, and report global progress', () => {
  const experiment = makeConfig({
    scenario: 'bishop-pressure',
    maxPlies: 2,
    maxNodes: 1,
    openingPlies: 0,
  });
  experiment.baseline.white.stats.pawn.hp = 7;
  experiment.variant.white.knightDoubleDamage = true;
  experiment.variant.white.stats.pawn.hp = 2;
  experiment.variant.black.stats.pawn.melee = 3;
  const sweep = {
    experiment,
    target: { side: 'both', piece: 'pawn', stat: 'hp', levels: [0, 5] },
  };
  const original = structuredClone(sweep);
  const progress = [];
  const report = runSweep(sweep, value => progress.push(value));

  assert.deepEqual(sweep, original);
  assert.deepEqual(report.results.map(result => result.level), [0, 5]);
  assert.deepEqual(report.config.experiment.baseline, original.experiment.baseline);
  assert.equal(report.config.experiment.scenario, 'bishop-pressure');
  assert.deepEqual(progress, Array.from({ length: 8 }, (_, index) => ({
    completed: index + 1,
    total: 8,
  })));

  const [zero, five] = report.results.map(result => result.report);
  assert.deepEqual(zero.baseline, five.baseline);
  for (let index = 0; index < five.baseline.matches.length; index += 1) {
    const baseline = five.baseline.matches[index];
    const variant = five.variant.matches[index];
    assert.equal(variant.spec.scenario, 'bishop-pressure');
    assert.equal(variant.spec.seed, baseline.spec.seed);
    assert.equal(baseline.spec.setup.white.stats.pawn.hp, 7);
    assert.equal(variant.spec.setup.white.stats.pawn.hp, 5);
    assert.equal(variant.spec.setup.black.stats.pawn.hp, 5);
    assert.equal(variant.spec.setup.white.stats.pawn.melee, 0);
    assert.equal(variant.spec.setup.black.stats.pawn.melee, 3);
    assert.equal(variant.spec.setup.white.knightDoubleDamage, true);
    assert.equal(variant.search.byColor.white.calls, 1);
    assert.equal(variant.search.byColor.black.calls, 1);
  }
  for (const npc of five.variant.npcs) {
    assert.equal(npc.seats, 2);
    assert.equal(npc.search.calls, 2);
    assert.equal(Object.values(npc.pieces).reduce((sum, stats) => sum + stats.actions, 0), 2);
  }
  assert.equal(zero.variant.matches[0].game.setup.white.stats.pawn.hp, 0);
  assert.equal(five.variant.matches[0].game.setup.white.stats.pawn.hp, 5);
});

test('rejects empty, duplicate, invalid and out-of-bound sweep levels before running', () => {
  const experiment = makeConfig({ maxPlies: 1, maxNodes: 1, openingPlies: 0 });
  const target = { side: 'white', piece: 'pawn', stat: 'hp', levels: [0] };
  const withLevels = levels => ({ experiment, target: { ...target, levels } });
  assert.throws(() => runSweep(withLevels([])), /levels/i);
  assert.throws(() => runSweep(withLevels([1, 1])), /duplicate|unique/i);
  assert.throws(() => runSweep(withLevels([-1])), /safe integer|range/i);
  assert.throws(() => runSweep(withLevels([981])), /safe integer|range/i);
  assert.throws(() => runSweep({
    experiment, target: { ...target, side: 'red' },
  }), /side/i);
  assert.throws(() => runSweep({
    experiment, target: { ...target, piece: 'dragon' },
  }), /piece/i);
  assert.throws(() => runSweep({
    experiment, target: { ...target, stat: 'attack' },
  }), /stat/i);
});

test('rejects invalid NPC selections and malformed experiment settings', () => {
  assert.throws(() => runExperimentWithMatchRunner(
    makeConfig({ npcIds: [npcA], includeSelfPlay: false }), () => assert.fail(),
  ), /self-play/i);
  assert.throws(() => runExperimentWithMatchRunner(
    makeConfig({ npcIds: [npcA, npcA] }), () => assert.fail(),
  ), /unique|duplicate/i);
  assert.throws(() => runExperimentWithMatchRunner(
    makeConfig({ npcIds: ['missing-npc'] }), () => assert.fail(),
  ), /NPC/i);
  assert.throws(() => runExperimentWithMatchRunner(
    makeConfig({ maxPlies: 2, openingPlies: 3 }), () => assert.fail(),
  ), /openingPlies/i);
  assert.throws(() => runExperimentWithMatchRunner(
    makeConfig({ gamesPerColor: 0 }), () => assert.fail(),
  ), /gamesPerColor/i);
});

test('CLI help documents experiment, sweep, metadata and outcome semantics', () => {
  const help = execFileSync(process.execPath, ['scripts\\simulate.mjs', '--help'], { encoding: 'utf8' });
  assert.match(help, /--config FILE/);
  assert.match(help, /--sweep FILE/);
  assert.match(help, /--output FILE/);
  assert.match(help, /--example-config/);
  assert.match(help, /--example-sweep/);
  assert.match(help, /SweepConfig input shape/);
  assert.match(help, /SweepReport serialization shape/);
  assert.match(help, /Setup is color-based, not NPC-based/);
  assert.match(help, /fallback actions/);
  assert.match(help, /do not exactly represent/);
  assert.match(help, /Elo-style ratings start from each NPC's initial flavor rating and update sequentially in scheduled match order/i);
  assert.match(help, /curated.*not directly comparable/i);
  assert.match(help, /completed.*denominator/i);
  assert.match(help, /same code revision/i);
  assert.match(help, /fixed-node bot choices are deterministic/i);
  assert.match(help, /not independent strength evidence/i);
  assert.match(help, /not NPC decisions/i);
  assert.doesNotMatch(help, />\s+\w+\.json/);

  const example = JSON.parse(execFileSync(process.execPath, [
    'scripts\\simulate.mjs', '--example-config',
  ], { encoding: 'utf8' }));
  const report = runExperimentWithMatchRunner(example, spec => makeMatch(spec, 'unfinished'));
  assert.deepEqual(example.npcIds, [npcA, npcB]);
  assert.equal(example.variant.white.knightDoubleDamage, true);
  assert.equal(example.variant.black.knightDoubleDamage, true);
  assert.equal(report.baseline.matches.length, 2);
});

test('CLI writes examples directly as UTF-8, accepts BOM configs, and runs sweeps', async () => {
  const scratchDir = await mkdtemp(join(resolve('test'), '.simulation-cli-check-'));
  const exampleConfigPath = join(scratchDir, 'experiment-example.json');
  const exampleSweepPath = join(scratchDir, 'sweep-example.json');
  const configPath = join(scratchDir, 'experiment-bom.json');
  const reportPath = join(scratchDir, 'experiment-report.json');
  const sweepPath = join(scratchDir, 'sweep-bom.json');
  const sweepReportPath = join(scratchDir, 'sweep-report.json');
  try {
    execFileSync(process.execPath, [
      'scripts\\simulate.mjs', '--example-config', '--output', exampleConfigPath,
    ]);
    const exampleText = await readFile(exampleConfigPath, 'utf8');
    assert.notEqual(exampleText.charCodeAt(0), 0xfeff);
    const config = JSON.parse(exampleText);
    assert.deepEqual(config.npcIds, [npcA, npcB]);
    assert.equal(config.variant.white.knightDoubleDamage, true);
    assert.equal(config.variant.black.knightDoubleDamage, true);
    assert.equal(config.scenario, 'starting-position');

    config.maxPlies = 1;
    config.maxNodes = 1;
    config.openingPlies = 0;
    await writeFile(configPath, `\uFEFF${JSON.stringify(config)}`, 'utf8');
    execFileSync(process.execPath, [
      'scripts\\simulate.mjs', '--config', configPath, '--output', reportPath,
    ]);
    const report = JSON.parse(await readFile(reportPath, 'utf8'));
    assert.equal(report.formatVersion, 1);
    assert.ok(report.metadata.npcProfiles.length > 0);
    assert.equal(report.baseline.matches.length, 2);
    assert.equal(report.variant.matches.length, 2);

    execFileSync(process.execPath, [
      'scripts\\simulate.mjs', '--example-sweep', '--output', exampleSweepPath,
    ]);
    const sweepExampleText = await readFile(exampleSweepPath, 'utf8');
    assert.notEqual(sweepExampleText.charCodeAt(0), 0xfeff);
    const sweep = JSON.parse(sweepExampleText);
    assert.equal(sweep.experiment.scenario, 'starting-position');
    assert.deepEqual(sweep.target.levels, [0, 5, 10]);
    sweep.experiment.maxPlies = 0;
    sweep.experiment.maxNodes = 0;
    sweep.experiment.openingPlies = 0;
    await writeFile(sweepPath, `\uFEFF${JSON.stringify(sweep)}`, 'utf8');
    execFileSync(process.execPath, [
      'scripts\\simulate.mjs', '--sweep', sweepPath, '--output', sweepReportPath,
    ]);
    const sweepReport = JSON.parse(await readFile(sweepReportPath, 'utf8'));
    assert.deepEqual(sweepReport.results.map(result => result.level), [0, 5, 10]);
  } finally {
    await rm(scratchDir, { recursive: true, force: true });
  }
});

test('default runner is deterministic and keeps unfinished games unrated', () => {
  const config = makeConfig({
    npcIds: [npcA],
    includeSelfPlay: true,
    gamesPerColor: 1,
    maxPlies: 1,
    maxNodes: 1,
  });
  const progress = [];
  const first = runExperiment(config, value => progress.push(value));
  const second = runExperiment(config);
  assert.equal(first.baseline.matches.length, 1);
  assert.equal(first.variant.matches.length, 1);
  assert.equal(first.baseline.matches[0].result, 'unfinished');
  assert.equal(first.baseline.ratings[0].games, 0);
  assert.deepEqual(progress, [
    { completed: 1, total: 2 },
    { completed: 2, total: 2 },
  ]);
  assert.equal(JSON.stringify(first), JSON.stringify(second));
  assert.equal(JSON.stringify(first).includes('elapsed'), false);
  assert.equal(JSON.stringify(first).includes('timestamp'), false);
});

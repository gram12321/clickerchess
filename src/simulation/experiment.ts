import {
  EVADE_CHANCE,
  KNIGHT_DOUBLE_DAMAGE_CHANCE,
  MAX_STAT,
  PIECE_STATS,
  RANGED_DAMAGE,
  RANGED_RANGE,
  REPETITION_DRAW_COUNT,
  SETUP_UPGRADES,
  STAT_SCALE,
  STAT_STEP,
  type UpgradeKey,
} from '../game/rules.ts';
import type { Color, PieceType, Setup, StatLevels } from '../game/types.ts';
import { NPCS, ratingDelta } from '../ranking/domain.ts';
import { runMatch } from './match.ts';
import { SCENARIOS } from './scenarios.ts';
import type {
  ExperimentConfig,
  ExperimentProgress,
  ExperimentReport,
  MatchSpec,
  NpcStatistics,
  PieceStatistics,
  ScenarioId,
  ScenarioReport,
  SimulationMatch,
  SimulationMetadata,
  SimulationRating,
  SweepConfig,
  SweepReport,
} from './types.ts';

const colors = ['white', 'black'] as const satisfies readonly Color[];
const pieceTypes = Object.keys(PIECE_STATS) as PieceType[];
const statKeys = ['hp', 'melee', 'ranged', 'range'] as const satisfies readonly (keyof StatLevels)[];
const setupSideKeys = [...SETUP_UPGRADES.map(({ key }) => key), 'stats'];
const configKeys = [
  'npcIds', 'gamesPerColor', 'includeSelfPlay', 'seed', 'maxPlies',
  'maxNodes', 'openingPlies', 'baseline', 'variant',
];
const searchDiagnosticKeys = [
  'calls', 'nodes', 'completedDepthTotal', 'limitedTurns', 'resignationCheckLimitedTurns', 'fallbackTurns',
] as const;

type MatchRunner = (spec: MatchSpec) => SimulationMatch;
type ScheduledMatch = Pick<MatchSpec, 'whiteNpcId' | 'blackNpcId' | 'seed'>;

function assertExactKeys(value: unknown, keys: readonly string[], label: string): asserts value is Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError(`${label} must be an object.`);
  }
  const actualKeys = Reflect.ownKeys(value);
  if (actualKeys.length !== keys.length || keys.some(key => !Object.hasOwn(value, key))) {
    const missing = keys.filter(key => !Object.hasOwn(value, key));
    const unexpected = actualKeys.filter(key => typeof key !== 'string' || !keys.includes(key));
    const details = [
      ...(missing.length ? [`missing ${missing.join(', ')}`] : []),
      ...(unexpected.length ? [`unexpected ${unexpected.map(String).join(', ')}`] : []),
    ];
    throw new TypeError(`${label} must contain exactly the expected fields${details.length ? ` (${details.join('; ')})` : ''}.`);
  }
}

function nonNegativeSafeInteger(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`${label} must be a non-negative safe integer.`);
  }
  return value;
}

function maximumLevel(piece: PieceType, stat: keyof StatLevels): number {
  switch (stat) {
    case 'hp':
      return Math.floor((MAX_STAT - PIECE_STATS[piece].maxHp) / STAT_STEP);
    case 'melee':
      return Math.floor((MAX_STAT - PIECE_STATS[piece].damage) / STAT_STEP);
    case 'ranged':
      return Math.floor((MAX_STAT - RANGED_DAMAGE) / STAT_STEP);
    case 'range':
      return Number.MAX_SAFE_INTEGER - RANGED_RANGE;
  }
}

function cloneAndValidateSideSetup(value: unknown, label: string): Setup['white'] {
  assertExactKeys(value, setupSideKeys, label);
  const side = value;
  for (const { key } of SETUP_UPGRADES) {
    if (typeof side[key] !== 'boolean') {
      throw new TypeError(`${label}.${key} must be a boolean.`);
    }
  }

  assertExactKeys(side.stats, pieceTypes, `${label}.stats`);
  const statsInput = side.stats;
  const stats = {} as Record<PieceType, StatLevels>;
  for (const piece of pieceTypes) {
    const statLabel = `${label}.stats.${piece}`;
    assertExactKeys(statsInput[piece], statKeys, statLabel);
    const levels = statsInput[piece];
    const copied = {} as StatLevels;
    for (const key of statKeys) {
      const level = levels[key];
      const max = maximumLevel(piece, key);
      if (typeof level !== 'number' || !Number.isSafeInteger(level) || level < 0 || level > max) {
        throw new RangeError(`${statLabel}.${key} must be a safe integer from 0 to ${max}.`);
      }
      copied[key] = level;
    }
    stats[piece] = copied;
  }

  const upgrades = Object.fromEntries(
    SETUP_UPGRADES.map(({ key }) => [key, side[key]]),
  ) as Record<UpgradeKey, boolean>;
  return { ...upgrades, stats };
}

function cloneAndValidateSetup(value: unknown, label: string): Setup {
  assertExactKeys(value, colors, label);
  const setup = value;
  return {
    white: cloneAndValidateSideSetup(setup.white, `${label}.white`),
    black: cloneAndValidateSideSetup(setup.black, `${label}.black`),
  };
}

type ValidatedConfig = ExperimentConfig & {
  npcIds: string[];
  baseline: Setup;
  variant: Setup;
  scenario: ScenarioId;
};

function cloneAndValidateConfig(value: unknown): ValidatedConfig {
  const hasScenario = value !== null && typeof value === 'object' && !Array.isArray(value) &&
    Object.hasOwn(value, 'scenario');
  assertExactKeys(value, hasScenario ? [...configKeys, 'scenario'] : configKeys, 'config');
  const fields = value;
  const scenarioInput = hasScenario ? fields.scenario : undefined;
  const scenario = scenarioInput === undefined ? 'starting-position' : scenarioInput;
  if (typeof scenario !== 'string' || !SCENARIOS.some(candidate => candidate.id === scenario)) {
    throw new RangeError(`config.scenario does not identify an existing scenario: ${String(scenario)}.`);
  }

  if (!Array.isArray(fields.npcIds) || fields.npcIds.length === 0) {
    throw new TypeError('config.npcIds must be a non-empty array of NPC IDs.');
  }

  const npcIds: string[] = [];
  const seen = new Set<string>();
  for (const id of fields.npcIds) {
    if (typeof id !== 'string' || !NPCS.some(npc => npc.id === id)) {
      throw new RangeError(`config.npcIds contains an unknown NPC ID: ${String(id)}.`);
    }
    if (seen.has(id)) throw new RangeError(`config.npcIds must be unique; duplicate NPC ID: ${id}.`);
    seen.add(id);
    npcIds.push(id);
  }

  if (typeof fields.gamesPerColor !== 'number' || !Number.isSafeInteger(fields.gamesPerColor) || fields.gamesPerColor < 1) {
    throw new RangeError('config.gamesPerColor must be a positive safe integer.');
  }
  if (typeof fields.includeSelfPlay !== 'boolean') {
    throw new TypeError('config.includeSelfPlay must be a boolean.');
  }
  if (typeof fields.seed !== 'number' || !Number.isSafeInteger(fields.seed)) {
    throw new RangeError('config.seed must be a safe integer.');
  }
  const maxPlies = nonNegativeSafeInteger(fields.maxPlies, 'config.maxPlies');
  const maxNodes = nonNegativeSafeInteger(fields.maxNodes, 'config.maxNodes');
  const openingPlies = nonNegativeSafeInteger(fields.openingPlies, 'config.openingPlies');
  if (openingPlies > maxPlies) {
    throw new RangeError('config.openingPlies must not exceed config.maxPlies.');
  }
  if (npcIds.length < 2 && !fields.includeSelfPlay) {
    throw new RangeError('Select at least two NPCs or enable self-play.');
  }

  const distinctPairs = npcIds.length * (npcIds.length - 1) / 2;
  const pairedMatches = (distinctPairs * 2 + (fields.includeSelfPlay ? npcIds.length : 0)) * fields.gamesPerColor;
  if (!Number.isSafeInteger(pairedMatches) || pairedMatches < 1 || !Number.isSafeInteger(pairedMatches * 2)) {
    throw new RangeError('Experiment match count exceeds the safe integer range.');
  }

  return {
    npcIds,
    gamesPerColor: fields.gamesPerColor,
    includeSelfPlay: fields.includeSelfPlay,
    seed: fields.seed,
    maxPlies,
    maxNodes,
    openingPlies,
    scenario: scenario as ScenarioId,
    baseline: cloneAndValidateSetup(fields.baseline, 'config.baseline'),
    variant: cloneAndValidateSetup(fields.variant, 'config.variant'),
  };
}

function cloneSetup(setup: Setup): Setup {
  const side = (color: Color): Setup[Color] => ({
    ...Object.fromEntries(SETUP_UPGRADES.map(({ key }) => [key, setup[color][key]])) as Record<UpgradeKey, boolean>,
    stats: Object.fromEntries(pieceTypes.map(piece => [
      piece, { ...setup[color].stats[piece] },
    ])) as Record<PieceType, StatLevels>,
  });
  return { white: side('white'), black: side('black') };
}

function buildSchedule(config: ValidatedConfig): ScheduledMatch[] {
  const matches: ScheduledMatch[] = [];
  let seedOffset = 0;
  const nextSeed = () => {
    const seed = config.seed + seedOffset;
    if (!Number.isSafeInteger(seed)) {
      throw new RangeError('Scheduled seeds exceed the safe integer range.');
    }
    seedOffset += 1;
    return seed;
  };
  const spec = (whiteNpcId: string, blackNpcId: string, seed: number): ScheduledMatch => ({
    whiteNpcId, blackNpcId, seed,
  });

  for (let whiteIndex = 0; whiteIndex < config.npcIds.length; whiteIndex += 1) {
    for (let blackIndex = whiteIndex + 1; blackIndex < config.npcIds.length; blackIndex += 1) {
      const firstNpc = config.npcIds[whiteIndex];
      const secondNpc = config.npcIds[blackIndex];
      for (let game = 0; game < config.gamesPerColor; game += 1) {
        const seed = nextSeed();
        matches.push(spec(firstNpc, secondNpc, seed), spec(secondNpc, firstNpc, seed));
      }
    }
  }

  if (config.includeSelfPlay) {
    for (const npcId of config.npcIds) {
      for (let game = 0; game < config.gamesPerColor; game += 1) {
        matches.push(spec(npcId, npcId, nextSeed()));
      }
    }
  }
  return matches;
}

function emptyPieceStatistics(): PieceStatistics {
  return {
    actions: 0,
    moves: 0,
    meleeAttacks: 0,
    rangedAttacks: 0,
    damageDealt: 0,
    kills: 0,
    deaths: 0,
    promotions: 0,
  };
}

function emptyPieceStatisticsByType(): Record<PieceType, PieceStatistics> {
  return Object.fromEntries(
    pieceTypes.map(piece => [piece, emptyPieceStatistics()]),
  ) as Record<PieceType, PieceStatistics>;
}

function emptyPieceTotals(): Record<Color, Record<PieceType, PieceStatistics>> {
  return { white: emptyPieceStatisticsByType(), black: emptyPieceStatisticsByType() };
}

function addCount(current: number, amount: number, label: string): number {
  const next = current + amount;
  if (!Number.isSafeInteger(next)) throw new RangeError(`${label} exceeded the safe integer range.`);
  return next;
}

type PieceStatisticsResolver = (
  match: SimulationMatch,
  color: Color,
  piece: PieceType,
) => PieceStatistics;

function collectHistoryStatistics(
  matches: readonly SimulationMatch[],
  actorStatistics: PieceStatisticsResolver,
  victimStatistics: PieceStatisticsResolver,
): void {
  for (const match of matches) {
    for (const record of match.game.history) {
      const actor = actorStatistics(match, record.color, record.actor);
      actor.actions = addCount(actor.actions, 1, 'Piece action count');
      switch (record.kind) {
        case 'move':
        case 'castle':
          actor.moves = addCount(actor.moves, 1, 'Piece move count');
          break;
        case 'melee':
        case 'enPassant':
          actor.meleeAttacks = addCount(actor.meleeAttacks, 1, 'Piece melee-attack count');
          break;
        case 'ranged':
          actor.rangedAttacks = addCount(actor.rangedAttacks, 1, 'Piece ranged-attack count');
          break;
      }

      for (const event of record.events) {
        if (event.type === 'damage') {
          if (!Number.isSafeInteger(event.amount) || event.amount < 0) {
            throw new RangeError('Damage event amount must be a non-negative safe integer.');
          }
          actor.damageDealt = addCount(actor.damageDealt, event.amount, 'Piece damage total');
        } else if (event.type === 'defeat') {
          actor.kills = addCount(actor.kills, 1, 'Piece kill count');
          const victim = victimStatistics(match, event.unit.color, event.unit.type);
          victim.deaths = addCount(victim.deaths, 1, 'Piece death count');
        } else if (event.type === 'promotion') {
          actor.promotions = addCount(actor.promotions, 1, 'Piece promotion count');
        }
      }
    }
  }
}

function collectPieceStatistics(matches: readonly SimulationMatch[]): Record<Color, Record<PieceType, PieceStatistics>> {
  const pieces = emptyPieceTotals();
  collectHistoryStatistics(
    matches,
    (_match, color, piece) => pieces[color][piece],
    (_match, color, piece) => pieces[color][piece],
  );
  return pieces;
}

function addSearchDiagnostics(
  target: NpcStatistics['search'],
  source: NpcStatistics['search'],
): void {
  for (const key of searchDiagnosticKeys) {
    target[key] = addCount(target[key], source[key], `NPC search ${key}`);
  }
}

function collectNpcStatistics(
  matches: readonly SimulationMatch[],
  npcIds: readonly string[],
): NpcStatistics[] {
  const byId = new Map<string, NpcStatistics>();
  for (const npcId of npcIds) {
    byId.set(npcId, {
      npcId,
      seats: 0,
      pieces: emptyPieceStatisticsByType(),
      search: {
        calls: 0,
        nodes: 0,
        completedDepthTotal: 0,
        limitedTurns: 0,
        resignationCheckLimitedTurns: 0,
        fallbackTurns: 0,
      },
    });
  }

  const npcForColor = (match: SimulationMatch, color: Color): NpcStatistics => {
    const npcId = color === 'white' ? match.spec.whiteNpcId : match.spec.blackNpcId;
    const npc = byId.get(npcId);
    if (!npc) throw new Error('A match references an NPC outside the experiment config.');
    return npc;
  };
  for (const match of matches) {
    for (const color of colors) {
      const npc = npcForColor(match, color);
      npc.seats = addCount(npc.seats, 1, 'NPC seat count');
      addSearchDiagnostics(npc.search, match.search.byColor[color]);
    }
  }
  collectHistoryStatistics(
    matches,
    (match, color, piece) => npcForColor(match, color).pieces[piece],
    (match, color, piece) => npcForColor(match, color).pieces[piece],
  );
  return Array.from(byId.values());
}

function createMetadata(npcIds: readonly string[]): SimulationMetadata {
  const pieceStats = Object.fromEntries(pieceTypes.map(piece => [
    piece,
    {
      unitClass: PIECE_STATS[piece].unitClass,
      maxHp: PIECE_STATS[piece].maxHp,
      damage: PIECE_STATS[piece].damage,
    },
  ])) as SimulationMetadata['ruleParameters']['pieceStats'];
  return {
    npcProfiles: npcIds.map(npcId => {
      const npc = NPCS.find(item => item.id === npcId)!;
      return {
        npcId: npc.id,
        name: npc.name,
        initialRating: npc.initialRating,
        maxDepth: npc.aiOptions.maxDepth,
        liveMaxTimeMs: npc.aiOptions.maxTimeMs,
      };
    }),
    ruleParameters: {
      pieceStats,
      statScale: STAT_SCALE,
      statStep: STAT_STEP,
      maxStat: MAX_STAT,
      rangedDamage: RANGED_DAMAGE,
      rangedRange: RANGED_RANGE,
      evadeChance: EVADE_CHANCE,
      knightDoubleDamageChance: KNIGHT_DOUBLE_DAMAGE_CHANCE,
      repetitionDrawCount: REPETITION_DRAW_COUNT,
    },
  };
}

function createRatings(npcIds: readonly string[], matches: readonly SimulationMatch[]): SimulationRating[] {
  const byId = new Map<string, SimulationRating>();
  for (const npcId of npcIds) {
    const npc = NPCS.find(item => item.id === npcId)!;
    byId.set(npcId, {
      npcId,
      initialRating: npc.initialRating,
      rating: npc.initialRating,
      games: 0,
      wins: 0,
      losses: 0,
      draws: 0,
    });
  }

  for (const match of matches) {
    const { whiteNpcId, blackNpcId } = match.spec;
    if (match.result === 'unfinished' || whiteNpcId === blackNpcId) continue;
    const white = byId.get(whiteNpcId);
    const black = byId.get(blackNpcId);
    if (!white || !black) throw new Error('A match references an NPC outside the experiment config.');

    const score = match.result === 'white' ? 1 : match.result === 'black' ? 0 : 0.5;
    const whiteDelta = ratingDelta(white.rating, black.rating, score);
    white.rating += whiteDelta;
    black.rating -= whiteDelta;
    white.games = addCount(white.games, 1, 'NPC rated-game count');
    black.games = addCount(black.games, 1, 'NPC rated-game count');

    if (match.result === 'draw') {
      white.draws = addCount(white.draws, 1, 'NPC draw count');
      black.draws = addCount(black.draws, 1, 'NPC draw count');
    } else {
      const winner = match.result === 'white' ? white : black;
      const loser = match.result === 'white' ? black : white;
      winner.wins = addCount(winner.wins, 1, 'NPC win count');
      loser.losses = addCount(loser.losses, 1, 'NPC loss count');
    }
  }
  return Array.from(byId.values());
}

function completedResult(match: SimulationMatch): boolean {
  return match.result !== 'unfinished';
}

function createScenarioReport(matches: SimulationMatch[], npcIds: readonly string[]): ScenarioReport {
  let whiteWins = 0, blackWins = 0, draws = 0, unfinished = 0;
  let completedPlies = 0, completedMatches = 0;
  for (const match of matches) {
    switch (match.result) {
      case 'white':
        whiteWins += 1;
        break;
      case 'black':
        blackWins += 1;
        break;
      case 'draw':
        draws += 1;
        break;
      case 'unfinished':
        unfinished += 1;
        break;
    }
    if (completedResult(match)) {
      completedMatches = addCount(completedMatches, 1, 'Completed-match count');
      completedPlies = addCount(completedPlies, match.game.history.length, 'Completed-match ply total');
    }
  }

  return {
    whiteWins,
    blackWins,
    draws,
    unfinished,
    averagePlies: completedMatches ? completedPlies / completedMatches : null,
    pieces: collectPieceStatistics(matches),
    npcs: collectNpcStatistics(matches, npcIds),
    ratings: createRatings(npcIds, matches),
    matches,
  };
}

function actionKey(record: SimulationMatch['game']['history'][number] | undefined): string | undefined {
  if (!record) return undefined;
  return JSON.stringify([record.kind, record.from, record.to, record.promotion ?? null]);
}

function firstActionChanged(baseline: SimulationMatch, variant: SimulationMatch): boolean {
  return actionKey(baseline.game.history[0]) !== actionKey(variant.game.history[0]);
}

function anyActionChanged(baseline: SimulationMatch, variant: SimulationMatch): boolean {
  const left = baseline.game.history;
  const right = variant.game.history;
  if (left.length !== right.length) return true;
  for (let index = 0; index < left.length; index += 1) {
    if (actionKey(left[index]) !== actionKey(right[index])) return true;
  }
  return false;
}

function createComparison(baseline: readonly SimulationMatch[], variant: readonly SimulationMatch[]): ExperimentReport['comparison'] {
  let completedPairs = 0, outcomeChanges = 0, firstActionChanges = 0, anyActionChanges = 0;
  let plyDifferenceTotal = 0;
  const pairedMatches = Math.max(baseline.length, variant.length);

  for (let index = 0; index < pairedMatches; index += 1) {
    const baselineMatch = baseline[index];
    const variantMatch = variant[index];
    if (!baselineMatch || !variantMatch) {
      firstActionChanges += 1;
      anyActionChanges += 1;
      continue;
    }
    if (firstActionChanged(baselineMatch, variantMatch)) firstActionChanges += 1;
    if (anyActionChanged(baselineMatch, variantMatch)) anyActionChanges += 1;

    if (completedResult(baselineMatch) && completedResult(variantMatch)) {
      completedPairs += 1;
      if (baselineMatch.result !== variantMatch.result) outcomeChanges += 1;
      plyDifferenceTotal += variantMatch.game.history.length - baselineMatch.game.history.length;
    }
  }

  return {
    pairedMatches,
    completedPairs,
    outcomeChanges,
    firstActionChanges,
    anyActionChanges,
    averagePlyDifference: completedPairs ? plyDifferenceTotal / completedPairs : null,
  };
}

export function runExperimentWithMatchRunner(
  config: ExperimentConfig,
  matchRunner: MatchRunner,
  onProgress?: (progress: ExperimentProgress) => void,
): ExperimentReport {
  const validated = cloneAndValidateConfig(config);
  if (typeof matchRunner !== 'function') throw new TypeError('matchRunner must be a function.');
  if (onProgress !== undefined && typeof onProgress !== 'function') {
    throw new TypeError('onProgress must be a function when provided.');
  }

  const schedule = buildSchedule(validated);
  const total = schedule.length * 2;
  const baselineMatches: SimulationMatch[] = [];
  const variantMatches: SimulationMatch[] = [];
  let completed = 0;

  for (const scheduledSpec of schedule) {
    const baselineMatch = matchRunner({
      ...scheduledSpec,
      setup: cloneSetup(validated.baseline),
      maxPlies: validated.maxPlies,
      maxNodes: validated.maxNodes,
      openingPlies: validated.openingPlies,
      scenario: validated.scenario,
    });
    baselineMatches.push(baselineMatch);
    completed += 1;
    onProgress?.({ completed, total });

    const variantMatch = matchRunner({
      ...scheduledSpec,
      setup: cloneSetup(validated.variant),
      maxPlies: validated.maxPlies,
      maxNodes: validated.maxNodes,
      openingPlies: validated.openingPlies,
      scenario: validated.scenario,
    });
    variantMatches.push(variantMatch);
    completed += 1;
    onProgress?.({ completed, total });
  }

  return {
    formatVersion: 1,
    metadata: createMetadata(validated.npcIds),
    config: validated,
    baseline: createScenarioReport(baselineMatches, validated.npcIds),
    variant: createScenarioReport(variantMatches, validated.npcIds),
    comparison: createComparison(baselineMatches, variantMatches),
  };
}

export function runExperiment(
  config: ExperimentConfig,
  onProgress?: (progress: ExperimentProgress) => void,
): ExperimentReport {
  return runExperimentWithMatchRunner(config, runMatch, onProgress);
}

function cloneAndValidateSweep(value: unknown): SweepConfig & { experiment: ValidatedConfig } {
  assertExactKeys(value, ['experiment', 'target'], 'sweep');
  const fields = value;
  const experiment = cloneAndValidateConfig(fields.experiment);
  assertExactKeys(fields.target, ['side', 'piece', 'stat', 'levels'], 'sweep.target');
  const targetFields = fields.target;

  const sideInput = targetFields.side;
  if (sideInput !== 'both' && !colors.some(color => color === sideInput)) {
    throw new RangeError('sweep.target.side must be white, black, or both.');
  }
  const pieceInput = targetFields.piece;
  if (typeof pieceInput !== 'string' || !pieceTypes.includes(pieceInput as PieceType)) {
    throw new RangeError(`sweep.target.piece must identify an existing piece: ${String(pieceInput)}.`);
  }
  const statInput = targetFields.stat;
  if (typeof statInput !== 'string' || !statKeys.includes(statInput as keyof StatLevels)) {
    throw new RangeError(`sweep.target.stat must identify an existing stat: ${String(statInput)}.`);
  }
  const piece = pieceInput as PieceType;
  const stat = statInput as keyof StatLevels;
  if (!Array.isArray(targetFields.levels) || targetFields.levels.length === 0) {
    throw new TypeError('sweep.target.levels must be a non-empty array.');
  }

  const maximum = maximumLevel(piece, stat);
  const levels: number[] = [];
  const seenLevels = new Set<number>();
  for (const [index, value] of targetFields.levels.entries()) {
    const level = nonNegativeSafeInteger(value, `sweep.target.levels[${index}]`);
    if (level > maximum) {
      throw new RangeError(`sweep.target.levels[${index}] must be from 0 to ${maximum}.`);
    }
    if (seenLevels.has(level)) {
      throw new RangeError(`sweep.target.levels must be unique; duplicate level: ${level}.`);
    }
    seenLevels.add(level);
    levels.push(level);
  }

  return {
    experiment,
    target: {
      side: sideInput as SweepConfig['target']['side'],
      piece,
      stat,
      levels,
    },
  };
}

export function runSweep(
  config: SweepConfig,
  onProgress?: (progress: ExperimentProgress) => void,
): SweepReport {
  const validated = cloneAndValidateSweep(config);
  if (onProgress !== undefined && typeof onProgress !== 'function') {
    throw new TypeError('onProgress must be a function when provided.');
  }

  const distinctPairs = validated.experiment.npcIds.length *
    (validated.experiment.npcIds.length - 1) / 2;
  const scheduledMatches = (
    distinctPairs * 2 +
    (validated.experiment.includeSelfPlay ? validated.experiment.npcIds.length : 0)
  ) * validated.experiment.gamesPerColor;
  const matchesPerLevel = scheduledMatches * 2;
  const total = matchesPerLevel * validated.target.levels.length;
  if (!Number.isSafeInteger(total) || total < 1) {
    throw new RangeError('Sweep match count exceeds the safe integer range.');
  }

  const results: SweepReport['results'] = [];
  let completed = 0;
  for (const level of validated.target.levels) {
    const variant = cloneSetup(validated.experiment.variant);
    for (const color of colors) {
      if (validated.target.side === 'both' || validated.target.side === color) {
        variant[color].stats[validated.target.piece][validated.target.stat] = level;
      }
    }
    const experiment: ExperimentConfig = {
      ...validated.experiment,
      baseline: cloneSetup(validated.experiment.baseline),
      variant,
    };
    const report = runExperiment(experiment, () => {
      completed += 1;
      onProgress?.({ completed, total });
    });
    results.push({ level, report });
  }

  return {
    formatVersion: 1,
    config: {
      experiment: validated.experiment,
      target: {
        ...validated.target,
        levels: [...validated.target.levels],
      },
    },
    results,
  };
}

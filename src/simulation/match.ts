import { findBestAction, type SearchResult } from '../ai/search.ts';
import { applyAction, resignGame } from '../game/rpg.ts';
import { MAX_STAT, PIECE_STATS, RANGED_DAMAGE, RANGED_RANGE, SETUP_UPGRADES, STAT_STEP, type UpgradeKey } from '../game/rules.ts';
import { getLegalActions } from '../game/actions.ts';
import type { Action, Color, Game, PieceType, Setup, StatLevels } from '../game/types.ts';
import { NPCS, type NpcDefinition } from '../ranking/domain.ts';
import { createScenario, SCENARIOS } from './scenarios.ts';
import type { MatchSpec, ScenarioId, SearchDiagnostics, SimulationMatch } from './types.ts';

const colors = ['white', 'black'] as const satisfies readonly Color[];
const pieceTypes = Object.keys(PIECE_STATS) as PieceType[];
const statKeys = ['hp', 'melee', 'ranged', 'range'] as const satisfies readonly (keyof StatLevels)[];
const setupSideKeys = [...SETUP_UPGRADES.map(({ key }) => key), 'stats'];
const specKeys = ['whiteNpcId', 'blackNpcId', 'setup', 'seed', 'maxPlies', 'maxNodes', 'openingPlies'] as const;
const openingStream = 0x4f50454e;
const combatStream = 0x434f4d42;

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

function cloneAndValidateSideSetup(value: unknown, color: Color): Setup['white'] {
  assertExactKeys(value, setupSideKeys, `setup.${color}`);
  const side = value;
  for (const { key } of SETUP_UPGRADES) {
    if (typeof side[key] !== 'boolean') {
      throw new TypeError(`setup.${color}.${key} must be a boolean.`);
    }
  }

  assertExactKeys(side.stats, pieceTypes, `setup.${color}.stats`);
  const statsInput = side.stats;
  const stats = {} as Record<PieceType, StatLevels>;
  for (const piece of pieceTypes) {
    const label = `setup.${color}.stats.${piece}`;
    assertExactKeys(statsInput[piece], statKeys, label);
    const levels = statsInput[piece];
    const copied = {} as StatLevels;
    for (const key of statKeys) {
      const level = levels[key];
      const max = maximumLevel(piece, key);
      if (typeof level !== 'number' || !Number.isSafeInteger(level) || level < 0 || level > max) {
        throw new RangeError(`${label}.${key} must be a safe integer from 0 to ${max}.`);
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

function cloneAndValidateSetup(value: unknown): Setup {
  assertExactKeys(value, colors, 'setup');
  const setup = value;
  return {
    white: cloneAndValidateSideSetup(setup.white, 'white'),
    black: cloneAndValidateSideSetup(setup.black, 'black'),
  };
}

type ValidatedMatchSpec = {
  spec: MatchSpec & { scenario: ScenarioId };
  whiteNpc: NpcDefinition;
  blackNpc: NpcDefinition;
};

function validateMatchSpec(value: unknown): ValidatedMatchSpec {
  const hasScenario = value !== null && typeof value === 'object' && !Array.isArray(value) &&
    Object.hasOwn(value, 'scenario');
  assertExactKeys(value, hasScenario ? [...specKeys, 'scenario'] : specKeys, 'spec');
  const fields = value;
  if (typeof fields.whiteNpcId !== 'string') throw new TypeError('spec.whiteNpcId must be a string.');
  if (typeof fields.blackNpcId !== 'string') throw new TypeError('spec.blackNpcId must be a string.');

  const whiteNpc = NPCS.find(npc => npc.id === fields.whiteNpcId);
  if (!whiteNpc) throw new RangeError(`spec.whiteNpcId does not identify an existing NPC: ${fields.whiteNpcId}.`);
  const blackNpc = NPCS.find(npc => npc.id === fields.blackNpcId);
  if (!blackNpc) throw new RangeError(`spec.blackNpcId does not identify an existing NPC: ${fields.blackNpcId}.`);

  if (typeof fields.seed !== 'number' || !Number.isSafeInteger(fields.seed)) {
    throw new RangeError('spec.seed must be a safe integer.');
  }
  const maxPlies = nonNegativeSafeInteger(fields.maxPlies, 'spec.maxPlies');
  const maxNodes = nonNegativeSafeInteger(fields.maxNodes, 'spec.maxNodes');
  const openingPlies = nonNegativeSafeInteger(fields.openingPlies, 'spec.openingPlies');
  if (openingPlies > maxPlies) {
    throw new RangeError('spec.openingPlies must not exceed spec.maxPlies.');
  }
  const scenarioInput = hasScenario ? fields.scenario : undefined;
  const scenario = scenarioInput === undefined ? 'starting-position' : scenarioInput;
  if (typeof scenario !== 'string' || !SCENARIOS.some(candidate => candidate.id === scenario)) {
    throw new RangeError(`spec.scenario does not identify an existing scenario: ${String(scenario)}.`);
  }

  const spec: MatchSpec & { scenario: ScenarioId } = {
    whiteNpcId: fields.whiteNpcId,
    blackNpcId: fields.blackNpcId,
    setup: cloneAndValidateSetup(fields.setup),
    seed: fields.seed,
    maxPlies,
    maxNodes,
    openingPlies,
    scenario: scenario as ScenarioId,
  };
  return { spec, whiteNpc, blackNpc };
}

function mixSeed(seed: number, stream: number): number {
  const high = Math.floor(seed / 0x1_0000_0000) >>> 0;
  let value = (seed >>> 0) ^ Math.imul(high ^ stream, 0x9e3779b1);
  value = Math.imul(value ^ (value >>> 16), 0x85ebca6b);
  value = Math.imul(value ^ (value >>> 13), 0xc2b2ae35);
  return (value ^ (value >>> 16)) >>> 0;
}

function createRandom(seed: number, stream: number): () => number {
  let state = mixSeed(seed, stream);
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 0x1_0000_0000;
  };
}

function actionKey(action: Action): string {
  return `${action.kind}\u0000${action.from}\u0000${action.to}\u0000${action.promotion ?? ''}`;
}

function stableLegalActions(game: Game): Action[] {
  const actions = getLegalActions(game).sort((a, b) => {
    const left = actionKey(a), right = actionKey(b);
    return left < right ? -1 : left > right ? 1 : 0;
  });
  for (let index = 1; index < actions.length; index += 1) {
    if (actionKey(actions[index - 1]) === actionKey(actions[index])) {
      throw new Error('The game engine returned duplicate legal actions.');
    }
  }
  return actions;
}

function increment(total: number, value: number, label: string): number {
  const next = total + value;
  if (!Number.isSafeInteger(next)) throw new RangeError(`${label} exceeded the safe integer range.`);
  return next;
}

function emptySearchDiagnostics(): SearchDiagnostics {
  return { calls: 0, nodes: 0, completedDepthTotal: 0, limitedTurns: 0, resignationCheckLimitedTurns: 0, fallbackTurns: 0 };
}

function recordSearchDiagnostics(diagnostics: SearchDiagnostics, result: SearchResult, label: string) {
  diagnostics.calls = increment(diagnostics.calls, 1, `${label} search call count`);
  diagnostics.nodes = increment(diagnostics.nodes, result.nodes, `${label} search node count`);
  diagnostics.completedDepthTotal = increment(
    diagnostics.completedDepthTotal,
    result.depth,
    `${label} completed search depth total`,
  );
  if (result.status === 'limited') {
    diagnostics.limitedTurns = increment(diagnostics.limitedTurns, 1, `${label} limited search turn count`);
  }
  if (result.resignationCheckLimited) {
    diagnostics.resignationCheckLimitedTurns = increment(diagnostics.resignationCheckLimitedTurns, 1, `${label} limited resignation-check count`);
  }
  if (result.depth === 0) {
    diagnostics.fallbackTurns = increment(diagnostics.fallbackTurns, 1, `${label} fallback turn count`);
  }
}

function validateSearchResult(
  result: SearchResult,
  legalActions: readonly Action[],
  maxDepth: number,
  maxNodes: number,
): { action: Action; resign: boolean } {
  if (!result || typeof result !== 'object') throw new Error('NPC search returned no result.');
  if (result.status !== 'searched' && result.status !== 'limited') {
    throw new Error(`NPC search returned unexpected status: ${String(result.status)}.`);
  }
  if (!Number.isSafeInteger(result.depth) || result.depth < 0 || result.depth > maxDepth) {
    throw new Error(`NPC search returned an invalid completed depth: ${String(result.depth)}.`);
  }
  if (!Number.isSafeInteger(result.nodes) || result.nodes < 0 || result.nodes > maxNodes) {
    throw new Error(`NPC search exceeded its node budget: ${String(result.nodes)}.`);
  }
  if (!Number.isFinite(result.score)) throw new Error('NPC search returned a non-finite score.');
  if (!Array.isArray(result.principalVariation) || result.principalVariation.length === 0) {
    throw new Error('NPC search returned no principal variation for a live position.');
  }
  if (result.resign !== undefined && typeof result.resign !== 'boolean') {
    throw new Error('NPC search returned an invalid resignation decision.');
  }
  if (result.reason !== undefined) throw new Error(`NPC search returned an unexpected reason: ${result.reason}.`);

  if (result.status === 'limited') {
    if (result.limitReason !== 'nodes') throw new Error('NPC search was limited for an unexpected reason.');
  } else if (result.limitReason !== undefined) {
    throw new Error('NPC search reported a limit reason without a limited status.');
  }

  if (result.depth === 0 && result.status !== 'limited') {
    throw new Error('NPC search returned depth zero without a node-limited fallback.');
  }
  if (result.depth > 0 && result.nodes === 0) {
    throw new Error('NPC search completed a depth without visiting any nodes.');
  }
  if (result.resign && result.depth < 2) {
    throw new Error('NPC search requested resignation without completing its resignation depth.');
  }

  const action = result.action;
  if (!action || typeof action !== 'object' || !legalActions.some(candidate => actionKey(candidate) === actionKey(action))) {
    throw new Error('NPC search returned an action that is not legal in the current position.');
  }
  const firstVariationAction = result.principalVariation[0];
  if (!firstVariationAction || typeof firstVariationAction !== 'object' ||
      actionKey(firstVariationAction) !== actionKey(action)) {
    throw new Error('NPC search action does not match its principal variation.');
  }
  return { action, resign: result.resign === true };
}

function applyLegalAction(game: Game, action: Action, combatRandom: () => number): Game {
  const next = applyAction(game, action, combatRandom);
  if (next === game || next.history.length !== game.history.length + 1) {
    throw new Error('The game engine rejected a selected legal action.');
  }
  const record = next.history[next.history.length - 1];
  if (!record || actionKey(record) !== actionKey(action) || record.color !== game.turn) {
    throw new Error('The game engine recorded an unexpected action.');
  }
  return next;
}

function opposite(color: Color): Color {
  return color === 'white' ? 'black' : 'white';
}

function matchOutcome(game: Game, plies: number, maxPlies: number, resigned: boolean): Pick<SimulationMatch, 'result' | 'termination'> {
  if (game.history.length !== plies) throw new Error('The game history does not match the simulated ply count.');

  if (game.status === 'draw') {
    if (game.winner !== undefined || game.endReason !== undefined || plies === 0 || resigned) {
      throw new Error('The game engine returned an invalid rules-draw state.');
    }
    return { result: 'draw', termination: 'rules-draw' };
  }

  if (game.status === 'won') {
    if (game.winner !== 'white' && game.winner !== 'black') {
      throw new Error('The game engine returned a win without a valid winner.');
    }
    if (game.endReason === 'king-defeated') {
      const lastAction = game.history[game.history.length - 1];
      const defeatedKing = lastAction?.events.some(event => event.type === 'defeat' && event.unit.type === 'king');
      if (resigned || !lastAction || lastAction.color !== game.winner || !defeatedKing) {
        throw new Error('The game engine returned an invalid king-defeat result.');
      }
      return { result: game.winner, termination: 'king-defeated' };
    }
    if (game.endReason === 'resignation') {
      if (!resigned || game.winner !== opposite(game.turn)) {
        throw new Error('The game engine returned an invalid resignation result.');
      }
      return { result: game.winner, termination: 'resignation' };
    }
    throw new Error('The game engine returned a win with an unknown termination reason.');
  }

  if (game.status !== 'playing' || game.winner !== undefined || game.endReason !== undefined || resigned) {
    throw new Error('The game engine returned an invalid live-game state.');
  }
  if (plies !== maxPlies) throw new Error('The match stopped before reaching its ply cap.');
  return { result: 'unfinished', termination: 'max-plies' };
}

export function runMatch(spec: MatchSpec): SimulationMatch {
  const validated = validateMatchSpec(spec);
  const { spec: checkedSpec, whiteNpc, blackNpc } = validated;
  let game = createScenario(checkedSpec.scenario, checkedSpec.setup);
  const openingRandom = createRandom(checkedSpec.seed, openingStream);
  const combatRandom = createRandom(checkedSpec.seed, combatStream);
  const search: SearchDiagnostics & { byColor: Record<Color, SearchDiagnostics> } = {
    ...emptySearchDiagnostics(),
    byColor: { white: emptySearchDiagnostics(), black: emptySearchDiagnostics() },
  };
  let plies = 0;
  let resigned = false;

  while (game.status === 'playing' && plies < checkedSpec.maxPlies) {
    const legalActions = stableLegalActions(game);
    if (legalActions.length === 0) {
      throw new Error('The game engine left a live position with no legal actions.');
    }

    let action: Action;
    if (plies < checkedSpec.openingPlies) {
      action = legalActions[Math.floor(openingRandom() * legalActions.length)];
    } else {
      const color = game.turn;
      const npc = color === 'white' ? whiteNpc : blackNpc;
      const result = findBestAction(game, {
        maxDepth: npc.aiOptions.maxDepth,
        maxNodes: checkedSpec.maxNodes,
      });
      const selected = validateSearchResult(result, legalActions, npc.aiOptions.maxDepth, checkedSpec.maxNodes);
      recordSearchDiagnostics(search, result, 'Aggregate');
      recordSearchDiagnostics(search.byColor[color], result, color);

      if (selected.resign) {
        const next = resignGame(game, game.turn);
        if (next === game || next.status !== 'won' || next.winner !== opposite(game.turn) || next.endReason !== 'resignation') {
          throw new Error('The game engine rejected the NPC resignation.');
        }
        game = next;
        resigned = true;
        break;
      }
      action = selected.action;
    }

    game = applyLegalAction(game, action, combatRandom);
    plies = increment(plies, 1, 'Ply count');
  }

  const outcome = matchOutcome(game, plies, checkedSpec.maxPlies, resigned);
  return { spec: checkedSpec, ...outcome, game, search };
}

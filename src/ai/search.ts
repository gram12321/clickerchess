import type { Action, Color, Game } from '../game/types.ts';
import { getLegalActions } from '../game/actions.ts';
import { applyAction } from '../game/rpg.ts';
import { EVADE_CHANCE, KNIGHT_DOUBLE_DAMAGE_CHANCE } from '../game/rules.ts';
import { evaluatePosition, WIN_SCORE } from './evaluate.ts';

const DEFAULT_MAX_DEPTH = 3;
const DEFAULT_MAX_NODES = 20_000;
const MEANINGFUL_MOVE_SCORE_WINDOW = 200;
const MIN_MEANINGFUL_MOVES_TO_RESIGN = 3;
const MIN_FORCED_LOSS_SHARE_TO_RESIGN = 2 / 3;
const RANDOMNESS_BOUNDARY_ERROR = new Error('Random action outcome reached during deterministic search.');

export type SearchOptions = {
  maxDepth?: number;
  maxNodes?: number;
  maxTimeMs?: number;
};

export type SearchStatus = 'searched' | 'limited' | 'terminal' | 'unsupported';

export type SearchResult = {
  status: SearchStatus;
  action?: Action;
  score: number;
  depth: number;
  nodes: number;
  elapsedMs: number;
  principalVariation: Action[];
  resign?: boolean;
  reason?: 'random-evasion';
  limitReason?: 'time' | 'nodes';
};

type NodeResult = { score: number; principalVariation: Action[] };

class NodeLimitReached extends Error {}

function actionKey(action: Action): string {
  return `${action.kind}\u0000${action.from}\u0000${action.to}\u0000${action.promotion ?? ''}`;
}

function orderedActions(game: Game): Action[] {
  return getLegalActions(game).sort((a, b) => {
    const left = actionKey(a);
    const right = actionKey(b);
    return left < right ? -1 : left > right ? 1 : 0;
  });
}

function hasRandomOutcome(game: Game, action: Action): boolean {
  const attacker = game.board[action.from];
  const defender = game.board[action.to];
  return (action.kind === 'ranged' && !!defender?.evade)
    || (action.kind === 'melee' && attacker?.type === 'knight' && attacker.doubleDamage);
}

function outcomeRolls(game: Game, action: Action): { probability: number; roll: number }[] {
  if (action.kind === 'ranged' && game.board[action.to]?.evade) {
    return [{ probability: EVADE_CHANCE, roll: 0 }, { probability: 1 - EVADE_CHANCE, roll: EVADE_CHANCE }];
  }
  return [{ probability: 1 - KNIGHT_DOUBLE_DAMAGE_CHANCE, roll: KNIGHT_DOUBLE_DAMAGE_CHANCE }, { probability: KNIGHT_DOUBLE_DAMAGE_CHANCE, roll: 0 }];
}

function terminalScore(game: Game, perspective: Color, ply: number): number | undefined {
  if (game.status === 'draw') return 0;
  if (game.status === 'won') {
    return game.winner === perspective ? WIN_SCORE - ply : -WIN_SCORE + ply;
  }
  return undefined;
}

function validateOptions(options: SearchOptions): { maxDepth: number; maxNodes: number; maxTimeMs: number } {
  const maxDepth = options.maxDepth ?? DEFAULT_MAX_DEPTH;
  const maxNodes = options.maxNodes ?? DEFAULT_MAX_NODES;
  const maxTimeMs = options.maxTimeMs ?? Infinity;
  if (!Number.isInteger(maxDepth) || maxDepth < 1) throw new RangeError('maxDepth must be a positive integer.');
  if (!Number.isInteger(maxNodes) || maxNodes < 0) throw new RangeError('maxNodes must be a non-negative integer.');
  if (!(maxTimeMs > 0)) throw new RangeError('maxTimeMs must be positive.');
  return { maxDepth, maxNodes, maxTimeMs };
}

function noSearchResult(status: 'terminal' | 'unsupported', score: number, elapsedMs: number, reason?: 'random-evasion'): SearchResult {
  return { status, score, depth: 0, nodes: 0, elapsedMs, principalVariation: [], ...(reason ? { reason } : {}) };
}

/** Find a deterministic best action using the existing Clicker Chess rules. */
export function findBestAction(game: Game, options: SearchOptions = {}): SearchResult {
  const startedAt = Date.now();
  const { maxDepth, maxNodes, maxTimeMs } = validateOptions(options);
  const perspective = game.turn;

  const rootTerminal = terminalScore(game, perspective, 0);
  if (rootTerminal !== undefined) return noSearchResult('terminal', rootTerminal, Date.now() - startedAt);

  const rootActions = orderedActions(game);
  if (rootActions.length === 0) return noSearchResult('terminal', 0, Date.now() - startedAt);

  // If the budget cannot complete depth one, retain a stable legal fallback.
  let best: NodeResult = { score: evaluatePosition(game, perspective), principalVariation: [rootActions[0]] };
  let completedDepth = 0;
  let nodes = 0;
  let limited = false;
  let limitReason: SearchResult['limitReason'];

  const search = (state: Game, depth: number, alphaIn: number, betaIn: number, ply: number): NodeResult => {
    if (nodes >= maxNodes || Date.now() - startedAt >= maxTimeMs) throw new NodeLimitReached();
    nodes += 1;

    const terminal = terminalScore(state, perspective, ply);
    if (terminal !== undefined) return { score: terminal, principalVariation: [] };

    const actions = orderedActions(state);
    if (actions.length === 0) return { score: 0, principalVariation: [] };
    if (depth === 0) return { score: evaluatePosition(state, perspective), principalVariation: [] };

    const maximizing = state.turn === perspective;
    let alpha = alphaIn;
    let beta = betaIn;
    let bestScore = maximizing ? -Infinity : Infinity;
    let bestLine: Action[] = [];

    for (const action of actions) {
      let child: NodeResult;
      if (hasRandomOutcome(state, action)) {
        // A chance node must combine exact outcome values. Search both branches
        // with full windows; alpha-beta bounds from one branch are not values
        // that can safely be averaged with the other branch.
        const outcomes = outcomeRolls(state, action).map(({ probability, roll }) => ({
          probability,
          result: search(applyAction(state, action, () => roll), depth - 1, -Infinity, Infinity, ply + 1),
        }));
        child = {
          score: outcomes.reduce((score, outcome) => score + outcome.probability * outcome.result.score, 0),
          principalVariation: [action, ...outcomes.reduce((likely, outcome) => outcome.probability > likely.probability ? outcome : likely).result.principalVariation],
        };
      } else {
        const next = applyAction(state, action, () => { throw RANDOMNESS_BOUNDARY_ERROR; });
        child = search(next, depth - 1, alpha, beta, ply + 1);
        child.principalVariation.unshift(action);
      }
      const improves = maximizing ? child.score > bestScore : child.score < bestScore;
      if (improves) {
        bestScore = child.score;
        bestLine = child.principalVariation;
      }
      if (maximizing) alpha = Math.max(alpha, bestScore);
      else beta = Math.min(beta, bestScore);
      if (alpha >= beta) break;
    }

    return { score: bestScore, principalVariation: bestLine };
  };

  function forcedLossAcrossMeaningfulMoves(depth: number): boolean {
    const scores: number[] = [];
    for (const action of rootActions) {
      let score: number;
      if (hasRandomOutcome(game, action)) {
        const outcomes = outcomeRolls(game, action).map(({ probability, roll }) => ({
          probability,
          score: search(applyAction(game, action, () => roll), depth - 1, -Infinity, Infinity, 1).score,
        }));
        score = outcomes.reduce((total, outcome) => total + outcome.probability * outcome.score, 0);
      } else {
        const next = applyAction(game, action, () => { throw RANDOMNESS_BOUNDARY_ERROR; });
        score = search(next, depth - 1, -Infinity, Infinity, 1).score;
      }
      scores.push(score);
    }
    const bestScore = Math.max(...scores);
    const meaningfulScores = scores.filter(score => bestScore - score <= MEANINGFUL_MOVE_SCORE_WINDOW);
    if (meaningfulScores.length < MIN_MEANINGFUL_MOVES_TO_RESIGN) return false;
    const forcedLosses = meaningfulScores.filter(score => score <= -WIN_SCORE / 2).length;
    return forcedLosses / meaningfulScores.length >= MIN_FORCED_LOSS_SHARE_TO_RESIGN;
  }

  for (let depth = 1; depth <= maxDepth; depth += 1) {
    try {
      best = search(game, depth, -Infinity, Infinity, 0);
      completedDepth = depth;
    } catch (error) {
      if (!(error instanceof NodeLimitReached)) throw error;
      limited = true;
      limitReason = Date.now() - startedAt >= maxTimeMs ? 'time' : 'nodes';
      break;
    }
  }

  let resign = false;
  if (completedDepth >= 2) {
    try { resign = forcedLossAcrossMeaningfulMoves(completedDepth); }
    catch (error) {
      if (!(error instanceof NodeLimitReached)) throw error;
      // An incomplete candidate sweep is not strong enough evidence to resign.
    }
  }

  return {
    status: limited ? 'limited' : 'searched',
    action: best.principalVariation[0],
    score: best.score,
    depth: completedDepth,
    nodes,
    elapsedMs: Date.now() - startedAt,
    principalVariation: best.principalVariation,
    ...(resign ? { resign: true } : {}),
    ...(limitReason ? { limitReason } : {}),
  };
}

export { evaluatePosition } from './evaluate.ts';

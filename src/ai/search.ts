import type { Action, Game } from '../game/types.ts';
import { evaluatePosition, WIN_SCORE } from './evaluate.ts';
import { createSearchCore, orderedActions, terminalScore, type NodeResult } from './searchCore.ts';

const DEFAULT_MAX_DEPTH = 3;
const DEFAULT_MAX_NODES = 20_000;
const MEANINGFUL_MOVE_SCORE_WINDOW = 200;
const MIN_MEANINGFUL_MOVES_TO_RESIGN = 3;
const MIN_FORCED_LOSS_SHARE_TO_RESIGN = 2 / 3;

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
  resignationCheckLimited?: boolean;
  reason?: 'random-evasion';
  limitReason?: 'time' | 'nodes';
};

class NodeLimitReached extends Error {}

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

  const { search, searchAction } = createSearchCore(perspective, () => {
    if (nodes >= maxNodes || Date.now() - startedAt >= maxTimeMs) throw new NodeLimitReached();
    nodes += 1;
  });

  function forcedLossAcrossMeaningfulMoves(depth: number): boolean {
    const scores: number[] = [];
    for (const action of rootActions) {
      scores.push(searchAction(game, action, depth - 1, -Infinity, Infinity, 1).score);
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
  let resignationCheckLimited = false;
  if (completedDepth >= 2) {
    try { resign = forcedLossAcrossMeaningfulMoves(completedDepth); }
    catch (error) {
      if (!(error instanceof NodeLimitReached)) throw error;
      resignationCheckLimited = true;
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
    ...(resignationCheckLimited ? { resignationCheckLimited: true } : {}),
    ...(limitReason ? { limitReason } : {}),
  };
}

export { evaluatePosition } from './evaluate.ts';

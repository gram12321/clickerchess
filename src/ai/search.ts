import type { Action, Color, Game, Unit } from '../game/types.ts';
import { getLegalActions } from '../game/actions.ts';
import { applyAction } from '../game/rpg.ts';
import { evaluatePosition } from './evaluate.ts';

const DEFAULT_MAX_DEPTH = 3;
const DEFAULT_MAX_NODES = 20_000;
const WIN_SCORE = 1_000_000;
const RANDOMNESS_BOUNDARY_ERROR = new Error('Random action outcome reached during deterministic search.');

export type SearchOptions = {
  maxDepth?: number;
  maxNodes?: number;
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
  reason?: 'random-evasion';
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

function isRandomPosition(game: Game): boolean {
  return Object.values(game.board).some((unit): unit is Unit => unit !== undefined && unit.evade);
}

function terminalScore(game: Game, perspective: Color, ply: number): number | undefined {
  if (game.status === 'draw') return 0;
  if (game.status === 'won') {
    return game.winner === perspective ? WIN_SCORE - ply : -WIN_SCORE + ply;
  }
  return undefined;
}

function validateOptions(options: SearchOptions): { maxDepth: number; maxNodes: number } {
  const maxDepth = options.maxDepth ?? DEFAULT_MAX_DEPTH;
  const maxNodes = options.maxNodes ?? DEFAULT_MAX_NODES;
  if (!Number.isInteger(maxDepth) || maxDepth < 1) throw new RangeError('maxDepth must be a positive integer.');
  if (!Number.isInteger(maxNodes) || maxNodes < 0) throw new RangeError('maxNodes must be a non-negative integer.');
  return { maxDepth, maxNodes };
}

function noSearchResult(status: 'terminal' | 'unsupported', score: number, elapsedMs: number, reason?: 'random-evasion'): SearchResult {
  return { status, score, depth: 0, nodes: 0, elapsedMs, principalVariation: [], ...(reason ? { reason } : {}) };
}

/** Find a deterministic best action using the existing Clicker Chess rules. */
export function findBestAction(game: Game, options: SearchOptions = {}): SearchResult {
  const startedAt = Date.now();
  const { maxDepth, maxNodes } = validateOptions(options);
  const perspective = game.turn;

  if (isRandomPosition(game)) {
    return noSearchResult('unsupported', 0, Date.now() - startedAt, 'random-evasion');
  }

  const rootTerminal = terminalScore(game, perspective, 0);
  if (rootTerminal !== undefined) return noSearchResult('terminal', rootTerminal, Date.now() - startedAt);

  const rootActions = orderedActions(game);
  if (rootActions.length === 0) return noSearchResult('terminal', 0, Date.now() - startedAt);

  // If the budget cannot complete depth one, retain a stable legal fallback.
  let best: NodeResult = { score: evaluatePosition(game, perspective), principalVariation: [rootActions[0]] };
  let completedDepth = 0;
  let nodes = 0;
  let limited = false;

  const search = (state: Game, depth: number, alphaIn: number, betaIn: number, ply: number): NodeResult => {
    if (nodes >= maxNodes) throw new NodeLimitReached();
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
      const next = applyAction(state, action, () => { throw RANDOMNESS_BOUNDARY_ERROR; });
      const child = search(next, depth - 1, alpha, beta, ply + 1);
      const improves = maximizing ? child.score > bestScore : child.score < bestScore;
      if (improves) {
        bestScore = child.score;
        bestLine = [action, ...child.principalVariation];
      }
      if (maximizing) alpha = Math.max(alpha, bestScore);
      else beta = Math.min(beta, bestScore);
      if (alpha >= beta) break;
    }

    return { score: bestScore, principalVariation: bestLine };
  };

  for (let depth = 1; depth <= maxDepth; depth += 1) {
    try {
      best = search(game, depth, -Infinity, Infinity, 0);
      completedDepth = depth;
    } catch (error) {
      if (!(error instanceof NodeLimitReached)) throw error;
      limited = true;
      break;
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
  };
}

export { evaluatePosition } from './evaluate.ts';

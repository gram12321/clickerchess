import { getLegalActions } from '../game/actions.ts';
import { applyAction } from '../game/rpg.ts';
import { EVADE_CHANCE, KNIGHT_DOUBLE_DAMAGE_CHANCE } from '../game/rules.ts';
import type { Action, Color, Game } from '../game/types.ts';
import { evaluatePosition, WIN_SCORE } from './evaluate.ts';
import type { SearchOptions } from './search.ts';

export type AnalysisLine = { action: Action; score: number; principalVariation: Action[] };
export type AnalysisResult = {
  status: 'searched' | 'limited' | 'terminal';
  depth: number;
  nodes: number;
  elapsedMs: number;
  lines: AnalysisLine[];
  limitReason?: 'time' | 'nodes';
};

type NodeResult = { score: number; principalVariation: Action[] };
class NodeLimitReached extends Error {}

function actionKey(action: Action): string {
  return `${action.kind}\u0000${action.from}\u0000${action.to}\u0000${action.promotion ?? ''}`;
}

function orderedActions(game: Game): Action[] {
  return getLegalActions(game).sort((a, b) => {
    const left = actionKey(a), right = actionKey(b);
    return left < right ? -1 : left > right ? 1 : 0;
  });
}

function terminalScore(game: Game, perspective: Color, ply: number): number | undefined {
  if (game.status === 'draw') return 0;
  if (game.status === 'won') return game.winner === perspective ? WIN_SCORE - ply : -WIN_SCORE + ply;
  return undefined;
}

/** Analyze up to three distinct actions at the last completely searched depth. */
export function findTopActions(game: Game, options: SearchOptions & { continueAfterTime?: boolean; maxLines?: number } = {}): AnalysisResult {
  const startedAt = Date.now();
  const maxDepth = options.maxDepth ?? 3;
  const maxNodes = options.maxNodes ?? 20_000;
  const maxTimeMs = options.maxTimeMs ?? 5_000;
  const continueAfterTime = options.continueAfterTime ?? false;
  const maxLines = options.maxLines ?? 3;
  if (!Number.isInteger(maxDepth) || maxDepth < 1) throw new RangeError('maxDepth must be a positive integer.');
  if (!Number.isInteger(maxNodes) || maxNodes < 0) throw new RangeError('maxNodes must be a non-negative integer.');
  const actions = orderedActions(game);
  if (terminalScore(game, game.turn, 0) !== undefined || !actions.length) {
    return { status: 'terminal', depth: 0, nodes: 0, elapsedMs: Date.now() - startedAt, lines: [] };
  }
  let nodes = 0;
  const countNode = () => {
    if (nodes >= maxNodes || (!continueAfterTime && Date.now() - startedAt >= maxTimeMs)) throw new NodeLimitReached();
    nodes += 1;
  };
  const perspective = game.turn;

  const searchAction = (state: Game, action: Action, depth: number, alpha: number, beta: number, ply: number): NodeResult => {
    const attacker = state.board[action.from];
    const defender = state.board[action.to];
    const evade = action.kind === 'ranged' && !!defender?.evade;
    const double = action.kind === 'melee' && attacker?.type === 'knight' && attacker.doubleDamage;
    if (evade || double) {
      // Both outcomes need exact scores before averaging, not alpha-beta bounds.
      const outcomes = evade
        ? [{ probability: EVADE_CHANCE, roll: 0 }, { probability: 1 - EVADE_CHANCE, roll: EVADE_CHANCE }]
        : [{ probability: 1 - KNIGHT_DOUBLE_DAMAGE_CHANCE, roll: KNIGHT_DOUBLE_DAMAGE_CHANCE }, { probability: KNIGHT_DOUBLE_DAMAGE_CHANCE, roll: 0 }];
      const searched = outcomes.map(outcome => ({ ...outcome, result: search(applyAction(state, action, () => outcome.roll), depth, -Infinity, Infinity, ply) }));
      const likely = searched.reduce((best, outcome) => outcome.probability > best.probability ? outcome : best);
      return { score: searched.reduce((score, outcome) => score + outcome.probability * outcome.result.score, 0),
        principalVariation: [action, ...likely.result.principalVariation] };
    }
    const next = applyAction(state, action, () => { throw new Error('Unexpected random outcome in analysis.'); });
    const child = search(next, depth, alpha, beta, ply);
    return { score: child.score, principalVariation: [action, ...child.principalVariation] };
  };

  const search = (state: Game, depth: number, alphaIn: number, betaIn: number, ply: number): NodeResult => {
    countNode();
    const terminal = terminalScore(state, perspective, ply);
    if (terminal !== undefined) return { score: terminal, principalVariation: [] };
    const choices = orderedActions(state);
    if (!choices.length) return { score: 0, principalVariation: [] };
    if (depth === 0) return { score: evaluatePosition(state, perspective), principalVariation: [] };
    const maximizing = state.turn === perspective;
    let alpha = alphaIn, beta = betaIn;
    let best: NodeResult = { score: maximizing ? -Infinity : Infinity, principalVariation: [] };
    for (const action of choices) {
      const child = searchAction(state, action, depth - 1, alpha, beta, ply + 1);
      if (maximizing ? child.score > best.score : child.score < best.score) best = child;
      if (maximizing) alpha = Math.max(alpha, best.score);
      else beta = Math.min(beta, best.score);
      if (alpha >= beta) break;
    }
    return best;
  };

  let lines: AnalysisLine[] = [];
  let completedDepth = 0;
  let limited = false;
  let limitReason: AnalysisResult['limitReason'];
  for (let depth = 1; depth <= maxDepth; depth += 1) {
    if (!continueAfterTime && Date.now() - startedAt >= maxTimeMs) { limited = true; break; }
    try {
      countNode();
      // A full window for every root choice gives comparable, exact scores.
      const iteration = actions.map(action => ({ action, ...searchAction(game, action, depth - 1, -Infinity, Infinity, 1) }));
      iteration.sort((a, b) => b.score - a.score || (actionKey(a.action) < actionKey(b.action) ? -1 : actionKey(a.action) > actionKey(b.action) ? 1 : 0));
      lines = iteration.slice(0, Math.max(1, Math.min(20, maxLines)));
      completedDepth = depth;
    } catch (error) {
      if (!(error instanceof NodeLimitReached)) throw error;
      limited = true;
      limitReason = !continueAfterTime && Date.now() - startedAt >= maxTimeMs ? 'time' : 'nodes';
      break;
    }
  }
  return { status: limited ? 'limited' : 'searched', depth: completedDepth, nodes, elapsedMs: Date.now() - startedAt, lines, ...(limitReason ? { limitReason } : {}) };
}

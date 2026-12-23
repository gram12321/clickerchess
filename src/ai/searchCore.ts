import { getLegalActions } from '../game/actions.ts';
import { applyActionAssumingLegalForSearch } from '../game/rpg.ts';
import { EVADE_CHANCE, KNIGHT_DOUBLE_DAMAGE_CHANCE } from '../game/rules.ts';
import type { Action, Color, Game } from '../game/types.ts';
import { evaluatePositionWithCurrentLegalActions, WIN_SCORE } from './evaluate.ts';

export type NodeResult = { score: number; principalVariation: Action[] };
export const actionKey = (action: Action) => `${action.kind}\u0000${action.from}\u0000${action.to}\u0000${action.promotion ?? ''}`;
export function orderedActions(game: Game): Action[] {
  return getLegalActions(game).sort((a, b) => actionKey(a) < actionKey(b) ? -1 : actionKey(a) > actionKey(b) ? 1 : 0);
}
export function terminalScore(game: Game, perspective: Color, ply: number): number | undefined {
  if (game.status === 'draw') return 0;
  if (game.status === 'won') return game.winner === perspective ? WIN_SCORE - ply : -WIN_SCORE + ply;
  return undefined;
}

/** Shared chance-aware minimax and alpha-beta search. countNode enforces caller budgets. */
export function createSearchCore(perspective: Color, countNode: () => void) {
  let mateNodes = 0;
  const searchAction = (state: Game, action: Action, depth: number, alpha: number, beta: number, ply: number, capture?: (game: Game, result: NodeResult) => void): NodeResult => {
    const attacker = state.board[action.from];
    const defender = state.board[action.to];
    const evade = action.kind === 'ranged' && !!defender?.evade;
    const double = action.kind === 'melee' && attacker?.type === 'knight' && attacker.doubleDamage;
    if (evade || double) {
      const outcomes = evade
        ? [{ probability: EVADE_CHANCE, roll: 0 }, { probability: 1 - EVADE_CHANCE, roll: EVADE_CHANCE }]
        : [{ probability: 1 - KNIGHT_DOUBLE_DAMAGE_CHANCE, roll: KNIGHT_DOUBLE_DAMAGE_CHANCE }, { probability: KNIGHT_DOUBLE_DAMAGE_CHANCE, roll: 0 }];
      const searched = outcomes.map(outcome => {
        const next = applyActionAssumingLegalForSearch(state, action, () => outcome.roll);
        const before = mateNodes;
        const result = search(next, depth, -Infinity, Infinity, ply);
        if (mateNodes === before) capture?.(next, result);
        return { ...outcome, result };
      });
      const likely = searched.reduce((best, outcome) => outcome.probability > best.probability ? outcome : best);
      return { score: searched.reduce((score, outcome) => score + outcome.probability * outcome.result.score, 0), principalVariation: [action, ...likely.result.principalVariation] };
    }
    const next = applyActionAssumingLegalForSearch(state, action, () => { throw new Error('Unexpected random outcome in search.'); });
    const before = mateNodes;
    const child = search(next, depth, alpha, beta, ply);
    if (mateNodes === before) capture?.(next, child);
    return { score: child.score, principalVariation: [action, ...child.principalVariation] };
  };
  const search = (state: Game, depth: number, alphaIn: number, betaIn: number, ply: number): NodeResult => {
    countNode();
    const terminal = terminalScore(state, perspective, ply);
    if (terminal !== undefined) {
      if (terminal !== 0) mateNodes += 1;
      return { score: terminal, principalVariation: [] };
    }
    const choices = depth === 0 ? getLegalActions(state) : orderedActions(state);
    if (!choices.length) return { score: 0, principalVariation: [] };
    if (depth === 0) {
      return { score: evaluatePositionWithCurrentLegalActions(state, perspective, choices), principalVariation: [] };
    }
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
  return { search, searchAction };
}

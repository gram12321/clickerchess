import type { Action, Color, Game, Unit } from '../game/types.ts';
import { getLegalActions } from '../game/actions.ts';
import { opposite } from '../game/pieceTypes.ts';
import { PIECE_STATS, RANGED_DAMAGE, RANGED_RANGE, SLIDING_MAX_DISTANCE } from '../game/rules.ts';

export const WIN_SCORE = 1_000_000;
const MOBILITY_WEIGHT = 2;
// Conservative estimates of ability potential beyond the search horizon.
// The queen's built-in ranged ability is already included in its base value.
const RANGED_ABILITY_BONUS = 0.1;
const CRITICAL_ABILITY_BONUS = 0.05;
const EVADE_ABILITY_BONUS = 0.05;
// Keep heuristic positions well below terminal wins, even at maximum upgrades.
const MAX_HEURISTIC_SCORE = WIN_SCORE / 4;

// Values and weights are intentionally small and centralized for easy tuning.
const PIECE_VALUES: Record<Unit['type'], number> = {
  pawn: 100,
  knight: 300,
  bishop: 320,
  rook: 500,
  queen: 900,
  king: 400,
};

function terminalScore(game: Game, perspective: Color): number | undefined {
  if (game.status === 'draw') return 0;
  if (game.status === 'won') return game.winner === perspective ? WIN_SCORE : -WIN_SCORE;
  return undefined;
}

function materialScore(game: Game, perspective: Color): number {
  let score = 0;
  for (const unit of Object.values(game.board)) {
    if (!unit) continue;
    const base = PIECE_STATS[unit.type];
    // These are heuristic weights, not a conversion from combat hundredths to
    // centipawns. Baseline units retain their previous material values.
    const healthBonus = (unit.maxHp / base.maxHp - 1) * 0.5;
    const meleeBonus = (unit.damage / base.damage - 1) * 0.3;
    const rangedBonus = unit.ranged
      ? (unit.rangedDamage / RANGED_DAMAGE - 1) * 0.3
        + (Math.min(unit.range, SLIDING_MAX_DISTANCE) - RANGED_RANGE) * 0.1
      : 0;
    const abilityBonus = (unit.ranged && (unit.type === 'bishop' || unit.type === 'rook') ? RANGED_ABILITY_BONUS : 0)
      + (unit.doubleDamage && unit.type === 'knight' ? CRITICAL_ABILITY_BONUS : 0)
      + (unit.evade && unit.type === 'king' ? EVADE_ABILITY_BONUS : 0);
    // A surviving unit retains its full offensive capability: early damage is
    // worth less, while the full unit value is still bounded at 100%.
    const healthRatio = unit.hp / unit.maxHp;
    const healthValue = 1 - (1 - healthRatio) ** 2;
    const value = PIECE_VALUES[unit.type] * healthValue
      * (1 + healthBonus + meleeBonus + rangedBonus + abilityBonus);
    score += unit.color === perspective ? value : -value;
  }
  return score;
}

function mobilityScore(game: Game, perspective: Color, currentActions: readonly Action[]): number {
  const opponent = opposite(perspective);
  const perspectiveActions = game.turn === perspective
    ? currentActions.length
    : getLegalActions({ ...game, turn: perspective }).length;
  const opponentActions = game.turn === opponent
    ? currentActions.length
    : getLegalActions({ ...game, turn: opponent }).length;
  return (perspectiveActions - opponentActions) * MOBILITY_WEIGHT;
}

function scorePosition(game: Game, perspective: Color, currentActions: readonly Action[]): number {
  if (!currentActions.length) return 0;
  const score = materialScore(game, perspective) + mobilityScore(game, perspective, currentActions);
  return Math.max(-MAX_HEURISTIC_SCORE, Math.min(MAX_HEURISTIC_SCORE, score));
}

/** @internal Reuses legal actions already generated for the current search state. */
export function evaluatePositionWithCurrentLegalActions(game: Game, perspective: Color, currentActions: readonly Action[]): number {
  const terminal = terminalScore(game, perspective);
  if (terminal !== undefined) return terminal;
  return scorePosition(game, perspective, currentActions);
}

/** Evaluate a position from one fixed player's perspective. Positive is good for that player. */
export function evaluatePosition(game: Game, perspective: Color): number {
  const terminal = terminalScore(game, perspective);
  if (terminal !== undefined) return terminal;
  return scorePosition(game, perspective, getLegalActions(game));
}

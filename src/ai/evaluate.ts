import type { Color, Game, Unit } from '../game/types.ts';
import { getLegalActions } from '../game/actions.ts';
import { opposite } from '../game/pieceTypes.ts';

export const WIN_SCORE = 1_000_000;
const MOBILITY_WEIGHT = 2;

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
    const value = PIECE_VALUES[unit.type] * unit.hp / unit.maxHp;
    score += unit.color === perspective ? value : -value;
  }
  return score;
}

function mobilityScore(game: Game, perspective: Color): number {
  const perspectiveActions = getLegalActions({ ...game, turn: perspective }).length;
  const opponentActions = getLegalActions({ ...game, turn: opposite(perspective) }).length;
  return (perspectiveActions - opponentActions) * MOBILITY_WEIGHT;
}

/** Evaluate a position from one fixed player's perspective. Positive is good for that player. */
export function evaluatePosition(game: Game, perspective: Color): number {
  const terminal = terminalScore(game, perspective);
  if (terminal !== undefined) return terminal;
  if (getLegalActions(game).length === 0) return 0;
  return materialScore(game, perspective) + mobilityScore(game, perspective);
}

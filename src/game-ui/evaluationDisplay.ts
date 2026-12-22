import type { SearchResult } from '../ai/search.ts';
import { WIN_SCORE } from '../ai/evaluate.ts';
import type { Game } from '../game/types.ts';

export type EvaluationDisplay = {
  kind: 'score' | 'terminal' | 'unsupported' | 'decisive';
  label: string;
  detail: string;
  /** White's share of the visual bar, not a probability. */
  whiteShare?: number;
};

function depthDetail(result: SearchResult): string {
  if (result.depth === 0) return 'Static estimate · No completed search';
  return result.status === 'limited'
    ? `Depth ${result.depth} · ${result.limitReason === 'time' ? 'Time budget reached' : 'Search safety limit reached'}`
    : `Depth ${result.depth}`;
}

function scoreLabel(whiteScore: number): string {
  const rounded = Math.round(Math.abs(whiteScore) / 10) / 10;
  if (rounded === 0) return '0.0';
  return `${whiteScore > 0 ? '+' : '\u2212'}${rounded.toFixed(1)}`;
}

/** Present search results consistently from White's perspective. */
export function presentEvaluation(game: Game, result: SearchResult): EvaluationDisplay {
  // The actual outcome is authoritative, even when search models evade as a
  // probability-weighted estimate.
  if (game.status === 'won') {
    if (!game.winner) return { kind: 'terminal', label: 'Game over', detail: 'Game over' };
    return {
      kind: 'terminal',
      label: game.winner === 'white' ? 'White wins' : 'Black wins',
      detail: game.endReason === 'resignation' ? 'Resignation' : 'King defeated',
      whiteShare: game.winner === 'white' ? 1 : 0,
    };
  }
  if (game.status === 'draw') return { kind: 'terminal', label: 'Draw', detail: 'Game over', whiteShare: 0.5 };
  if (result.status === 'unsupported') {
    return {
      kind: 'unsupported',
      label: 'Unavailable',
      detail: 'The search cannot evaluate this position (unsupported search case, such as a random King-evasion outcome).',
    };
  }
  // In a playing position the only terminal result is no legal action, a draw.
  if (result.status === 'terminal') return { kind: 'terminal', label: 'Draw', detail: 'No legal actions', whiteShare: 0.5 };

  const whiteScore = game.turn === 'white' ? result.score : -result.score;
  const absoluteScore = Math.abs(result.score);
  // A probability-weighted possible win is neither a forced win nor a
  // meaningful pawn-scale score.
  if (absoluteScore >= WIN_SCORE / 100 && absoluteScore < WIN_SCORE - result.depth) {
    return { kind: 'score', label: `${whiteScore > 0 ? 'White' : 'Black'} favored (chance)`, detail: depthDetail(result), whiteShare: whiteScore > 0 ? 0.9 : 0.1 };
  }
  // A searched terminal score is the win sentinel adjusted by at most depth
  // plies; unlike a finished game it describes a line found by the search.
  if (result.depth > 0 && absoluteScore >= WIN_SCORE - result.depth && absoluteScore <= WIN_SCORE) {
    return {
      kind: 'decisive',
      label: whiteScore > 0 ? 'White winning line' : 'Black winning line',
      detail: depthDetail(result),
      whiteShare: whiteScore > 0 ? 0.97 : 0.03,
    };
  }

  // Compress extreme values while keeping a sliver of each side visible. The
  // bar visualizes the heuristic advantage; it is not a win probability.
  const whiteShare = Math.max(0.05, Math.min(0.95, 0.5 + Math.atan(whiteScore / 400) / Math.PI));
  return { kind: 'score', label: scoreLabel(whiteScore), detail: depthDetail(result), whiteShare };
}


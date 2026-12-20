import { useState } from 'react';
import type { AnalysisLine, AnalysisResult } from '../ai/analysis.ts';
import { WIN_SCORE } from '../ai/evaluate.ts';
import { applyAction, type Action, type Game } from '../game/rpg';
import { presentEvaluation } from './evaluationDisplay';
import { useAnalysis } from './useAnalysis';
import './analysis.css';

function describeAction(game: Game, action: Action): string {
  const unit = game.board[action.from];
  const actor = unit ? `${unit.color} ${unit.type}` : game.turn;
  const verb = { move: 'moves', melee: 'attacks', ranged: 'fires at', castle: 'castles', enPassant: 'attacks en passant' }[action.kind];
  return `${actor} ${verb} ${action.from} → ${action.to}${action.promotion ? `, promotes to ${action.promotion}` : ''}`;
}

function describeLine(game: Game, line: AnalysisLine): string[] {
  let position = game;
  return line.principalVariation.map(action => {
    const description = describeAction(position, action);
    // The engine's displayed principal variation follows the more likely hit.
    position = applyAction(position, action, () => 1);
    return description;
  });
}

function lineScore(game: Game, result: AnalysisResult, line: AnalysisLine): string {
  const whiteScore = game.turn === 'white' ? line.score : -line.score;
  // Averaging a possible win with another outcome can produce a large expected
  // score; it is not itself a forced win or a meaningful pawn-scale number.
  if (Math.abs(line.score) >= WIN_SCORE / 100 && Math.abs(line.score) < WIN_SCORE - result.depth) {
    return `${whiteScore > 0 ? 'White' : 'Black'} favored (chance)`;
  }
  return presentEvaluation(game, {
    status: result.status, score: line.score, action: line.action, principalVariation: line.principalVariation,
    depth: result.depth, nodes: result.nodes, elapsedMs: result.elapsedMs,
  }).label;
}

function AnalysisContent({ game }: { game: Game }) {
  const analysis = useAnalysis(game, true);
  if (analysis.status === 'pending') return <p className="analysis-status" role="status">Analyzing this position…</p>;
  if (analysis.status === 'error') return <p className="analysis-status" role="status">Analysis is unavailable. Close and reopen to try again.</p>;
  const { result } = analysis;
  if (result.status === 'terminal') return <p className="analysis-status" role="status">The game is over; there are no moves to analyze.</p>;
  if (!result.lines.length) return <p className="analysis-status" role="status">The search limit was reached before a complete ranking was found.</p>;
  return <>
    <p className="analysis-meta" role="status">Depth {result.depth} {result.depth === 1 ? 'ply' : 'plies'}{result.status === 'limited' ? ' · Search limit reached' : ''}</p>
    <p className="analysis-hint">Estimates use ClickerChess rules, not a standard chess engine. + favors White, − favors Black; scores are not win probabilities.</p>
    <ol className="analysis-lines" aria-label="Top engine moves">
      {result.lines.map((line, index) => {
        const moves = describeLine(game, line);
        return <li className="analysis-line" key={`${line.action.kind}-${line.action.from}-${line.action.to}-${line.action.promotion ?? ''}`}>
          <div className="analysis-line-heading"><span className="analysis-rank" aria-hidden="true">{index + 1}</span>
            <strong>{moves[0]}</strong><span className="analysis-score"><span className="visually-hidden">Score: </span>{lineScore(game, result, line)}</span>
          </div>
          {moves.length > 1 && <ol className="analysis-continuation" aria-label={`Continuation for choice ${index + 1}`}>
            {moves.slice(1).map((move, ply) => <li key={ply}>{move}</li>)}
          </ol>}
        </li>;
      })}
    </ol>
    <p className="analysis-hint">Continuations show the best replies found; if a King can evade, the shown line assumes the attack hits.</p>
  </>;
}

export function AnalysisPanel({ game }: { game: Game }) {
  const [open, setOpen] = useState(false);
  return <section className="battle-card analysis-panel" aria-labelledby="analysis-heading">
    <div className="panel-heading">
      <h2 id="analysis-heading">Engine analysis</h2>
      <button className="action-button" type="button" aria-expanded={open} aria-controls="analysis-content" onClick={() => setOpen(value => !value)}>
        {open ? 'Close analysis' : 'Analyze position'}
      </button>
    </div>
    <div id="analysis-content">{open && <AnalysisContent game={game} />}</div>
  </section>;
}

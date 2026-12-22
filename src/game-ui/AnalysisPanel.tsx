import { useMemo, useState } from 'react';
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

function AnalysisContent({ game, options }: { game: Game; options: { maxDepth: number; maxTimeMs: number; continueAfterTime: boolean; maxLines: number } }) {
  const analysis = useAnalysis(game, true, options);
  if (analysis.status === 'pending') return <div className="analysis-progress"><p className="analysis-status" role="status">Preparing search: up to depth {options.maxDepth} moves, showing {options.maxLines} candidate {options.maxLines === 1 ? 'line' : 'lines'}. Results appear after each completed depth.{options.continueAfterTime ? ` Search continues beyond the ${options.maxTimeMs / 1000}s time budget, up to the selected depth or safety cap.` : ` Search stops at the ${options.maxTimeMs / 1000}s budget.`}</p><progress aria-label="Analysis search is starting" /></div>;
  if (analysis.status === 'error') return <p className="analysis-status" role="status">The analysis worker stopped unexpectedly before returning a result. Close and reopen to retry. Your position was not changed.</p>;
  const { result } = analysis;
  if (result.status === 'terminal') return <p className="analysis-status" role="status">The game is over; there are no moves to analyze.</p>;
  if (!result.lines.length) return analysis.searching
    ? <div className="analysis-progress"><p className="analysis-status" role="status">Searching for the first complete ranking.</p><progress aria-label="Analysis search in progress" /></div>
    : <p className="analysis-status" role="status">The search limit was reached before a complete ranking was found.</p>;
  return <>
    <p className="analysis-meta" role="status">{analysis.searching ? `Searching · showing completed depth ${result.depth}` : `Search finished at depth ${result.depth}`}{result.status === 'limited' ? ` · ${result.limitReason === 'nodes' ? 'Engine safety cap reached' : 'Time budget reached'}; showing last complete depth.` : ''}</p>
    {analysis.notice && <p className="analysis-status" role="status">{analysis.notice} Showing the previous result.</p>}
    {analysis.searching && <progress className="analysis-progress-bar" aria-label="Analysis search in progress" />}
    <ol key={result.depth} className={`analysis-lines${analysis.searching ? ' analysis-lines-updating' : ''}`} aria-label="Top engine moves">
      {result.lines.map((line, index) => {
        const partial = analysis.partialLines[index];
        const moves = describeLine(game, partial?.line ?? line);
        return <li className="analysis-line" key={`${line.action.kind}-${line.action.from}-${line.action.to}-${line.action.promotion ?? ''}`}>
          <div className="analysis-line-heading"><span className="analysis-rank" aria-hidden="true">{index + 1}</span>
            <strong>{moves[0]}</strong><span className="analysis-score"><span className="visually-hidden">Score at depth {result.depth}: </span>{lineScore(game, result, line)}{partial && <small aria-hidden="true"> D{result.depth}</small>}</span>
          </div>
          {partial && <span className="analysis-depth" aria-hidden="true">D{partial.depth}</span>}
          {moves.length > 1 && <ol className="analysis-continuation" aria-label={`Continuation for choice ${index + 1}${partial ? ` at depth ${partial.depth}; rank and score at depth ${result.depth}` : ''}`}>
            {moves.slice(1).map((move, ply) => <li key={ply}>{move}</li>)}
          </ol>}
        </li>;
      })}
    </ol>
  </>;
}

export function AnalysisPanel({ game }: { game: Game }) {
  const [open, setOpen] = useState(false);
  const [maxDepth, setMaxDepth] = useState(3);
  const [maxTimeMs, setMaxTimeMs] = useState(3000);
  const [continueAfterTime, setContinueAfterTime] = useState(false);
  const [maxLines, setMaxLines] = useState(1);
  const options = useMemo(() => ({ maxDepth, maxTimeMs, continueAfterTime, maxLines }), [maxDepth, maxTimeMs, continueAfterTime, maxLines]);
  return <section className="battle-card analysis-panel" aria-labelledby="analysis-heading">
    <div className="panel-heading">
      <h2 id="analysis-heading">Engine analysis</h2>
      <button className="action-button" type="button" aria-expanded={open} aria-controls="analysis-content" onClick={() => setOpen(value => !value)}>
        {open ? 'Close analysis' : 'Analyze position'}
      </button>
    </div>
    <div id="analysis-content">{open && <><div className="analysis-options" aria-label="Analysis search options">
      <label>Depth <select value={maxDepth} onChange={event => setMaxDepth(Number(event.target.value))}>{[2, 3, 4, 5, 6, 7, 8].map(depth => <option key={depth} value={depth}>{depth} moves</option>)}</select></label>
      <label>Time <select value={maxTimeMs} onChange={event => setMaxTimeMs(Number(event.target.value))}>{[1000, 3000, 5000, 10000].map(time => <option key={time} value={time}>{time / 1000}s</option>)}</select></label>
      <label>Lines <select value={maxLines} onChange={event => setMaxLines(Number(event.target.value))}>{[1, 2, 3, 5, 8, 10].map(count => <option key={count} value={count}>{count} {count === 1 ? 'line' : 'lines'}</option>)}</select></label>
      <label className="analysis-continue"><input type="checkbox" checked={continueAfterTime} onChange={event => setContinueAfterTime(event.target.checked)} /> Keep searching after time</label>
    </div><AnalysisContent game={game} options={options} /></>}</div>
  </section>;
}





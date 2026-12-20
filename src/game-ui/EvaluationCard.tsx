import type { Game } from '../game/rpg';
import { ActionArt } from './ActionArt';
import { presentEvaluation } from './evaluationDisplay';
import { usePositionEvaluation } from './usePositionEvaluation';
import './evaluation.css';

export function EvaluationCard({ game }: { game: Game }) {
  const evaluation = usePositionEvaluation(game);
  const display = evaluation.status === 'ready' ? presentEvaluation(game, evaluation.result) : null;

  return <section className="battle-card evaluation-card" aria-labelledby="evaluation-heading">
    <div className="panel-heading">
      <h2 id="evaluation-heading"><ActionArt name="ability" /> Position evaluation</h2>
      <span className="evaluation-live">Live</span>
    </div>
    <div className="evaluation-content" aria-live="polite" aria-atomic="true" aria-busy={evaluation.status === 'pending'}>
      {display?.whiteShare !== undefined && <div className="evaluation-meter" aria-hidden="true">
        <span className="evaluation-side-label">Black</span>
        <div className="evaluation-bar">
          <div className="evaluation-bar-white" style={{ height: `${display.whiteShare * 100}%` }} />
          <div className="evaluation-bar-center" />
        </div>
        <span className="evaluation-side-label">White</span>
      </div>}
      <div className="evaluation-reading">
        {evaluation.status === 'pending' && <>
          <strong className="evaluation-state">Analyzing…</strong>
          <span className="evaluation-detail">Evaluating the current position.</span>
        </>}
        {evaluation.status === 'error' && <>
          <strong className="evaluation-state">Unavailable</strong>
          <span className="evaluation-detail">The position could not be evaluated.</span>
        </>}
        {display && <>
          <strong className={display.kind === 'score' ? 'evaluation-score' : 'evaluation-state'}>{display.label}</strong>
          <span className="evaluation-detail">{display.detail}</span>
        </>}
      </div>
    </div>
    <p className="evaluation-explanation">Heuristic score: positive favors White, negative favors Black. The bar is not a win probability.</p>
  </section>;
}

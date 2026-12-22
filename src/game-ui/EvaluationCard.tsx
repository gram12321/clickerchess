import type { Game } from '../game/rpg';
import { presentEvaluation } from './evaluationDisplay';
import type { PositionEvaluation } from './usePositionEvaluation';
import { Tooltip } from './Tooltip';
import './evaluation.css';

type Props = { game: Game; evaluation: PositionEvaluation };

export function EvaluationRail({ game, evaluation }: Props) {
  const display = evaluation.status === 'ready' ? presentEvaluation(game, evaluation.result) : null;
  const share = display?.whiteShare;
  const label = display?.label ?? (evaluation.status === 'pending' ? '…' : 'Unavailable');
  const depth = evaluation.status === 'ready' ? evaluation.result.depth : 0;
  const accessibleLabel = `Current position ${label}${depth > 0 ? `, depth ${depth}` : ''}`;

  return <div className={`evaluation-rail${share === undefined ? ' evaluation-rail-empty' : ''}`} role="group" aria-label={accessibleLabel}>
    <div className="evaluation-rail-track" aria-hidden="true">
      {share !== undefined && <div className="evaluation-rail-white" style={{ height: `${share * 100}%` }} />}
      <div className="evaluation-rail-center" />
    </div>
    <div className="evaluation-rail-reading" aria-live="polite" aria-atomic="true" aria-busy={evaluation.status === 'pending'}>
      <strong className="evaluation-rail-score">{label}</strong>
      {depth > 0 && <span className="evaluation-rail-depth" aria-hidden="true">D{depth}</span>}
    </div>
    <Tooltip className="evaluation-help" content="1.0 = one full-health pawn. + favors White; − favors Black." interactiveChild>
      <button className="evaluation-help-trigger" type="button" aria-label="Score guide">i</button>
    </Tooltip>
  </div>;
}

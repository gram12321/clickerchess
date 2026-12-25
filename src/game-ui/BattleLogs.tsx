import { formatStat } from '../game/rules';
import { memo, useLayoutEffect, useRef } from 'react';
import type { ActionRecord, Game } from '../game/rpg';
import { Glyph, PieceGlyph } from './Glyph';
import { presentEvaluation } from './evaluationDisplay';
import type { PositionEvaluation } from './usePositionEvaluation';
import './moveHistory.css';

type HistoryProps = {
  history: readonly ActionRecord[];
  /** Initial position at index 0, followed by each committed position. */
  positions: readonly Game[];
  evaluations: readonly PositionEvaluation[];
};

type EvaluationReading = { label: string };

function ActionDetails({ record }: { record: ActionRecord }) {
  const target = record.events.find(event => event.type === 'damage' || event.type === 'evade');
  const damageEvents = record.events.filter(event => event.type === 'damage');
  const movements = record.events.filter(event => event.type === 'move');
  const actorMove = movements.find(event => event.from === record.from);
  const promotion = record.events.find(event => event.type === 'promotion');
  const isAttack = record.kind === 'melee' || record.kind === 'ranged' || record.kind === 'enPassant';

  return <details className="history-details">
    <summary>Details <span className="visually-hidden">for {record.color} {record.actor} from {record.from} to {record.to}</span></summary>
    <div className="history-details-content">
      {target && <p><Glyph name="target" /><span className="visually-hidden">Target: </span><PieceGlyph piece={target.unit} /><span className="visually-hidden">{target.unit.color} {target.unit.type} on </span>{target.square}.</p>}
      {damageEvents.map((damage, index) => <p key={`${damage.square}-${index}`}>
        {index > 0 && <><span className="history-retaliation">Retaliation: </span><span className="visually-hidden">Retaliation damage. </span></>}
        <Glyph name="damage" /><span className="visually-hidden">{formatStat(damage.amount)} damage. </span>{formatStat(damage.amount)} <Glyph name="hp" /><span className="visually-hidden">{formatStat(damage.unit.hp)} of {formatStat(damage.unit.maxHp)} HP remaining</span>{formatStat(damage.unit.hp)}/{formatStat(damage.unit.maxHp)}{damage.unit.hp === 0 && <> <Glyph name="defeat" /><span className="visually-hidden"> Defeated</span></>}.
      </p>)}
      {target?.type === 'evade' && <p><Glyph name="evade" /><span className="visually-hidden">Attack evaded. </span><Glyph name="hp" /><span className="visually-hidden">{formatStat(target.unit.hp)} of {formatStat(target.unit.maxHp)} HP remaining</span>{formatStat(target.unit.hp)}/{formatStat(target.unit.maxHp)}.</p>}
      {isAttack
        ? <p><Glyph name="move" /><span className="visually-hidden">{actorMove ? `Attacker moved to ${actorMove.to}.` : `Attacker remained on ${record.from}.`}</span>{actorMove ? actorMove.to : record.from}</p>
        : movements.map((movement, index) => <p key={index}><Glyph name="move" /><span className="visually-hidden">{movement.unit.type} moved from {movement.from} to {movement.to}.</span><PieceGlyph piece={movement.unit} />{movement.to}</p>)}
      {promotion && <p><Glyph name="promotion" /><span className="visually-hidden">Promoted to {promotion.unit.type}.</span><PieceGlyph piece={promotion.unit} /></p>}
    </div>
  </details>;
}

function evaluationReading(position: Game | undefined, evaluation: PositionEvaluation | undefined): EvaluationReading {
  let label = 'Pending';
  if (!position) {
    label = 'Unavailable';
  } else if (position.status === 'won') {
    label = position.winner ? `${position.winner === 'white' ? 'White' : 'Black'} wins` : 'Game over';
  } else if (position.status === 'draw') {
    label = 'Draw';
  } else if (evaluation?.status === 'error') {
    label = 'Unavailable';
  } else if (evaluation?.status === 'ready') {
    const display = presentEvaluation(position, evaluation.result);
    label = display.label;
  }
  return { label };
}

function HistoryAction({ record, position, evaluation }: {
  record: ActionRecord;
  position: Game | undefined;
  evaluation: PositionEvaluation | undefined;
}) {
  const verb = { move: '', melee: 'attacks', ranged: 'fires', castle: 'castles', enPassant: 'en passant' }[record.kind];
  const promotion = record.events.find(event => event.type === 'promotion');
  const reading = evaluationReading(position, evaluation);
  return <div className="history-action">
    <span className="history-route">
      {record.kind === 'ranged' && <Glyph name="range" />}
      <PieceGlyph piece={{ type: record.actor, color: record.color }} />
      <span className="visually-hidden">{record.color} {record.actor} </span>{verb && <span>{verb} </span>}{record.from} &rarr; {record.to}{promotion && <> = {promotion.unit.type}</>}
    </span>
    <div className="history-meta"><span className="history-evaluation">
      <span className="visually-hidden">Score after this action: </span>{reading.label}
    </span><ActionDetails record={record} /></div>
  </div>;
}

export const BattleLogs = memo(function BattleLogs({ history, positions, evaluations }: HistoryProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const followLatest = useRef(true);

  // Follow newly recorded actions only while the reader is already near the
  // bottom. Scrolling by keyboard or pointer updates the same threshold.
  useLayoutEffect(() => {
    const area = scrollRef.current;
    if (area && followLatest.current) area.scrollTop = area.scrollHeight;
  }, [history.length]);

  const turns = Array.from({ length: Math.ceil(history.length / 2) }, (_, index) => index * 2);
  return <section className="move-history" aria-labelledby="moves-heading">
    <h2 id="moves-heading">Move history</h2>
    {!history.length ? <p className="empty-history">Actions will appear here.</p> :
      <div className="history-scroll" role="region" aria-label="Move history" tabIndex={0} ref={scrollRef}
        onScroll={event => {
          const area = event.currentTarget;
          followLatest.current = area.scrollHeight - area.scrollTop - area.clientHeight <= 24;
        }}>
        <table className="history-table">
          <caption className="visually-hidden">Moves and scores by turn</caption>
          <colgroup><col className="history-number-column" /><col /><col /></colgroup>
          <thead><tr><th scope="col">Turn</th><th scope="col">White</th><th scope="col">Black</th></tr></thead>
          <tbody>{turns.map(index => <tr key={index}>
            <th scope="row">{index / 2 + 1}</th>
            {[index, index + 1].map((ply, side) => <td key={ply}>
              {history[ply]
                ? <HistoryAction record={history[ply]} position={positions[ply + 1]} evaluation={evaluations[ply + 1]} />
                : <span className="history-empty">—<span className="visually-hidden"> No {side === 0 ? 'White' : 'Black'} action recorded.</span></span>}
            </td>)}
          </tr>)}</tbody>
        </table>
      </div>}
  </section>;
});

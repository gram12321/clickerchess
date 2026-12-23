import { formatStat } from '../game/rules';
import { ActionArt } from './ActionArt';
import { UnitArt } from './UnitArt';
import { EVADE_CHANCE, PROMOTIONS, getCheckThreats, type Game, type Setup, type Unit } from '../game/rpg';
import { getCheckResponse } from '../game/actions';
import { AccessibleBoard } from './AccessibleBoard';
import { BattleLogs } from './BattleLogs';
import { Glyph } from './Glyph';
import { EvaluationRail } from './EvaluationCard';
import { AnalysisPanel } from './AnalysisPanel';
import { useBattle } from './useBattle';
import { usePositionEvaluations } from './usePositionEvaluation';
import type { AiOptions, HumanColor } from '../app/battleConfig';
import { lazy, Suspense, useEffect, useRef } from 'react';
import type { MatchResult } from '../ranking/domain';

const Battlefield3D = lazy(() => import('../battlefield/Battlefield3D').then(module => ({ default: module.Battlefield3D })));

function statusText(game: Game): string {
  if (game.status === 'won') return `${game.winner === 'white' ? 'White' : 'Black'} wins — ${game.endReason === 'resignation' ? 'opponent resigned' : 'the opposing King was defeated'}`;
  if (game.status === 'draw') return 'Draw';
  return `${game.turn === 'white' ? 'White' : 'Black'} to act`;
}

function UnitDetails({ unit }: { unit: Unit }) {
  return <>
    <div className="unit-identity"><UnitArt {...unit} /><div><strong>{unit.color} {unit.type}</strong><div>{unit.class}</div></div></div>
    <div className="unit-stats" aria-label={`${unit.color} ${unit.type} stats`}>
      <span aria-label={`Health ${formatStat(unit.hp)} of ${formatStat(unit.maxHp)}`}><Glyph name="hp" /><span className="visually-hidden">Health </span>{formatStat(unit.hp)}/{formatStat(unit.maxHp)}</span>
      <span aria-label={`Melee damage ${formatStat(unit.damage)}`}><Glyph name="melee" /><span className="visually-hidden">Melee damage </span>{formatStat(unit.damage)}</span>
      {unit.ranged && <>
        <span aria-label={`Ranged damage ${formatStat(unit.rangedDamage)}`}><Glyph name="ranged" /><span className="visually-hidden">Ranged damage </span>{formatStat(unit.rangedDamage)}</span>
        <span aria-label={`Range ${unit.range} squares`}><Glyph name="range" /><span className="visually-hidden">Range </span>{unit.range}</span>
      </>}
      {unit.evade && <span aria-label={`Ranged evasion ${EVADE_CHANCE * 100}%`}><Glyph name="evade" /><span className="visually-hidden">Ranged evasion </span>{EVADE_CHANCE * 100}%</span>}
      {unit.doubleDamage && <span aria-label="Melee critical strike chance 20%"><Glyph name="critical" /><span className="visually-hidden">Melee critical strike chance </span>20%</span>}
      {unit.type === 'knight' && <span aria-label="Can jump over units"><Glyph name="jump" /><span className="visually-hidden">Can jump over units</span></span>}
    </div>
  </>;
}

export function BattleScreen({ setup, versusAI, humanColor, aiOptions, ranked, active = true, onResult, saveState, onRetry }: { setup: Setup; versusAI: boolean; humanColor: HumanColor; aiOptions: AiOptions; ranked?: { opponent: string }; active?: boolean; onResult: (result: MatchResult) => void; saveState: { status: 'idle' | 'saving' | 'saved' | 'error'; message: string }; onRetry: () => void }) {
  const {
    game, positions, selected, mode, setMode, pending, focusedSquare, setFocusedSquare,
    actionNotice, blockedTargets,
    promotionRef, selectedUnit, targets, targetsFor, finishAction, startDrag, drop,
    selectSquare, handleSquareKeyDown, cancelPromotion, humanTurn, aiStatus, retryAi, resign,
  } = useBattle(setup, versusAI ? humanColor : undefined, aiOptions, active);
  const { evaluations, acceptAnalysis } = usePositionEvaluations(positions, active);
  const evaluation = evaluations[positions.length - 1];
  const checks = game.status === 'playing' ? getCheckThreats(game) : [];
  const checkResponse = checks.length ? getCheckResponse(game).mode : 'none';
  const submitted = useRef(false);
  const promotionDialogRef = useRef<HTMLElement>(null);
  const promotionReturnFocusRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!pending.length) return;
    promotionReturnFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const frame = requestAnimationFrame(() => {
      const firstButton = promotionDialogRef.current?.querySelector<HTMLButtonElement>('button:not([disabled])');
      firstButton?.focus();
    });
    return () => {
      cancelAnimationFrame(frame);
      promotionReturnFocusRef.current?.focus();
    };
  }, [pending.length]);
  useEffect(() => {
    if (!ranked || game.status === 'playing' || submitted.current) return;
    if (game.status === 'won' && !game.winner) return;
    submitted.current = true;
    onResult(game.status === 'draw' ? 'draw' : game.winner!);
  }, [game.status, game.winner, ranked, onResult]);
  return <main className="app battle-app" aria-label="Battlefield">
    <div className="battle-workspace">
      <div className="battlefield-layout">
        <Suspense fallback={<div className="battlefield-loading" role="status">Loading 3D battlefield…</div>}>
          <Battlefield3D
            active={active} game={game} selected={selected} targets={targets} targetsFor={targetsFor}
            interactionEnabled={active && humanTurn && !pending.length && game.status === 'playing'}
            onSelectSquare={selectSquare} onDragStart={startDrag} onDrop={drop}
            evaluationRail={<EvaluationRail game={game} evaluation={evaluation} />}
          />
        </Suspense>
        <div className="battle-status">
      {ranked && <p>Ranked match against {ranked.opponent}</p>}
      <p className="subtitle" aria-live="polite">{statusText(game)}</p>
      {ranked && saveState.status !== 'idle' && <p role="status">{saveState.message} {saveState.status === 'error' && <button type="button" onClick={onRetry}>Retry saving</button>}</p>}
      {checks.length > 0 && <p className="check-warning" role="status" aria-live="polite">
        Check — {checks.some(threat => threat.lethal) ? 'lethal threat' : checks.some(threat => threat.kind === 'melee') ? 'melee threat' : 'ranged threat'} from {[...new Set(checks.map(threat => threat.square))].join(', ')}. {checkResponse === 'attack' ? 'No defense is available; attack a checking piece.' : checkResponse === 'any' ? 'No defense or attack on a checker is available; choose any available action.' : 'Choose a legal response.'}
      </p>}
      {actionNotice && <p className="check-error" role="alert">{actionNotice}</p>}
      {versusAI && <div role="status" aria-live="polite">
        {aiStatus === 'thinking' && `Computer (${humanColor === 'white' ? 'Black' : 'White'}) is thinking…`}
        {aiStatus === 'unsupported' && 'The computer cannot evaluate this position. Start a new game or try again.'}
        {aiStatus === 'error' && <>The computer could not choose an action. <button type="button" onClick={retryAi}>Try again</button></>}
      </div>}
        </div>
      {!!pending.length && <section
        ref={promotionDialogRef}
        className="promotion-overlay"
        role="dialog"
        aria-modal="true"
        aria-labelledby="promotion-title"
        aria-describedby="promotion-description"
        onKeyDown={event => {
          if (event.key === 'Escape') {
            event.preventDefault();
            cancelPromotion();
            return;
          }
          if (event.key !== 'Tab') return;
          const buttons = Array.from(promotionDialogRef.current?.querySelectorAll<HTMLButtonElement>('button:not([disabled])') ?? []);
          if (!buttons.length) return;
          const first = buttons[0];
          const last = buttons[buttons.length - 1];
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
          }
        }}
      >
        <h2 id="promotion-title">Choose your champion</h2><p id="promotion-description">Your pawn has reached the far rank.</p>
        <div className="promotion-choices">{PROMOTIONS.map((promotion, index) => {
          const action = pending.find(candidate => candidate.promotion === promotion);
          if (!action) return null;
          return <button ref={index === 0 ? promotionRef : undefined} className="promotion-choice" type="button" key={promotion} onClick={() => finishAction(action)}>
            <UnitArt type={promotion} color={game.turn} /><span>{promotion}</span>
          </button>;
        })}</div>
        <button className="promotion-cancel" type="button" onClick={cancelPromotion}>Return to pawn</button>
      </section>}
      </div>
      <aside className="battle-sidebar" aria-label="Battle information">
        <div className="battle-card evaluation-history-card">
          <BattleLogs history={game.history} positions={positions} evaluations={evaluations} />
        </div>
        <AnalysisPanel game={game} active={active} onResult={acceptAnalysis} />
        <section className="battle-card" aria-labelledby="controls-heading">
          <div className="panel-heading">
            <h2 id="controls-heading"><ActionArt name="attack" /> Battle controls</h2>
          </div>
          <p className="card-hint">On your turn, inspect a unit and select a highlighted square. Auto chooses an available action; the controls can override it.</p>
          {blockedTargets.size > 0 && <p className="check-blocked-summary">King safety blocks {selected} to {Array.from(blockedTargets).sort().join(', ')} in {mode} mode.</p>}
          <div className="action-modes" role="group" aria-label="Action preference">
            <button className="action-button" type="button" aria-pressed={mode === 'auto'} onClick={() => setMode('auto')}>
              <ActionArt name="auto" /> Auto
            </button>
            <button className="action-button" type="button" aria-pressed={mode === 'move'} onClick={() => setMode('move')}>
              <ActionArt name="melee" /> Move / melee
            </button>
            <button className="action-button" type="button" aria-pressed={mode === 'ranged'} onClick={() => setMode('ranged')}>
              <ActionArt name="ranged" /> Ranged
            </button>
          </div>
          <button className="action-button resign-button" type="button" disabled={game.status !== 'playing'} onClick={resign}>Resign</button>
        </section>
        <section className="battle-card unit-card" aria-labelledby="unit-heading">
          <h2 id="unit-heading"><ActionArt name="inspect" /> Unit inspection</h2>
          <div className="unit-info" aria-live="polite">
            {selectedUnit ? <UnitDetails unit={selectedUnit} /> : 'Select a unit to inspect its health and abilities.'}
          </div>
        </section>
      </aside>
    </div>
    <AccessibleBoard
      game={game} selected={selected} targets={targets} blockedTargets={blockedTargets} checkedKing={checks.length > 0} focusedSquare={focusedSquare}
      setFocusedSquare={setFocusedSquare} handleSquareKeyDown={handleSquareKeyDown}
      selectSquare={selectSquare}
    />
  </main>;
}

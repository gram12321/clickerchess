import { ActionArt } from './ActionArt';
import { UnitArt } from './UnitArt';
import { EVADE_CHANCE, PROMOTIONS, RANGED_DAMAGE, type Game, type Setup, type Unit } from '../game/rpg';
import { Battlefield3D } from '../battlefield/Battlefield3D';
import { AccessibleBoard } from './AccessibleBoard';
import { BattleLogs } from './BattleLogs';
import { EvaluationCard } from './EvaluationCard';
import { useBattle } from './useBattle';

function statusText(game: Game): string {
  if (game.status === 'won') return `${game.winner === 'white' ? 'White' : 'Black'} wins — the opposing King was defeated`;
  if (game.status === 'draw') return 'Draw';
  return `${game.turn === 'white' ? 'White' : 'Black'} to act`;
}

function UnitDetails({ unit }: { unit: Unit }) {
  return <>
    <div className="unit-identity"><UnitArt {...unit} /><div><strong>{unit.color} {unit.type}</strong><div>{unit.class}</div></div></div>
    <div className="unit-stats">
      <span><ActionArt name="hp" /> HP {unit.hp}/{unit.maxHp}</span>
      <span><ActionArt name="damage" /> Melee damage {unit.damage}</span>
      {unit.ranged && <span><ActionArt name="ranged" /> Ranged damage {RANGED_DAMAGE}</span>}
      {unit.evade && <span><ActionArt name="evade" /> Ranged evade {EVADE_CHANCE * 100}%</span>}
      {unit.type === 'knight' && <span><ActionArt name="jump" /> Jump</span>}
    </div>
  </>;
}

export function BattleScreen({ setup, onNewGame }: { setup: Setup; onNewGame: () => void }) {
  const {
    game, selected, mode, setMode, pending, focusedSquare, setFocusedSquare,
    promotionRef, selectedUnit, targets, targetsFor, finishAction, startDrag, drop,
    selectSquare, handleSquareKeyDown, cancelPromotion,
  } = useBattle(setup);
  return <main className="app battle-app">
    <header className="page-header">
      <p className="eyebrow">ClickerChess</p>
      <h1>Chess battlefield</h1>
      <p className="subtitle" aria-live="polite">{statusText(game)}</p>
    </header>
    <div className="battle-workspace">
      <div className="battlefield-layout">
        <Battlefield3D
          game={game} selected={selected} targets={targets} targetsFor={targetsFor}
          interactionEnabled={!pending.length && game.status === 'playing'}
          onSelectSquare={selectSquare} onDragStart={startDrag} onDrop={drop}
        />
      {!!pending.length && <section className="promotion-overlay" role="dialog" aria-modal="true" aria-labelledby="promotion-title">
        <p className="promotion-kicker"><ActionArt name="promotion" /> ASCENSION</p><h2 id="promotion-title">Choose your champion</h2><p>Your pawn has reached the far rank.</p>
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
        <EvaluationCard game={game} />
        <section className="battle-card" aria-labelledby="controls-heading">
          <div className="panel-heading">
            <h2 id="controls-heading"><ActionArt name="attack" /> Battle controls</h2>
            <button className="action-button" type="button" onClick={onNewGame}>
              <ActionArt name="newGame" />New game
            </button>
          </div>
          <p className="card-hint">Inspect either side at any time. On your turn, select a unit and a highlighted square. Auto prefers melee damage over ranged fire; the controls can override it.</p>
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
        </section>
        <section className="battle-card unit-card" aria-labelledby="unit-heading">
          <h2 id="unit-heading"><ActionArt name="inspect" /> Unit inspection</h2>
          <div className="unit-info" aria-live="polite">
            {selectedUnit ? <UnitDetails unit={selectedUnit} /> : 'Select a unit to inspect its health and abilities.'}
          </div>
        </section>
        <BattleLogs history={game.history} />
      </aside>
    </div>
    <AccessibleBoard
      game={game} selected={selected} targets={targets} focusedSquare={focusedSquare}
      setFocusedSquare={setFocusedSquare} handleSquareKeyDown={handleSquareKeyDown}
      selectSquare={selectSquare}
    />
  </main>;
}

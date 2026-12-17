import { ActionArt } from './ActionArt';
import { UnitArt } from './UnitArt';
﻿import type { ActionRecord, Game, Promotion, Setup, Unit } from '../game/rpg';
import { Battlefield3D } from '../battlefield/Battlefield3D';
import { PieceArt } from '../board/PieceArt';
import { files, useBattle } from './useBattle';

const ranks = [8, 7, 6, 5, 4, 3, 2, 1];
const promotions: Promotion[] = ['queen', 'rook', 'bishop', 'knight'];

function statusText(game: Game): string {
  if (game.status === 'won') return `${game.winner === 'white' ? 'White' : 'Black'} wins — the opposing King was defeated`;
  if (game.status === 'draw') return 'Draw';
  return `${game.turn === 'white' ? 'White' : 'Black'} to act`;
}


function Actor({ record }: { record: ActionRecord }) {
  return <span className="log-actor"><UnitArt type={record.actor} color={record.color} /> {record.color} {record.actor}</span>;
}

function ActionEntry({ record }: { record: ActionRecord }) {
  const icon = record.kind === 'enPassant' ? 'melee' : record.kind === 'move' && record.actor === 'knight' ? 'jump' : record.kind;
  const verb = { ranged: 'fires at', melee: 'attacks', enPassant: 'attacks en passant', castle: 'castles', move: 'moves' }[record.kind];
  const promotion = record.events.find(event => event.type === 'promotion')?.unit;
  return <><Actor record={record} /> <ActionArt name={icon} /> {verb} <span className="route">{record.from} &rarr; {record.to}</span>
    {promotion && <> <ActionArt name="promotion" /> <UnitArt {...promotion} /> {promotion.type}</>}</>;
}

function CombatEntry({ record }: { record: ActionRecord }) {
  const target = record.events.find(event => event.type === 'damage' || event.type === 'evade');
  if (!target?.unit) return null;
  const kind = record.kind === 'ranged' ? 'ranged' : 'melee';
  const unit = target.unit;
  return <>
    <Actor record={record} /> <ActionArt name={kind} /> {kind} attack
    <div><UnitArt {...unit} /> {unit.color} {unit.type} on {target.square}</div>
    <div className="combat-result">{target.type === 'evade' ? <span><ActionArt name="evade" /> Evaded</span> : <>
      <span><ActionArt name="hit" /> {target.amount} damage</span>
      <span><ActionArt name="hp" /> {unit.hp}/{unit.maxHp} HP</span>
      {unit.hp === 0 && <span><ActionArt name="defeat" /> Defeated</span>}
    </>}</div>
  </>;
}

function UnitDetails({ unit }: { unit: Unit }) {
  return <>
    <div className="unit-identity"><UnitArt {...unit} /><div><strong>{unit.color} {unit.type}</strong><div>{unit.class}</div></div></div>
    <div className="unit-stats">
      <span><ActionArt name="hp" /> HP {unit.hp}/{unit.maxHp}</span>
      <span><ActionArt name="damage" /> Melee damage {unit.damage}</span>
      {unit.ranged && <span><ActionArt name="ranged" /> Ranged damage 1</span>}
      {unit.evade && <span><ActionArt name="evade" /> Ranged evade 10%</span>}
      {unit.type === 'knight' && <span><ActionArt name="jump" /> Jump</span>}
    </div>
  </>;
}

export function BattleScreen({ setup, onNewGame }: { setup: Setup; onNewGame: () => void }) {
  const { game, selected, setSelected, mode, setMode, pending, focusedSquare, setFocusedSquare, promotionRef, selectedUnit, actions, legalTargets, finishAction, attemptAction, selectSquare, handleSquareKeyDown, cancelPromotion } = useBattle(setup);
  const combat = game.history.map((record, index) => ({record, index})).filter(({record}) => record.kind === 'ranged' || record.kind === 'melee' || record.kind === 'enPassant');
  return <main className="app battle-app">
    <header className="page-header"><p className="eyebrow">ClickerChess</p><h1>Chess battlefield</h1><p className="subtitle" aria-live="polite">{statusText(game)}</p></header>
    <div className="battle-workspace">
      <div className="battlefield-layout"><Battlefield3D game={game} selected={selected} legalTargets={legalTargets} actionMode={mode} interactionEnabled={!pending.length && game.status === 'playing'} onSelectSquare={selectSquare} onDragStart={square => setSelected(square)} onDrop={(from, to) => { if (!to || !attemptAction(from, to)) setSelected(null); }} />
      {!!pending.length && <section className="promotion-overlay" role="dialog" aria-modal="true" aria-labelledby="promotion-title">
        <p className="promotion-kicker"><ActionArt name="promotion" /> ASCENSION</p><h2 id="promotion-title">Choose your champion</h2><p>Your pawn has reached the far rank.</p>
        <div className="promotion-choices">{promotions.map((promotion, index) => {
          const action = pending.find(candidate => candidate.promotion === promotion);
          if (!action) return null;
          const unit = game.board[action.from]!;
          return <button ref={index === 0 ? promotionRef : undefined} className="promotion-choice" type="button" key={promotion} onClick={() => finishAction(action)}>
            <UnitArt type={promotion} color={unit.color} /><span>{promotion}</span>
          </button>;
        })}</div>
        <button className="promotion-cancel" type="button" onClick={cancelPromotion}>Return to pawn</button>
      </section>}
      </div>
      <aside className="battle-sidebar" aria-label="Battle information">
        <section className="battle-card" aria-labelledby="controls-heading">
          <div className="panel-heading"><h2 id="controls-heading"><ActionArt name="attack" /> Battle controls</h2><button className="action-button" type="button" onClick={onNewGame}><ActionArt name="newGame" />New game</button></div>
          <p className="card-hint">Inspect either side at any time. On your turn, select a unit and a highlighted square. Auto prefers melee damage over ranged fire; the controls can override it.</p>
          <div className="action-modes" role="group" aria-label="Action preference"><button className="action-button" type="button" aria-pressed={mode === 'auto'} onClick={() => setMode('auto')}><ActionArt name="auto" /> Auto</button><button className="action-button" type="button" aria-pressed={mode === 'move'} onClick={() => setMode('move')}><ActionArt name="melee" /> Move / melee</button><button className="action-button" type="button" aria-pressed={mode === 'ranged'} onClick={() => setMode('ranged')}><ActionArt name="ranged" /> Ranged</button></div>
        </section>
        <section className="battle-card unit-card" aria-labelledby="unit-heading"><h2 id="unit-heading"><ActionArt name="inspect" /> Unit inspection</h2><div className="unit-info" aria-live="polite">{selectedUnit ? <UnitDetails unit={selectedUnit} /> : 'Select a unit to inspect its health and abilities.'}</div></section>
        <section className="battle-card" aria-labelledby="moves-heading"><h2 id="moves-heading"><ActionArt name="history" /> Action history</h2>{!game.history.length ? <p className="empty-history">Actions will appear here.</p> : <ol className="battle-log" aria-label="Action history">{game.history.map((record, index) => <li key={index}><ActionEntry record={record} /></li>)}</ol>}</section>
        <section className="battle-card" aria-labelledby="combat-heading"><h2 id="combat-heading"><ActionArt name="hit" /> Combat log</h2>{!combat.length ? <p className="empty-history">Attacks and damage will appear here.</p> : <ol className="battle-log" aria-label="Combat log">{combat.map(({record, index}) => <li key={index} value={index + 1}><CombatEntry record={record} /></li>)}</ol>}</section>
      </aside>
    </div>
    <details className="accessible-board"><summary>Open accessible board and keyboard controls</summary><p className="instructions">Use arrow keys to navigate, Enter or Space to select a unit or destination. Auto prefers a legal melee attack. Choose Move / melee or Ranged above to override.</p><div className="board-frame"><table className="board" aria-label="Chess battlefield, viewed from White's side"><tbody>
      {ranks.map(rank => <tr key={rank}>{files.map((file, fileIndex) => {
        const square = `${file}${rank}`;
        const unit = game.board[square];
        const action = actions.find(candidate => candidate.to === square);
        const target = legalTargets.includes(square);
        const actionLabel = action?.kind === 'ranged' ? 'ranged attack' : action?.kind === 'melee' || action?.kind === 'enPassant' ? 'melee attack' : 'move';
        const description = `${square}: ${unit ? `${unit.color} ${unit.type}, ${unit.hp} of ${unit.maxHp} HP` : 'empty'}${selected === square ? ', selected' : ''}${target ? `, legal ${actionLabel}` : ''}`;
        return <td key={file} className={`${(fileIndex + rank) % 2 ? 'light' : 'dark'}${selected === square ? ' selected' : ''}`}><button id={`board-${square}`} className={`square${target ? ' legal-target' : ''}${target && unit ? ' capture-target' : ''}`} type="button" aria-label={description} aria-pressed={selected === square} tabIndex={focusedSquare === square ? 0 : -1} onFocus={() => setFocusedSquare(square)} onKeyDown={event => handleSquareKeyDown(event, square)} onClick={() => selectSquare(square)}>
          {fileIndex === 0 && <span className="coordinate rank" aria-hidden="true">{rank}</span>}{rank === 1 && <span className="coordinate file" aria-hidden="true">{file}</span>}{unit && <><PieceArt piece={unit} className={`piece ${unit.color}`} /><span className="square-hp" aria-hidden="true">{unit.hp}/{unit.maxHp}</span></>}
        </button></td>;
      })}</tr>)}
    </tbody></table></div></details>
  </main>;
}

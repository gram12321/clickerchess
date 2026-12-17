import type { ActionRecord, Game, Promotion, Setup } from '../game/rpg';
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

// Coordinates describe the chosen action, not SAN or necessarily a completed move.
function actionNotation(record: ActionRecord): string {
  const unit = record.description.split(' ')[0];
  const verb = record.kind === 'ranged' ? 'fires at' : record.kind === 'melee' || record.kind === 'enPassant' ? 'attacks' : record.kind === 'castle' ? 'castles' : 'moves';
  const promotion = record.events.find(event => event.type === 'promotion')?.unit?.type;
  return `${record.color} ${unit} ${verb} ${record.from} → ${record.to}${promotion ? ` = ${promotion}` : ''}`;
}

function combatDescription(record: ActionRecord): string {
  const attacker = record.description.split(' ')[0];
  const target = record.events.find(event => event.type === 'damage' || event.type === 'evade');
  const label = `${record.color} ${attacker} ${record.kind === 'ranged' ? 'ranged' : 'melee'} attack`;
  if (!target?.unit) return label;
  const defender = `${target.unit.color} ${target.unit.type} on ${target.square}`;
  if (target.type === 'evade') return `${label}: ${defender} evaded.`;
  return `${label}: ${target.amount} damage to ${defender} — ${target.unit.hp}/${target.unit.maxHp} HP${target.unit.hp === 0 ? ', defeated' : ''}.`;
}

export function BattleScreen({ setup, onNewGame }: { setup: Setup; onNewGame: () => void }) {
  const { game, selected, setSelected, mode, setMode, pending, focusedSquare, setFocusedSquare, promotionRef, selectedUnit, actions, legalTargets, finishAction, attemptAction, selectSquare, handleSquareKeyDown, cancelPromotion } = useBattle(setup);
  const combat = game.history.map((record, index) => ({record, index})).filter(({record}) => record.kind === 'ranged' || record.kind === 'melee' || record.kind === 'enPassant');
  return <main className="app battle-app">
    <header className="page-header"><p className="eyebrow">ClickerChess</p><h1>Chess battlefield</h1><p className="subtitle" aria-live="polite">{statusText(game)}</p></header>
    <div className="battle-workspace">
      <div className="battlefield-layout"><Battlefield3D game={game} selected={selected} legalTargets={legalTargets} actionMode={mode} interactionEnabled={!pending.length && game.status === 'playing'} onSelectSquare={selectSquare} onDragStart={square => setSelected(square)} onDrop={(from, to) => { if (!to || !attemptAction(from, to)) setSelected(null); }} /></div>
      <aside className="battle-sidebar" aria-label="Battle information">
        <section className="battle-card" aria-labelledby="controls-heading">
          <div className="panel-heading"><h2 id="controls-heading">Battle controls</h2><button className="action-button" type="button" onClick={onNewGame}>New game</button></div>
          <p className="card-hint">Select a unit, then a highlighted square. Auto chooses ranged when possible; choose Move / melee to override.</p>
          <div className="action-modes" role="group" aria-label="Action preference"><button className="action-button" type="button" aria-pressed={mode === 'auto'} onClick={() => setMode('auto')}>Auto</button><button className="action-button" type="button" aria-pressed={mode === 'move'} onClick={() => setMode('move')}>Move / melee</button><button className="action-button" type="button" aria-pressed={mode === 'ranged'} onClick={() => setMode('ranged')}>Ranged</button></div>
          {!!pending.length && <div className="promotion" role="group" aria-label="Choose a piece for pawn promotion"><p>Promote pawn to:</p><div className="promotion-options">{promotions.map((promotion, index) => { const action = pending.find(candidate => candidate.promotion === promotion); return action && <button ref={index === 0 ? promotionRef : undefined} className="action-button" type="button" key={promotion} onClick={() => finishAction(action)}>{promotion}</button>; })}<button className="action-button" type="button" onClick={cancelPromotion}>Cancel</button></div></div>}
        </section>
        <section className="battle-card unit-card" aria-labelledby="unit-heading"><h2 id="unit-heading">Unit inspection</h2><div className="unit-info" aria-live="polite">{selectedUnit ? <><strong>{selectedUnit.color} {selectedUnit.type}</strong><span>{selectedUnit.class} · HP {selectedUnit.hp}/{selectedUnit.maxHp}</span><span>Melee damage {selectedUnit.damage}{selectedUnit.ranged ? ' · Ranged damage 1' : ''}</span>{selectedUnit.evade && <span>Ranged evade 10%</span>}</> : 'Select a unit to inspect its health and abilities.'}</div></section>
        <section className="battle-card" aria-labelledby="moves-heading"><h2 id="moves-heading">Action history</h2>{!game.history.length ? <p className="empty-history">Actions will appear here.</p> : <ol className="battle-log" aria-label="Action history">{game.history.map((record, index) => <li key={index}>{actionNotation(record)}</li>)}</ol>}</section>
        <section className="battle-card" aria-labelledby="combat-heading"><h2 id="combat-heading">Combat log</h2>{!combat.length ? <p className="empty-history">Attacks and damage will appear here.</p> : <ol className="battle-log" aria-label="Combat log">{combat.map(({record, index}) => <li key={index} value={index + 1}>{combatDescription(record)}</li>)}</ol>}</section>
      </aside>
    </div>
    <details className="accessible-board"><summary>Open accessible board and keyboard controls</summary><p className="instructions">Use arrow keys to navigate, Enter or Space to select a unit or destination. Auto chooses a ranged attack when possible. Choose Move / melee or Ranged above to override.</p><div className="board-frame"><table className="board" aria-label="Chess battlefield, viewed from White's side"><tbody>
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

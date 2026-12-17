import type { Game, Promotion, Setup } from '../game/rpg';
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

export function BattleScreen({ setup, onNewGame }: { setup: Setup; onNewGame: () => void }) {
  const { game, selected, setSelected, mode, setMode, pending, focusedSquare, setFocusedSquare, promotionRef, selectedUnit, legalTargets, finishAction, attemptAction, selectSquare, handleSquareKeyDown, cancelPromotion } = useBattle(setup);
  return <main className="app">
    <header className="page-header"><p className="eyebrow">ClickerChess</p><h1>Chess battlefield</h1><p className="subtitle" aria-live="polite">{statusText(game)}</p></header>
    <div className="battlefield-layout"><Battlefield3D game={game} selected={selected} legalTargets={legalTargets} interactionEnabled={!pending.length && game.status === 'playing'} onSelectSquare={selectSquare} onDragStart={square => setSelected(square)} onDrop={(from, to) => { if (!to || !attemptAction(from, to)) setSelected(null); }} /></div>
    <div className="game-layout">
      <details className="accessible-board"><summary>Open accessible board and keyboard controls</summary><p className="instructions">Use arrow keys to navigate, Enter or Space to select a unit or destination. Choose move or ranged attack below before selecting a target.</p><div className="board-frame"><table className="board" aria-label="Chess battlefield, viewed from White's side"><tbody>
        {ranks.map(rank => <tr key={rank}>{files.map((file, fileIndex) => {
          const square = `${file}${rank}`;
          const unit = game.board[square];
          const target = legalTargets.includes(square);
          const description = `${square}: ${unit ? `${unit.color} ${unit.type}, ${unit.hp} of ${unit.maxHp} HP` : 'empty'}${selected === square ? ', selected' : ''}${target ? `, legal ${mode === 'ranged' ? 'ranged target' : 'destination'}` : ''}`;
          return <td key={file} className={`${(fileIndex + rank) % 2 ? 'light' : 'dark'}${selected === square ? ' selected' : ''}`}><button id={`board-${square}`} className={`square${target ? ' legal-target' : ''}${target && unit ? ' capture-target' : ''}`} type="button" aria-label={description} aria-pressed={selected === square} tabIndex={focusedSquare === square ? 0 : -1} onFocus={() => setFocusedSquare(square)} onKeyDown={event => handleSquareKeyDown(event, square)} onClick={() => selectSquare(square)}>
            {fileIndex === 0 && <span className="coordinate rank" aria-hidden="true">{rank}</span>}{rank === 1 && <span className="coordinate file" aria-hidden="true">{file}</span>}{unit && <><PieceArt piece={unit} className={`piece ${unit.color}`} /><span className="square-hp" aria-hidden="true">{unit.hp}/{unit.maxHp}</span></>}
          </button></td>;
        })}</tr>)}
      </tbody></table></div></details>
      <section className="game-panel" aria-labelledby="battle-heading"><div className="panel-heading"><h2 id="battle-heading">Battle</h2><button className="action-button" type="button" onClick={onNewGame}>New game</button></div>
        <p className="instructions">Select a unit, choose an action and select a highlighted square. A ranged attack deals 1 damage and uses the turn.</p>
        <div className="action-modes" role="group" aria-label="Action type"><button className="action-button" type="button" aria-pressed={mode === 'move'} onClick={() => setMode('move')}>Move / melee</button><button className="action-button" type="button" aria-pressed={mode === 'ranged'} onClick={() => setMode('ranged')}>Ranged attack</button></div>
        <div className="unit-info" aria-live="polite">{selectedUnit ? <><strong>{selectedUnit.color} {selectedUnit.type}</strong><br />{selectedUnit.class} · HP {selectedUnit.hp}/{selectedUnit.maxHp} · melee damage {selectedUnit.damage}{selectedUnit.ranged ? ' · ranged damage 1' : ''}{selectedUnit.evade ? ' · ranged evade 10%' : ''}</> : 'Select a unit to inspect its health and abilities.'}</div>
        {!!pending.length && <div className="promotion" role="group" aria-label="Choose a piece for pawn promotion"><p>Promote pawn to:</p><div className="promotion-options">{promotions.map((promotion, index) => { const action = pending.find(candidate => candidate.promotion === promotion); return action && <button ref={index === 0 ? promotionRef : undefined} className="action-button" type="button" key={promotion} onClick={() => finishAction(action)}>{promotion}</button>; })}<button className="action-button" type="button" onClick={cancelPromotion}>Cancel</button></div></div>}
        <h3>Battle log</h3>{!game.history.length ? <p className="empty-history">Actions will appear here.</p> : <ol className="battle-log" aria-label="Battle log">{game.history.map((record, index) => <li key={index}>{record.color}: {record.description}</li>)}</ol>}
      </section>
    </div>
  </main>;
}

import { useEffect, useRef, useState, type CSSProperties, type DragEvent, type KeyboardEvent } from 'react';
import { claimDraw, createInitialGame, getLegalMoves, makeMove, type Game, type Piece, type Promotion } from './chess';
import { PieceArt } from './PieceArt';
import { Battlefield3D } from './Battlefield3D';
import './App.css';
import './animation.css';

const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const ranks = [8, 7, 6, 5, 4, 3, 2, 1];
type VisualMove = { id: number; from: string; to: string; captured?: { square: string; piece: Piece }; rook?: { from: string; to: string } };

function travelStyle(from: string, to: string): CSSProperties {
  const x = files.indexOf(from[0]) - files.indexOf(to[0]);
  const y = Number(to[1]) - Number(from[1]);
  return { '--travel-x': `${x * 100}%`, '--travel-y': `${y * 100}%` } as CSSProperties;
}

const promotions: Promotion[] = ['queen', 'rook', 'bishop', 'knight'];

function statusText(game: Game): string {
  const player = game.turn === 'white' ? 'White' : 'Black';
  if (game.status === 'checkmate') return `Checkmate — ${game.turn === 'white' ? 'Black' : 'White'} wins`;
  if (game.status === 'stalemate') return 'Draw by stalemate';
  if (game.status === 'draw') return `Draw${game.drawReason ? ` by ${game.drawReason}` : ''}`;
  return `${player} to move${game.check ? ' — check' : ''}`;
}

function App() {
  const [game, setGame] = useState(createInitialGame);
  const [visualMove, setVisualMove] = useState<VisualMove | null>(null);
  const animationId = useRef(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [draggedFrom, setDraggedFrom] = useState<string | null>(null);
  const [focusedSquare, setFocusedSquare] = useState('a8');
  const [pendingPromotion, setPendingPromotion] = useState<{ from: string; to: string } | null>(null);
  const squareRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const promotionRef = useRef<HTMLButtonElement>(null);
  const moveListRef = useRef<HTMLDivElement>(null);
  const legalMoves = selected ? getLegalMoves(game, selected) : [];
  const lastMove = game.history.at(-1);

  useEffect(() => {
    if (pendingPromotion) promotionRef.current?.focus();
  }, [pendingPromotion]);

  useEffect(() => {
    const list = moveListRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [game.history.length]);

  useEffect(() => {
    if (!visualMove) return;
    const timer = window.setTimeout(() => setVisualMove(null), 650);
    return () => window.clearTimeout(timer);
  }, [visualMove]);

  function finishMove(from: string, to: string, promotion?: Promotion) {
    const next = makeMove(game, { from, to, promotion });
    if (next === game) return;
    const moving = game.board[from];
    let capturedSquare = to;
    if (moving?.type === 'pawn' && from[0] !== to[0] && !game.board[to]) capturedSquare = `${to[0]}${from[1]}`;
    const capturedPiece = game.board[capturedSquare];
    let rook: VisualMove['rook'];
    if (moving?.type === 'king' && Math.abs(files.indexOf(from[0]) - files.indexOf(to[0])) === 2) {
      rook = to[0] === 'g' ? { from: `h${from[1]}`, to: `f${from[1]}` } : { from: `a${from[1]}`, to: `d${from[1]}` };
    }
    setVisualMove({ id: ++animationId.current, from, to, captured: capturedPiece ? { square: capturedSquare, piece: capturedPiece } : undefined, rook });
    setGame(next);
    setSelected(null);
    setDraggedFrom(null);
    setPendingPromotion(null);
    setFocusedSquare(to);
    squareRefs.current[to]?.focus();
  }

  function attemptMove(from: string, to: string): boolean {
    const candidates = getLegalMoves(game, from).filter((move) => move.to === to);
    if (candidates.length === 0) return false;
    if (candidates.some((move) => move.promotion)) {
      setPendingPromotion({ from, to });
    } else {
      finishMove(from, to);
    }
    return true;
  }

  function selectSquare(square: string) {
    if (pendingPromotion || game.status !== 'playing') return;
    if (selected && attemptMove(selected, square)) return;
    const piece = game.board[square];
    setSelected(piece?.color === game.turn && square !== selected ? square : null);
  }

  function handleDragStart(event: DragEvent<HTMLButtonElement>, square: string) {
    const piece = game.board[square];
    if (!piece || piece.color !== game.turn || game.status !== 'playing' || pendingPromotion) {
      event.preventDefault();
      return;
    }
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', square);
    const pieceElement = event.currentTarget.querySelector<HTMLElement>('.piece');
    if (pieceElement) {
      const bounds = pieceElement.getBoundingClientRect();
      event.dataTransfer.setDragImage(pieceElement, bounds.width / 2, bounds.height / 2);
    }
    setSelected(square);
    setDraggedFrom(square);
  }

  function handleDragOver(event: DragEvent<HTMLButtonElement>, square: string) {
    if (selected && getLegalMoves(game, selected).some((move) => move.to === square)) {
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
    }
  }

  function handleDrop(event: DragEvent<HTMLButtonElement>, square: string) {
    event.preventDefault();
    const from = event.dataTransfer.getData('text/plain') || selected;
    if (!from || !attemptMove(from, square)) setSelected(null);
  }

  function handleSquareKeyDown(event: KeyboardEvent<HTMLButtonElement>, square: string) {
    const file = files.indexOf(square[0]);
    const rank = Number(square[1]);
    const offsets: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1],
    };
    const offset = offsets[event.key];
    if (!offset) return;
    event.preventDefault();
    const nextFile = file + offset[0];
    const nextRank = rank + offset[1];
    if (nextFile < 0 || nextFile > 7 || nextRank < 1 || nextRank > 8) return;
    const nextSquare = `${files[nextFile]}${nextRank}`;
    setFocusedSquare(nextSquare);
    squareRefs.current[nextSquare]?.focus();
  }

  function resetGame() {
    setGame(createInitialGame());
    setVisualMove(null);
    setSelected(null);
    setDraggedFrom(null);
    setPendingPromotion(null);
    setFocusedSquare('a8');
  }

  const moveRows = Array.from({ length: Math.ceil(game.history.length / 2) }, (_, index) => ({
    number: index + 1,
    white: game.history[index * 2],
    black: game.history[index * 2 + 1],
  }));

  return (
    <main className="app">
      <header className="page-header">
        <p className="eyebrow">ClickerChess</p>
        <h1>Chessboard</h1>
        <p className="subtitle" aria-live="polite">{statusText(game)}</p>
      </header>

      <div className="battlefield-layout"><Battlefield3D game={game} selected={selected} legalTargets={legalMoves.map((move) => move.to)} interactionEnabled={!pendingPromotion && game.status === 'playing'} onSelectSquare={selectSquare} onDragStart={(square) => setSelected(square)} onDrop={(from, to) => { if (!to || !attemptMove(from, to)) setSelected(null); }} /></div>

      <div className="game-layout">
        <details className="accessible-board"><summary>Open 2D board and keyboard controls</summary><div className="board-frame">
          <table className="board" aria-label="Chessboard, viewed from White's side">
            <thead className="visually-hidden">
              <tr>{files.map((file) => <th key={file} scope="col">File {file}</th>)}</tr>
            </thead>
            <tbody>
              {ranks.map((rank, rowIndex) => (
                <tr key={rank}>
                  {files.map((file, fileIndex) => {
                    const square = `${file}${rank}`;
                    const piece = game.board[square];
                    const animationFrom = visualMove?.to === square ? visualMove.from : visualMove?.rook?.to === square ? visualMove.rook.from : undefined;
                    const captured = visualMove?.captured?.square === square ? visualMove.captured.piece : undefined;
                    const isTarget = legalMoves.some((move) => move.to === square);
                    const isDraggedSource = draggedFrom === square;
                    const isSelected = selected === square && !isDraggedSource;
                    const isLastMove = !isDraggedSource && (lastMove?.from === square || lastMove?.to === square);
                    const description = `${square}: ${piece ? `${piece.color} ${piece.type}` : 'empty'}${isSelected ? ', selected' : ''}${isTarget ? ', legal destination' : ''}`;

                    return (
                      <td key={file} className={`${(rowIndex + fileIndex) % 2 === 0 ? 'light' : 'dark'}${isLastMove ? ' last-move' : ''}${isSelected ? ' selected' : ''}`}>
                        <button
                          ref={(element) => { squareRefs.current[square] = element; }}
                          className={`square${isTarget ? ' legal-target' : ''}${isTarget && piece ? ' capture-target' : ''}`}
                          type="button"
                          draggable={Boolean(piece && piece.color === game.turn && game.status === 'playing' && !pendingPromotion)}
                          aria-label={description}
                          aria-pressed={isSelected}
                          tabIndex={focusedSquare === square ? 0 : -1}
                          onFocus={() => setFocusedSquare(square)}
                          onKeyDown={(event) => handleSquareKeyDown(event, square)}
                          onClick={() => selectSquare(square)}
                          onDragStart={(event) => handleDragStart(event, square)}
                          onDragOver={(event) => handleDragOver(event, square)}
                          onDrop={(event) => handleDrop(event, square)}
                          onDragEnd={() => { setSelected(null); setDraggedFrom(null); }}
                        >
                          {fileIndex === 0 && <span className="coordinate rank" aria-hidden="true">{rank}</span>}
                          {rank === 1 && <span className="coordinate file" aria-hidden="true">{file}</span>}
                          {piece && (animationFrom ? <span key={visualMove?.id} className="move-overlay" style={travelStyle(animationFrom, square)} aria-hidden="true"><PieceArt piece={piece} className={`piece ${piece.color}`} /></span> : <PieceArt piece={piece} className={`piece ${piece.color}`} />)}
                          {captured && <span key={`capture-${visualMove?.id}`} className="capture-overlay" aria-hidden="true"><PieceArt piece={captured} className={`piece ${captured.color}`} /></span>}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div></details>

        <section className="game-panel" aria-labelledby="moves-heading">
          <div className="panel-heading">
            <h2 id="moves-heading">Moves</h2>
            <button type="button" className="action-button" onClick={resetGame}>New game</button>
          </div>
          <p className="instructions">Move a piece by dragging it to a highlighted square, or select it and click a destination. Use arrow keys, Enter, and Space for keyboard play.</p>
          {pendingPromotion && (
            <div className="promotion" role="group" aria-label="Choose a piece for pawn promotion">
              <p>Promote pawn to:</p>
              <div className="promotion-options">
                {promotions.map((piece, index) => (
                  <button key={piece} ref={index === 0 ? promotionRef : undefined} type="button" className="action-button" onClick={() => finishMove(pendingPromotion.from, pendingPromotion.to, piece)}>{piece}</button>
                ))}
                <button type="button" className="action-button" onClick={() => { setPendingPromotion(null); squareRefs.current[pendingPromotion.from]?.focus(); }}>Cancel</button>
              </div>
            </div>
          )}
          {game.claimableDraws.length > 0 && game.status === 'playing' && (
            <div className="draw-claim">
              <p>Draw available: {game.claimableDraws.join(' or ')}.</p>
              <button type="button" className="action-button" onClick={() => { setGame(claimDraw(game)); setSelected(null); setPendingPromotion(null); }}>Claim draw</button>
            </div>
          )}
          {moveRows.length === 0 ? <p className="empty-history">Moves will appear here.</p> : (
            <div className="move-list" ref={moveListRef}>
              <table className="moves-table">
                <thead><tr><th scope="col">Move</th><th scope="col">White</th><th scope="col">Black</th></tr></thead>
                <tbody>{moveRows.map((row) => <tr key={row.number}><th scope="row">{row.number}.</th><td>{row.white.san}</td><td>{row.black?.san ?? ''}</td></tr>)}</tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

export default App;

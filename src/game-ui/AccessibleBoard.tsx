import { formatStat } from '../game/rules';
import type { KeyboardEvent } from 'react';
import type { Game } from '../game/rpg';
import { files, ranks } from '../game/squares';
import { PieceArt } from '../board/PieceArt';
import { actionMark, type Targets } from '../board/targeting';

const displayRanks = [...ranks].reverse();
const actionLabels = { move: 'move', ranged: 'ranged attack', melee: 'melee attack' };

type Props = {
  game: Game;
  selected: string | null;
  targets: Targets;
  blockedTargets: ReadonlySet<string>;
  checkedKing: boolean;
  focusedSquare: string;
  setFocusedSquare: (square: string) => void;
  handleSquareKeyDown: (event: KeyboardEvent<HTMLButtonElement>, square: string) => void;
  selectSquare: (square: string) => void;
};

export function AccessibleBoard({ game, selected, targets, blockedTargets, checkedKing, focusedSquare, setFocusedSquare, handleSquareKeyDown, selectSquare }: Props) {
  return <details className="accessible-board">
    <summary>Open accessible board and keyboard controls</summary>
    <p className="instructions">Use arrow keys to navigate, Enter or Space to select a unit or destination. Highlighted circles are legal actions; crossed squares are blocked by King safety. Auto prefers a ranged attack when available, except for face-to-face melee. Choose Move / melee or Ranged above to override.</p>
    <div className="board-frame"><table className="board" aria-label="Chess battlefield, viewed from White's side"><tbody>
      {displayRanks.map(rank => <tr key={rank}>{files.map((file, fileIndex) => {
        const square = `${file}${rank}`;
        const unit = game.board[square];
        const action = targets.get(square)?.[0];
        const target = !!action;
        const blocked = blockedTargets.has(square);
        const inCheck = checkedKing && unit?.type === 'king' && unit.color === game.turn;
        const actionLabel = action && actionLabels[actionMark(action.kind)];
        const description = `${square}: ${unit ? `${unit.color} ${unit.type}, ${formatStat(unit.hp)} of ${formatStat(unit.maxHp)} HP` : 'empty'}${inCheck ? ', in check' : ''}${selected === square ? ', selected' : ''}${target ? `, legal ${actionLabel}` : ''}${blocked ? ', action blocked by King safety' : ''}`;
        return <td key={file} className={`${(fileIndex + Number(rank)) % 2 ? 'light' : 'dark'}${selected === square ? ' selected' : ''}`}>
          <button
            id={`board-${square}`}
            className={`square${target ? ' legal-target' : ''}${target && unit ? ' capture-target' : ''}${blocked ? ' blocked-target' : ''}${inCheck ? ' king-in-check' : ''}`}
            type="button" aria-label={description} aria-pressed={selected === square}
            tabIndex={focusedSquare === square ? 0 : -1}
            onFocus={() => setFocusedSquare(square)}
            onKeyDown={event => handleSquareKeyDown(event, square)}
            onClick={() => selectSquare(square)}
          >
            {fileIndex === 0 && <span className="coordinate rank" aria-hidden="true">{rank}</span>}
            {rank === '1' && <span className="coordinate file" aria-hidden="true">{file}</span>}
            {unit && <><PieceArt piece={unit} className={`piece ${unit.color}`} /><span className="square-hp" aria-hidden="true">{formatStat(unit.hp)}/{formatStat(unit.maxHp)}</span></>}
          </button>
        </td>;
      })}</tr>)}
    </tbody></table></div>
  </details>;
}

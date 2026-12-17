import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { applyAction, createInitialGame, getLegalActions, type Action, type Setup } from '../game/rpg';

export const files = 'abcdefgh'.split('');
type Mode = 'move' | 'ranged';

export function useBattle(setup: Setup) {
  const [game, setGame] = useState(() => createInitialGame(setup));
  const [selected, setSelected] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>('move');
  const [pending, setPending] = useState<Action[]>([]);
  const [focusedSquare, setFocusedSquare] = useState('a8');
  const promotionRef = useRef<HTMLButtonElement>(null);
  const returnToBoard = useRef(false);
  useEffect(() => { if (pending.length) promotionRef.current?.focus(); }, [pending]);
  const actions = selected ? getLegalActions(game, selected).filter(action => mode === 'ranged' ? action.kind === 'ranged' : action.kind !== 'ranged') : [];
  const selectedUnit = selected ? game.board[selected] : undefined;
  const legalTargets = [...new Set(actions.map(action => action.to))];

  function finishAction(action: Action) {
    const next = applyAction(game, action);
    if (next === game) return;
    const shouldFocusBoard = returnToBoard.current || Boolean(document.activeElement?.id.startsWith('board-'));
    returnToBoard.current = false;
    setGame(next); setSelected(null); setPending([]); setMode('move');
    setFocusedSquare(action.to);
    if (shouldFocusBoard) requestAnimationFrame(() => document.getElementById(`board-${action.to}`)?.focus());
  }
  function attemptAction(from: string, to: string): boolean {
    const candidates = getLegalActions(game, from).filter(action => action.to === to && (mode === 'ranged' ? action.kind === 'ranged' : action.kind !== 'ranged'));
    if (!candidates.length) return false;
    if (candidates.some(action => action.promotion)) {
      returnToBoard.current = Boolean(document.activeElement?.id.startsWith('board-'));
      setPending(candidates);
    } else finishAction(candidates[0]);
    return true;
  }
  function selectSquare(square: string) {
    if (pending.length || game.status !== 'playing') return;
    if (selected && attemptAction(selected, square)) return;
    const unit = game.board[square];
    setSelected(unit?.color === game.turn && square !== selected ? square : null);
  }
  function handleSquareKeyDown(event: KeyboardEvent<HTMLButtonElement>, square: string) {
    const offsets: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
    const offset = offsets[event.key];
    if (!offset) return;
    event.preventDefault();
    const file = files.indexOf(square[0]) + offset[0];
    const rank = Number(square[1]) + offset[1];
    if (file < 0 || file > 7 || rank < 1 || rank > 8) return;
    const next = `${files[file]}${rank}`;
    setFocusedSquare(next);
    document.getElementById(`board-${next}`)?.focus();
  }
  function cancelPromotion() {
    setPending([]);
    if (returnToBoard.current) requestAnimationFrame(() => document.getElementById(`board-${selected}`)?.focus());
    returnToBoard.current = false;
  }
  return { game, selected, setSelected, mode, setMode, pending, focusedSquare, setFocusedSquare, promotionRef, selectedUnit, legalTargets, finishAction, attemptAction, selectSquare, handleSquareKeyDown, cancelPromotion };
}

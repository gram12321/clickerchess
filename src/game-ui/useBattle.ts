import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { groupTargets, type ActionMode, type Targets } from '../board/targeting';
import { applyAction, createInitialGame, getLegalActions, getPseudoLegalActions, resignGame, type Action, type Game, type Setup } from '../game/rpg';
import { coordinate, isSquare, squareAt } from '../game/squares';
import { startAiTurn } from '../ai/aiTurn';
import type { SearchOptions } from '../ai/search.ts';

const offsets: Partial<Record<string, [number, number]>> = {
  ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1],
};

function boardHasFocus() {
  return Boolean(document.activeElement?.id.startsWith('board-'));
}

function focusSquare(square: string) {
  document.getElementById(`board-${square}`)?.focus();
}

export function useBattle(setup: Setup, humanColor?: 'white' | 'black', aiOptions: Required<Pick<SearchOptions, 'maxDepth' | 'maxTimeMs'>> = { maxDepth: 3, maxTimeMs: 3000 }, active = true) {
  const [{ game, positions }, setBattle] = useState<{ game: Game; positions: readonly Game[] }>(() => {
    const initial = createInitialGame(setup);
    return { game: initial, positions: [initial] };
  });
  const [selected, setSelected] = useState<string | null>(null);
  const [mode, setMode] = useState<ActionMode>('auto');
  const [actionNotice, setActionNotice] = useState('');
  const [pending, setPending] = useState<readonly Action[]>([]);
  const [focusedSquare, setFocusedSquare] = useState('a8');
  const promotionRef = useRef<HTMLButtonElement>(null);
  const returnToBoard = useRef(false);
  const [aiFailure, setAiFailure] = useState<{ game: Game; status: 'error' | 'unsupported' } | null>(null);
  const [aiAttempt, setAiAttempt] = useState(0);
  const aiTurn = active && humanColor !== undefined && game.status === 'playing' && game.turn !== humanColor;
  const humanTurn = game.status === 'playing' && (humanColor === undefined || game.turn === humanColor);
  const aiStatus = !aiTurn ? 'idle' : aiFailure?.game === game ? aiFailure.status : 'thinking';

  useEffect(() => {
    if (!aiTurn || aiFailure?.game === game) return;
    return startAiTurn(
      game,
      () => new Worker(new URL('../ai/evaluation.worker.ts', import.meta.url), { type: 'module' }),
      next => {
        setBattle(current => current.game === game
          ? { game: next, positions: [...current.positions, next] }
          : current);
        setSelected(null);
        setPending([]);
        setMode('auto');
      },
      status => setAiFailure({ game, status }),
      aiOptions,
    );
  }, [active, aiTurn, game, aiFailure, aiAttempt, aiOptions]);

  function retryAi() {
    setAiFailure(null);
    setAiAttempt(value => value + 1);
  }

  function resign() {
    const color = humanColor ?? game.turn;
    const next = resignGame(game, color);
    if (next === game) return;
    setBattle(current => current.game === game ? { game: next, positions: [...current.positions, next] } : current);
    setSelected(null);
    setPending([]);
  }

  useEffect(() => {
    if (pending.length) promotionRef.current?.focus();
  }, [pending]);

  const selectedUnit = selected ? game.board[selected] : undefined;
  const actions = useMemo(() => humanTurn && selected ? getLegalActions(game, selected) : [], [game, selected, humanTurn]);
  const targets = useMemo(() => groupTargets(actions, mode), [actions, mode]);
  const blockedTargets = useMemo(() => {
    if (!humanTurn || !selected || game.board[selected]?.color !== game.turn) return new Set<string>();
    const candidates = groupTargets(getPseudoLegalActions(game, selected), mode);
    return new Set([...candidates.keys()].filter(square => !targets.has(square)));
  }, [game, humanTurn, selected, mode, targets]);

  // A fast drag can finish before React commits the new selection.
  function targetsFor(from: string): Targets {
    if (!humanTurn) return groupTargets([], mode);
    return from === selected ? targets : groupTargets(getLegalActions(game, from), mode);
  }

  function finishAction(action: Action) {
    if (!humanTurn) return;
    const next = applyAction(game, action);
    if (next === game) { setActionNotice('Illegal action: choose a highlighted action allowed by the current King-safety rules.'); return; }
    setActionNotice('');
    const shouldFocusBoard = returnToBoard.current || boardHasFocus();
    returnToBoard.current = false;
    // Keep every actually committed position with its action. The transition is
    // calculated once above because a ranged attack can have a random outcome.
    setBattle(current => current.game === game
      ? { game: next, positions: [...current.positions, next] }
      : current);
    setSelected(null);
    setPending([]);
    setMode('auto');
    setFocusedSquare(action.to);
    if (shouldFocusBoard) requestAnimationFrame(() => focusSquare(action.to));
  }

  function attemptAction(from: string, to: string): boolean {
    if (!humanTurn) return false;
    const choices = targetsFor(from).get(to);
    if (!choices?.length) {
      if (game.board[from]?.color === game.turn && from !== to) {
        const candidate = groupTargets(getPseudoLegalActions(game, from), mode).has(to);
        setActionNotice(candidate
          ? `Illegal action ${from} to ${to}: it does not meet the King safety rules. Choose a highlighted action.`
          : `No available action from ${from} to ${to} in ${mode} mode. Choose a highlighted action.`);
      }
      return false;
    }
    if (choices.some(action => action.promotion)) {
      returnToBoard.current = boardHasFocus();
      setPending(choices);
    } else {
      finishAction(choices[0]);
    }
    return true;
  }

  function drop(from: string, to: string | null) {
    if (to && !attemptAction(from, to)) setSelected(from);
  }

  function selectSquare(square: string) {
    if (pending.length || !humanTurn) return;
    if (square !== selected && game.board[square]?.color === game.turn && !targets.has(square)) {
      setActionNotice('');
      setSelected(square);
      return;
    }
    // Highlighted attacks take precedence; other occupied squares inspect either side.
    if (selected && attemptAction(selected, square)) return;
    if (!selected || game.board[square] || square === selected) {
      setSelected(game.board[square] && square !== selected ? square : null);
    }
  }

  function handleSquareKeyDown(event: KeyboardEvent<HTMLButtonElement>, square: string) {
    const offset = offsets[event.key];
    if (!offset || !isSquare(square)) return;
    event.preventDefault();
    const [x, y] = coordinate(square);
    const next = squareAt(x + offset[0], y + offset[1]);
    if (!next) return;
    setFocusedSquare(next);
    focusSquare(next);
  }

  function cancelPromotion() {
    setPending([]);
    if (returnToBoard.current && selected) requestAnimationFrame(() => focusSquare(selected));
    returnToBoard.current = false;
  }

  return {
    game, positions, selected, selectedUnit, mode, setMode: (next: ActionMode) => { setActionNotice(''); setMode(next); }, targets, targetsFor, blockedTargets, actionNotice,
    humanTurn, aiStatus, retryAi, resign,
    startDrag: (square: string) => { if (humanTurn) { setActionNotice(''); setSelected(square); } }, drop, selectSquare,
    pending, promotionRef, finishAction, cancelPromotion,
    focusedSquare, setFocusedSquare, handleSquareKeyDown,
  };
}

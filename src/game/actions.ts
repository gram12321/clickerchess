import { PROMOTIONS, type Action, type Game, type Unit, type PieceType } from './types.ts';
import { isSquare, coordinate, squareAt, type Square } from './squares.ts';

type Vector = readonly [dx: number, dy: number];
const straight = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
const diagonal = [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const;
const combined = [...straight, ...diagonal];
const directions: Record<Exclude<PieceType, 'pawn'>, readonly Vector[]> = {
  bishop: diagonal,
  rook: straight,
  queen: combined,
  king: combined,
  knight: [[1, 2], [1, -2], [-1, 2], [-1, -2], [2, 1], [2, -1], [-2, 1], [-2, -1]],
};

export function slides(type: PieceType) {
  return type === 'bishop' || type === 'rook' || type === 'queen';
}

function pawnActions(game: Game, from: Square, pawn: Unit, actions: Action[]) {
  const [x, y] = coordinate(from);
  const dy = pawn.color === 'white' ? 1 : -1;
  const { board, enPassant } = game;

  function add(to: Square, target?: Unit) {
    const kind = target ? 'melee' : 'move';
    const arrives = !target || target.hp <= pawn.damage;
    if (arrives && (to[1] === '8' || to[1] === '1')) {
      for (const promotion of PROMOTIONS) actions.push({ kind, from, to, promotion });
    } else {
      actions.push({ kind, from, to });
    }
  }

  const one = squareAt(x, y + dy);
  if (one && !board[one]) {
    add(one);
    const two = squareAt(x, y + dy * 2);
    if (!pawn.moved && y === (pawn.color === 'white' ? 1 : 6) && two && !board[two]) add(two);
  }
  for (const dx of [-1, 1]) {
    const to = squareAt(x + dx, y + dy);
    if (!to) continue;
    const target = board[to];
    if (target) {
      if (target.color !== pawn.color) add(to, target);
    } else if (enPassant?.target === to) {
      const victim = board[enPassant.pawn];
      if (victim?.type === 'pawn' && victim.color !== pawn.color) actions.push({ kind: 'enPassant', from, to });
    }
  }
}

// The same routes drive eligibility and the rook's move during resolution.
export const castleRoutes = [
  { kingTo: 'c', rookFrom: 'a', rookTo: 'd', path: ['b', 'c', 'd'] },
  { kingTo: 'g', rookFrom: 'h', rookTo: 'f', path: ['f', 'g'] },
] as const;

function castles(board: Game['board'], from: Square, king: Unit, actions: Action[]) {
  const rank = king.color === 'white' ? '1' : '8';
  if (king.moved || from !== `e${rank}`) return;
  for (const { kingTo, rookFrom, path } of castleRoutes) {
    const rook = board[rookFrom + rank];
    if (rook?.type !== 'rook' || rook.color !== king.color || rook.moved) continue;
    if (path.every(file => !board[file + rank])) actions.push({ kind: 'castle', from, to: kingTo + rank });
  }
}

function collectActions(game: Game, from: string, actions: Action[]) {
  const unit = game.board[from];
  if (!unit || unit.color !== game.turn || !isSquare(from)) return;
  if (unit.type === 'pawn') return pawnActions(game, from, unit, actions);

  const [x, y] = coordinate(from);
  const sliding = slides(unit.type);
  // Ranged and melee attacks share the first blocker. Keep ranged actions
  // after physical actions, in the same direction order as before.
  const ranged: Action[] | undefined = sliding && unit.ranged ? [] : undefined;
  for (const [dx, dy] of directions[unit.type]) {
    for (let distance = 1; distance <= (sliding ? 7 : 1); distance++) {
      const to = squareAt(x + dx * distance, y + dy * distance);
      if (!to) break;
      const target = game.board[to];
      if (!target) {
        actions.push({ kind: 'move', from, to });
        continue;
      }
      if (target.color !== unit.color) {
        actions.push({ kind: 'melee', from, to });
        if (distance <= 2) ranged?.push({ kind: 'ranged', from, to });
      }
      break;
    }
  }
  if (unit.type === 'king') castles(game.board, from, unit, actions);
  if (ranged) actions.push(...ranged);
}

export function getLegalActions(game: Game, from?: string): Action[] {
  const actions: Action[] = [];
  if (game.status !== 'playing') return actions;
  if (from !== undefined) collectActions(game, from, actions);
  else for (const origin of Object.keys(game.board)) collectActions(game, origin, actions);
  return actions;
}

export function hasLegalAction(game: Game): boolean {
  if (game.status !== 'playing') return false;
  const actions: Action[] = [];
  for (const origin of Object.keys(game.board)) {
    collectActions(game, origin, actions);
    if (actions.length) return true;
  }
  return false;
}

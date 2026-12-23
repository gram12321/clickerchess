import { type Action, type Game, type Unit, type PieceType } from './types.ts';
import { isSquare, coordinate, squareAt, type Square } from './squares.ts';
import { makeUnit } from './setup.ts';
import {
  CASTLE_ROUTES,
  MOVE_DIRECTIONS,
  PAWN_PROMOTION_RANKS,
  PAWN_START_RANK,
  PROMOTIONS,
  SLIDING_MAX_DISTANCE,
} from './rules.ts';

type Vector = readonly [dx: number, dy: number];
const directions: Record<Exclude<PieceType, 'pawn'>, readonly Vector[]> = {
  bishop: MOVE_DIRECTIONS.diagonal,
  rook: MOVE_DIRECTIONS.straight,
  queen: [...MOVE_DIRECTIONS.straight, ...MOVE_DIRECTIONS.diagonal],
  king: [...MOVE_DIRECTIONS.straight, ...MOVE_DIRECTIONS.diagonal],
  knight: MOVE_DIRECTIONS.knight,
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
    if (arrives && PAWN_PROMOTION_RANKS.some(rank => rank === to[1])) {
      for (const promotion of PROMOTIONS) actions.push({ kind, from, to, promotion });
    } else {
      actions.push({ kind, from, to });
    }
  }

  const one = squareAt(x, y + dy);
  if (one && !board[one]) {
    add(one);
    const two = squareAt(x, y + dy * 2);
    if (!pawn.moved && y === PAWN_START_RANK[pawn.color] && two && !board[two]) add(two);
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
function castles(board: Game['board'], from: Square, king: Unit, actions: Action[]) {
  const rank = king.color === 'white' ? '1' : '8';
  if (king.moved || from !== `e${rank}`) return;
  for (const { kingTo, rookFrom, path } of CASTLE_ROUTES) {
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
    for (let distance = 1; distance <= (sliding ? SLIDING_MAX_DISTANCE : 1); distance++) {
      const to = squareAt(x + dx * distance, y + dy * distance);
      if (!to) break;
      const target = game.board[to];
      if (!target) {
        actions.push({ kind: 'move', from, to });
        continue;
      }
      if (target.color !== unit.color) {
        actions.push({ kind: 'melee', from, to });
        if (distance <= unit.range) ranged?.push({ kind: 'ranged', from, to });
      }
      break;
    }
  }
  if (unit.type === 'king') castles(game.board, from, unit, actions);
  if (ranged) actions.push(...ranged);
}

export function getPseudoLegalActions(game: Game, from?: string): Action[] {
  const actions: Action[] = [];
  if (game.status !== 'playing') return actions;
  if (from !== undefined) collectActions(game, from, actions);
  else for (const origin of Object.keys(game.board)) collectActions(game, origin, actions);
  return actions;
}

export function getLegalActions(game: Game, from?: string): Action[] {
  const { actions } = getCheckResponse(game, from);
  return actions;
}

/** Return the globally selected response tier and its available actions. */
export function getCheckResponse(game: Game, from?: string): { mode: 'none' | 'defend' | 'attack' | 'any'; actions: Action[] } {
  const threats = getCheckThreats(game);
  // The fallback tier is a property of the whole position, not of the
  // currently selected piece. A different unit may have a proper defense.
  const actions = getPseudoLegalActions(game, threats.length ? undefined : from);
  const defenses = actions.filter(action => isDefense(game, action, threats));
  let legal = defenses;
  let mode: 'none' | 'defend' | 'attack' | 'any' = threats.length ? 'defend' : 'none';
  if (threats.length && !defenses.length) {
    const checkerSquares = new Set(threats.map(threat => threat.square));
    const attacks = actions.filter(action =>
      (action.kind === 'melee' || action.kind === 'ranged' || action.kind === 'enPassant') &&
      checkerSquares.has(action.kind === 'enPassant' ? game.enPassant?.pawn ?? '' : action.to));
    legal = attacks.length ? attacks : actions;
    mode = attacks.length ? 'attack' : 'any';
  }
  return { mode, actions: from === undefined ? legal : legal.filter(action => action.from === from) };
}

function isDefense(game: Game, action: Action, threats: CheckThreat[]): boolean {
  const actor = game.board[action.from];
  const target = game.board[action.to];
  const kingAttack = actor?.type === 'king' && action.kind === 'melee' && target?.type === 'king';
  const before = kingAttack ? threats.filter(t => game.board[t.square]?.type !== 'king') : threats;
  const priority = before.some(t => t.lethal) ? 'lethal' : before.some(t => t.kind === 'melee') ? 'melee' : 'ranged';
  const originalCheckers = new Set(before.filter(t => priority === 'lethal' ? t.lethal : t.kind === priority).map(t => t.id));
  return previewBoards(game, action).every(board => {
    let after = getCheckThreats({ ...game, board });
    // Kings can approach and trade melee blows, but neither action excuses checks from other units.
    if (kingAttack || (actor?.type === 'king' && action.kind === 'move')) {
      after = after.filter(t => game.board[t.square]?.type !== 'king');
    }
    if (after.some(now => now.lethal && !before.some(old => old.lethal && old.id === now.id))) return false;
    if (compareThreats(after, before) > 0) return false;
    if (actor?.type === 'king' && action.kind === 'move' && before.length) return compareThreats(after, before) < 0;
    if (actor?.type === 'king' && action.kind === 'melee' && before.some(threat => threat.id === target?.id && threat.kind === 'melee')) return true;
    if (!before.length) return !after.length;
    return [...originalCheckers].some(id => !after.some(now => now.id === id && (priority === 'lethal' ? now.lethal : priority === 'melee' ? now.kind === 'melee' : true)));
  });
}

function compareThreats(a: CheckThreat[], b: CheckThreat[]): number {
  const rank = (threats: CheckThreat[]): [number, number] => {
    if (threats.some(t => t.lethal)) return [3, 0];
    const melee = threats.filter(t => t.kind === 'melee');
    if (melee.length) return [2, Math.max(...melee.map(t => t.damage))];
    return [threats.some(t => t.kind === 'ranged') ? 1 : 0, 0];
  };
  const left = rank(a), right = rank(b);
  return left[0] - right[0] || left[1] - right[1];
}

function previewBoards(game: Game, action: Action): Game['board'][] {
  const unit = game.board[action.from];
  const target = game.board[action.kind === 'enPassant' ? game.enPassant?.pawn ?? '' : action.to];
  const damages = action.kind === 'ranged' ? [unit?.rangedDamage ?? 0] : [unit?.damage ?? 0];
  if (action.kind === 'melee' && unit?.type === 'knight' && unit.doubleDamage) damages.push(unit.damage * 2);
  const boards = damages.map(damage => previewBoard(game, action, damage));
  if (action.kind === 'ranged' && target?.evade) boards.push({ ...game.board });
  return boards;
}

function previewBoard(game: Game, action: Action, damage: number): Game['board'] {
  const board = { ...game.board };
  const unit = board[action.from];
  if (!unit) return board;
  if (action.kind === 'move' || action.kind === 'castle') {
    delete board[action.from]; board[action.to] = unit;
    if (action.kind === 'castle') {
      const rank = action.from[1]; const route = CASTLE_ROUTES.find(candidate => candidate.kingTo === action.to[0]);
      if (route) { const rook = board[route.rookFrom + rank]; delete board[route.rookFrom + rank]; if (rook) board[route.rookTo + rank] = rook; }
    }
  } else {
    const target = action.kind === 'enPassant' ? game.enPassant?.pawn : action.to;
    const defender = target ? board[target] : undefined;
    if (target && defender) {
      if (defender.hp <= damage) { delete board[target]; if (action.kind !== 'ranged') { delete board[action.from]; board[action.to] = unit; } }
      else {
        board[target] = { ...defender, hp: defender.hp - damage };
        if (action.kind === 'melee' && slides(unit.type)) {
        if (!isSquare(action.from) || !isSquare(action.to)) return board;
        const [sx, sy] = coordinate(action.from), [tx, ty] = coordinate(action.to);
        const prior = squareAt(tx - Math.sign(tx - sx), ty - Math.sign(ty - sy));
        if (prior && prior !== action.from) { delete board[action.from]; board[prior] = unit; }
        }
      }
    }
  }
  if (unit.type === 'pawn' && action.promotion && board[action.to] === unit) {
    board[action.to] = makeUnit(action.promotion, unit.color, unit.id, game.setup, true);
  }
  return board;
}

function somePseudoAction(game: Game, accepts: (action: Action) => boolean): boolean {
  if (game.status !== 'playing') return false;
  const actions: Action[] = [];
  for (const origin of Object.keys(game.board)) {
    collectActions(game, origin, actions);
    for (const action of actions) if (accepts(action)) return true;
    actions.length = 0;
  }
  return false;
}

export function hasLegalAction(game: Game): boolean {
  if (game.status !== 'playing') return false;
  const threats = getCheckThreats(game);
  // Under check, response tiers choose defenses, checker attacks, or all pseudo-actions.
  if (threats.length) return somePseudoAction(game, () => true);
  return somePseudoAction(game, action => isDefense(game, action, threats));
}

export type CheckThreat = { id: string; square: string; kind: 'melee' | 'ranged'; lethal: boolean; damage: number };

function attackDistance(unit: Unit, dx: number, dy: number): number | undefined {
  const absX = Math.abs(dx), absY = Math.abs(dy);
  if (unit.type === 'pawn') return absX === 1 && dy === (unit.color === 'white' ? 1 : -1) ? 1 : undefined;
  if (unit.type === 'knight') return (absX === 1 && absY === 2) || (absX === 2 && absY === 1) ? 1 : undefined;
  if (unit.type === 'king') return Math.max(absX, absY) === 1 ? 1 : undefined;

  const distance = Math.max(absX, absY);
  if (distance > SLIDING_MAX_DISTANCE) return undefined;
  const orthogonal = (dx === 0) !== (dy === 0);
  const diagonal = absX > 0 && absX === absY;
  if (unit.type === 'bishop' && diagonal) return distance;
  if (unit.type === 'rook' && orthogonal) return distance;
  if (unit.type === 'queen' && (orthogonal || diagonal)) return distance;
  return undefined;
}

function clearRay(board: Game['board'], x: number, y: number, dx: number, dy: number, distance: number): boolean {
  const stepX = Math.sign(dx), stepY = Math.sign(dy);
  for (let step = 1; step < distance; step++) {
    const square = squareAt(x + stepX * step, y + stepY * step);
    if (!square || board[square]) return false;
  }
  return true;
}

function appendThreat(threats: CheckThreat[], attacker: Unit, square: string, king: Unit, kind: CheckThreat['kind']) {
  const damage = kind === 'ranged' ? attacker.rangedDamage : attacker.damage;
  threats.push({
    id: attacker.id,
    square,
    kind,
    damage,
    lethal: damage >= king.hp && !(kind === 'ranged' && king.evade),
  });
}

/** Direct attacks on the current player's King. Ranged evade makes a threat nonlethal. */
export function getCheckThreats(game: Game, color: Unit['color'] = game.turn): CheckThreat[] {
  const board = game.board;
  const squares = Object.keys(board);
  let kingSquare: string | undefined;
  for (const square of squares) {
    const unit = board[square];
    if (unit?.color === color && unit.type === 'king') {
      kingSquare = square;
      break;
    }
  }
  if (!kingSquare || !isSquare(kingSquare)) return [];
  const king = board[kingSquare]!;
  const [kingX, kingY] = coordinate(kingSquare);
  const opponent = color === 'white' ? 'black' : 'white';
  const threats: CheckThreat[] = [];
  // Only inspect geometry aimed at the king rather than building every opponent's pseudo-action list.
  for (const from of squares) {
    const attacker = board[from];
    if (!attacker || attacker.color !== opponent || !isSquare(from)) continue;
    const [x, y] = coordinate(from);
    const dx = kingX - x, dy = kingY - y;
    const distance = attackDistance(attacker, dx, dy);
    if (distance === undefined) continue;
    if (slides(attacker.type) && !clearRay(board, x, y, dx, dy, distance)) continue;

    const promotions = attacker.type === 'pawn' && king.hp <= attacker.damage &&
      PAWN_PROMOTION_RANKS.some(rank => rank === kingSquare[1]) ? PROMOTIONS.length : 1;
    for (let index = 0; index < promotions; index++) appendThreat(threats, attacker, from, king, 'melee');
    if (slides(attacker.type) && attacker.ranged && distance <= attacker.range) {
      appendThreat(threats, attacker, from, king, 'ranged');
    }
  }
  return threats;
}

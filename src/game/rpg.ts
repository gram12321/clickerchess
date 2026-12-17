import type { Color, PieceType } from './pieceTypes';
export type { Color, PieceType } from './pieceTypes';

export const PROMOTIONS = ['queen', 'rook', 'bishop', 'knight'] as const;
export type Promotion = typeof PROMOTIONS[number];
export type UnitClass = 'Pawn' | 'Officer' | 'Royalty';
export type Unit = { id: string; color: Color; type: PieceType; class: UnitClass; hp: number; maxHp: number; damage: number; ranged: boolean; evade: boolean; moved: boolean };
export type Setup = Record<Color, { bishopRanged: boolean; rookRanged: boolean; kingEvade: boolean }>;
export type Action = { kind: 'move' | 'melee' | 'ranged' | 'castle' | 'enPassant'; from: string; to: string; promotion?: Promotion };
export type GameEvent = { type: 'move' | 'damage' | 'defeat' | 'evade' | 'promotion'; from?: string; to?: string; square?: string; amount?: number; unit?: Unit };
export type ActionRecord = Action & { actor: PieceType; color: Color; description: string; events: GameEvent[] };
export type Game = { board: Record<string, Unit | undefined>; turn: Color; status: 'playing' | 'won' | 'draw'; winner?: Color; history: ActionRecord[]; setup: Setup; enPassant?: { target: string; pawn: string }; positionCounts: Record<string, number> };

const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const ranks = ['1', '2', '3', '4', '5', '6', '7', '8'] as const;
type Square = `${typeof files[number]}${typeof ranks[number]}`;
const isSquare = (value: string): value is Square => /^[a-h][1-8]$/.test(value);
type Vector = readonly [dx: number, dy: number];
const straight = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const satisfies readonly Vector[];
const diagonal = [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const satisfies readonly Vector[];
const knightOffsets = [[1, 2], [1, -2], [-1, 2], [-1, -2], [2, 1], [2, -1], [-2, 1], [-2, -1]] as const satisfies readonly Vector[];
const opposite = (color: Color): Color => color === 'white' ? 'black' : 'white';
const coordinate = (square: Square): [number, number] => [
  files.findIndex(file => file === square[0]),
  ranks.findIndex(rank => rank === square[1]),
];
const squareAt = (x: number, y: number): Square | undefined => {
  const file = files[x];
  const rank = ranks[y];
  return file && rank ? `${file}${rank}` : undefined;
};

const pieceStats = {
  pawn: { class: 'Pawn', maxHp: 1, damage: 1 },
  knight: { class: 'Officer', maxHp: 3, damage: 2 },
  bishop: { class: 'Officer', maxHp: 5, damage: 2 },
  rook: { class: 'Officer', maxHp: 6, damage: 2 },
  queen: { class: 'Royalty', maxHp: 5, damage: 3 },
  king: { class: 'Royalty', maxHp: 8, damage: 3 },
} as const satisfies Record<PieceType, { class: UnitClass; maxHp: number; damage: number }>;

export function defaultSetup(): Setup {
  return { white: { bishopRanged: false, rookRanged: false, kingEvade: false }, black: { bishopRanged: false, rookRanged: false, kingEvade: false } };
}

function makeUnit(type: PieceType, color: Color, id: string, setup: Setup, moved = false): Unit {
  const stats = pieceStats[type];
  return { id, color, type, class: stats.class, hp: stats.maxHp, maxHp: stats.maxHp, damage: stats.damage,
    ranged: type === 'queen' || (type === 'bishop' && setup[color].bishopRanged) || (type === 'rook' && setup[color].rookRanged),
    evade: type === 'king' && setup[color].kingEvade, moved };
}

function positionKey(game: Game): string {
  // IDs and irrelevant movement history do not change the legal position. Pawns,
  // kings and rooks carry moved flags because they affect special moves.
  const pieces = Object.entries(game.board).filter((entry): entry is [string, Unit] => !!entry[1]).sort(([a], [b]) => a.localeCompare(b)).map(([square, u]) =>
    [square, u.color, u.type, u.hp, u.maxHp, u.damage, u.ranged, u.evade, ['pawn', 'king', 'rook'].includes(u.type) ? u.moved : false]);
  return JSON.stringify([game.turn, pieces, game.enPassant ?? null]);
}

export function createInitialGame(setup: Setup = defaultSetup()): Game {
  const board: Game['board'] = {};
  const back: readonly PieceType[] = ['rook', 'knight', 'bishop', 'queen', 'king', 'bishop', 'knight', 'rook'];
  for (const color of ['white', 'black'] as const) for (let x = 0; x < 8; x++) {
    const pawn = squareAt(x, color === 'white' ? 1 : 6)!;
    const home = squareAt(x, color === 'white' ? 0 : 7)!;
    board[pawn] = makeUnit('pawn', color, `${color}-${pawn}`, setup);
    board[home] = makeUnit(back[x], color, `${color}-${home}`, setup);
  }
  const game: Game = { board, turn: 'white', status: 'playing', history: [], setup: {white: {...setup.white}, black: {...setup.black}}, positionCounts: {} };
  game.positionCounts[positionKey(game)] = 1;
  return game;
}

function addAction(actions: Action[], unit: Unit, action: Action, target?: Unit) {
  const willArrive = action.kind === 'move' || (action.kind === 'melee' && !!target && target.hp <= unit.damage);
  if (unit.type === 'pawn' && willArrive && (action.to[1] === '8' || action.to[1] === '1')) {
    for (const promotion of PROMOTIONS) actions.push({ ...action, promotion });
  } else actions.push(action);
}

export function getLegalActions(game: Game, from?: string): Action[] {
  if (from !== undefined && !isSquare(from)) return [];
  if (game.status !== 'playing') return [];
  const actions: Action[] = [];
  for (const [origin, unit] of Object.entries(game.board)) {
    if (!unit || !isSquare(origin) || unit.color !== game.turn || (from && from !== origin)) continue;
    const [x, y] = coordinate(origin);
    const addStep = (dx: number, dy: number, sliding: boolean) => {
      for (let distance = 1; distance <= (sliding ? 7 : 1); distance++) {
        const to = squareAt(x + dx * distance, y + dy * distance);
        if (!to) break;
        const target = game.board[to];
        if (!target) addAction(actions, unit, { kind: 'move', from: origin, to });
        else {
          if (target.color !== unit.color) addAction(actions, unit, { kind: 'melee', from: origin, to });
          break;
        }
      }
    };
    if (unit.type === 'pawn') {
      const dy = unit.color === 'white' ? 1 : -1;
      const one = squareAt(x, y + dy);
      if (one && !game.board[one]) {
        addAction(actions, unit, { kind: 'move', from: origin, to: one });
        const two = squareAt(x, y + dy * 2);
        if (!unit.moved && y === (unit.color === 'white' ? 1 : 6) && two && !game.board[two]) actions.push({kind:'move', from:origin, to:two});
      }
      const enPassant = game.enPassant;
      for (const dx of [-1, 1]) {
        const to = squareAt(x + dx, y + dy);
        if (!to) continue;
        if (game.board[to]?.color === opposite(unit.color)) addAction(actions, unit, { kind:'melee', from:origin, to }, game.board[to]);
        else if (!game.board[to] && enPassant?.target === to && game.board[enPassant.pawn]?.type === 'pawn' && game.board[enPassant.pawn]?.color === opposite(unit.color)) actions.push({kind:'enPassant', from:origin, to});
      }
    } else {
      const dirs = unit.type === 'knight' ? knightOffsets : unit.type === 'bishop' ? diagonal : unit.type === 'rook' ? straight : [...straight, ...diagonal];
      for (const [dx, dy] of dirs) addStep(dx, dy, unit.type === 'bishop' || unit.type === 'rook' || unit.type === 'queen');
      if (unit.type === 'king' && !unit.moved && origin === (unit.color === 'white' ? 'e1' : 'e8')) {
        const rank = unit.color === 'white' ? 0 : 7;
        for (const side of ['queen', 'king'] as const) {
          const rook = game.board[squareAt(side === 'king' ? 7 : 0, rank)!];
          const emptyFiles = side === 'king' ? [5, 6] : [1, 2, 3];
          if (rook?.type === 'rook' && rook.color === unit.color && !rook.moved && emptyFiles.every(file => !game.board[squareAt(file, rank)!])) {
            actions.push({kind:'castle', from:origin, to:squareAt(side === 'king' ? 6 : 2, rank)!});
          }
        }
      }
    }
    if (unit.ranged) {
      const dirs = unit.type === 'bishop' ? diagonal : unit.type === 'rook' ? straight : unit.type === 'queen' ? [...straight, ...diagonal] : [];
      for (const [dx, dy] of dirs) for (let distance = 1; distance <= 2; distance++) {
        const to = squareAt(x + dx * distance, y + dy * distance);
        if (!to) break;
        const target = game.board[to];
        if (target) {
          if (target.color !== unit.color) actions.push({kind:'ranged', from:origin, to});
          break;
        }
      }
    }
  }
  return actions;
}

export function applyAction(game: Game, action: Action, random: () => number = Math.random): Game {
  if (!isSquare(action.from) || !isSquare(action.to)) return game;
  if (!getLegalActions(game, action.from).some(a => a.kind === action.kind && a.to === action.to && a.promotion === action.promotion)) return game;
  const board = { ...game.board };
  const attacker = board[action.from]!;
  const events: GameEvent[] = [];
  let endSquare = action.from;
  let enPassant: Game['enPassant'];
  const move = (from: string, to: string) => {
    const unit = board[from]!;
    delete board[from];
    board[to] = { ...unit, moved: true };
    events.push({ type:'move', from, to, unit: board[to] });
  };
  if (action.kind === 'move' || action.kind === 'castle') {
    move(action.from, action.to);
    endSquare = action.to;
    if (attacker.type === 'pawn' && Math.abs(coordinate(action.to)[1] - coordinate(action.from)[1]) === 2) {
      const [x, y] = coordinate(action.from);
      enPassant = {target: squareAt(x, y + (attacker.color === 'white' ? 1 : -1))!, pawn: action.to};
    }
    if (action.kind === 'castle') {
      const rank = coordinate(action.from)[1];
      const kingSide = action.to[0] === 'g';
      move(squareAt(kingSide ? 7 : 0, rank)!, squareAt(kingSide ? 5 : 3, rank)!);
    }
  } else {
    const targetSquare = action.kind === 'enPassant' ? game.enPassant!.pawn : action.to;
    const defender = board[targetSquare]!;
    if (action.kind === 'ranged' && defender.evade && random() < 0.1) {
      events.push({type:'evade', square:targetSquare, unit:defender});
    } else {
      const damage = action.kind === 'ranged' ? 1 : attacker.damage;
      const remaining = Math.max(0, defender.hp - damage);
      events.push({type:'damage', square:targetSquare, amount:Math.min(damage, defender.hp), unit:{...defender, hp:remaining}});
      if (remaining === 0) {
        delete board[targetSquare];
        events.push({type:'defeat', square:targetSquare, unit:defender});
        if (action.kind !== 'ranged') { move(action.from, action.to); endSquare = action.to; }
      } else {
        board[targetSquare] = {...defender, hp:remaining};
        if (action.kind === 'melee' && ['bishop', 'rook', 'queen'].includes(attacker.type)) {
          const [sx, sy] = coordinate(action.from), [tx, ty] = coordinate(action.to);
          const prior = squareAt(tx - Math.sign(tx - sx), ty - Math.sign(ty - sy))!;
          if (prior !== action.from) { move(action.from, prior); endSquare = prior; }
        }
      }
    }
  }
  if (attacker.type === 'pawn' && endSquare === action.to && action.promotion) {
    const promoted = makeUnit(action.promotion, attacker.color, attacker.id, game.setup, true);
    board[endSquare] = promoted;
    events.push({type:'promotion', square:endSquare, unit:promoted});
  }
  const defeatedKing = events.some(event => event.type === 'defeat' && event.unit?.type === 'king');
  const damageEvent = events.find(event => event.type === 'damage');
  const result = events.some(event => event.type === 'evade') ? ' — evaded' : damageEvent?.unit
    ? ` — ${damageEvent.amount} damage, ${damageEvent.unit.type} ${damageEvent.unit.hp}/${damageEvent.unit.maxHp} HP${damageEvent.unit.hp === 0 ? ' (defeated)' : ''}` : '';
  const description = `${attacker.type} ${action.kind} ${action.from}–${action.to}${result}${action.promotion && endSquare === action.to ? ` = ${action.promotion}` : ''}`;
  const next: Game = { ...game, board, turn:opposite(game.turn), status:defeatedKing ? 'won' : 'playing', winner:defeatedKing ? game.turn : undefined,
    history:[...game.history, {...action, actor:attacker.type, color:game.turn, description, events}], enPassant, positionCounts:{...game.positionCounts} };
  if (next.status === 'playing') {
    const key = positionKey(next);
    next.positionCounts[key] = (next.positionCounts[key] ?? 0) + 1;
    // Threefold repetition is the initial policy; a no-progress threshold is deferred.
    if (next.positionCounts[key] >= 3 || getLegalActions(next).length === 0) next.status = 'draw';
  }
  return next;
}

export type Color = 'white' | 'black';
export type PieceType = 'pawn' | 'knight' | 'bishop' | 'rook' | 'queen' | 'king';
export type Promotion = 'queen' | 'rook' | 'bishop' | 'knight';
export type Unit = { id: string; color: Color; type: PieceType; class: 'Pawn' | 'Officer' | 'Royalty'; hp: number; maxHp: number; damage: number; ranged: boolean; evade: boolean; moved: boolean };
export type Setup = Record<Color, { bishopRanged: boolean; rookRanged: boolean; kingEvade: boolean }>;
export type Action = { kind: 'move' | 'melee' | 'ranged' | 'castle' | 'enPassant'; from: string; to: string; promotion?: Promotion };
export type GameEvent = { type: 'move' | 'damage' | 'defeat' | 'evade' | 'promotion'; from?: string; to?: string; square?: string; amount?: number; unit?: Unit };
export type ActionRecord = Action & { actor: PieceType; color: Color; description: string; events: GameEvent[] };
export type Game = { board: Record<string, Unit | undefined>; turn: Color; status: 'playing' | 'won' | 'draw'; winner?: Color; history: ActionRecord[]; setup: Setup; enPassant?: { target: string; pawn: string }; positionCounts: Record<string, number> };

const files = 'abcdefgh';
const promotions: Promotion[] = ['queen', 'rook', 'bishop', 'knight'];
const straight = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const diagonal = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const knightOffsets = [[1, 2], [1, -2], [-1, 2], [-1, -2], [2, 1], [2, -1], [-2, 1], [-2, -1]];
const opposite = (color: Color): Color => color === 'white' ? 'black' : 'white';
const coordinate = (square: string): [number, number] => [files.indexOf(square[0]), Number(square[1]) - 1];
const squareAt = (x: number, y: number): string | undefined => x >= 0 && x < 8 && y >= 0 && y < 8 ? `${files[x]}${y + 1}` : undefined;

export function defaultSetup(): Setup {
  return { white: { bishopRanged: false, rookRanged: false, kingEvade: false }, black: { bishopRanged: false, rookRanged: false, kingEvade: false } };
}

function makeUnit(type: PieceType, color: Color, id: string, setup: Setup, moved = false): Unit {
  const unitClass = type === 'pawn' ? 'Pawn' : type === 'king' || type === 'queen' ? 'Royalty' : 'Officer';
  const maxHp = type === 'bishop' ? 5 : type === 'rook' ? 6 : type === 'king' ? 8 : unitClass === 'Pawn' ? 1 : unitClass === 'Officer' ? 3 : 5;
  return { id, color, type, class: unitClass, hp: maxHp, maxHp, damage: unitClass === 'Pawn' ? 1 : unitClass === 'Officer' ? 2 : 3,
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
  const back: PieceType[] = ['rook', 'knight', 'bishop', 'queen', 'king', 'bishop', 'knight', 'rook'];
  for (const color of ['white', 'black'] as const) for (let x = 0; x < 8; x++) {
    const pawn = `${files[x]}${color === 'white' ? 2 : 7}`;
    const home = `${files[x]}${color === 'white' ? 1 : 8}`;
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
    for (const promotion of promotions) actions.push({ ...action, promotion });
  } else actions.push(action);
}

export function getLegalActions(game: Game, from?: string): Action[] {
  if (game.status !== 'playing') return [];
  const actions: Action[] = [];
  for (const [origin, unit] of Object.entries(game.board)) {
    if (!unit || unit.color !== game.turn || (from && from !== origin)) continue;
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
      for (const dx of [-1, 1]) {
        const to = squareAt(x + dx, y + dy);
        if (!to) continue;
        if (game.board[to]?.color === opposite(unit.color)) addAction(actions, unit, { kind:'melee', from:origin, to }, game.board[to]);
        else if (!game.board[to] && game.enPassant?.target === to && game.board[game.enPassant.pawn]?.type === 'pawn' && game.board[game.enPassant.pawn]?.color === opposite(unit.color)) actions.push({kind:'enPassant', from:origin, to});
      }
    } else {
      const dirs = unit.type === 'knight' ? knightOffsets : unit.type === 'bishop' ? diagonal : unit.type === 'rook' ? straight : [...straight, ...diagonal];
      for (const [dx, dy] of dirs) addStep(dx, dy, unit.type === 'bishop' || unit.type === 'rook' || unit.type === 'queen');
      if (unit.type === 'king' && !unit.moved && origin === (unit.color === 'white' ? 'e1' : 'e8')) {
        const rank = unit.color === 'white' ? '1' : '8';
        for (const side of ['queen', 'king'] as const) {
          const rook = game.board[`${side === 'king' ? 'h' : 'a'}${rank}`];
          const empty = side === 'king' ? ['f', 'g'] : ['b', 'c', 'd'];
          if (rook?.type === 'rook' && rook.color === unit.color && !rook.moved && empty.every(file => !game.board[`${file}${rank}`])) actions.push({kind:'castle', from:origin, to:`${side === 'king' ? 'g' : 'c'}${rank}`});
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
      const rank = action.from[1], kingSide = action.to[0] === 'g';
      move(`${kingSide ? 'h' : 'a'}${rank}`, `${kingSide ? 'f' : 'd'}${rank}`);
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

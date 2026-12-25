import type { Action, Game, GameEvent, Unit } from './types.ts';
import { isSquare, coordinate, squareAt, type Square } from './squares.ts';
import { makeUnit } from './setup.ts';
import { positionKey } from './position.ts';
import { getLegalActions, hasLegalAction, slides } from './actions.ts';
import { opposite } from './pieceTypes.ts';
import { CASTLE_ROUTES, EVADE_CHANCE, KNIGHT_DOUBLE_DAMAGE_CHANCE, REPETITION_DRAW_COUNT, formatStat } from './rules.ts';
export * from './types.ts';
export { defaultSetup, createInitialGame } from './setup.ts';
export { getLegalActions, getPseudoLegalActions } from './actions.ts';
export { getCheckThreats } from './actions.ts';
export { EVADE_CHANCE, PROMOTIONS, RANGED_DAMAGE, REPETITION_DRAW_COUNT } from './rules.ts';

type SquareAction = Action & { from: Square; to: Square };

function describeAction(attacker: Unit, action: Action, events: GameEvent[]) {
  const hit = events.find(event => event.type === 'damage' || event.type === 'evade');
  let result = '';
  if (hit?.type === 'evade') result = ' — evaded';
  if (hit?.type === 'damage') {
    const { type, hp, maxHp } = hit.unit;
    result = ` — ${formatStat(hit.amount)} damage, ${type} ${formatStat(hp)}/${formatStat(maxHp)} HP${hp === 0 ? ' (defeated)' : ''}`;
  }
  const promotion = action.promotion ? ` = ${action.promotion}` : '';
  return `${attacker.type} ${action.kind} ${action.from}–${action.to}${result}${promotion}`;
}

export function applyAction(game: Game, action: Action, random: () => number = Math.random): Game {
  if (!isSquare(action.from) || !isSquare(action.to)) return game;
  const legal = getLegalActions(game, action.from).some(candidate =>
    candidate.kind === action.kind && candidate.to === action.to && candidate.promotion === action.promotion,
  );
  if (!legal) return game;
  return applyLegalActionTransition(game, action as SquareAction, random);
}

/** @internal Search-only: use an action from getLegalActions(game); gameplay should use applyAction. */
export function applyActionAssumingLegalForSearch(game: Game, action: Action, random: () => number): Game {
  return applyLegalActionTransition(game, action as SquareAction, random);
}

function applyLegalActionTransition(game: Game, action: SquareAction, random: () => number): Game {
  const board = { ...game.board };
  const attacker = board[action.from]!;
  const events: GameEvent[] = [];
  let endSquare = action.from;
  let enPassant: Game['enPassant'];
  const move = (from: string, to: string) => {
    const unit = board[from]!;
    delete board[from];
    const moved = { ...unit, moved: true };
    board[to] = moved;
    events.push({ type: 'move', from, to, unit: moved });
  };
  if (action.kind === 'move' || action.kind === 'castle') {
    move(action.from, action.to);
    endSquare = action.to;
    if (attacker.type === 'pawn' && Math.abs(coordinate(action.to)[1] - coordinate(action.from)[1]) === 2) {
      const [x, y] = coordinate(action.from);
      enPassant = { target: squareAt(x, y + (attacker.color === 'white' ? 1 : -1))!, pawn: action.to };
    }
    if (action.kind === 'castle') {
      const rank = action.from[1];
      const route = CASTLE_ROUTES.find(candidate => candidate.kingTo === action.to[0])!;
      move(route.rookFrom + rank, route.rookTo + rank);
    }
  } else {
    const targetSquare = action.kind === 'enPassant' ? game.enPassant!.pawn : action.to;
    const defender = board[targetSquare]!;
    if (action.kind === 'ranged' && defender.evade && random() < EVADE_CHANCE) {
      events.push({ type: 'evade', square: targetSquare, unit: defender });
    } else {
      const damage = action.kind === 'ranged' ? attacker.rangedDamage
        : attacker.damage * (attacker.type === 'knight' && attacker.doubleDamage && random() < KNIGHT_DOUBLE_DAMAGE_CHANCE ? 2 : 1);
      const remaining = Math.max(0, defender.hp - damage);
      events.push({ type: 'damage', square: targetSquare, amount: Math.min(damage, defender.hp), unit: { ...defender, hp: remaining } });
      if (remaining === 0) {
        delete board[targetSquare];
        events.push({ type: 'defeat', square: targetSquare, unit: defender });
        if (action.kind !== 'ranged') {
          move(action.from, action.to);
          endSquare = action.to;
        }
      } else {
        board[targetSquare] = { ...defender, hp: remaining };
        if (action.kind === 'melee') {
          const retaliationDamage = defender.damage;
          const attackerRemaining = Math.max(0, attacker.hp - retaliationDamage);
          events.push({ type: 'damage', square: action.from, amount: Math.min(retaliationDamage, attacker.hp), unit: { ...attacker, hp: attackerRemaining } });
          if (attackerRemaining === 0) {
            delete board[action.from];
            events.push({ type: 'defeat', square: action.from, unit: attacker });
          } else {
            board[action.from] = { ...attacker, hp: attackerRemaining };
          }
        }
        if (action.kind === 'melee' && board[action.from] && slides(attacker.type)) {
          const [sx, sy] = coordinate(action.from), [tx, ty] = coordinate(action.to);
          const prior = squareAt(tx - Math.sign(tx - sx), ty - Math.sign(ty - sy))!;
          if (prior !== action.from) {
            move(action.from, prior);
            endSquare = prior;
          }
        }
      }
    }
  }
  if (attacker.type === 'pawn' && endSquare === action.to && action.promotion) {
    const promoted = makeUnit(action.promotion, attacker.color, attacker.id, game.setup, true);
    board[endSquare] = promoted;
    events.push({ type: 'promotion', square: endSquare, unit: promoted });
  }
  const defeatedKing = events.some(event => event.type === 'defeat' && event.unit.type === 'king');
  const description = describeAction(attacker, action, events);
  const next: Game = {
    ...game,
    board,
    turn: opposite(game.turn),
    status: defeatedKing ? 'won' : 'playing',
    winner: defeatedKing ? game.turn : undefined,
    endReason: defeatedKing ? 'king-defeated' : undefined,
    history: [...game.history, { ...action, actor: attacker.type, color: game.turn, description, events }],
    enPassant,
    positionCounts: { ...game.positionCounts },
  };
  if (next.status === 'playing') {
    const key = positionKey(next);
    next.positionCounts[key] = (next.positionCounts[key] ?? 0) + 1;
    // Threefold repetition is the initial policy; a no-progress threshold is deferred.
    if (next.positionCounts[key] >= REPETITION_DRAW_COUNT || !hasLegalAction(next)) next.status = 'draw';
  }
  return next;
}

export function resignGame(game: Game, color: Game['turn']): Game {
  if (game.status !== 'playing') return game;
  return { ...game, status: 'won', winner: color === 'white' ? 'black' : 'white', endReason: 'resignation' };
}

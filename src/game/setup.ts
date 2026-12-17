import type { Color, PieceType, UnitClass, Setup, Unit, Game } from './types.ts';
import { colors } from './pieceTypes.ts';
import { files } from './squares.ts';
import { positionKey } from './position.ts';

const pieceStats = {
  pawn: { class: 'Pawn', maxHp: 1, damage: 1 },
  knight: { class: 'Officer', maxHp: 3, damage: 2 },
  bishop: { class: 'Officer', maxHp: 5, damage: 2 },
  rook: { class: 'Officer', maxHp: 6, damage: 2 },
  queen: { class: 'Royalty', maxHp: 5, damage: 3 },
  king: { class: 'Royalty', maxHp: 8, damage: 3 },
} as const satisfies Record<PieceType, { class: UnitClass; maxHp: number; damage: number }>;

export function defaultSetup(): Setup {
  const upgrades = { bishopRanged: false, rookRanged: false, kingEvade: false };
  return { white: { ...upgrades }, black: { ...upgrades } };
}

export function makeUnit(type: PieceType, color: Color, id: string, setup: Setup, moved = false): Unit {
  const stats = pieceStats[type];
  const upgrades = setup[color];
  return {
    id, color, type, moved,
    ...stats,
    hp: stats.maxHp,
    ranged: type === 'queen' || (type === 'bishop' && upgrades.bishopRanged) || (type === 'rook' && upgrades.rookRanged),
    evade: type === 'king' && upgrades.kingEvade,
  };
}

export function createInitialGame(setup: Setup = defaultSetup()): Game {
  const board: Game['board'] = {};
  const back: readonly PieceType[] = ['rook', 'knight', 'bishop', 'queen', 'king', 'bishop', 'knight', 'rook'];
  for (const color of colors) {
    for (const [x, file] of files.entries()) {
      const pawn = file + (color === 'white' ? '2' : '7');
      const home = file + (color === 'white' ? '1' : '8');
      board[pawn] = makeUnit('pawn', color, `${color}-${pawn}`, setup);
      board[home] = makeUnit(back[x], color, `${color}-${home}`, setup);
    }
  }
  const game: Game = {
    board, turn: 'white', status: 'playing', history: [], positionCounts: {},
    setup: { white: { ...setup.white }, black: { ...setup.black } },
  };
  game.positionCounts[positionKey(game)] = 1;
  return game;
}

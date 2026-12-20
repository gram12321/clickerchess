import type { PieceType } from './pieceTypes.ts';

/** Values that define the current RPG rules. Keep UI presentation out of this module. */
export const PIECE_STATS = {
  pawn: { unitClass: 'Pawn', maxHp: 1, damage: 1 },
  knight: { unitClass: 'Officer', maxHp: 3, damage: 2 },
  bishop: { unitClass: 'Officer', maxHp: 5, damage: 2 },
  rook: { unitClass: 'Officer', maxHp: 6, damage: 2 },
  queen: { unitClass: 'Royalty', maxHp: 5, damage: 3 },
  king: { unitClass: 'Royalty', maxHp: 8, damage: 3 },
} as const satisfies Record<PieceType, { unitClass: 'Pawn' | 'Officer' | 'Royalty'; maxHp: number; damage: number }>;

export const PROMOTIONS = ['queen', 'rook', 'bishop', 'knight'] as const satisfies readonly PieceType[];
export type Promotion = typeof PROMOTIONS[number];
export const RANGED_DAMAGE = 1;
export const EVADE_CHANCE = 0.1;
export const KNIGHT_DOUBLE_DAMAGE_CHANCE = 0.2;
export const RANGED_RANGE = 2;
export const REPETITION_DRAW_COUNT = 3;
export const SLIDING_MAX_DISTANCE = 7;
export const PAWN_START_RANK = { white: 1, black: 6 } as const;
export const PAWN_PROMOTION_RANKS = ['1', '8'] as const;

export const INITIAL_BACK_RANK = ['rook', 'knight', 'bishop', 'queen', 'king', 'bishop', 'knight', 'rook'] as const satisfies readonly PieceType[];
export const INITIAL_PAWN_RANK = { white: '2', black: '7' } as const;
export const INITIAL_HOME_RANK = { white: '1', black: '8' } as const;

export const MOVE_DIRECTIONS = {
  straight: [[1, 0], [-1, 0], [0, 1], [0, -1]],
  diagonal: [[1, 1], [1, -1], [-1, 1], [-1, -1]],
  knight: [[1, 2], [1, -2], [-1, 2], [-1, -2], [2, 1], [2, -1], [-2, 1], [-2, -1]],
} as const;

export const CASTLE_ROUTES = [
  { kingTo: 'c', rookFrom: 'a', rookTo: 'd', path: ['b', 'c', 'd'] },
  { kingTo: 'g', rookFrom: 'h', rookTo: 'f', path: ['f', 'g'] },
] as const;

export const SETUP_UPGRADES = [
  { key: 'bishopRanged', piece: 'bishop', label: 'Bishop ranged attack', defaultValue: false },
  { key: 'rookRanged', piece: 'rook', label: 'Rook ranged attack', defaultValue: false },
  { key: 'kingEvade', piece: 'king', label: `King ranged evade (${EVADE_CHANCE * 100}%)`, defaultValue: false },
  { key: 'knightDoubleDamage', piece: 'knight', label: `Knight double damage (${KNIGHT_DOUBLE_DAMAGE_CHANCE * 100}%)`, defaultValue: false },
] as const;

export type UpgradeKey = typeof SETUP_UPGRADES[number]['key'];

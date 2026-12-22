import type { Color, Piece, PieceType } from './pieceTypes.ts';
import type { Promotion, UpgradeKey } from './rules.ts';
export type { Color, PieceType } from './pieceTypes.ts';
export type { Promotion } from './rules.ts';
export type UnitClass = 'Pawn' | 'Officer' | 'Royalty';
export type Unit = Piece & {
  id: string;
  class: UnitClass;
  hp: number;
  maxHp: number;
  damage: number;
  ranged: boolean;
  rangedDamage: number;
  range: number;
  evade: boolean;
  doubleDamage: boolean;
  moved: boolean;
};
export type StatLevels = { hp: number; melee: number; ranged: number; range: number };
export type SideSetup = Record<UpgradeKey, boolean> & { stats: Record<PieceType, StatLevels> };
export type Setup = Record<Color, SideSetup>;
export type Action = {
  kind: 'move' | 'melee' | 'ranged' | 'castle' | 'enPassant';
  from: string;
  to: string;
  promotion?: Promotion;
};
export type GameEvent =
  | { type: 'move'; from: string; to: string; unit: Unit }
  | { type: 'damage'; square: string; amount: number; unit: Unit }
  | { type: 'defeat'; square: string; unit: Unit }
  | { type: 'evade'; square: string; unit: Unit }
  | { type: 'promotion'; square: string; unit: Unit };
export type ActionRecord = Action & { actor: PieceType; color: Color; description: string; events: GameEvent[] };
export type Game = {
  board: Record<string, Unit | undefined>;
  turn: Color;
  status: 'playing' | 'won' | 'draw';
  winner?: Color;
  endReason?: 'king-defeated' | 'resignation';
  history: ActionRecord[];
  setup: Setup;
  enPassant?: { target: string; pawn: string };
  positionCounts: Record<string, number>;
};

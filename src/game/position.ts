import type { Game, Unit } from './types.ts';

export function positionKey(game: Game): string {
  // IDs and irrelevant movement history do not change the legal position. Pawns,
  // kings and rooks carry moved flags because they affect special moves.
  const pieces = Object.entries(game.board).filter((entry): entry is [string, Unit] => !!entry[1]).sort(([a], [b]) => a.localeCompare(b)).map(([square, u]) =>
    [square, u.color, u.type, u.hp, u.maxHp, u.damage, u.rangedDamage, u.range, u.ranged, u.evade, u.doubleDamage, ['pawn', 'king', 'rook'].includes(u.type) ? u.moved : false]);
  return JSON.stringify([game.turn, pieces, game.enPassant ?? null, game.setup]);
}


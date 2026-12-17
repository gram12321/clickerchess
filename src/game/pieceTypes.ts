export const colors = ['white', 'black'] as const;
export type Color = typeof colors[number];
export const opposite = (color: Color): Color => color === 'white' ? 'black' : 'white';

export type PieceType = 'pawn' | 'knight' | 'bishop' | 'rook' | 'queen' | 'king';
export type Piece = { color: Color; type: PieceType };

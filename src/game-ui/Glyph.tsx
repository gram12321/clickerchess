import type { Piece } from '../game/pieceTypes';
import { DisplayIcon } from './DisplayIcon';

import './glyph.css';

export type GlyphName = 'target' | 'damage' | 'hp' | 'range' | 'melee' | 'ranged' | 'evade' | 'move' | 'defeat' | 'promotion' | 'jump';

const glyphs: Record<GlyphName, string> = {
  target: '◎',
  damage: '✦',
  hp: '♥',
  range: '↗',
  melee: '⚔',
  ranged: '➶',
  evade: '↝',
  move: '→',
  defeat: '×',
  promotion: '↑',
  jump: '↟',
};

/** Small monochrome, decorative symbol for compact game UI labels. */
export function Glyph({ name }: { name: GlyphName }) {
  return <DisplayIcon name={name} className={`game-glyph game-glyph-${name}`}>{glyphs[name]}</DisplayIcon>;
}

const PIECE_GLYPHS = {
  white: { king: '♔', queen: '♕', rook: '♖', bishop: '♗', knight: '♘', pawn: '♙' },
  black: { king: '♚', queen: '♛', rook: '♜', bishop: '♝', knight: '♞', pawn: '♟' },
} as const;

export function PieceGlyph({ piece }: { piece: Piece }) {
  return <DisplayIcon name={piece.type} className={`game-glyph game-glyph-piece game-glyph-piece-${piece.color}`}>
    {PIECE_GLYPHS[piece.color][piece.type]}
  </DisplayIcon>;
}

import type { Piece } from '../game/pieceTypes';
import { DisplayIcon } from './DisplayIcon';

import './glyph.css';

export type GlyphName = 'target' | 'damage' | 'critical' | 'hp' | 'range' | 'melee' | 'ranged' | 'evade' | 'move' | 'defeat' | 'promotion' | 'jump';

const glyphs: Record<GlyphName, string> = {
  critical: '✹',
  target: '\u25ce', damage: '\u2726', hp: '\u2665', range: '\u2197', melee: '\u2694',
  ranged: '\u27b6', evade: '\u219d', move: '\u2192', defeat: '\u00d7', promotion: '\u2191', jump: '\u219f',
};

/** Small monochrome, decorative symbol for compact game UI labels. */
export function Glyph({ name }: { name: GlyphName }) {
  return <DisplayIcon name={name} className={`game-glyph game-glyph-${name}`}>{glyphs[name]}</DisplayIcon>;
}

const PIECE_GLYPHS = {
  white: { king: '\u2654', queen: '\u2655', rook: '\u2656', bishop: '\u2657', knight: '\u2658', pawn: '\u2659' },
  black: { king: '\u265a', queen: '\u265b', rook: '\u265c', bishop: '\u265d', knight: '\u265e', pawn: '\u265f' },
} as const;

export function PieceGlyph({ piece }: { piece: Piece }) {
  return <DisplayIcon name={piece.type} className={`game-glyph game-glyph-piece game-glyph-piece-${piece.color}`}>
    {PIECE_GLYPHS[piece.color][piece.type]}
  </DisplayIcon>;
}


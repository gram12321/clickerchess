import { createPawn } from './pawn.ts';
import { createKnight } from './knight.ts';
import { createCourtPiece } from './elitePieces.ts';
import { getMiniatureLimbs, type MiniatureLimbs } from './miniatureRig.ts';
export { animatePawn } from './pawn.ts';
import * as THREE from 'three';
import type { Piece } from '../game/pieceTypes';

export function miniatureLimbs(model: THREE.Group): MiniatureLimbs {
  const rig = getMiniatureLimbs(model);
  if (!rig) throw new Error('Expected an articulated non-pawn miniature');
  return rig;
}

/** Creates the detailed battlefield mini for a chess role and faction. */
export function createCharacter(piece: Piece): THREE.Group {
  if (piece.type === 'pawn') return createPawn(piece);
  if (piece.type === 'knight') return createKnight(piece.color);
  return createCourtPiece(piece.type, piece.color);
}

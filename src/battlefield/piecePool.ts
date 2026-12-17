import { Group, Mesh } from 'three';
import { animatePawn, createCharacter, miniatureLimbs } from '../characters/characters3d.ts';
import type { Piece } from '../game/pieceTypes';

/** Models are interchangeable within a role and faction. Never share them across
 * scenes, or reclaim transient models reparented to the combat effects layer. */
export function createPiecePool(pieces: Group, dispose: (model: Group) => void) {
  const reserve = new Map<string, Group[]>();
  const placed = new Map<Group, Group[]>();

  function place(piece: Piece) {
    const key = `${piece.color}-${piece.type}`;
    let bucket = reserve.get(key);
    if (!bucket) {
      bucket = [];
      reserve.set(key, bucket);
    }
    let model = bucket.pop();
    if (!model) {
      model = createCharacter(piece);
      model.traverse(node => {
        if (node instanceof Mesh) node.castShadow = node.receiveShadow = true;
      });
    }
    model.visible = true;
    model.rotation.set(0, piece.color === 'black' ? Math.PI : 0, 0, 'XYZ');
    model.scale.setScalar(1);
    if (piece.type === 'pawn') {
      animatePawn(model, 0, null);
    } else {
      for (const limb of Object.values(miniatureLimbs(model))) limb.rotation.x = 0;
    }
    placed.set(model, bucket);
    pieces.add(model);
    return model;
  }

  function clear() {
    for (const [model, bucket] of placed) {
      if (model.parent !== pieces) continue;
      pieces.remove(model);
      bucket.push(model);
    }
    placed.clear();
  }

  return {
    place, clear,
    dispose() {
      clear();
      for (const bucket of reserve.values()) bucket.forEach(model => dispose(model));
      reserve.clear();
    },
  };
}

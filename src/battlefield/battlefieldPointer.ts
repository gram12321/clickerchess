import * as THREE from 'three';
import { createActionCursor, type CursorKind } from './actionCursor';
import { actionMark, type Targets } from '../board/targeting';
import type { BattlefieldState } from './battlefieldScene';

export function createBattlefieldPointer({ canvas, scene, camera, tiles, pieces, position, hover, motion, state }: {
  canvas: HTMLCanvasElement; scene: THREE.Scene; camera: THREE.PerspectiveCamera;
  tiles: Map<string, THREE.Mesh>; pieces: THREE.Group;
  position: (square: string) => THREE.Vector3; hover: (square: string | null) => void;
  motion: { finish: () => void }; state: () => BattlefieldState;
}) {
  const actionCursor = createActionCursor(canvas);
  const tileObjects = [...tiles.values()];
  const raycaster = new THREE.Raycaster(); const pointer = new THREE.Vector2();
  const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -.23);
  const dragPoint = new THREE.Vector3();
  let gesture: { pointerId: number; x: number; y: number; square: string | null; model: THREE.Object3D | null; dragging: boolean } | null = null;
  let lastPointer: PointerEvent | null = null;
  function rayFromEvent(event: PointerEvent) {
    const rect = canvas.getBoundingClientRect();
    pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, -(event.clientY - rect.top) / rect.height * 2 + 1);
    scene.updateMatrixWorld(true); camera.updateMatrixWorld();
    raycaster.setFromCamera(pointer, camera);
  }
  function squareOf(object: THREE.Object3D | null): string | null {
    let target = object;
    while (target && typeof target.userData.square !== 'string') target = target.parent;
    return target && typeof target.userData.square === 'string' ? target.userData.square : null;
  }
  function pick(event: PointerEvent, from: string | null, ignoredModel?: THREE.Object3D | null, targets: Targets | undefined = from ? state().targetsFor(from) : undefined): string | null {
    rayFromEvent(event);
    const tileSquare = squareOf(raycaster.intersectObjects(tileObjects)[0]?.object ?? null);
    const pieceHit = raycaster.intersectObject(pieces, true).find(hit => {
      if (!ignoredModel) return true;
      let node: THREE.Object3D | null = hit.object;
      while (node && node !== ignoredModel) node = node.parent;
      return !node;
    });
    const pieceSquare = squareOf(pieceHit?.object ?? null);
    if (from) {
      // The centre of a marked square stays pickable through an overlapping
      // miniature. Outside that small zone, respect the visible character.
      const legal = (square: string) => !!targets?.has(square) && square !== from;
      if (tileSquare && legal(tileSquare) && raycaster.ray.intersectPlane(dragPlane, dragPoint)
        && dragPoint.distanceToSquared(position(tileSquare)) < .045) return tileSquare;
      if (pieceSquare === from && !ignoredModel) return pieceSquare;
      // An enemy miniature is a valid capture target; otherwise let legal tile
      // surfaces be selected through characters standing in front of them.
      if (pieceSquare && legal(pieceSquare) && state().game.board[pieceSquare]) return pieceSquare;
      if (tileSquare && legal(tileSquare)) return tileSquare;
    }
    return pieceSquare ?? tileSquare;
  }
  function pointerDown(event: PointerEvent) {
    if (event.ctrlKey || event.button !== 0 || !event.isPrimary || gesture || !state().interactionEnabled) return;
    const square = pick(event, state().selected);
    const piece = square ? state().game.board[square] : undefined;
    const model = square && piece?.color === state().game.turn && state().game.status === 'playing'
      ? pieces.children.find((child) => child.userData.square === square) ?? null : null;
    gesture = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, square, model, dragging: false };
    canvas.setPointerCapture(event.pointerId);
  }
  function showCursor(event: PointerEvent, cameraOverride = event.ctrlKey) {
    if (cameraOverride || !state().interactionEnabled) hover(null);
    if (cameraOverride) { actionCursor.set('camera'); return; }
    if (!state().interactionEnabled) { actionCursor.set('default'); return; }
    const from = gesture?.dragging ? gesture.square : state().selected;
    const targets = from ? state().targetsFor(from) : undefined;
    const square = pick(event, from, gesture?.dragging ? gesture.model : undefined, targets);
    const action = square ? targets?.get(square)?.[0] : undefined;
    let kind: CursorKind = 'default';
    if (action) kind = actionMark(action.kind);
    else if (square && state().game.board[square]) kind = 'select';
    hover(kind !== 'default' ? square : null);
    actionCursor.set(kind);
  }
  function pointerMove(event: PointerEvent) {
    lastPointer = event;
    showCursor(event);
    if (!gesture || event.pointerId !== gesture.pointerId || !gesture.model || !gesture.square) return;
    if (!gesture.dragging && Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) >= 5) {
      gesture.dragging = true;
      motion.finish();
      state().onDragStart(gesture.square);
    }
    if (gesture.dragging) {
      if (event.ctrlKey || !state().interactionEnabled) rayFromEvent(event);
      if (raycaster.ray.intersectPlane(dragPlane, dragPoint)) {
        gesture.model.position.set(dragPoint.x, .38, dragPoint.z);
      }
    }
  }
  function endGesture(event: PointerEvent, cancelled = false) {
    if (!gesture || event.pointerId !== gesture.pointerId) return;
    const completed = gesture;
    gesture = null;
    if (completed.dragging && completed.square && completed.model) {
      completed.model.position.copy(position(completed.square));
      const rect = canvas.getBoundingClientRect();
      const inside = event.clientX >= rect.left && event.clientX < rect.right && event.clientY >= rect.top && event.clientY < rect.bottom;
      state().onDrop(completed.square, !cancelled && inside ? pick(event, completed.square, completed.model) : null);
    } else if (!cancelled) {
      const square = pick(event, state().selected);
      if (square) state().onSelectSquare(square);
    }
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
  }
  const pointerUp = (event: PointerEvent) => endGesture(event);
  const pointerCancel = (event: PointerEvent) => endGesture(event, true);
  const pointerLeave = () => { hover(null); lastPointer = null; actionCursor.set('default'); };
  const updateModifier = (event: KeyboardEvent) => { if (lastPointer && event.key === 'Control') showCursor(lastPointer, event.type === 'keydown'); };
  const resetCursor = pointerLeave;
  canvas.addEventListener('pointerdown', pointerDown);
  canvas.addEventListener('pointermove', pointerMove);
  canvas.addEventListener('pointerup', pointerUp);
  canvas.addEventListener('pointercancel', pointerCancel);
  canvas.addEventListener('lostpointercapture', pointerCancel);
  canvas.addEventListener('pointerleave', pointerLeave);
  window.addEventListener('keydown', updateModifier); window.addEventListener('keyup', updateModifier); window.addEventListener('blur', resetCursor);
  return {
    refresh() { if (lastPointer) showCursor(lastPointer); },
    dispose() {
      canvas.removeEventListener('pointerdown', pointerDown);
      canvas.removeEventListener('pointermove', pointerMove);
      canvas.removeEventListener('pointerup', pointerUp);
      canvas.removeEventListener('pointercancel', pointerCancel);
      canvas.removeEventListener('lostpointercapture', pointerCancel);
      canvas.removeEventListener('pointerleave', pointerLeave);
      window.removeEventListener('keydown', updateModifier); window.removeEventListener('keyup', updateModifier); window.removeEventListener('blur', resetCursor);
      actionCursor.dispose();
    },
  };
}

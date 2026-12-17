import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { getLegalActions, type Action, type Game, type Unit as Piece } from '../game/rpg';
import { animatePawn, createCharacter } from '../characters/characters3d';
import { createBattlefieldCamera } from './battlefieldCamera';
import { disposeGuardTextures } from '../characters/guardTextures';
import { createActionCursor, resolveTargetActions, type ActionMode, type CursorKind } from './actionCursor';
import { addCourtyard } from './courtyard';
import { createGraveyard } from './graveyard';
import { createHealthBars } from './healthBars';
import { createCombatMotion } from './combatMotion';
import { addFrame, stoneMaterial, markerMaterial, type Mark } from './boardFinish';
import './battlefield.css';
import './battlefield-camera.css';

type Props = { game: Game; selected: string | null; legalTargets: string[]; actionMode: ActionMode; interactionEnabled: boolean; onSelectSquare: (square: string) => void; onDragStart: (square: string) => void; onDrop: (from: string, to: string | null) => void };
type SceneController = { update: (game: Game, selected: string | null, targets: string[]) => void; camera: ReturnType<typeof createBattlefieldCamera>; dispose: () => void };
const files = 'abcdefgh';
const position = (square: string) => new THREE.Vector3(files.indexOf(square[0]) - 3.5, 0.23, 4.5 - Number(square[1]));

function actionMark(kind: Action['kind']) {
  return kind === 'ranged' ? 'ranged' : kind === 'melee' || kind === 'enPassant' ? 'melee' : 'move';
}

function disposeObject(object: THREE.Object3D) {
  disposeGuardTextures(object);
  object.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      if (child instanceof THREE.SkinnedMesh) child.skeleton.dispose();
      if (child instanceof THREE.InstancedMesh) child.dispose();
      child.geometry.dispose();
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      materials.forEach((material) => material.dispose());
    }
  });
}

function createScene(host: HTMLDivElement, initial: Game, select: (square: string) => void, startDrag: (square: string) => void, drop: (from: string, to: string | null) => void, interactionEnabled: () => boolean, actionMode: () => ActionMode): SceneController {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x18202a);
  scene.fog = new THREE.Fog(0x18282a, 20, 42);
  const camera = new THREE.PerspectiveCamera(38, 1, .1, 100);
  camera.position.set(0, 13, 8);
  camera.lookAt(0, 0, 0);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.setAttribute('aria-hidden', 'true');
  host.appendChild(renderer.domElement);
  const actionCursor = createActionCursor(renderer.domElement);
  const cameraControls = createBattlefieldCamera(camera, renderer.domElement);
  scene.add(new THREE.HemisphereLight(0xc4dafa, 0x755035, 2.1));
  const fill = new THREE.DirectionalLight(0xffeddb, .85);
  fill.position.set(1, 2, 6);
  scene.add(fill);
  const sun = new THREE.DirectionalLight(0xffdfaa, 2.45);
  sun.position.set(-5, 11, 6); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: .5, far: 30 });
  sun.shadow.bias = -.0004;
  scene.add(sun);
  addCourtyard(scene);
  addFrame(scene);
  const syncGraveyard = createGraveyard(scene, disposeObject);
  let graveyardPending = false;
  const tileMaterials = [stoneMaterial(true), stoneMaterial(false)];
  const tiles = new Map<string, THREE.Mesh>();
  const targetMarkers = new Map<string, THREE.Mesh>();
  const markerGeometry = new THREE.PlaneGeometry(1, 1);
  const styles = new Map<Mark, THREE.MeshBasicMaterial[]>();
  for (const kind of ['move', 'selected', 'ranged', 'melee', 'hover'] as const) {
    styles.set(kind, [markerMaterial(kind, false), markerMaterial(kind, true)]);
  }
  for (let rank = 1; rank <= 8; rank++) for (let file = 0; file < 8; file++) {
    const square = `${files[file]}${rank}`;
    const tile = new THREE.Mesh(new THREE.BoxGeometry(.995, .08, .995), tileMaterials[(file + rank) % 2]);
    tile.position.copy(position(square)); tile.position.y = .18; tile.receiveShadow = true; tile.userData.square = square;
    scene.add(tile); tiles.set(square, tile);
    const marker = new THREE.Mesh(markerGeometry, styles.get('hover')![0]);
    marker.rotation.x = -Math.PI / 2; marker.position.copy(tile.position); marker.position.y = .225;
    marker.userData.square = square; marker.renderOrder = 10; marker.visible = false;
    scene.add(marker); targetMarkers.set(square, marker);
  }
  const pieces = new THREE.Group(); scene.add(pieces);
  let previous = initial;
  let currentSelected: string | null = null;
  const motion = createCombatMotion(scene, pieces, position, disposeObject);
  const healthBars = createHealthBars(host, camera);
  let hovered: string | null = null;
  const marks = new Map<string, Mark>();
  function paint(square: string) {
    const marker = targetMarkers.get(square)!;
    const kind = marks.get(square);
    marker.visible = !!kind || square === hovered;
    marker.material = styles.get(kind ?? 'hover')![Number(square === hovered)];
  }
  function hover(square: string | null) {
    if (square === hovered) return;
    const old = hovered;
    hovered = square;
    if (old) paint(old);
    if (square) paint(square);
  }
  // Keep the expensive articulated guards alive across moves, but never across scenes.
  const reserve: Record<Piece['color'], THREE.Group[]> = { white: [], black: [] };
  function place(piece: Piece, square: string) {
    const model = (piece.type === 'pawn' ? reserve[piece.color].pop() : undefined) ?? createCharacter(piece);
    if (piece.type === 'pawn') {
      model.userData.guardColor = piece.color;
      model.rotation.set(0,0,0);
      model.scale.setScalar(1);
      animatePawn(model,0,null);
    }
    if (piece.color === 'black') model.rotation.y = Math.PI;
    model.position.copy(position(square)); model.userData.square = square;
    const old = previous.board[square];
    healthBars.track(model, piece, old?.id === piece.id ? old.hp : piece.hp);
    model.traverse((node) => { if (node instanceof THREE.Mesh) { node.castShadow = true; node.receiveShadow = true; } });
    pieces.add(model); return model;
  }
  function clearPieces() {
    motion.finish();
    healthBars.clear();
    for (const child of [...pieces.children]) {
      pieces.remove(child);
      const color = child.userData.guardColor;
      if (child instanceof THREE.Group && (color === 'white' || color === 'black')) {
        reserve[color as Piece['color']].push(child);
      } else disposeObject(child);
    }
  }
  function update(game: Game, selected: string | null, targets: string[]) {
    currentSelected = selected;
    marks.clear();
    if (selected) {
      marks.set(selected, 'selected');
      const actions = getLegalActions(game, selected);
      for (const target of targets) {
        const action = resolveTargetActions(actions, target, actionMode())[0];
        if (action) marks.set(target, actionMark(action.kind));
      }
    }
    for (const square of tiles.keys()) paint(square);
    if (game !== previous || !pieces.children.length) {
      clearPieces();
      if (graveyardPending) syncGraveyard(previous);
      motion.play(previous, game, place);
      graveyardPending = game.history.length === previous.history.length + 1
        && !!game.history.at(-1)?.events.some(event => event.type === 'defeat');
      if (game.history.length !== previous.history.length + 1) syncGraveyard(game);
      if (game.history.length === previous.history.length + 1) {
        const hit = game.history.at(-1)?.events.find(event => event.type === 'damage' || event.type === 'evade');
        if (hit?.square) healthBars.queueImpact(position(hit.square), hit.amount);
      }
      previous = game;
    }
    if (lastPointer) showCursor(lastPointer);
  }
  const raycaster = new THREE.Raycaster(); const pointer = new THREE.Vector2();
  const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -.23);
  const dragPoint = new THREE.Vector3();
  let gesture: { pointerId: number; x: number; y: number; square: string | null; model: THREE.Object3D | null; dragging: boolean } | null = null;
  let lastPointer: PointerEvent | null = null;
  function rayFromEvent(event: PointerEvent) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, -(event.clientY - rect.top) / rect.height * 2 + 1);
    scene.updateMatrixWorld(true); camera.updateMatrixWorld();
    raycaster.setFromCamera(pointer, camera);
  }
  function squareOf(object: THREE.Object3D | null): string | null {
    let target = object;
    while (target && typeof target.userData.square !== 'string') target = target.parent;
    return target && typeof target.userData.square === 'string' ? target.userData.square : null;
  }
  function pick(event: PointerEvent, from: string | null, ignoredModel?: THREE.Object3D | null): string | null {
    rayFromEvent(event);
    const tileSquare = squareOf(raycaster.intersectObjects([...tiles.values()])[0]?.object ?? null);
    const pieceHits = raycaster.intersectObject(pieces, true).filter((hit) => {
      let node: THREE.Object3D | null = hit.object;
      while (node && node !== ignoredModel) node = node.parent;
      return !node;
    });
    const pieceSquare = squareOf(pieceHits[0]?.object ?? null);
    if (from) {
      // The centre of a marked square stays pickable through an overlapping
      // miniature. Outside that small zone, respect the visible character.
      const legal = (square: string) => from === currentSelected
        ? marks.has(square) && square !== from
        : resolveTargetActions(getLegalActions(previous, from), square, actionMode()).length > 0;
      if (tileSquare && legal(tileSquare) && raycaster.ray.intersectPlane(dragPlane, dragPoint)
        && dragPoint.distanceToSquared(position(tileSquare)) < .045) return tileSquare;
      if (pieceSquare === from && !ignoredModel) return pieceSquare;
      // An enemy miniature is a valid capture target; otherwise let legal tile
      // surfaces be selected through characters standing in front of them.
      if (pieceSquare && legal(pieceSquare) && previous.board[pieceSquare]) return pieceSquare;
      if (tileSquare && legal(tileSquare)) return tileSquare;
    }
    return pieceSquare ?? tileSquare;
  }
  function pointerDown(event: PointerEvent) {
    if (event.ctrlKey || event.button !== 0 || !event.isPrimary || gesture || !interactionEnabled()) return;
    const square = pick(event, currentSelected);
    const piece = square ? previous.board[square] : undefined;
    const model = square && piece?.color === previous.turn && previous.status === 'playing'
      ? pieces.children.find((child) => child.userData.square === square) ?? null : null;
    gesture = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, square, model, dragging: false };
    renderer.domElement.setPointerCapture(event.pointerId);
  }
  function showCursor(event: PointerEvent, cameraOverride = event.ctrlKey) {
    if (cameraOverride || !interactionEnabled()) hover(null);
    if (cameraOverride) { actionCursor.set('camera'); return; }
    if (!interactionEnabled()) { actionCursor.set('default'); return; }
    const from = gesture?.dragging ? gesture.square : currentSelected;
    const square = pick(event, from, gesture?.dragging ? gesture.model : undefined);
    const action = from && square ? resolveTargetActions(getLegalActions(previous, from), square, actionMode())[0] : undefined;
    let kind: CursorKind = 'default';
    if (action) kind = actionMark(action.kind);
    else if (square && previous.board[square]) kind = 'select';
    hover(kind !== 'default' || (square && previous.board[square]) ? square : null);
    actionCursor.set(kind);
  }
  function pointerMove(event: PointerEvent) {
    lastPointer = event;
    showCursor(event);
    if (!gesture || event.pointerId !== gesture.pointerId || !gesture.model || !gesture.square) return;
    if (!gesture.dragging && Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) >= 5) {
      gesture.dragging = true;
      motion.finish();
      startDrag(gesture.square);
    }
    if (gesture.dragging) {
      rayFromEvent(event);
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
      const rect = renderer.domElement.getBoundingClientRect();
      const inside = event.clientX >= rect.left && event.clientX < rect.right && event.clientY >= rect.top && event.clientY < rect.bottom;
      drop(completed.square, !cancelled && inside ? pick(event, completed.square, completed.model) : null);
    } else if (!cancelled) {
      const square = pick(event, currentSelected);
      if (square) select(square);
    }
    if (renderer.domElement.hasPointerCapture(event.pointerId)) renderer.domElement.releasePointerCapture(event.pointerId);
  }
  const pointerUp = (event: PointerEvent) => endGesture(event);
  const pointerCancel = (event: PointerEvent) => endGesture(event, true);
  const pointerLeave = () => { hover(null); lastPointer = null; actionCursor.set('default'); };
  const updateModifier = (event: KeyboardEvent) => { if (lastPointer && event.key === 'Control') showCursor(lastPointer, event.type === 'keydown'); };
  const resetCursor = pointerLeave;
  renderer.domElement.addEventListener('pointerdown', pointerDown);
  renderer.domElement.addEventListener('pointermove', pointerMove);
  renderer.domElement.addEventListener('pointerup', pointerUp);
  renderer.domElement.addEventListener('pointercancel', pointerCancel);
  renderer.domElement.addEventListener('lostpointercapture', pointerCancel);
  renderer.domElement.addEventListener('pointerleave', pointerLeave);
  window.addEventListener('keydown', updateModifier); window.addEventListener('keyup', updateModifier); window.addEventListener('blur', resetCursor);
  const resize = () => {
    const width = host.clientWidth; const height = host.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.fov = camera.aspect < 1.12 ? 42 : 38;
    camera.updateProjectionMatrix();
    cameraControls.resize();
  };
  const observer = new ResizeObserver(resize); observer.observe(host); resize();
  update(initial, null, []);
  renderer.setAnimationLoop((time) => {
    if (document.hidden) return;
    motion.frame(time);
    if (graveyardPending && !motion.running()) {
      syncGraveyard(previous);
      graveyardPending = false;
    }
    camera.updateMatrixWorld();
    healthBars.render(currentSelected, hovered, motion.impactPending());
    renderer.render(scene, camera);
  });
  return { update, camera: cameraControls, dispose: () => {
    cameraControls.dispose();
    observer.disconnect();
    renderer.domElement.removeEventListener('pointerdown', pointerDown);
    renderer.domElement.removeEventListener('pointermove', pointerMove);
    renderer.domElement.removeEventListener('pointerup', pointerUp);
    renderer.domElement.removeEventListener('pointercancel', pointerCancel);
    renderer.domElement.removeEventListener('lostpointercapture', pointerCancel);
    renderer.domElement.removeEventListener('pointerleave', pointerLeave);
    window.removeEventListener('keydown', updateModifier); window.removeEventListener('keyup', updateModifier); window.removeEventListener('blur', resetCursor); actionCursor.dispose();
    renderer.setAnimationLoop(null);
    clearPieces();
    motion.dispose(); healthBars.dispose(); sun.shadow.dispose();
    for (const guard of [...reserve.white,...reserve.black]) disposeObject(guard);
    // Shared tile materials are disposed separately because several tiles reference them.
    for (const tile of tiles.values()) { tile.geometry.dispose(); scene.remove(tile); }
    tileMaterials.forEach((material) => { material.map?.dispose(); material.dispose(); });
    for (const marker of targetMarkers.values()) scene.remove(marker);
    markerGeometry.dispose();
    for (const materials of styles.values()) for (const material of materials) {
      material.map?.dispose(); material.dispose();
    }
    disposeObject(scene); renderer.dispose(); renderer.domElement.remove();
  } };
}

export function Battlefield3D({ game, selected, legalTargets, actionMode, interactionEnabled, onSelectSquare, onDragStart, onDrop }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const controller = useRef<SceneController | null>(null);
  const selectRef = useRef(onSelectSquare);
  selectRef.current = onSelectSquare;
  const dragStartRef = useRef(onDragStart);
  dragStartRef.current = onDragStart;
  const dropRef = useRef(onDrop);
  dropRef.current = onDrop;
  const enabledRef = useRef(interactionEnabled);
  enabledRef.current = interactionEnabled;
  const modeRef = useRef(actionMode);
  modeRef.current = actionMode;
  const [unavailable, setUnavailable] = useState(false);
  useEffect(() => {
    if (!host.current) return;
    try { controller.current = createScene(host.current, game, (square) => selectRef.current(square), (square) => dragStartRef.current(square), (from, to) => dropRef.current(from, to), () => enabledRef.current, () => modeRef.current); }
    catch (error) { console.error('Unable to initialize 3D battlefield:', error); setUnavailable(true); }
    return () => { controller.current?.dispose(); controller.current = null; };
  }, []);
  useEffect(() => { controller.current?.update(game, selected, legalTargets); }, [game, selected, legalTargets, actionMode, interactionEnabled]);
  return <>
    <div className="battlefield-stage"><div className="battlefield-canvas" ref={host} />{unavailable && <p className="battlefield-fallback">3D view unavailable. Use the accessible chessboard below.</p>}</div>
    {!unavailable && <div className="camera-controls" role="group" aria-label="3D camera controls">
      <span>Camera:</span>
      <button type="button" aria-label="Rotate camera left" onClick={() => controller.current?.camera.rotate(-.25, 0)}>←</button>
      <button type="button" aria-label="Rotate camera right" onClick={() => controller.current?.camera.rotate(.25, 0)}>→</button>
      <button type="button" aria-label="Tilt camera up" onClick={() => controller.current?.camera.rotate(0, -.2)}>↑</button>
      <button type="button" aria-label="Tilt camera down" onClick={() => controller.current?.camera.rotate(0, .2)}>↓</button>
      <button type="button" aria-label="Zoom in" onClick={() => controller.current?.camera.zoom(.85)}>+</button>
      <button type="button" aria-label="Zoom out" onClick={() => controller.current?.camera.zoom(1 / .85)}>−</button>
      <button type="button" onClick={() => controller.current?.camera.reset()}>Reset view</button>
    </div>}
    {!unavailable && <p className="camera-hint">Ctrl + left-drag to rotate; scroll over the board to zoom.</p>}
  </>;
}

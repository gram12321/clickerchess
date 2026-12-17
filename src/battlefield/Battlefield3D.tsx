import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { getLegalActions, type Game, type Unit as Piece } from '../game/rpg';
import { animatePawn, createCharacter } from '../characters/characters3d';
import { createBattlefieldCamera } from './battlefieldCamera';
import { disposeGuardTextures } from '../characters/guardTextures';
import { createActionCursor, resolveTargetActions, type ActionMode, type CursorKind } from './actionCursor';
import './battlefield.css';
import './battlefield-camera.css';

type Props = { game: Game; selected: string | null; legalTargets: string[]; actionMode: ActionMode; interactionEnabled: boolean; onSelectSquare: (square: string) => void; onDragStart: (square: string) => void; onDrop: (from: string, to: string | null) => void };
type Animated = { model: THREE.Group; from: THREE.Vector3; to: THREE.Vector3; role: 'move' | 'attack' | 'hit' | 'evade' | 'defeat'; melee?: boolean; victory?: boolean; target?: THREE.Vector3 };
type SceneController = { update: (game: Game, selected: string | null, targets: string[]) => void; camera: ReturnType<typeof createBattlefieldCamera>; dispose: () => void };
const files = 'abcdefgh';
const position = (square: string) => new THREE.Vector3(files.indexOf(square[0]) - 3.5, 0.23, 4.5 - Number(square[1]));

function disposeObject(object: THREE.Object3D) {
  disposeGuardTextures(object);
  object.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      if (child instanceof THREE.SkinnedMesh) child.skeleton.dispose();
      child.geometry.dispose();
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      materials.forEach((material) => material.dispose());
    } else if (child instanceof THREE.Sprite) {
      child.material.map?.dispose();
      child.material.dispose();
    }
  });
}

/** A camera-facing, numbered health plaque. Text also makes HP visible without color. */
function healthBar(piece: Piece): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const ratio = Math.max(0, Math.min(1, piece.hp / piece.maxHp));
  ctx.fillStyle = 'rgba(17, 26, 29, .92)'; ctx.fillRect(0, 3, 256, 58);
  ctx.strokeStyle = '#d6c798'; ctx.lineWidth = 3; ctx.strokeRect(2, 5, 252, 54);
  ctx.fillStyle = '#293333'; ctx.fillRect(9, 12, 238, 40);
  ctx.fillStyle = ratio > .5 ? '#5dba82' : ratio > .25 ? '#e5b752' : '#dc665d';
  ctx.fillRect(9, 12, 238 * ratio, 40);
  ctx.font = 'bold 34px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = 5; ctx.strokeStyle = '#172226'; ctx.strokeText(`${piece.hp}/${piece.maxHp}`, 128, 33);
  ctx.fillStyle = '#fff9e6'; ctx.fillText(`${piece.hp}/${piece.maxHp}`, 128, 33);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false, depthWrite: false }));
  sprite.scale.set(.74, .185, 1); sprite.position.set(0, 1.65, 0); sprite.renderOrder = 20;
  sprite.userData.healthBar = true;
  return sprite;
}

function createScene(host: HTMLDivElement, initial: Game, select: (square: string) => void, startDrag: (square: string) => void, drop: (from: string, to: string | null) => void, interactionEnabled: () => boolean, actionMode: () => ActionMode): SceneController {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x18202a);
  scene.fog = new THREE.Fog(0x18202a, 18, 38);
  const camera = new THREE.PerspectiveCamera(38, 1, .1, 100);
  camera.position.set(0, 13.6, 13.8);
  camera.lookAt(0, 0, -.2);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.setAttribute('aria-hidden', 'true');
  host.appendChild(renderer.domElement);
  const actionCursor = createActionCursor(renderer.domElement);
  const cameraControls = createBattlefieldCamera(camera, renderer.domElement);
  scene.add(new THREE.HemisphereLight(0xb7d2ef, 0x44331f, 2));
  const sun = new THREE.DirectionalLight(0xffdfaa, 3);
  sun.position.set(-5, 11, 6); sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: .5, far: 30 });
  sun.shadow.bias = -.0004;
  scene.add(sun);
  const mat = (color: number, roughness = .85, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  function box(w: number, h: number, d: number, color: number, x: number, y: number, z: number) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
    mesh.position.set(x, y, z); mesh.receiveShadow = true; mesh.castShadow = true; scene.add(mesh); return mesh;
  }
  box(50, .4, 50, 0x343b32, 0, -.52, 0);
  box(9, .5, 9, 0x625746, 0, -.16, 0);
  box(8.65, .12, 8.65, 0x9b8967, 0, .08, 0);
  // Low stone walls and broken pillars place the board in a ruined courtyard.
  for (const x of [-7, 7]) {
    box(.8, 1.15, 23, 0x505751, x, .1, -3);
    for (const z of [-8, -4, 0, 4]) {
      box(1.05, 2.4, 1.05, 0x62685f, x, 1.05, z);
      box(1.3, .22, 1.3, 0x77796a, x, 2.3, z);
    }
  }
  box(14, 1.5, .8, 0x525a54, 0, .25, -9);
  for (const x of [-5, -2.5, 0, 2.5, 5]) box(1, 2.5, 1, 0x656a60, x, .8, -9);
  const tileMaterials = [mat(0xc9c4a8), mat(0x53675d), mat(0xd0a74c), mat(0x719f74)];
  const tiles = new Map<string, THREE.Mesh>();
  const targetMarkers = new Map<string, THREE.Mesh>();
  const markerGeometry = new THREE.CircleGeometry(.18, 24);
  const markerMaterial = new THREE.MeshBasicMaterial({ color: 0xe9f9ae, depthTest: false, side: THREE.DoubleSide });
  for (let rank = 1; rank <= 8; rank++) for (let file = 0; file < 8; file++) {
    const square = `${files[file]}${rank}`;
    const tile = new THREE.Mesh(new THREE.BoxGeometry(.995, .08, .995), tileMaterials[(file + rank) % 2]);
    tile.position.copy(position(square)); tile.position.y = .18; tile.receiveShadow = true; tile.userData.square = square;
    scene.add(tile); tiles.set(square, tile);
    // The marker remains visible and directly pickable even through a miniature.
    const marker = new THREE.Mesh(markerGeometry, markerMaterial);
    marker.rotation.x = -Math.PI / 2; marker.position.copy(tile.position); marker.position.y = .225;
    marker.userData.square = square; marker.renderOrder = 10; marker.visible = false;
    scene.add(marker); targetMarkers.set(square, marker);
  }
  const pieces = new THREE.Group(); scene.add(pieces);
  let previous = initial;
  let currentSelected: string | null = null;
  let animated: Animated[] = [];
  let projectile: THREE.Mesh | null = null;
  let projectilePath: { from: THREE.Vector3; to: THREE.Vector3 } | null = null;
  let startTime = 0;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const resetPawnMotion = () => {
    if (reduced.matches) for (const model of pieces.children) {
      if (model instanceof THREE.Group) animatePawn(model, 0, 1);
    }
  };
  reduced.addEventListener('change', resetPawnMotion);
  let animationDuration = 750;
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
    model.add(healthBar(piece));
    model.traverse((node) => { if (node instanceof THREE.Mesh) { node.castShadow = true; node.receiveShadow = true; } });
    pieces.add(model); return model;
  }
  function clearPieces() {
    if (projectile) { scene.remove(projectile); disposeObject(projectile); projectile = null; projectilePath = null; }
    for (const child of [...pieces.children]) {
      pieces.remove(child);
      for (const bar of child.children.filter((node) => node.userData.healthBar)) {
        child.remove(bar);
        disposeObject(bar);
      }
      const color = child.userData.guardColor;
      if (child instanceof THREE.Group && (color === 'white' || color === 'black')) {
        reserve[color as Piece['color']].push(child);
      } else disposeObject(child);
    }
    animated = [];
  }
  function update(game: Game, selected: string | null, targets: string[]) {
    currentSelected = selected;
    for (const [square, tile] of tiles) {
      const base = (files.indexOf(square[0]) + Number(square[1])) % 2;
      tile.material = tileMaterials[selected === square ? 2 : targets.includes(square) ? 3 : base];
      targetMarkers.get(square)!.visible = targets.includes(square);
    }
    if (game === previous && pieces.children.length) return;
    const isMove = game.history.length === previous.history.length + 1;
    clearPieces();
    const last = isMove ? game.history.at(-1) : undefined;
    const combat = last && (last.kind === 'melee' || last.kind === 'enPassant' || last.kind === 'ranged');
    const isMelee = !!combat && last?.kind !== 'ranged';
    const attackerId = last ? previous.board[last.from]?.id : undefined;
    const impact = last?.events.find((event) => event.type === 'damage' || event.type === 'evade');
    const targetSquare = impact?.square ?? last?.to;
    const targetId = impact?.unit?.id;
    const victory = !!last?.events.some((event) => event.type === 'defeat');
    const targetPosition = targetSquare ? position(targetSquare) : undefined;
    const previousPositions = new Map(Object.entries(previous.board).filter((entry): entry is [string, Piece] => !!entry[1]).map(([square, piece]) => [piece.id, square]));
    const currentIds = new Set(Object.values(game.board).filter((piece): piece is Piece => !!piece).map((piece) => piece.id));
    for (const [square, piece] of Object.entries(game.board)) if (piece) {
      const model = place(piece, square);
      if (isMove && !reduced.matches) {
        const from = previousPositions.get(piece.id);
        if (from && (from !== square || piece.id === attackerId && !!combat)) {
          const origin = position(from); model.position.copy(origin);
          animated.push({ model, from: origin, to: position(square), role: piece.id === attackerId && combat ? 'attack' : 'move', melee: isMelee, victory, target: targetPosition });
        } else if (piece.id === targetId && targetPosition) {
          animated.push({ model, from: position(square), to: position(square), role: impact?.type === 'evade' ? 'evade' : 'hit' });
        }
      }
    }
    if (isMove && !reduced.matches) for (const [square, piece] of Object.entries(previous.board)) {
      if (piece && !currentIds.has(piece.id)) {
        const model = place(piece, square);
        // Defeated units have no health plaque; the fall makes the outcome clear.
        for (const bar of model.children.filter((node) => node.userData.healthBar)) { model.remove(bar); disposeObject(bar); }
        animated.push({ model, from: position(square), to: position(square), role: 'defeat' });
      }
    }
    if (last?.kind === 'ranged' && targetPosition && !reduced.matches) {
      projectile = new THREE.Mesh(new THREE.SphereGeometry(.11, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffd77d }));
      projectilePath = { from: position(last.from).add(new THREE.Vector3(0, .8, 0)), to: targetPosition.clone().add(new THREE.Vector3(0, .8, 0)) };
      projectile.visible = false; scene.add(projectile);
    }
    animationDuration = combat ? 1200 : 750;
    startTime = performance.now(); previous = game;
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
    const markerSquare = squareOf(raycaster.intersectObjects([...targetMarkers.values()].filter((marker) => marker.visible))[0]?.object ?? null);
    const pieceHits = raycaster.intersectObject(pieces, true).filter((hit) => {
      if (hit.object instanceof THREE.Sprite) return false;
      let node: THREE.Object3D | null = hit.object;
      while (node && node !== ignoredModel) node = node.parent;
      return !node;
    });
    const pieceSquare = squareOf(pieceHits[0]?.object ?? null);
    if (from) {
      const legal = new Set(getLegalActions(previous, from).map((move) => move.to));
      // The visible target marker is an explicit choice, even when it overlaps
      // the selected miniature; elsewhere clicking that miniature deselects it.
      if (markerSquare && legal.has(markerSquare)) return markerSquare;
      if (pieceSquare === from && !ignoredModel) return pieceSquare;
      // An enemy miniature is a valid capture target; otherwise let legal tile
      // surfaces be selected through characters standing in front of them.
      if (pieceSquare && legal.has(pieceSquare) && previous.board[pieceSquare]) return pieceSquare;
      if (tileSquare && legal.has(tileSquare)) return tileSquare;
    }
    return pieceSquare ?? tileSquare;
  }
  function pointerDown(event: PointerEvent) {
    if (event.ctrlKey || event.button !== 0 || !event.isPrimary || gesture || !interactionEnabled()) return;
    const square = pick(event, null);
    const piece = square ? previous.board[square] : undefined;
    const model = square && piece?.color === previous.turn && previous.status === 'playing'
      ? pieces.children.find((child) => child.userData.square === square) ?? null : null;
    gesture = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, square, model, dragging: false };
    renderer.domElement.setPointerCapture(event.pointerId);
  }
  function showCursor(event: PointerEvent, cameraOverride = event.ctrlKey) {
    if (cameraOverride) { actionCursor.set('camera'); return; }
    if (!interactionEnabled()) { actionCursor.set('default'); return; }
    const from = gesture?.dragging ? gesture.square : currentSelected;
    const square = pick(event, from, gesture?.dragging ? gesture.model : undefined);
    const action = from && square ? resolveTargetActions(getLegalActions(previous, from), square, actionMode())[0] : undefined;
    let kind: CursorKind = 'default';
    if (action) kind = action.kind === 'ranged' ? 'ranged' : action.kind === 'melee' || action.kind === 'enPassant' ? 'melee' : 'move';
    else if (square && previous.board[square]?.color === previous.turn) kind = 'select';
    actionCursor.set(kind);
  }
  function pointerMove(event: PointerEvent) {
    lastPointer = event;
    showCursor(event);
    if (!gesture || event.pointerId !== gesture.pointerId || !gesture.model || !gesture.square) return;
    if (!gesture.dragging && Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) >= 5) {
      gesture.dragging = true;
      animated = animated.filter((item) => item.model !== gesture?.model);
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
  const pointerLeave = () => { lastPointer = null; actionCursor.set('default'); };
  const updateModifier = (event: KeyboardEvent) => { if (lastPointer && event.key === 'Control') showCursor(lastPointer, event.type === 'keydown'); };
  const resetCursor = () => { lastPointer = null; actionCursor.set('default'); };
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
    renderer.setSize(width, height, false); camera.aspect = width / height; camera.updateProjectionMatrix();
  };
  const observer = new ResizeObserver(resize); observer.observe(host); resize();
  update(initial, null, []);
  renderer.setAnimationLoop((time) => {
    if (document.hidden) return;
    const t = reduced.matches ? 1 : Math.min(1, Math.max(0, (time - startTime) / animationDuration));
    const eased = t * t * (3 - 2 * t);
    for (const item of animated) {
      if (item.role === 'defeat') {
        const progress = THREE.MathUtils.smoothstep(t, .5, .95);
        item.model.rotation.z = progress * 1.25;
        item.model.position.y = item.from.y - progress * .45;
        item.model.scale.setScalar(1 - progress * .65);
      } else if (item.role === 'hit' || item.role === 'evade') {
        const reaction = Math.sin(Math.PI * THREE.MathUtils.smoothstep(t, .35, .72));
        item.model.position.copy(item.from);
        item.model.position.x += reaction * (item.role === 'evade' ? .22 : .09);
        item.model.rotation.z = reaction * (item.role === 'evade' ? -.18 : .12);
      } else {
        let travel = item.role === 'attack' && item.melee && item.victory ? THREE.MathUtils.smoothstep(t, .62, 1) : eased;
        if (item.model.userData.guardColor && item.to.x !== item.from.x) {
          // Turn before stepping diagonally; otherwise the planted foot slides
          // sideways by a full file during a capture. Face forward again at rest.
          const facing = item.model.userData.guardColor === 'black' ? Math.PI : 0;
          const turn = THREE.MathUtils.smoothstep(Math.min(t, 1-t), 0, .14);
          item.model.rotation.y = facing + turn * Math.atan((item.to.x-item.from.x)/(item.to.z-item.from.z));
          if (item.role !== 'attack') travel = THREE.MathUtils.smoothstep(t, .14, .86);
        }
        item.model.position.lerpVectors(item.from, item.to, travel);
        if (item.role === 'attack' && item.target) {
          // A short lunge or casting motion, then a lethal attacker advances.
          const towards = item.target.clone().sub(item.model.position); towards.y = 0;
          if (towards.lengthSq() > .001) {
            towards.normalize().multiplyScalar((item.melee ? .26 : .08) * Math.sin(Math.PI * THREE.MathUtils.smoothstep(t, .15, .55)));
            item.model.position.add(towards);
          }
        }
        if (!animatePawn(item.model, time / 1000, travel, item.from.distanceTo(item.to))) {
          item.model.position.y += Math.sin(Math.PI * t) * .17;
          const swing = Math.sin(t * Math.PI * 6) * (1 - t) * .55;
          for (const [key, sign] of [['leftArm', 1], ['rightArm', -1], ['leftLeg', -1], ['rightLeg', 1]] as const) {
            const limb = item.model.userData[key]; if (limb instanceof THREE.Object3D) limb.rotation.x = swing * sign;
          }
        }
      }
    }
    if (projectile && projectilePath) {
      projectile.visible = t >= .18 && t <= .55;
      projectile.position.lerpVectors(projectilePath.from, projectilePath.to, THREE.MathUtils.smoothstep(t, .18, .55));
      projectile.position.y += .25 * Math.sin(Math.PI * THREE.MathUtils.smoothstep(t, .18, .55));
    }
    if (!reduced.matches) {
      for (const model of pieces.children) {
        if (model instanceof THREE.Group && !animated.some((item) => item.model === model)) animatePawn(model, time / 1000, null);
      }
    }
    if (t >= 1 && animated.length) {
      for (const item of animated) {
        if (item.role === 'defeat') { pieces.remove(item.model); disposeObject(item.model); }
        else item.model.rotation.z = 0;
      }
      animated = [];
    }
    if (t >= 1 && projectile) { scene.remove(projectile); disposeObject(projectile); projectile = null; projectilePath = null; }
    renderer.render(scene, camera);
  });
  return { update, camera: cameraControls, dispose: () => {
    cameraControls.dispose();
    observer.disconnect(); reduced.removeEventListener('change', resetPawnMotion);
    renderer.domElement.removeEventListener('pointerdown', pointerDown);
    renderer.domElement.removeEventListener('pointermove', pointerMove);
    renderer.domElement.removeEventListener('pointerup', pointerUp);
    renderer.domElement.removeEventListener('pointercancel', pointerCancel);
    renderer.domElement.removeEventListener('lostpointercapture', pointerCancel);
    renderer.domElement.removeEventListener('pointerleave', pointerLeave);
    window.removeEventListener('keydown', updateModifier); window.removeEventListener('keyup', updateModifier); window.removeEventListener('blur', resetCursor); actionCursor.dispose();
    renderer.setAnimationLoop(null);
    clearPieces();
    for (const guard of [...reserve.white,...reserve.black]) disposeObject(guard);
    // Shared tile materials are disposed separately because several tiles reference them.
    for (const tile of tiles.values()) { tile.geometry.dispose(); scene.remove(tile); }
    tileMaterials.forEach((material) => material.dispose());
    for (const marker of targetMarkers.values()) scene.remove(marker);
    markerGeometry.dispose(); markerMaterial.dispose();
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
  useEffect(() => { controller.current?.update(game, selected, legalTargets); }, [game, selected, legalTargets]);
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

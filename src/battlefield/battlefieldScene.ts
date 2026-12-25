import * as THREE from 'three';
import type { Game, Unit } from '../game/rpg';
import { createPiecePool } from './piecePool';
import { createBattlefieldCamera } from './battlefieldCamera';
import { disposeGuardTextures } from '../characters/guardTextures';
import { addCourtyard } from './courtyard';
import { createGraveyard } from './graveyard';
import { createHealthBars } from './healthBars';
import { createCombatMotion } from './combatMotion';
import { addFrame, stoneMaterial, markerMaterial, type Mark } from './boardFinish';
import { actionMark, type Targets } from '../board/targeting';
import { files } from '../game/squares';
import { createBattlefieldPointer } from './battlefieldPointer';

export type BattlefieldState = {
  game: Game;
  selected: string | null;
  targets: Targets;
  targetsFor: (from: string) => Targets;
  interactionEnabled: boolean;
  onSelectSquare: (square: string) => void;
  onDragStart: (square: string) => void;
  onDrop: (from: string, to: string | null) => void;
};
export type SceneController = {
  update: (state: BattlefieldState) => void;
  setActive: (active: boolean) => void;
  camera: ReturnType<typeof createBattlefieldCamera>;
  dispose: () => void;
};
const position = (square: string) => new THREE.Vector3(files.findIndex(file => file === square[0]) - 3.5, 0.23, 4.5 - Number(square[1]));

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

export function createScene(host: HTMLDivElement, initial: BattlefieldState): SceneController {
  let current = initial;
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
  const tileGeometry = new THREE.BoxGeometry(.995, .08, .995);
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
    const tile = new THREE.Mesh(tileGeometry, tileMaterials[(file + rank) % 2]);
    tile.position.copy(position(square)); tile.position.y = .18; tile.receiveShadow = true; tile.userData.square = square;
    scene.add(tile); tiles.set(square, tile);
    const marker = new THREE.Mesh(markerGeometry, styles.get('hover')![0]);
    marker.rotation.x = -Math.PI / 2; marker.position.copy(tile.position); marker.position.y = .225;
    marker.userData.square = square; marker.renderOrder = 10; marker.visible = false;
    scene.add(marker); targetMarkers.set(square, marker);
  }
  const pieces = new THREE.Group(); scene.add(pieces);
  let previous = initial.game;
  const pool = createPiecePool(pieces, disposeObject);
  const motion = createCombatMotion(scene, pieces, position, disposeObject);
  const healthBars = createHealthBars(host, camera);
  let hovered: string | null = null;
  function paint(square: string) {
    const marker = targetMarkers.get(square)!;
    const action = current.targets.get(square)?.[0];
    const kind = square === current.selected ? 'selected' : action && actionMark(action.kind);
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
  function place(piece: Unit, square: string) {
    const model = pool.place(piece);
    model.position.copy(position(square));
    model.userData.square = square;
    const old = Object.values(previous.board).find(unit => unit?.id === piece.id);
    healthBars.track(model, piece, old?.hp ?? piece.hp);
    return model;
  }

  function update(next: BattlefieldState) {
    const last = current;
    current = next;
    const { game } = next;
    const changed = game !== previous || !pieces.children.length;
    if (!changed && last.selected === next.selected && last.targets === next.targets
      && last.interactionEnabled === next.interactionEnabled) return;
    for (const square of tiles.keys()) paint(square);
    if (changed) {
      motion.finish();
      healthBars.clear();
      pool.clear();
      if (graveyardPending) syncGraveyard(previous);
      motion.play(previous, game, place);
      const record = game.history.length === previous.history.length + 1 ? game.history.at(-1) : undefined;
      graveyardPending = !!record?.events.some(event => event.type === 'defeat');
      if (!record) syncGraveyard(game);
      const hits = record?.events.filter(event => event.type === 'damage' || event.type === 'evade') ?? [];
      hits.forEach((hit, index) => healthBars.queueImpact(
        position(hit.square), hit.type === 'damage' ? hit.amount : undefined, index + 1,
      ));
      previous = game;
    }
    pointer.refresh();
  }
  const pointer = createBattlefieldPointer({ canvas: renderer.domElement, scene, camera, tiles, pieces, position, hover, motion, state: () => current });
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
  update(initial);
  let animationRunning = true;
  const render = (time: number) => {
    if (document.hidden) return;
    motion.frame(time);
    if (graveyardPending && !motion.running()) {
      syncGraveyard(previous);
      graveyardPending = false;
    }
    camera.updateMatrixWorld();
    healthBars.render(current.selected, hovered, motion.impactState());
    renderer.render(scene, camera);
  };
  renderer.setAnimationLoop(render);
  return {
    update,
    setActive: (active: boolean) => {
      if (active === animationRunning) return;
      animationRunning = active;
      renderer.setAnimationLoop(active ? render : null);
      if (active) render(performance.now());
    },
    camera: cameraControls,
    dispose: () => {
      cameraControls.dispose();
    observer.disconnect();
    pointer.dispose();
    animationRunning = false;
    renderer.setAnimationLoop(null);
    motion.dispose();
    pool.dispose();
    healthBars.dispose();
    sun.shadow.dispose();
    // Tiles and markers share resources, disposed once outside scene traversal.
    for (const tile of tiles.values()) scene.remove(tile);
    tileGeometry.dispose();
    tileMaterials.forEach((material) => { material.map?.dispose(); material.dispose(); });
    for (const marker of targetMarkers.values()) scene.remove(marker);
    markerGeometry.dispose();
    for (const materials of styles.values()) for (const material of materials) {
      material.map?.dispose(); material.dispose();
    }
    disposeObject(scene); renderer.dispose(); renderer.domElement.remove();
  } };
}

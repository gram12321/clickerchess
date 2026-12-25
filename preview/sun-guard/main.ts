/// <reference types="vite/client" />

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

type AnimationName = 'Idle' | 'March';
type GuardRig = {
  model: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  actions: Record<AnimationName, THREE.AnimationAction> | null;
};
type AssetVariant = {
  displayName: string;
  edition: string;
  path: string;
};

const gridSize = 8;
const formationCount = gridSize * gridSize;
const assetVariants = new Map<string, AssetVariant>([
  ['sun-guard-improved', {
    displayName: 'Sun Guard',
    edition: 'Improved export',
    path: '/models/blender-poc/Sun-Guard-improved.glb',
  }],
  ['sun-guard-refined', {
    displayName: 'Sun Guard',
    edition: 'Board-scale lookdev',
    path: '/models/blender-poc/Sun-Guard-lookdev.glb',
  }],
  ['dusk-guard-refined', {
    displayName: 'Dusk Guard',
    edition: 'Board-scale lookdev',
    path: '/models/blender-poc/Dusk-Guard-lookdev.glb',
  }],
  ['sun-knight', {
    displayName: 'Sun Knight',
    edition: 'Mounted guard prototype',
    path: '/models/blender-poc/knight-rider/Sun-Knight.glb',
  }],
  ['dusk-knight', {
    displayName: 'Dusk Knight',
    edition: 'Mounted guard prototype',
    path: '/models/blender-poc/knight-rider/Dusk-Knight.glb',
  }],
  ['sun-rook', { displayName: 'Sun Rook', edition: 'Tower-guard prototype', path: '/models/blender-poc/court-guards/Sun-Rook.glb' }],
  ['dusk-rook', { displayName: 'Dusk Rook', edition: 'Tower-guard prototype', path: '/models/blender-poc/court-guards/Dusk-Rook.glb' }],
  ['sun-bishop', { displayName: 'Sun Bishop', edition: 'Court cleric prototype', path: '/models/blender-poc/court-guards/Sun-Bishop.glb' }],
  ['dusk-bishop', { displayName: 'Dusk Bishop', edition: 'Court cleric prototype', path: '/models/blender-poc/court-guards/Dusk-Bishop.glb' }],
  ['sun-queen', { displayName: 'Sun Queen', edition: 'Royal commander prototype', path: '/models/blender-poc/court-guards/Sun-Queen.glb' }],
  ['dusk-queen', { displayName: 'Dusk Queen', edition: 'Royal commander prototype', path: '/models/blender-poc/court-guards/Dusk-Queen.glb' }],
  ['sun-king', { displayName: 'Sun King', edition: 'Royal commander prototype', path: '/models/blender-poc/court-guards/Sun-King.glb' }],
  ['dusk-king', { displayName: 'Dusk King', edition: 'Royal commander prototype', path: '/models/blender-poc/court-guards/Dusk-King.glb' }],
]);
const defaultAsset = assetVariants.get('sun-guard-improved')!;
const requestedAsset = new URLSearchParams(window.location.search).get('asset');
const selectedAsset = (requestedAsset && assetVariants.get(requestedAsset)) || defaultAsset;
const unknownAssetNotice = requestedAsset && !assetVariants.has(requestedAsset)
  ? `Unknown asset alias "${requestedAsset}"; showing the default asset. `
  : '';

function requiredElement<T extends Element>(selector: string): T {
  const found = document.querySelector<T>(selector);
  if (!found) throw new Error(`Missing preview element: ${selector}`);
  return found;
}

const specimenCanvas = requiredElement<HTMLCanvasElement>('#specimen-canvas');
const formationCanvas = requiredElement<HTMLCanvasElement>('#formation-canvas');
const specimenViewport = requiredElement<HTMLElement>('#specimen-viewport');
const formationViewport = requiredElement<HTMLElement>('#formation-viewport');
const loadStatus = requiredElement<HTMLElement>('#load-status');
const assetStatus = requiredElement<HTMLElement>('#asset-status');
const assetStatusLabel = requiredElement<HTMLElement>('#asset-status-label');
const assetNameLabel = requiredElement<HTMLElement>('#asset-name');
const assetEditionLabel = requiredElement<HTMLElement>('#asset-edition');
const sourcePathLabel = requiredElement<HTMLElement>('#source-path');
const specimenCalls = requiredElement<HTMLElement>('#specimen-calls');
const specimenTriangles = requiredElement<HTMLElement>('#specimen-triangles');
const formationCalls = requiredElement<HTMLElement>('#formation-calls');
const formationTriangles = requiredElement<HTMLElement>('#formation-triangles');
const heightLabel = requiredElement<HTMLElement>('#guard-height');
const guardCountLabel = requiredElement<HTMLElement>('#guard-count');
const animationButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-animation]'));

document.title = `${selectedAsset.displayName} · ${selectedAsset.edition} · Asset Preview · ClickerChess`;
assetNameLabel.textContent = selectedAsset.displayName;
assetEditionLabel.textContent = selectedAsset.edition;
sourcePathLabel.textContent = selectedAsset.path.slice(1);
specimenCanvas.setAttribute(
  'aria-label',
  `${selectedAsset.displayName} model on a one-unit board square. Drag to orbit and scroll to zoom.`,
);
formationCanvas.setAttribute(
  'aria-label',
  `Eight-by-eight board-scale stress layout with 64 ${selectedAsset.displayName} copies, one per square.`,
);
loadStatus.textContent = `${unknownAssetNotice}Loading ${selectedAsset.displayName}; Idle will be applied first.`;

const specimenScene = new THREE.Scene();
specimenScene.background = new THREE.Color(0x18212c);

const formationScene = new THREE.Scene();
formationScene.background = new THREE.Color(0x202832);

const specimenCamera = new THREE.PerspectiveCamera(32, 1, 0.05, 40);
specimenCamera.position.set(0, 1.0, -3.55);
specimenCamera.lookAt(0, 0.72, 0);

const formationCamera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);

let specimenRenderer: THREE.WebGLRenderer | null = null;
let formationRenderer: THREE.WebGLRenderer | null = null;
let specimenOrbit: OrbitControls | null = null;
let specimenResizeObserver: ResizeObserver | null = null;
let formationResizeObserver: ResizeObserver | null = null;
let modelRoot: THREE.Group | null = null;
let specimenEnvironment: THREE.WebGLRenderTarget | null = null;
let formationEnvironment: THREE.WebGLRenderTarget | null = null;
let activeAnimation: AnimationName | null = null;
let animationChoicesEnabled = false;
let lastFrameTime: number | null = null;
let userSelectedMotion = false;
let disposed = false;

const rigs: GuardRig[] = [];
const animationButtonHandlers = new Map<HTMLButtonElement, EventListener>();
const skeletons = new Set<THREE.Skeleton>();
const geometries = new Set<THREE.BufferGeometry>();
const materials = new Set<THREE.Material>();
const textures = new Set<THREE.Texture>();
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

function registerMaterial(material: THREE.Material) {
  materials.add(material);
  for (const value of Object.values(material)) {
    if (value instanceof THREE.Texture) textures.add(value);
  }
}

function registerObjectResources(root: THREE.Object3D) {
  root.traverse((node) => {
    if (node instanceof THREE.Mesh || node instanceof THREE.Line) {
      geometries.add(node.geometry);
      for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
        registerMaterial(material);
      }
    }
    if (node instanceof THREE.SkinnedMesh) skeletons.add(node.skeleton);
  });
}

function addLighting(scene: THREE.Scene) {
  scene.add(new THREE.HemisphereLight(0xcbdfff, 0x776b5b, 1.25));

  const key = new THREE.DirectionalLight(0xffead1, 3.1);
  key.position.set(-4, 5, 3);
  scene.add(key);

  const fill = new THREE.DirectionalLight(0xc0dcff, 2.2);
  fill.position.set(2, 2, -4);
  scene.add(fill);
}

function createRenderer(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.13;
  renderer.info.autoReset = false;
  return renderer;
}

function createEnvironment(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
  const room = new RoomEnvironment();
  const generator = new THREE.PMREMGenerator(renderer);
  const target = generator.fromScene(room, 0.04);
  scene.environment = target.texture;
  scene.environmentIntensity = 0.18;
  room.dispose();
  generator.dispose();
  return target;
}

function addSpecimenTile() {
  const tile = new THREE.Mesh(
    new THREE.BoxGeometry(0.995, 0.08, 0.995),
    new THREE.MeshStandardMaterial({ color: 0xd7cfba, roughness: 0.76 }),
  );
  tile.position.y = -0.04;
  specimenScene.add(tile);
}

function addFormationBoard() {
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(8.24, 0.16, 8.24),
    new THREE.MeshStandardMaterial({ color: 0x49382d, roughness: 0.8 }),
  );
  base.position.y = -0.12;
  formationScene.add(base);

  const tileGeometry = new THREE.BoxGeometry(0.995, 0.08, 0.995);
  const tileMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78 });
  const board = new THREE.InstancedMesh(tileGeometry, tileMaterial, formationCount);
  const tileTransform = new THREE.Object3D();
  let index = 0;

  for (let rank = 0; rank < gridSize; rank++) {
    for (let file = 0; file < gridSize; file++) {
      tileTransform.position.set(file - (gridSize - 1) / 2, -0.04, rank - (gridSize - 1) / 2);
      tileTransform.updateMatrix();
      board.setMatrixAt(index, tileTransform.matrix);
      board.setColorAt(index, new THREE.Color((file + rank) % 2 === 0 ? 0xc9c0a8 : 0x49625f));
      index++;
    }
  }
  board.instanceMatrix.needsUpdate = true;
  if (board.instanceColor) board.instanceColor.needsUpdate = true;
  formationScene.add(board);

  const grid = new THREE.GridHelper(gridSize, gridSize, 0x8e7958, 0x293d3b);
  grid.position.y = 0.003;
  for (const material of Array.isArray(grid.material) ? grid.material : [grid.material]) {
    material.transparent = true;
    material.opacity = 0.48;
  }
  formationScene.add(grid);
}

function setStatus(message: string, state: 'loading' | 'ready' | 'error') {
  loadStatus.textContent = message;
  loadStatus.dataset.state = state;
  assetStatus.dataset.state = state;
  assetStatusLabel.textContent = state === 'ready'
    ? `Ready · ${activeAnimation ?? 'Static'}`
    : state === 'error'
      ? 'Preview unavailable'
      : 'Loading asset';
}

function updateAnimationButtons() {
  for (const button of animationButtons) {
    const selected = button.dataset.animation === activeAnimation;
    button.setAttribute('aria-pressed', String(selected));
    button.disabled = !animationChoicesEnabled;
  }
}

function updateReadout(element: HTMLElement, value: number) {
  const formatted = value.toLocaleString('en-US');
  if (element.textContent !== formatted) element.textContent = formatted;
}

function resizeSpecimen() {
  if (!specimenRenderer || !specimenOrbit) return;
  const width = specimenViewport.clientWidth;
  const height = specimenViewport.clientHeight;
  if (!width || !height) return;

  specimenRenderer.setSize(width, height, false);
  specimenCamera.aspect = width / height;
  specimenCamera.fov = specimenCamera.aspect < 0.9 ? 37 : 32;
  specimenCamera.updateProjectionMatrix();
  specimenOrbit.update();
}

function resizeFormation() {
  if (!formationRenderer) return;
  const width = formationViewport.clientWidth;
  const height = formationViewport.clientHeight;
  if (!width || !height) return;

  formationRenderer.setSize(width, height, false);
  const aspect = width / height;
  const fov = aspect < 0.9 ? 44 : 38;
  formationCamera.aspect = aspect;
  formationCamera.fov = fov;
  formationCamera.updateProjectionMatrix();

  const target = new THREE.Vector3(0, 0.56, 0);
  const viewDirection = new THREE.Vector3(10, 12, -15).normalize();
  const distance = 6.4 / Math.sin(THREE.MathUtils.degToRad(fov / 2)) * 1.02;
  formationCamera.position.copy(target).addScaledVector(viewDirection, distance);
  formationCamera.lookAt(target);
}

function renderFrame(time: number) {
  if (disposed || !specimenRenderer || !formationRenderer) return;

  const delta = lastFrameTime === null
    ? 0
    : Math.min(Math.max((time - lastFrameTime) / 1000, 0), 0.05);
  lastFrameTime = time;

  if (activeAnimation && (!reducedMotion.matches || userSelectedMotion)) {
    for (const rig of rigs) rig.mixer.update(delta);
  }

  specimenOrbit?.update();
  specimenRenderer.info.reset();
  specimenRenderer.render(specimenScene, specimenCamera);
  updateReadout(specimenCalls, specimenRenderer.info.render.calls);
  updateReadout(specimenTriangles, specimenRenderer.info.render.triangles);

  formationRenderer.info.reset();
  formationRenderer.render(formationScene, formationCamera);
  updateReadout(formationCalls, formationRenderer.info.render.calls);
  updateReadout(formationTriangles, formationRenderer.info.render.triangles);
}

function chooseAnimation(name: AnimationName) {
  if (!animationChoicesEnabled) return;
  if (name !== activeAnimation) {
    for (const rig of rigs) {
      if (!rig.actions || !activeAnimation) continue;
      const outgoing = rig.actions[activeAnimation];
      const incoming = rig.actions[name];
      incoming.reset().play();
      outgoing.crossFadeTo(incoming, 0.24, false);
    }
    activeAnimation = name;
  }

  userSelectedMotion = true;
  updateAnimationButtons();
  setStatus(`${unknownAssetNotice}${activeAnimation} animation active across both views.`, 'ready');
  renderFrame(performance.now());
}

function handleVisibilityChange() {
  if (!specimenRenderer) return;
  lastFrameTime = null;
  specimenRenderer.setAnimationLoop(document.hidden ? null : renderFrame);
}

function disposePreview() {
  if (disposed) return;
  disposed = true;
  specimenRenderer?.setAnimationLoop(null);
  specimenResizeObserver?.disconnect();
  formationResizeObserver?.disconnect();
  specimenOrbit?.dispose();
  document.removeEventListener('visibilitychange', handleVisibilityChange);
  window.removeEventListener('pagehide', disposePreview);
  for (const [button, handler] of animationButtonHandlers) {
    button.removeEventListener('click', handler);
  }
  animationButtonHandlers.clear();
  for (const rig of rigs) {
    rig.mixer.stopAllAction();
    rig.mixer.uncacheRoot(rig.model);
  }
  for (const skeleton of skeletons) skeleton.dispose();
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) material.dispose();
  for (const texture of textures) texture.dispose();
  specimenEnvironment?.dispose();
  formationEnvironment?.dispose();
  if (specimenRenderer) {
    specimenRenderer.dispose();
    specimenRenderer = null;
  }
  if (formationRenderer) {
    formationRenderer.dispose();
    formationRenderer = null;
  }
}

async function startPreview() {
  try {
    guardCountLabel.textContent = formationCount.toLocaleString('en-US');
    specimenRenderer = createRenderer(specimenCanvas);
    formationRenderer = createRenderer(formationCanvas);
    specimenOrbit = new OrbitControls(specimenCamera, specimenCanvas);
    specimenOrbit.target.set(0, 0.72, 0);
    specimenOrbit.enablePan = false;
    specimenOrbit.enableDamping = true;
    specimenOrbit.dampingFactor = 0.075;
    specimenOrbit.minDistance = 1.8;
    specimenOrbit.maxDistance = 8;

    addLighting(specimenScene);
    addLighting(formationScene);
    addSpecimenTile();
    addFormationBoard();
    registerObjectResources(specimenScene);
    registerObjectResources(formationScene);
    specimenEnvironment = createEnvironment(specimenRenderer, specimenScene);
    formationEnvironment = createEnvironment(formationRenderer, formationScene);

    specimenResizeObserver = new ResizeObserver(resizeSpecimen);
    formationResizeObserver = new ResizeObserver(resizeFormation);
    specimenResizeObserver.observe(specimenViewport);
    formationResizeObserver.observe(formationViewport);
    resizeSpecimen();
    resizeFormation();

    const gltf = await new GLTFLoader().loadAsync(selectedAsset.path);
    if (disposed) return;
    modelRoot = gltf.scene;
    registerObjectResources(modelRoot);

    const idleClip = gltf.animations.find((clip) => clip.name === 'Idle');
    const marchClip = gltf.animations.find((clip) => clip.name === 'March');
    const animationClips: Record<AnimationName, THREE.AnimationClip> | null = idleClip && marchClip
      ? { Idle: idleClip, March: marchClip }
      : null;
    animationChoicesEnabled = animationClips !== null;
    activeAnimation = animationClips ? 'Idle' : null;
    updateAnimationButtons();

    const boundsMixer = new THREE.AnimationMixer(modelRoot);
    if (idleClip) {
      boundsMixer.clipAction(idleClip).play();
      boundsMixer.update(0);
    }
    modelRoot.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(modelRoot, true);
    if (bounds.isEmpty()) throw new Error('The GLB contains no visible model bounds.');
    const groundOffset = -bounds.min.y;
    heightLabel.textContent = `${bounds.getSize(new THREE.Vector3()).y.toFixed(2)} units`;
    boundsMixer.stopAllAction();
    boundsMixer.uncacheRoot(modelRoot);

    function addGuard(scene: THREE.Scene, x: number, z: number, phase: number) {
      const placement = new THREE.Group();
      placement.position.set(x, 0, z);
      const model = cloneSkeleton(modelRoot!);
      model.position.y = groundOffset;
      placement.add(model);
      scene.add(placement);

      const mixer = new THREE.AnimationMixer(model);
      const actions: Record<AnimationName, THREE.AnimationAction> | null = animationClips
        ? {
          Idle: mixer.clipAction(animationClips.Idle),
          March: mixer.clipAction(animationClips.March),
        }
        : null;
      if (actions) {
        actions.Idle.play();
        mixer.update(phase);
      }
      rigs.push({ model, mixer, actions });
      model.traverse((node) => {
        if (node instanceof THREE.SkinnedMesh) skeletons.add(node.skeleton);
      });
    }

    addGuard(specimenScene, 0, 0, 0);
    for (let rank = 0; rank < gridSize; rank++) {
      for (let file = 0; file < gridSize; file++) {
        const index = rank * gridSize + file;
        const center = (gridSize - 1) / 2;
        const phase = animationClips ? (index * 0.11) % animationClips.Idle.duration : 0;
        addGuard(formationScene, file - center, rank - center, phase);
      }
    }

    for (const button of animationButtons) {
      const handler: EventListener = () => {
        const name = button.dataset.animation;
        if (name === 'Idle' || name === 'March') chooseAnimation(name);
      };
      animationButtonHandlers.set(button, handler);
      button.addEventListener('click', handler);
    }

    updateAnimationButtons();
    if (animationClips) {
      setStatus(`${unknownAssetNotice}Idle animation started on the specimen and all ${formationCount} board copies.`, 'ready');
    } else {
      setStatus(`${unknownAssetNotice}Static model loaded on the specimen and all ${formationCount} board copies.`, 'ready');
    }
    renderFrame(performance.now());
    if (!document.hidden) specimenRenderer.setAnimationLoop(renderFrame);
  } catch (error) {
    console.error(`Unable to initialize the ${selectedAsset.displayName} preview:`, error);
    setStatus(
      error instanceof Error
        ? `${error.message} Check that WebGL 2 is enabled and ${selectedAsset.path} exists.`
        : `Unable to load ${selectedAsset.path}. Check the browser console and fixed asset path.`,
      'error',
    );
    for (const button of animationButtons) button.disabled = true;
    disposePreview();
  }
}

document.addEventListener('visibilitychange', handleVisibilityChange);
window.addEventListener('pagehide', disposePreview, { once: true });
if (import.meta.hot) import.meta.hot.dispose(disposePreview);
void startPreview();

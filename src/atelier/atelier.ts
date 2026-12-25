import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createCharacter, animatePawn } from '../characters/characters3d.ts';
import { clips } from '../characters/pawnClips.ts';
import type { Color, PieceType } from '../game/pieceTypes.ts';

const canvas = document.querySelector<HTMLCanvasElement>('#atelier-canvas')!;
const stage = document.querySelector<HTMLElement>('.stage')!;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.shadowMap.enabled = true;
const scene = new THREE.Scene();
scene.background = new THREE.Color('#18212c');
scene.add(new THREE.HemisphereLight(0xcbdfff, 0x64584d, 1.4));
const key = new THREE.DirectionalLight(0xffead1, 3.2);
key.position.set(-3, 5, 3); key.castShadow = true; scene.add(key);
const fill = new THREE.DirectionalLight(0xc0dcff, 2.2); fill.position.set(2, 2, -3); scene.add(fill);
const room = new RoomEnvironment();
const pmrem = new THREE.PMREMGenerator(renderer);
const environment = pmrem.fromScene(room, .04);
scene.environment = environment.texture;
scene.environmentIntensity = .2;
room.dispose(); pmrem.dispose();
const camera = new THREE.PerspectiveCamera(34, 1, .05, 40);
const orbit = new OrbitControls(camera, canvas);
orbit.enablePan = false; orbit.enableDamping = true; orbit.minDistance = 1.5; orbit.maxDistance = 8;
const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(.7,.74,.1,64), new THREE.MeshStandardMaterial({color:0x313949,roughness:.7}));
pedestal.position.y = -.055; pedestal.receiveShadow = true; scene.add(pedestal);
const grid = new THREE.GridHelper(8,8,0x526576,0x354352); grid.position.y=.001; scene.add(grid);

let role: PieceType = 'pawn';
let faction: Color = 'white';
let source: 'game'|'blender' = 'game';
let model: THREE.Group | null = null;
let mixer: THREE.AnimationMixer | null = null;
let actions: Record<string, THREE.AnimationAction> = {};
let marching = false;
let revision = 0;
let disposed = false;
const status = document.querySelector<HTMLElement>('#status')!;
const title = document.querySelector<HTMLElement>('#unit-title')!;
const subtitle = document.querySelector<HTMLElement>('#unit-description')!;
const sourceSelect = document.querySelector<HTMLSelectElement>('#model-source')!;
const exportButton = document.querySelector<HTMLButtonElement>('#export')!;
const paths: Record<string,string> = {
 'white-knight':new URL('../../models/blender-poc/knight-rider/Sun-Knight.glb', import.meta.url).href,'black-knight':new URL('../../models/blender-poc/knight-rider/Dusk-Knight.glb', import.meta.url).href,
 'white-rook':new URL('../../models/blender-poc/court-guards/Sun-Rook.glb', import.meta.url).href,'black-rook':new URL('../../models/blender-poc/court-guards/Dusk-Rook.glb', import.meta.url).href,
 'white-bishop':new URL('../../models/blender-poc/court-guards/Sun-Bishop.glb', import.meta.url).href,'black-bishop':new URL('../../models/blender-poc/court-guards/Dusk-Bishop.glb', import.meta.url).href,
 'white-queen':new URL('../../models/blender-poc/court-guards/Sun-Queen.glb', import.meta.url).href,'black-queen':new URL('../../models/blender-poc/court-guards/Dusk-Queen.glb', import.meta.url).href,
 'white-king':new URL('../../models/blender-poc/court-guards/Sun-King.glb', import.meta.url).href,'black-king':new URL('../../models/blender-poc/court-guards/Dusk-King.glb', import.meta.url).href
};
function render(){ renderer.render(scene,camera); }
function dispose(object: THREE.Object3D){ object.traverse(n=>{if(n instanceof THREE.Mesh){n.geometry.dispose();for(const m of (Array.isArray(n.material)?n.material:[n.material]))m.dispose();if(n instanceof THREE.SkinnedMesh)n.skeleton.dispose();}}); }
async function load(){
 const id=++revision; status.textContent=`Loading ${faction} ${role}…`; status.dataset.kind='loading'; exportButton.disabled=true;
 if(model){scene.remove(model);dispose(model);model=null;} mixer?.stopAllAction(); mixer=null; actions={};
 try {
  let next: THREE.Group; let animations: THREE.AnimationClip[]=[];
  if(source==='blender' && role!=='pawn') { const gltf=await new GLTFLoader().loadAsync(paths[`${faction}-${role}`]); next=gltf.scene; animations=gltf.animations; }
  else next=createCharacter({color:faction,type:role});
  if(id!==revision||disposed){dispose(next);return;}
  next.updateMatrixWorld(true); const bounds=new THREE.Box3().setFromObject(next,true); if(bounds.isEmpty())throw new Error('Model has no visible geometry.');
  next.position.y=-bounds.min.y; next.rotation.y=Math.PI;
  next.traverse(n=>{if(n instanceof THREE.Mesh){n.castShadow=true;n.receiveShadow=true;}});
  scene.add(next);model=next;
  const height=bounds.getSize(new THREE.Vector3()).y; camera.position.set(0,Math.max(1,height*.8),Math.max(2.4,height*2));orbit.target.set(0,height*.48,0);orbit.update();
  if(animations.length){mixer=new THREE.AnimationMixer(next);for(const clip of animations)actions[clip.name]=mixer.clipAction(clip);(actions.Idle??Object.values(actions)[0])?.play();}
  marching=false;document.querySelector<HTMLButtonElement>('#motion')!.textContent='March';document.querySelector<HTMLButtonElement>('#motion')!.hidden=role!=='pawn'&&animations.length===0;
  title.textContent=`${faction==='white'?'Sun':'Dusk'} ${role[0].toUpperCase()+role.slice(1)}`;
  subtitle.textContent=`${role==='pawn'?'Detailed articulated pawn':source==='blender'?'Blender role prototype':'Procedural game model'} · ${source==='blender'&&role!=='pawn'?'preview only; not used in live gameplay':'used in live gameplay'} · ${height.toFixed(2)} units`;
  status.dataset.kind='ready';status.textContent=animations.length?`${animations.map(x=>x.name).join(' and ')} ready`:'Model ready';exportButton.disabled=false;
  document.querySelectorAll<HTMLButtonElement>('[data-piece]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.piece===role)));
  document.querySelectorAll<HTMLButtonElement>('[data-faction]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.faction===faction)));
  render();
 } catch(e){if(id!==revision)return;status.dataset.kind='error';status.textContent=e instanceof Error?e.message:'Could not load model';console.error(e);}
}
document.querySelectorAll<HTMLButtonElement>('[data-piece]').forEach(b=>b.onclick=()=>{role=b.dataset.piece as PieceType;sourceSelect.disabled=role==='pawn';load();});
document.querySelectorAll<HTMLButtonElement>('[data-faction]').forEach(b=>b.onclick=()=>{faction=b.dataset.faction as Color;load();});
sourceSelect.disabled = true;
sourceSelect.addEventListener('change', () => {
  source = sourceSelect.value as typeof source;
  void load();
});
document.querySelector<HTMLButtonElement>('#reverse')!.onclick=()=>{if(model){model.rotation.y+=Math.PI;render();}};
document.querySelector<HTMLButtonElement>('#motion')!.onclick=()=>{marching=!marching;if(mixer){mixer.stopAllAction();(actions[marching?'March':'Idle']??Object.values(actions)[0])?.reset().play();}document.querySelector<HTMLButtonElement>('#motion')!.textContent=marching?'Idle':'March';};
exportButton.onclick=async()=>{if(!model)return;const anim=role==='pawn'&&source==='game'?clips(model):Object.values(actions).map(a=>a.getClip());const data=await new GLTFExporter().parseAsync(model,{binary:true,animations:anim});if(!(data instanceof ArrayBuffer))return;const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type:'model/gltf-binary'}));a.download=`${faction}-${role}-${source}.glb`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);};
const resize=new ResizeObserver(()=>{const w=stage.clientWidth,h=stage.clientHeight;if(!w||!h)return;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();render();});resize.observe(stage);orbit.addEventListener('change',render);
renderer.setAnimationLoop(time=>{if(document.hidden)return;if(mixer)mixer.update(.016);else if(model&&role==='pawn')animatePawn(model,time/1000,marching?(time%1500)/1500:null);render();});
void load();
if(import.meta.hot)import.meta.hot.dispose(()=>{disposed=true;revision++;resize.disconnect();orbit.dispose();renderer.setAnimationLoop(null);if(model)dispose(model);pedestal.geometry.dispose();(pedestal.material as THREE.Material).dispose();environment.dispose();renderer.dispose();});

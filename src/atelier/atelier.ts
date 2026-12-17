import { clips } from '../characters/pawnClips';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { createPawn, animatePawn } from '../characters/pawn';
import { disposeGuardTextures } from '../characters/guardTextures';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const canvas = document.querySelector('canvas')!;
const renderer = new THREE.WebGLRenderer({canvas, alpha:true, antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.13;
const scene = new THREE.Scene();
// Broad reflected softboxes give the metal a readable edge between highlights.
const room = new RoomEnvironment();
const generator = new THREE.PMREMGenerator(renderer);
const reflection = generator.fromScene(room, .04);
scene.environment = reflection.texture;
scene.environmentIntensity = .16;
room.dispose();
generator.dispose();
const camera = new THREE.PerspectiveCamera(32,1,.01,50);
const orbit = new OrbitControls(camera,canvas);
orbit.target.set(0,.71,0);
orbit.enablePan = false;
orbit.minDistance = 1;
orbit.maxDistance = 8;
const render = () => renderer.render(scene,camera);
scene.add(new THREE.HemisphereLight(0xcbdfff,0x948778,.72));
function light(x:number,y:number,z:number,color:number, intensity:number) {
  const lamp = new THREE.DirectionalLight(color,intensity);
  lamp.position.set(x,y,z);
  if (z > 0) {
    lamp.castShadow = true;
    Object.assign(lamp.shadow.camera,{left:-1.6,right:1.6,top:2,bottom:-1,near:.1,far:12});
    lamp.shadow.mapSize.set(1024,1024);
    lamp.shadow.normalBias = .002;
    lamp.shadow.bias = -.00015;
  }
  scene.add(lamp);
}
light(-4,5,2.7,0xffead1,3.1);
light(2,2,-3,0xc0dcff,3.6);
const pawns: THREE.Group[] = [];
const pair = new THREE.Group();
scene.add(pair);
for (const color of ['white','black'] as const) {
  const pawn = createPawn({color,type:'pawn'});
  pawns.push(pawn);
  const side = color === 'white' ? -1 : 1;
  const stand = new THREE.Group();
  stand.position.x = side*.55;
  stand.rotation.y = Math.PI-side*.36;
  stand.add(pawn);
  pair.add(stand);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(.456,.48,.055,64),
    new THREE.MeshStandardMaterial({color:0x313949}));
  base.receiveShadow = true;
  base.position.y = -.027;
  stand.add(base);
  document.getElementById(color)!.onclick = async () => {
    const data = await new GLTFExporter().parseAsync(pawn,{binary:true,animations: clips(pawn)});
    if (!(data instanceof ArrayBuffer)) return;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([data],{type:'model/gltf-binary'}));
    link.download = pawn.name + '.glb';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href),10000);
  };
}
document.getElementById('reverse')!.onclick = () => {
  for (const stand of pair.children) stand.rotation.y += Math.PI;
  render();
};
orbit.addEventListener('change',render);
const observer = new ResizeObserver(() => {
  camera.aspect = canvas.clientWidth/canvas.clientHeight;
  camera.updateProjectionMatrix();
  camera.position.set(0,.96,Math.max(3.12,4/camera.aspect));
  orbit.update();
  renderer.setSize(canvas.clientWidth,canvas.clientHeight,false);
  render();
});
observer.observe(canvas);
if (import.meta.hot) import.meta.hot.dispose(() => {
  renderer.setAnimationLoop(null);
  observer.disconnect();
  orbit.dispose();
  disposeGuardTextures(scene);
  reflection.dispose();
  scene.traverse(node => {
    if (node instanceof THREE.DirectionalLight) node.shadow.dispose();
    if (node instanceof THREE.SkinnedMesh) node.skeleton.dispose();
    if (node instanceof THREE.Mesh) {
      node.geometry.dispose();
      node.material.dispose();
    }
  });
  renderer.dispose();
});


const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let marching = false;
const motion = document.getElementById('motion')!;
motion.onclick = () => {
  marching = !marching;
  motion.textContent = marching ? 'Idle' : 'March';
  if (!marching) {
    for (const pawn of pawns) animatePawn(pawn,0,null);
    render();
  }
};
renderer.setAnimationLoop(time => {
  const t = (time%1500)/1500;
  if (document.hidden || (reduced.matches && !marching)) return;
  for (const pawn of pawns) animatePawn(pawn,time/1000,marching ? THREE.MathUtils.smoothstep(t,0,1) : null);
  render();
});

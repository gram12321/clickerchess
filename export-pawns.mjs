import { createPawn } from './src/pawn.ts';
import { clips } from './src/pawnClips.ts';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { writeFileSync, mkdirSync } from 'node:fs';
globalThis.FileReader=class { async readAsArrayBuffer(blob){this.result=await blob.arrayBuffer();this.onloadend()} };
mkdirSync('models',{recursive:true});
for(const color of ['white','black']){
 const pawn=createPawn({color,type:'pawn'});
 const data=await new GLTFExporter().parseAsync(pawn,{binary:true,animations:clips(pawn)});
 const obj=await new GLTFLoader().parseAsync(data,'');
 console.log(pawn.name, data.byteLength, obj.animations.map(c=>[c.name,c.tracks.length]));
 writeFileSync('models/'+pawn.name.replace(' ','-')+'.glb',new Uint8Array(data));
}

import * as THREE from 'three';

type Surface = 'steel' | 'fabric' | 'leather';
type TexturePair = { map: THREE.DataTexture; normalMap: THREE.DataTexture };
const tiles = new Map<Surface, TexturePair>();

/** Periodic procedural detail: no image assets, random state, or canvas needed. */
function makeTiles(surface: Surface): TexturePair {
  const cached = tiles.get(surface);
  if (cached) return cached;
  const size = 256;
  const height = new Float32Array(size * size);
  const color = new Uint8Array(size * size * 4);
  const normal = new Uint8Array(size * size * 4);
  const tau = Math.PI * 2;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = tau * x / size, v = tau * y / size;
    // Integer frequencies make the fields continuous across both texture edges.
    const noise = Math.sin(17*u + 9*v) * Math.sin(13*u - 19*v)
      + .5 * Math.cos(31*u + 23*v) * Math.sin(7*u - 29*v);
    let h: number;
    if (surface === 'steel') {
      const scratches = Math.max(0, Math.cos(39*u + 2*Math.sin(3*v))) ** 18;
      h = .32 * Math.sin(53*u + .8*Math.sin(2*v)) + .18*noise - .7*scratches;
    } else if (surface === 'fabric') {
      const warp = Math.cos(32*u), weft = Math.cos(32*v);
      h = .5*warp + .5*weft + .3*warp*weft*Math.cos(16*u + 16*v) + .1*noise;
    } else {
      const pores = Math.max(0, Math.sin(19*u + 2*Math.sin(3*v))*Math.sin(23*v + Math.cos(4*u))) ** 8;
      h = .30*noise + .22*Math.sin(7*u + 3*v)*Math.sin(5*v - 2*u) - .8*pores;
    }
    const index = y*size+x;
    height[index] = h;
    const shade = Math.max(0, Math.min(255, Math.round(235 + h * (surface === 'steel' ? 13 : 17))));
    color.set([shade, shade, shade, 255], index*4);
  }
  const sample = (x: number, y: number) => height[((y+size)%size)*size+(x+size)%size];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const strength = surface === 'steel' ? .20 : surface === 'fabric' ? .27 : .24;
    const nx = (sample(x-1,y)-sample(x+1,y))*strength;
    const ny = (sample(x,y-1)-sample(x,y+1))*strength;
    const n = new THREE.Vector3(nx, ny, 1).normalize();
    normal.set([Math.round((n.x*.5+.5)*255), Math.round((n.y*.5+.5)*255),
      Math.round((n.z*.5+.5)*255), 255], (y*size+x)*4);
  }
  function texture(data: Uint8Array, isColor: boolean) {
    const result = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    result.wrapS = result.wrapT = THREE.RepeatWrapping;
    result.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    result.magFilter = THREE.LinearFilter;
    result.minFilter = THREE.LinearMipmapLinearFilter;
    result.generateMipmaps = true;
    result.needsUpdate = true;
    result.name = `Guard ${surface} ${isColor ? 'color' : 'normal'}`;
    return result;
  }
  const pair = { map: texture(color, true), normalMap: texture(normal, false) };
  tiles.set(surface, pair);
  return pair;
}

// Each guard owns its handles; Three shares the identical source pixels on the
// GPU, and releasing a captured guard does not invalidate the surviving ones.
export function guardTextures(surface: Surface): TexturePair {
  const pair = makeTiles(surface);
  return { map: pair.map.clone(), normalMap: pair.normalMap.clone() };
}

export function disposeGuardTextures(root: THREE.Object3D) {
  const maps = new Set<THREE.Texture>();
  root.traverse(node => {
    if (!(node instanceof THREE.Mesh) || !(node.material instanceof THREE.MeshStandardMaterial)) return;
    if (node.material.map) maps.add(node.material.map);
    if (node.material.normalMap) maps.add(node.material.normalMap);
  });
  for (const map of maps) map.dispose();
}

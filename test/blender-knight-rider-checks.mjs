import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

globalThis.self = globalThis;
globalThis.createImageBitmap = async blob => ({ bytes: new Uint8Array(await blob.arrayBuffer()), type: blob.type });

async function inspect(path) {
  const data = await readFile(path);
  assert.equal(data.toString('ascii', 0, 4), 'glTF', `${path}: invalid GLB header`);
  assert.equal(data.readUInt32LE(4), 2);
  assert.equal(data.readUInt32LE(8), data.length);
  const jsonLength = data.readUInt32LE(12);
  const json = JSON.parse(data.toString('utf8', 20, 20 + jsonLength));
  assert((json.images?.length ?? 0) >= 5, `${path}: guard textures were not embedded`);
  const buffer = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
  const gltf = await new GLTFLoader().parseAsync(buffer, '');
  const bounds = new THREE.Box3().setFromObject(gltf.scene, true);
  const size = bounds.getSize(new THREE.Vector3());
  const meshes = [];
  const colors = new Set();
  const textures = new Set();
  let triangles = 0;
  gltf.scene.traverse(node => {
    if (!node.isMesh) return;
    meshes.push(node);
    const position = node.geometry.getAttribute('position');
    assert(position?.count > 0);
    assert([...position.array].every(Number.isFinite), `${path}: nonfinite mesh positions`);
    const count = node.geometry.index?.count ?? position.count;
    assert.equal(count % 3, 0);
    triangles += count / 3;
    for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
      colors.add(material.color?.getHex());
      for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
    }
  });
  const clipNames = gltf.animations.map(clip => clip.name).sort();
  return { path, size, bounds, meshes, colors, textures, triangles, gltf, clipNames };
}

test('mounted Sun and Dusk knights retain high-detail guard geometry, textures and animation', async () => {
  const sun = await inspect('models/blender-poc/knight-rider/Sun-Knight.glb');
  const dusk = await inspect('models/blender-poc/knight-rider/Dusk-Knight.glb');
  for (const asset of [sun, dusk]) {
    assert(!asset.bounds.isEmpty(), `${asset.path}: empty scene`);
    assert(asset.size.y > 1.5 && asset.size.y < 2.5, `${asset.path}: unexpected height ${asset.size.y}`);
    assert(asset.size.x < 1.4 && asset.size.z < 1.7, `${asset.path}: mounted silhouette exceeds its square`);
    assert(asset.bounds.min.y >= -0.04, `${asset.path}: model is below the board`);
    assert(asset.meshes.length >= 50, `${asset.path}: rider guard geometry missing`);
    assert(asset.triangles > 60_000, `${asset.path}: detailed guard body missing`);
    assert(asset.textures.size >= 5, `${asset.path}: faction maps failed to load`);
    assert.deepEqual(asset.clipNames, ['Idle', 'March']);
    const march = asset.gltf.animations.find(clip => clip.name === 'March');
    assert(march.tracks.length > 0, `${asset.path}: March has no motion tracks`);
  }
  assert.notDeepEqual([...sun.colors].sort(), [...dusk.colors].sort());
});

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
  assert.equal(data.readUInt32LE(4), 2, `${path}: expected glTF 2`);
  assert.equal(data.readUInt32LE(8), data.length, `${path}: header length mismatch`);
  const jsonLength = data.readUInt32LE(12);
  const json = JSON.parse(data.toString('utf8', 20, 20 + jsonLength));
  const embeddedImages = json.images ?? [];
  assert(embeddedImages.length >= 5, `${path}: lost guard texture images`);
  assert((json.textures?.length ?? 0) >= 5, `${path}: lost guard texture resources`);
  const arrayBuffer = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
  const gltf = await new GLTFLoader().parseAsync(arrayBuffer, '');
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
    assert(position?.count > 0, `${path}: mesh ${node.name} has no positions`);
    assert([...position.array].every(Number.isFinite), `${path}: ${node.name} has nonfinite positions`);
    const count = node.geometry.index?.count ?? position.count;
    assert.equal(count % 3, 0, `${path}: malformed triangle buffer`);
    triangles += count / 3;
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    for (const material of materials) {
      assert(material?.isMaterial);
      colors.add(material.color?.getHex());
      for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
    }
  });
  assert.equal(textures.size, embeddedImages.length, `${path}: not all embedded images loaded`);
  assert.deepEqual(gltf.animations.map(clip => clip.name).sort(), ['Idle', 'March']);
  return { path, size, bounds, meshes, colors, textures, triangles, gltf };
}

test('guard-derived court roles preserve pawn textures, animations and distinct armor details', async () => {
  for (const role of ['Rook', 'Bishop', 'Queen', 'King']) {
    const sun = await inspect(`models/blender-poc/court-guards/Sun-${role}.glb`);
    const dusk = await inspect(`models/blender-poc/court-guards/Dusk-${role}.glb`);
    for (const asset of [sun, dusk]) {
      assert(!asset.bounds.isEmpty(), `${asset.path}: empty scene`);
      assert(asset.size.y > 1 && asset.size.y < 2, `${asset.path}: unexpected height ${asset.size.y}`);
      assert(asset.size.x < 1.2 && asset.size.z < 1.2, `${asset.path}: exceeds one board square`);
      assert(asset.bounds.min.y >= -0.04, `${asset.path}: below the board`);
      assert(asset.meshes.length >= 50, `${asset.path}: imported armor/rig content is missing`);
      assert(asset.triangles > 60_000, `${asset.path}: no longer comparable to the detailed pawn`);
      assert(asset.textures.size >= 5, `${asset.path}: faction material maps were dropped`);
      const idle = asset.gltf.animations.find(clip => clip.name === 'Idle');
      const march = asset.gltf.animations.find(clip => clip.name === 'March');
      assert(idle.tracks.length > 0 && march.tracks.length > 0, `${asset.path}: empty animation tracks`);
    }
    assert.notDeepEqual([...sun.colors].sort(), [...dusk.colors].sort(), `${role}: factions should differ`);
  }
});

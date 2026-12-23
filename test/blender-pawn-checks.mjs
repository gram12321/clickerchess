import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Budgets stay above the current refined export while catching accidental bloat.
const limits = {
  glbBytes: 5 * 1024 * 1024,
  meshes: 100,
  materials: 32,
  vertices: 70_000,
  triangles: 100_000,
  imageBytes: 1024 * 1024,
};
const dimensionLimits = { x: [0.4, 1.1], y: [1, 1.8], z: [0.4, 1.1] };
const rivetPattern = /^SM_(?:Belt|Helm)Rivet_\d{2}$/;
const expectedRivetNames = [
  ...Array.from({ length: 4 }, (_, index) => `SM_BeltRivet_${String(index).padStart(2, '0')}`),
  ...Array.from({ length: 5 }, (_, index) => `SM_HelmRivet_${String(index).padStart(2, '0')}`),
].sort();
const loopTolerance = { value: 1e-4, rotationRadians: 1e-3 };

// Node has no image decoder; preserve embedded image bytes for loader inspection.
globalThis.self = globalThis;
globalThis.createImageBitmap = async blob => ({ bytes: new Uint8Array(await blob.arrayBuffer()), type: blob.type });

function validateDimensions(box, label) {
  assert(!box.isEmpty(), `${label}: empty bounds`);
  const size = box.getSize(new THREE.Vector3()).toArray();
  for (const [index, axis] of ['x', 'y', 'z'].entries()) {
    const [minimum, maximum] = dimensionLimits[axis];
    assert(Number.isFinite(size[index]) && size[index] >= minimum && size[index] <= maximum,
      `${label}: ${axis} dimension ${size[index]} is outside ${minimum}–${maximum}`);
  }
  return size;
}

function assertLoopContinuity(clip, path) {
  const maxEndpointError = { value: 0, rotationRadians: 0 };
  for (const track of clip.tracks) {
    assert(track.times.length >= 2, `${path}: ${clip.name} ${track.name} has fewer than two keys`);
    assert([...track.times].every(Number.isFinite), `${path}: ${clip.name} ${track.name} has nonfinite key times`);
    assert(Math.abs(track.times[0]) <= 1e-6, `${path}: ${clip.name} ${track.name} does not start at zero`);
    assert(Math.abs(track.times.at(-1) - clip.duration) <= 1e-6,
      `${path}: ${clip.name} ${track.name} does not reach the clip end`);

    const valueSize = track.getValueSize();
    const first = track.values.slice(0, valueSize);
    const last = track.values.slice(-valueSize);
    if (track.name.endsWith('.quaternion') && valueSize === 4) {
      const error = new THREE.Quaternion(...first).angleTo(new THREE.Quaternion(...last));
      assert(Number.isFinite(error) && error <= loopTolerance.rotationRadians,
        `${path}: ${clip.name} ${track.name} loop rotation error ${error} exceeds ${loopTolerance.rotationRadians} radians`);
      maxEndpointError.rotationRadians = Math.max(maxEndpointError.rotationRadians, error);
    } else {
      const error = Math.max(...first.map((value, index) => Math.abs(value - last[index])));
      assert(Number.isFinite(error) && error <= loopTolerance.value,
        `${path}: ${clip.name} ${track.name} loop value error ${error} exceeds ${loopTolerance.value}`);
      maxEndpointError.value = Math.max(maxEndpointError.value, error);
    }
  }
  return maxEndpointError;
}

function getRefinementMeshes(scene, path) {
  const rivets = [];
  scene.traverse(node => {
    if (node.isMesh && rivetPattern.test(node.name)) rivets.push(node);
  });
  const expectsRefinement = basename(path).toLowerCase() === 'sun-guard-improved.glb';
  if (expectsRefinement || rivets.length) {
    assert.deepEqual(rivets.map(node => node.name).sort(), expectedRivetNames,
      `${path}: expected four belt and five helmet rivets`);
  }
  for (const node of rivets) {
    const expectedBone = node.name.startsWith('SM_Helm') ? 'Head' : 'Torso';
    assert.equal(node.parent?.name, expectedBone, `${path}: ${node.name} is not attached to ${expectedBone}`);
    assert(!node.isSkinnedMesh, `${path}: ${node.name} should follow its parent bone as an attached mesh`);
    assert(node.geometry.attributes.position.count > 0, `${path}: ${node.name} has no geometry`);
    const size = new THREE.Box3().setFromObject(node, true).getSize(new THREE.Vector3()).toArray();
    assert(size.every(Number.isFinite) && Math.min(...size) > 0.004 && Math.max(...size) < 0.05,
      `${path}: ${node.name} has invalid attachment dimensions ${size}`);
  }
  return rivets;
}

async function inspect(path) {
  const data = await readFile(path);
  assert(data.length <= limits.glbBytes, `${path}: GLB size ${data.length} exceeds ${limits.glbBytes}`);
  const jsonLength = data.readUInt32LE(12);
  const json = JSON.parse(data.subarray(20, 20 + jsonLength).toString());
  const gltf = await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '');
  const meshes = [], textures = new Set();
  gltf.scene.traverse(node => {
    if (!node.isMesh) return;
    meshes.push(node);
    for (const material of Array.isArray(node.material) ? node.material : [node.material])
      for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
  });
  assert(meshes.length, `${path}: no meshes`);
  assert(meshes.length <= limits.meshes, `${path}: mesh count ${meshes.length} exceeds ${limits.meshes}`);
  assert.equal(json.images?.length, 6, `${path}: expected six embedded images`);
  assert(json.textures?.length >= 6 && json.textures.length <= 64,
    `${path}: invalid glTF texture resource count ${json.textures?.length}`);
  assert(json.materials?.length > 0 && json.materials.length <= limits.materials,
    `${path}: invalid material count ${json.materials?.length}`);
  assert.equal(textures.size, 6, `${path}: expected six loaded textures`);
  assert(json.images.every(image => image.bufferView !== undefined && image.mimeType), `${path}: images not embedded`);
  for (const name of ['Idle', 'March']) assert(gltf.animations.some(clip => clip.name === name), `${path}: missing ${name}`);
  const imageBytes = [...textures].map(texture => texture.image?.bytes?.length ?? 0);
  assert(imageBytes.every(bytes => bytes > 0), `${path}: texture failed to load`);
  const totalImageBytes = imageBytes.reduce((total, bytes) => total + bytes, 0);
  assert(totalImageBytes <= limits.imageBytes,
    `${path}: embedded image payload exceeds ${limits.imageBytes} bytes`);

  const vertexCount = meshes.reduce((total, mesh) => total + mesh.geometry.attributes.position.count, 0);
  const triangleCount = meshes.reduce((total, mesh) =>
    total + (mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count) / 3, 0);
  assert(vertexCount <= limits.vertices, `${path}: vertex count ${vertexCount} exceeds ${limits.vertices}`);
  assert(Number.isInteger(triangleCount) && triangleCount <= limits.triangles,
    `${path}: invalid or over-budget triangle count ${triangleCount}`);

  gltf.scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(gltf.scene, true);
  assert([...box.min.toArray(), ...box.max.toArray()].every(Number.isFinite), `${path}: nonfinite bounds`);
  const bindPoseSize = validateDimensions(box, `${path}: bind-pose bounds`);
  const rivets = getRefinementMeshes(gltf.scene, path);
  const transforms = scene => {
    const values = [];
    scene.traverse(node => values.push(...node.position.toArray(), ...node.quaternion.toArray(), ...node.scale.toArray(), ...(node.morphTargetInfluences ?? [])));
    return values;
  };
  const transformDelta = (a, b) => Math.max(...a.map((value, index) => Math.abs(value - b[index])));
  const initialTransforms = transforms(gltf.scene);
  const animations = [];
  for (const clip of gltf.animations) {
    assert(clip.duration > 0 && clip.tracks.length, `${path}: empty clip ${clip.name}`);
    const loopEndpointError = assertLoopContinuity(clip, path);
    assert(clip.tracks.every(track => [...track.values].every(Number.isFinite)), `${path}: nonfinite animation`);
    const mixer = new THREE.AnimationMixer(gltf.scene);
    const action = mixer.clipAction(clip);
    action.play(); mixer.update(0); gltf.scene.updateMatrixWorld(true);
    const animatedBox = new THREE.Box3().setFromObject(gltf.scene, true);
    const startBoundsSize = validateDimensions(animatedBox, `${path}: ${clip.name} start bounds`);
    const fresh = await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '');
    const freshMixer = new THREE.AnimationMixer(fresh.scene);
    freshMixer.clipAction(fresh.animations.find(item => item.name === clip.name)).play();
    freshMixer.update(0); fresh.scene.updateMatrixWorld(true);
    const freshBox = new THREE.Box3().setFromObject(fresh.scene, true);
    const sequentialTransforms = transforms(gltf.scene), freshTransforms = transforms(fresh.scene);
    assert.equal(sequentialTransforms.length, freshTransforms.length);
    const startTransformDifference = Math.max(...sequentialTransforms.map((value, i) => Math.abs(value - freshTransforms[i])));
    assert(startTransformDifference < 1e-8, `${path}: ${clip.name} sequential and fresh transforms differ`);
    assert(animatedBox.min.distanceTo(freshBox.min) < 1e-8 && animatedBox.max.distanceTo(freshBox.max) < 1e-8,
      `${path}: ${clip.name} sequential and fresh bounds differ`);
    const snapshot = () => meshes.map(mesh => {
      const p = mesh.geometry.attributes.position;
      return Array.from({ length: p.count }, (_, i) => {
        const v = new THREE.Vector3().fromBufferAttribute(p, i);
        if (mesh.isSkinnedMesh) mesh.applyBoneTransform(i, v);
        return v.applyMatrix4(mesh.matrixWorld);
      });
    });
    const before = snapshot();
    const rivetWorldMatrices = rivets.map(node => node.matrixWorld.toArray());
    const rivetLocalTransforms = rivets.map(node => [
      ...node.position.toArray(), ...node.quaternion.toArray(), ...node.scale.toArray(),
    ]);
    mixer.update(clip.duration * 0.37); gltf.scene.updateMatrixWorld(true);
    const after = snapshot();
    const motionBounds = new THREE.Box3().setFromObject(gltf.scene, true);
    const motionBoundsSize = validateDimensions(motionBounds, `${path}: ${clip.name} motion bounds`);
    let changed = 0, maxDelta = 0;
    for (let m = 0; m < before.length; m++) for (let i = 0; i < before[m].length; i++) {
      const delta = before[m][i].distanceTo(after[m][i]);
      assert(Number.isFinite(delta));
      if (delta > 1e-5) changed++;
      maxDelta = Math.max(maxDelta, delta);
    }
    assert(changed > 0, `${path}: ${clip.name} playback did not move geometry`);
    const attachmentMotion = [];
    for (const bone of ['Head', 'Torso']) {
      const indices = rivets.map((node, index) => node.parent?.name === bone ? index : -1).filter(index => index >= 0);
      if (!indices.length) continue;
      const deltas = indices.map(index => transformDelta(rivetWorldMatrices[index], rivets[index].matrixWorld.toArray()));
      assert(deltas.every(delta => delta > 1e-4), `${path}: ${clip.name} attachments on ${bone} did not follow the rig`);
      assert(indices.every(index => transformDelta(rivetLocalTransforms[index], [
        ...rivets[index].position.toArray(), ...rivets[index].quaternion.toArray(), ...rivets[index].scale.toArray(),
      ]) < 1e-8), `${path}: ${clip.name} changed ${bone}-attached rivet local transforms`);
      attachmentMotion.push({ bone, maxWorldMatrixDelta: Math.max(...deltas) });
    }
    mixer.stopAllAction(); mixer.uncacheRoot(gltf.scene);
    const stoppedTransforms = transforms(gltf.scene);
    const stopRestoreDifference = Math.max(...initialTransforms.map((value, i) => Math.abs(value - stoppedTransforms[i])));
    assert(stopRestoreDifference < 1e-8, `${path}: ${clip.name} stop did not restore transforms`);
    animations.push({
      name: clip.name, duration: clip.duration, tracks: clip.tracks.length, loopEndpointError,
      startBounds: { min: animatedBox.min.toArray(), max: animatedBox.max.toArray(), size: startBoundsSize },
      motionBounds: { min: motionBounds.min.toArray(), max: motionBounds.max.toArray(), size: motionBoundsSize },
      freshStartBounds: { min: freshBox.min.toArray(), max: freshBox.max.toArray() },
      startTransformDifference, stopRestoreDifference, changedVertices: changed, maxDelta, attachmentMotion,
    });
    freshMixer.stopAllAction(); freshMixer.uncacheRoot(fresh.scene);
  }
  console.log(JSON.stringify({ path, bytes: data.length, meshes: meshes.length, skinnedMeshes: meshes.filter(m => m.isSkinnedMesh).length,
    vertices: vertexCount, triangles: triangleCount, materials: json.materials.length,
    bounds: { min: box.min.toArray(), max: box.max.toArray(), size: bindPoseSize },
    embeddedImages: json.images.length, loadedTextures: textures.size, imageBytes, totalImageBytes,
    attachments: rivets.map(node => node.name), animations }, null, 2));
}

async function comparePoses(sourcePath, exportPath) {
  const load = async path => {
    const data = await readFile(path);
    return new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '');
  };
  const source = await load(sourcePath), exported = await load(exportPath);
  const points = scene => {
    const result = [];
    scene.updateMatrixWorld(true);
    scene.traverse(mesh => {
      if (!mesh.isMesh || rivetPattern.test(mesh.name)) return;
      const position = mesh.geometry.attributes.position;
      for (let i = 0; i < position.count; i++) {
        const v = new THREE.Vector3().fromBufferAttribute(position, i);
        if (mesh.isSkinnedMesh) mesh.applyBoneTransform(i, v);
        result.push(v.applyMatrix4(mesh.matrixWorld));
      }
    });
    return result;
  };
  // Compare point sets in both directions: Blender may merge duplicate vertices.
  const maxNearestDistance = (a, b, tolerance) => {
    const cell = v => [Math.floor(v.x / tolerance), Math.floor(v.y / tolerance), Math.floor(v.z / tolerance)];
    const grid = new Map();
    for (const point of b) {
      const key = cell(point).join(',');
      if (!grid.has(key)) grid.set(key, []);
      grid.get(key).push(point);
    }
    let max = 0;
    for (const point of a) {
      const [x, y, z] = cell(point);
      let best = Infinity;
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++)
        for (const other of grid.get([x + dx, y + dy, z + dz].join(',')) ?? []) best = Math.min(best, point.distanceTo(other));
      assert(best <= tolerance, `No corresponding vertex within ${tolerance}: ${point.toArray()}`);
      max = Math.max(max, best);
    }
    return max;
  };
  for (const name of ['Idle', 'March']) {
    const clips = [source, exported].map(gltf => gltf.animations.find(clip => clip.name === name));
    assert(clips[0] && clips[1], `Missing ${name} clip in source/export`);
    assert(Math.abs(clips[0].duration - clips[1].duration) <= 1e-6, `${name}: source/export duration differs`);
    const mixers = [source, exported].map((gltf, i) => {
      const mixer = new THREE.AnimationMixer(gltf.scene);
      mixer.clipAction(clips[i]).play();
      return mixer;
    });
    for (const fraction of [0, 0.125, 0.25, 0.37, 0.5, 0.75, 0.999]) {
      mixers.forEach((mixer, i) => { mixer.setTime(clips[i].duration * fraction); [source, exported][i].scene.updateMatrixWorld(true); });
      const a = points(source.scene), b = points(exported.scene);
      const max = Math.max(maxNearestDistance(a, b, 0.0025), maxNearestDistance(b, a, 0.0025));
      console.log(`${name} ${fraction}: maximum bidirectional nearest-vertex distance ${max}`);
    }
    mixers.forEach(mixer => mixer.stopAllAction());
  }
}

await inspect('models/Sun-Guard.glb');
await inspect(process.argv[2] ?? 'models/blender-poc/Sun-Guard.glb');
await comparePoses('models/Sun-Guard.glb', process.argv[2] ?? 'models/blender-poc/Sun-Guard.glb');

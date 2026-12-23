import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const requiredClips = ['Idle', 'March'];
const sampleFractions = [0, 0.125, 0.25, 0.37, 0.5, 0.75, 0.999];
const poseTolerance = 0.0025;
const loopTolerance = { value: 1e-4, rotationRadians: 1e-3 };

globalThis.self = globalThis;
globalThis.createImageBitmap = async blob => ({
  bytes: new Uint8Array(await blob.arrayBuffer()),
  type: blob.type,
});

function parseGlb(data, path) {
  assert.equal(data.toString('ascii', 0, 4), 'glTF', `${path}: invalid GLB magic`);
  assert.equal(data.readUInt32LE(4), 2, `${path}: expected GLB version 2`);
  assert.equal(data.readUInt32LE(8), data.length, `${path}: GLB header length mismatch`);

  const jsonLength = data.readUInt32LE(12);
  assert.equal(data.readUInt32LE(16), 0x4e4f534a, `${path}: missing JSON chunk`);
  const jsonStart = 20;
  const jsonEnd = jsonStart + jsonLength;
  assert(jsonEnd + 8 <= data.length, `${path}: truncated JSON chunk`);
  const json = JSON.parse(data.toString('utf8', jsonStart, jsonEnd));

  const binLength = data.readUInt32LE(jsonEnd);
  assert.equal(data.readUInt32LE(jsonEnd + 4), 0x004e4942, `${path}: missing BIN chunk`);
  assert(jsonEnd + 8 + binLength <= data.length, `${path}: truncated BIN chunk`);
  return { json, binLength };
}

function validateEmbeddedImages(json, binLength, path) {
  const images = json.images ?? [];
  assert(images.length > 0, `${path}: no embedded images`);

  const sizes = images.map((image, index) => {
    assert(Number.isInteger(image.bufferView), `${path}: image ${index} is not embedded in a bufferView`);
    assert(typeof image.mimeType === 'string' && image.mimeType.startsWith('image/'),
      `${path}: image ${index} is missing its MIME type`);
    const view = json.bufferViews?.[image.bufferView];
    assert(view && Number.isInteger(view.byteLength) && view.byteLength > 0,
      `${path}: image ${index} has an invalid bufferView`);
    const offset = view.byteOffset ?? 0;
    assert(offset >= 0 && offset + view.byteLength <= binLength,
      `${path}: image ${index} exceeds the embedded BIN chunk`);
    return view.byteLength;
  });

  const textures = json.textures ?? [];
  assert(textures.length > 0, `${path}: no glTF texture resources`);
  for (const [index, texture] of textures.entries()) {
    const source = texture.source ?? texture.extensions?.KHR_texture_basisu?.source;
    assert(Number.isInteger(source) && source >= 0 && source < images.length,
      `${path}: texture ${index} has no valid image source`);
  }
  return { imageCount: images.length, textureResourceCount: textures.length, imageBytes: sizes };
}

function validateLoop(clip, path) {
  const endpointError = { value: 0, rotationRadians: 0 };
  assert(Number.isFinite(clip.duration) && clip.duration > 0, `${path}: ${clip.name} has invalid duration`);
  assert(clip.tracks.length > 0, `${path}: ${clip.name} has no tracks`);

  for (const track of clip.tracks) {
    assert(track.times.length >= 2, `${path}: ${clip.name} ${track.name} has fewer than two keys`);
    assert([...track.times].every(Number.isFinite), `${path}: ${clip.name} ${track.name} has nonfinite key times`);
    assert(Math.abs(track.times[0]) <= 1e-6, `${path}: ${clip.name} ${track.name} does not start at zero`);
    assert(Math.abs(track.times[track.times.length - 1] - clip.duration) <= 1e-6,
      `${path}: ${clip.name} ${track.name} does not reach the clip end`);
    assert([...track.values].every(Number.isFinite), `${path}: ${clip.name} ${track.name} has nonfinite values`);

    const valueSize = track.getValueSize();
    const first = track.values.subarray(0, valueSize);
    const last = track.values.subarray(track.values.length - valueSize);
    if (track.name.endsWith('.quaternion') && valueSize === 4) {
      const error = new THREE.Quaternion(...first).angleTo(new THREE.Quaternion(...last));
      assert(Number.isFinite(error) && error <= loopTolerance.rotationRadians,
        `${path}: ${clip.name} ${track.name} loop rotation error ${error} exceeds ${loopTolerance.rotationRadians}`);
      endpointError.rotationRadians = Math.max(endpointError.rotationRadians, error);
    } else {
      let error = 0;
      for (let index = 0; index < valueSize; index++)
        error = Math.max(error, Math.abs(first[index] - last[index]));
      assert(Number.isFinite(error) && error <= loopTolerance.value,
        `${path}: ${clip.name} ${track.name} loop value error ${error} exceeds ${loopTolerance.value}`);
      endpointError.value = Math.max(endpointError.value, error);
    }
  }
  return endpointError;
}

function validateTrackTargets(gltf, clip, path) {
  for (const track of clip.tracks) {
    const parsed = THREE.PropertyBinding.parseTrackName(track.name);
    const node = THREE.PropertyBinding.findNode(gltf.scene, parsed.nodeName);
    assert(node, `${path}: ${clip.name} ${track.name} targets missing node ${parsed.nodeName}`);
    assert(node[parsed.propertyName] !== undefined,
      `${path}: ${clip.name} ${track.name} targets missing property ${parsed.propertyName}`);
  }
}

async function inspectAsset(path) {
  const data = await readFile(path);
  const { json, binLength } = parseGlb(data, path);
  const embedded = validateEmbeddedImages(json, binLength, path);
  assert((json.materials?.length ?? 0) > 0, `${path}: no glTF materials`);
  for (const [meshIndex, mesh] of (json.meshes ?? []).entries()) {
    for (const [primitiveIndex, primitive] of mesh.primitives.entries()) {
      assert(primitive.mode === undefined || primitive.mode === 4,
        `${path}: mesh ${meshIndex} primitive ${primitiveIndex} is not triangles`);
      if (primitive.material !== undefined) {
        assert(Number.isInteger(primitive.material) && primitive.material >= 0 &&
          primitive.material < json.materials.length,
        `${path}: mesh ${meshIndex} primitive ${primitiveIndex} has an invalid material`);
      }
    }
  }

  const arrayBuffer = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
  const gltf = await new GLTFLoader().parseAsync(arrayBuffer, '');
  assert(gltf.scene?.isObject3D, `${path}: GLTFLoader did not return a scene`);

  const meshes = [];
  const textures = new Set();
  gltf.scene.traverse(node => {
    if (!node.isMesh) return;
    meshes.push(node);
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    for (const material of materials) {
      assert(material?.isMaterial, `${path}: mesh ${node.name} has no valid material`);
      for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
    }
  });
  assert(meshes.length > 0, `${path}: no meshes loaded by GLTFLoader`);
  assert(textures.size > 0, `${path}: GLTFLoader did not load any material textures`);

  const loadedImages = new Set();
  const loadedImageBytes = [];
  for (const texture of textures) {
    const image = texture.image ?? texture.source?.data;
    const byteLength = image?.bytes?.byteLength ?? image?.bytes?.length ?? 0;
    assert(byteLength > 0, `${path}: ${texture.name || 'texture'} has no loaded embedded image bytes`);
    loadedImages.add(image);
    loadedImageBytes.push(byteLength);
  }
  assert.equal(loadedImages.size, embedded.imageCount, `${path}: not every embedded image loaded through GLTFLoader`);

  let vertices = 0;
  let triangles = 0;
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse(node => {
    const transformValues = [
      ...node.position.toArray(),
      ...node.quaternion.toArray(),
      ...node.scale.toArray(),
      ...node.matrixWorld.elements,
      ...(node.morphTargetInfluences ?? []),
    ];
    assert(transformValues.every(Number.isFinite), `${path}: ${node.name || 'node'} has a nonfinite transform`);

    if (!node.isMesh) return;
    const geometry = node.geometry;
    const position = geometry?.getAttribute('position');
    assert(position?.count > 0, `${path}: ${node.name || 'mesh'} has no positions`);

    for (const [name, attribute] of Object.entries(geometry.attributes)) {
      for (let index = 0; index < attribute.count; index++) {
        for (let component = 0; component < attribute.itemSize; component++)
          assert(Number.isFinite(attribute.getComponent(index, component)),
            `${path}: ${node.name || 'mesh'} ${name}[${index},${component}] is nonfinite`);
      }
    }
    if (geometry.index) {
      for (let index = 0; index < geometry.index.count; index++) {
        const vertexIndex = geometry.index.getX(index);
        assert(Number.isInteger(vertexIndex) && vertexIndex >= 0 && vertexIndex < position.count,
          `${path}: ${node.name || 'mesh'} has an out-of-range index ${vertexIndex}`);
      }
    }

    const elementCount = geometry.index?.count ?? position.count;
    assert(elementCount % 3 === 0, `${path}: ${node.name || 'mesh'} has a partial triangle`);
    vertices += position.count;
    triangles += elementCount / 3;
  });
  assert(Number.isInteger(triangles) && triangles > 0, `${path}: invalid triangle count ${triangles}`);

  const bounds = new THREE.Box3().setFromObject(gltf.scene, true);
  assert(!bounds.isEmpty() && [...bounds.min.toArray(), ...bounds.max.toArray()].every(Number.isFinite),
    `${path}: scene has empty or nonfinite bounds`);

  const clips = new Map();
  const animationReports = {};
  for (const name of requiredClips) {
    const clip = gltf.animations.find(item => item.name === name);
    assert(clip, `${path}: missing required ${name} animation`);
    validateTrackTargets(gltf, clip, path);
    const loopEndpointError = validateLoop(clip, path);
    clips.set(name, clip);
    animationReports[name] = {
      duration: clip.duration,
      tracks: clip.tracks.length,
      loopEndpointError,
    };
  }

  return {
    path,
    byteLength: data.length,
    json,
    gltf,
    meshes,
    vertexCount: vertices,
    triangleCount: triangles,
    materialCount: json.materials.length,
    imageCount: embedded.imageCount,
    textureResourceCount: embedded.textureResourceCount,
    loadedTextureCount: textures.size,
    loadedImageCount: loadedImages.size,
    embeddedImageBytes: embedded.imageBytes.reduce((sum, size) => sum + size, 0),
    loadedImageBytes: loadedImageBytes.reduce((sum, size) => sum + size, 0),
    clips,
    animationReports,
  };
}

function snapshotWorldVertices(asset) {
  asset.gltf.scene.updateMatrixWorld(true);
  const points = new Float32Array(asset.vertexCount * 3);
  const vertex = new THREE.Vector3();
  let offset = 0;
  for (const mesh of asset.meshes) {
    const position = mesh.geometry.getAttribute('position');
    for (let index = 0; index < position.count; index++) {
      mesh.getVertexPosition(index, vertex).applyMatrix4(mesh.matrixWorld);
      assert(Number.isFinite(vertex.x) && Number.isFinite(vertex.y) && Number.isFinite(vertex.z),
        `${asset.path}: ${mesh.name || 'mesh'} has a nonfinite world-space vertex`);
      points[offset++] = vertex.x;
      points[offset++] = vertex.y;
      points[offset++] = vertex.z;
    }
  }
  assert.equal(offset, points.length, `${asset.path}: inconsistent world-space vertex count`);
  return points;
}

function maxNearestDistance(source, target, tolerance, label) {
  assert(source.length > 0 && target.length > 0, `${label}: cannot compare empty vertex sets`);
  const cellKey = (x, y, z) =>
    `${Math.floor(x / tolerance)},${Math.floor(y / tolerance)},${Math.floor(z / tolerance)}`;
  const grid = new Map();
  for (let index = 0; index < target.length; index += 3) {
    const key = cellKey(target[index], target[index + 1], target[index + 2]);
    let bucket = grid.get(key);
    if (!bucket) grid.set(key, bucket = []);
    bucket.push(index);
  }

  let maximum = 0;
  const toleranceSquared = tolerance * tolerance;
  for (let index = 0; index < source.length; index += 3) {
    const x = source[index], y = source[index + 1], z = source[index + 2];
    const cellX = Math.floor(x / tolerance);
    const cellY = Math.floor(y / tolerance);
    const cellZ = Math.floor(z / tolerance);
    let nearestSquared = Infinity;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dz = -1; dz <= 1; dz++) {
          const bucket = grid.get(`${cellX + dx},${cellY + dy},${cellZ + dz}`);
          if (!bucket) continue;
          for (const otherIndex of bucket) {
            const deltaX = x - target[otherIndex];
            const deltaY = y - target[otherIndex + 1];
            const deltaZ = z - target[otherIndex + 2];
            nearestSquared = Math.min(nearestSquared,
              deltaX * deltaX + deltaY * deltaY + deltaZ * deltaZ);
          }
        }
      }
    }
    assert(nearestSquared <= toleranceSquared,
      `${label}: vertex [${x}, ${y}, ${z}] has no counterpart within ${tolerance} (nearest ${Math.sqrt(nearestSquared)})`);
    maximum = Math.max(maximum, Math.sqrt(nearestSquared));
  }
  return maximum;
}

function motionSummary(start, later) {
  assert.equal(start.length, later.length, 'Animation changed the vertex buffer length');
  let movedVertices = 0;
  let maximumDisplacement = 0;
  for (let index = 0; index < start.length; index += 3) {
    const displacement = Math.hypot(
      start[index] - later[index],
      start[index + 1] - later[index + 1],
      start[index + 2] - later[index + 2],
    );
    assert(Number.isFinite(displacement), 'Animation produced a nonfinite displacement');
    if (displacement > 1e-5) movedVertices++;
    maximumDisplacement = Math.max(maximumDisplacement, displacement);
  }
  return { movedVertices, maximumDisplacement };
}

async function compareClip(reference, optimized, name, label) {
  const referenceClip = reference.clips.get(name);
  const optimizedClip = optimized.clips.get(name);
  assert(Math.abs(referenceClip.duration - optimizedClip.duration) <= 1e-6,
    `${label}: ${name} reference/export durations differ (${referenceClip.duration} vs ${optimizedClip.duration})`);
  const referenceTrackNames = referenceClip.tracks.map(track => track.name).sort();
  const optimizedTrackNames = optimizedClip.tracks.map(track => track.name).sort();
  assert.deepEqual(optimizedTrackNames, referenceTrackNames,
    `${label}: ${name} reference/export animation node tracks differ`);

  const runs = [reference, optimized].map(asset => {
    const clip = asset.clips.get(name);
    const mixer = new THREE.AnimationMixer(asset.gltf.scene);
    mixer.clipAction(clip).play();
    return { asset, clip, mixer };
  });
  const reports = [];
  let startPoints;
  let referenceMotion;
  let optimizedMotion;
  for (const fraction of sampleFractions) {
    for (const { asset, clip, mixer } of runs) {
      mixer.setTime(clip.duration * fraction);
      asset.gltf.scene.updateMatrixWorld(true);
    }
    const referencePoints = snapshotWorldVertices(reference);
    const optimizedPoints = snapshotWorldVertices(optimized);
    if (fraction === 0) startPoints = [referencePoints, optimizedPoints];
    if (fraction === 0.37) {
      referenceMotion = motionSummary(startPoints[0], referencePoints);
      optimizedMotion = motionSummary(startPoints[1], optimizedPoints);
    }
    const forward = maxNearestDistance(referencePoints, optimizedPoints, poseTolerance,
      `${label} ${name} ${fraction} reference-to-export`);
    const reverse = maxNearestDistance(optimizedPoints, referencePoints, poseTolerance,
      `${label} ${name} ${fraction} export-to-reference`);
    reports.push({
      fraction,
      referenceToExport: forward,
      exportToReference: reverse,
      maxBidirectional: Math.max(forward, reverse),
    });
  }

  for (const [side, motion] of [['reference', referenceMotion], ['export', optimizedMotion]]) {
    assert(motion?.movedVertices > 0 && motion.maximumDisplacement > 1e-5,
      `${label}: ${name} playback did not move ${side} geometry`);
  }
  for (const { asset, mixer } of runs) {
    mixer.stopAllAction();
    mixer.uncacheRoot(asset.gltf.scene);
  }
  return { samples: reports, motion: { reference: referenceMotion, export: optimizedMotion } };
}

function assetCounts(asset) {
  return {
    bytes: asset.byteLength,
    meshes: asset.meshes.length,
    vertices: asset.vertexCount,
    triangles: asset.triangleCount,
    materials: asset.materialCount,
    embeddedImages: asset.imageCount,
    textureResources: asset.textureResourceCount,
    loadedTextures: asset.loadedTextureCount,
    loadedImages: asset.loadedImageCount,
    embeddedImageBytes: asset.embeddedImageBytes,
    loadedImageBytes: asset.loadedImageBytes,
  };
}

async function main(args) {
  if (args.length !== 4) {
    console.error('Usage: node test\\blender-pawn-lookdev-checks.mjs <sun-reference.glb> <sun-export.glb> <dusk-reference.glb> <dusk-export.glb>');
    process.exitCode = 2;
    return;
  }

  const pairs = [
    { name: 'Sun Guard', referencePath: args[0], exportPath: args[1] },
    { name: 'Dusk Guard', referencePath: args[2], exportPath: args[3] },
  ];
  const results = [];
  for (const pair of pairs) {
    const reference = await inspectAsset(pair.referencePath);
    const optimized = await inspectAsset(pair.exportPath);
    assert.equal(optimized.materialCount, reference.materialCount,
      `${pair.name}: material count differs (${reference.materialCount} reference, ${optimized.materialCount} export)`);
    assert.equal(optimized.triangleCount, reference.triangleCount,
      `${pair.name}: triangle count differs (${reference.triangleCount} reference, ${optimized.triangleCount} export)`);

    const animations = {};
    for (const name of requiredClips)
      animations[name] = await compareClip(reference, optimized, name, pair.name);
    results.push({
      faction: pair.name,
      reference: assetCounts(reference),
      export: assetCounts(optimized),
      countDifferences: {
        meshes: optimized.meshes.length - reference.meshes.length,
        vertices: optimized.vertexCount - reference.vertexCount,
        triangles: optimized.triangleCount - reference.triangleCount,
        materials: optimized.materialCount - reference.materialCount,
      },
      animations,
    });
  }
  console.log(JSON.stringify({ poseTolerance, sampleFractions, results }, null, 2));
}

await main(process.argv.slice(2));

import * as THREE from 'three';

/** Mount on a torso facing -Z. All the layers share the same skin weights. */
export function fitMantle(body: THREE.Object3D, light: boolean) {
  const wool = new THREE.MeshStandardMaterial({
    roughness: .94, vertexColors: true,
  });
  const lining = new THREE.MeshStandardMaterial({
    color: light ? 0x112f59 : 0x381222, roughness: .84,
  });
  const braid = new THREE.MeshStandardMaterial({
    color: light ? 0xf6c776 : 0xcf9d64, metalness: .32, roughness: .52,
    side: THREE.DoubleSide,
  });
  const stitch = new THREE.MeshStandardMaterial({
    color: light ? 0xffe6ad : 0xf8c997, roughness: .74, side: THREE.DoubleSide,
  });

  const anchor = new THREE.Bone();
  const middle = new THREE.Bone();
  const hem = new THREE.Bone();
  anchor.name = 'Cloak shoulders';
  middle.name = 'Cloak middle';
  hem.name = 'Cloak hem';
  middle.position.set(0, .267, .202);
  hem.position.set(0, -.248, .072);
  body.add(anchor);
  anchor.add(middle);
  middle.add(hem);
  body.updateWorldMatrix(true, true);
  const skeleton = new THREE.Skeleton([anchor, middle, hem]);

  // u runs across the shoulders (-1..1), v from the gathered collar to the hem.
  function drape(u: number, v: number, offset: number) {
    const sweep = light ? 1 : -1;
    const fan = .168 + .092 * v + .014 * Math.sin(Math.PI * v);
    const bend = u + sweep * (.08 * v + .065 * Math.sin(2.4 * v + 1.3 * u));
    const fold = .65 * Math.cos(Math.PI * (3.4 * bend + .44 * v))
      + .26 * Math.cos(Math.PI * (6.2 * bend - .8 * v))
      + .19 * Math.cos(Math.PI * (1.55 * bend + 1.18 * v));
    const flare = v * v * (.80 + .20 * sweep * u);
    const x = fan * u + sweep * .048 * v ** 3 + .011 * Math.sin(Math.PI * bend * 4) * flare;
    const y = .397 - (light ? .636 : .614) * v - .082 * u * u * (1 - v) ** 2
      + (.049 * u * u + sweep * .028 * u - .019 * fold) * v ** 4;
    const z = .143 + .065 * (1 - Math.exp(-7 * v)) + .135 * flare
      - (.063 - .044 * v) * u * u + (.013 + .034 * v) * fold;
    return { x, y, z: z + offset, fold };
  }

  const shade = new THREE.Color();
  const clothColor = new THREE.Color(light ? 0x2258a3 : 0x921b37);
  function panel(name: string, material: THREE.Material, columns: number, rows: number,
    uv: (s: number, t: number) => [number, number], offset: number,
    { reverse = false, centered = false } = {}) {
    const vertices: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];
    const joints: number[] = [];
    const weights: number[] = [];
    for (let j = 0; j <= rows; j++) {
      const lastColumn = centered && j === 0 ? 0 : columns;
      for (let i = 0; i <= lastColumn; i++) {
        const [u, v] = uv(i / columns, j / rows);
        const { x, y, z, fold } = drape(u, v, offset);
        vertices.push(x, y, z);
        if (material === wool) {
          const mottling = Math.sin(u * 55 + v * 31) * Math.cos(v * 79 - u * 13);
          shade.copy(clothColor).multiplyScalar(.82 + .23 * fold + .055 * mottling);
          colors.push(shade.r, shade.g, shade.b);
        }

        // Continuous weights keep the lining and decorations attached through both bends.
        const lower = THREE.MathUtils.smoothstep(v, .48, .94);
        const upper = 1 - THREE.MathUtils.smoothstep(v, .09, .52);
        joints.push(0, 1, 2, 0);
        weights.push(upper, 1 - upper - lower, lower, 0);
        if (i && j) {
          const d = j * (columns + 1) + i - (centered ? columns : 0);
          const b = d - columns - 1;
          if (centered && j === 1) indices.push(0, d - 1, d);
          else if (reverse) indices.push(b - 1, b, d - 1, b, d, d - 1);
          else indices.push(b - 1, d - 1, b, b, d - 1, d);
        }
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    if (material === wool) geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(joints, 4));
    geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const mesh = new THREE.SkinnedMesh(geometry, material);
    mesh.name = name;
    mesh.castShadow = material === wool;
    mesh.receiveShadow = true;
    body.add(mesh);
    mesh.updateWorldMatrix(true, false);
    mesh.bind(skeleton, mesh.matrixWorld);
    // Keep the swinging hem visible beyond its rest-pose bounds.
    mesh.frustumCulled = false;
  }

  const fullPanel = (s: number, t: number): [number, number] => [2 * s - 1, t];
  panel('Mantle', wool, 56, 32, fullPanel, 0);
  panel('Mantle lining', lining, 56, 32, fullPanel, -.002, { reverse: true });
  for (const side of [-1, 1]) {
    const edge = (s: number, t: number): [number, number] => [side * .976 + .024 * (2 * s - 1), t];
    panel('Selvedge braid', braid, 2, 32, edge, .002);
    panel('Lining selvedge', braid, 2, 32, edge, -.004, { reverse: true });
  }
  panel('Hem braid', braid, 56, 2, (s, t) => [2 * s - 1, .95 + .039 * t], .002);
  panel('Hem stitch', stitch, 56, 1, (s, t) => [2 * s - 1, .924 + .007 * t], .002);
  panel('Lining braid', braid, 56, 2, (s, t) => [2 * s - 1, .96 + .034 * t], -.004, { reverse: true });

  // The subdivided embroidery conforms to the folds, including through the mid-cloak joint.
  const rays = light ? 12 : 4;
  const outline = Array.from({ length: 2 * rays + 1 }, (_, i) => {
    const angle = -Math.PI * i / rays;
    const radius = i % 2 ? .34 : light && i % 4 ? .71 : 1;
    return new THREE.Vector2(.47 * radius * Math.sin(angle), -.204 * radius * Math.cos(angle));
  });
  panel(light ? 'Sunburst' : 'Diamond star', braid, rays * 8, 24, (s, t) => {
    const edge = s * rays * 2;
    const i = Math.min(Math.floor(edge), outline.length - 2);
    const p = outline[i].clone().lerp(outline[i + 1], edge - i);
    return [t * p.x, .444 + t * p.y];
  }, .005, { centered: true });

  return { middle, hem };
}

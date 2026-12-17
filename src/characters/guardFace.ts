import * as THREE from 'three';

/** An anatomically modelled face recessed into the helm's narrow visor. */
export function fitGuardFace(head: THREE.Object3D, light: boolean): void {
  const positions: number[] = [], colors: number[] = [], indices: number[] = [];
  const skin = new THREE.Color(light ? 0xb98d77 : 0x9c7563);
  const shadow = new THREE.Color(light ? 0x654c42 : 0x594139);
  const sclera = new THREE.Color(light ? 0xb6aaa0 : 0x998e84);
  const iris = new THREE.Color(light ? 0x536663 : 0x594b40);
  const pupil = new THREE.Color(0x282728);
  const glint = new THREE.Color(0xd0c5b3);
  const color = new THREE.Color();
  const gaussian = (x: number, y: number, cx: number, cy: number, sx: number, sy: number) =>
    Math.exp(-(((x-cx)/sx)**2 + ((y-cy)/sy)**2));
  const eyeY = (x: number) => .106 + .10*(Math.abs(x)-.037);
  // Negative Z is forward. Recess sockets, then shape brow, cheek and nose in
  // the same surface, without separate overlapping facial primitives.
  function surface(x: number, y: number) {
    const ax = Math.abs(x), ey = eyeY(x);
    const socket = gaussian(ax,y,.037,ey,.023,.009);
    const cheek = gaussian(ax,y,.047,.093,.027,.009);
    const brow = gaussian(ax,y,.037,ey+.011,.026,.0045);
    const bridge = gaussian(x,y,0,.107,.009,.028);
    const tip = gaussian(x,y,0,.091,.012,.007);
    return -.126 + .020*(x/.085)**2 + .034*(x/.085)**6 + .010*((y-.107)/.05)**2
      + .004*socket - .004*cheek - .004*brow - .012*bridge - .006*tip;
  }
  function vertex(x: number,y: number,z: number,tint: THREE.Color) {
    const index = positions.length/3;
    positions.push(x,y,z); colors.push(tint.r,tint.g,tint.b);
    return index;
  }
  const columns = 48, rows = 24;
  for (let row=0; row<=rows; row++) {
    const y = .069 + row/rows*.079;
    for (let col=0; col<=columns; col++) {
      const x = -.088 + col/columns*.176, ax = Math.abs(x), ey = eyeY(x);
      const socket = gaussian(ax,y,.037,ey+.002,.024,.009);
      const brow = gaussian(ax,y,.037,ey+.013,.026,.0032);
      const brim = THREE.MathUtils.smoothstep(y,.105,.134);
      color.copy(skin).lerp(shadow,Math.min(1,.32*socket + .85*brow + .58*brim));
      color.multiplyScalar((1-.85*THREE.MathUtils.smoothstep(ax,.046,.078))*(1-.5*brim));
      vertex(x,y,surface(x,y),color);
      if (row && col) {
        const a = (row-1)*(columns+1)+col-1, b = a+columns+1;
        indices.push(a,b,a+1,b,b+1,a+1);
      }
    }
  }
  // Thin, tapered almond surfaces sit just above the recessed skin. The dark
  // upper and lower boundaries read as lids, not spherical eyeballs.
  for (const side of [-1,1]) {
    const center = side*.037, segments = 12;
    function almond(tint: THREE.Color, halfWidth: number, halfHeight: number, offset: number) {
      const start = positions.length/3;
      for (let i=0; i<=segments; i++) {
        const q = -1+2*i/segments, x = center+q*halfWidth;
        const mid = eyeY(x), h = halfHeight*Math.sin(Math.PI*i/segments)**.8;
        for (const y of [mid-h,mid+h]) vertex(x,y,surface(x,y)-offset,tint);
        if (i) {
          const a = start+(i-1)*2, b = a+2;
          indices.push(a,a+1,b,b,a+1,b+1);
        }
      }
    }
    almond(shadow,.021,.0058,.0012);
    almond(sclera,.0185,.0035,.0018);
    function disk(x: number,y: number,r: number,tint: THREE.Color,offset: number) {
      const middle = vertex(x,y,surface(x,y)-offset,tint), count = 10;
      for (let i=0; i<=count; i++) {
        const a = i*2*Math.PI/count, px = x+Math.cos(a)*r, py = y+Math.sin(a)*r;
        vertex(px,py,surface(px,py)-offset,tint);
        if (i) indices.push(middle,middle+i+1,middle+i);
      }
    }
    const y = eyeY(center);
    disk(center,y,.0032,iris,.0025);
    disk(center,y,.00165,pupil,.003);
    disk(center-.0008,y+.0009,.0006,glint,.0034);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: .88, side: THREE.DoubleSide,
  }));
  mesh.name = 'Face in visor';
  mesh.castShadow = mesh.receiveShadow = true;
  head.add(mesh);
}

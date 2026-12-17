import * as THREE from 'three';

// A weighted underlayer fills the gaps between the separate plates.
// Coordinates are authored in each limb's neutral joint space, then brought into
// the pawn root's bind space so non-uniform parent scales are respected.
type Section = [y: number, width: number, depth: number, z?: number];
type Influence = [bone: number, weight: number];

export function fitGuardSkin(root: THREE.Group, light: boolean): void {
  const names = ['Pelvis', 'Torso', 'Head', 'Arm.L', 'Elbow.L', 'Hand.L',
    'Arm.R', 'Elbow.R', 'Hand.R', 'Hip.L', 'Knee.L', 'Ankle.L',
    'Hip.R', 'Knee.R', 'Ankle.R'];
  const bones = names.map(name => {
    const bone = root.getObjectByName(name);
    if (!(bone instanceof THREE.Bone)) throw new Error(`Missing guard bone: ${name}`);
    return bone;
  });
  root.updateMatrixWorld(true);
  const positions: number[] = [], normalsUV: number[] = [], indices: number[] = [];
  const skinIndices: number[] = [], skinWeights: number[] = [], colors: number[] = [];
  const point = new THREE.Vector3();
  const tint = new THREE.Color();
  const base = new THREE.Color(light ? 0x254973 : 0x54212c);
  const smooth = (a: number, b: number, x: number) => {
    const t = THREE.MathUtils.clamp((x-a)/(b-a), 0, 1);
    return t*t*(3-2*t);
  };
  const blend = (a: number, b: number, t: number): Influence[] => [[a, 1-t], [b, t]];

  function tube(anchor: number, profile: Section[], rows: number, sides: number,
    weights: (y: number) => Influence[], foldSize: number, phase: number) {
    const first = positions.length / 3;
    const toRoot = root.matrixWorld.clone().invert().multiply(bones[anchor].matrixWorld);
    const bottom = profile[0][0], top = profile[profile.length-1][0];
    for (let row = 0; row <= rows; row++) {
      const v = row / rows;
      const y = THREE.MathUtils.lerp(bottom, top, v);
      let segment = 0;
      while (segment < profile.length-2 && y > profile[segment+1][0]) segment++;
      const a = profile[segment], b = profile[segment+1];
      const t = smooth(a[0], b[0], y);
      const width = THREE.MathUtils.lerp(a[1], b[1], t);
      const depth = THREE.MathUtils.lerp(a[2], b[2], t);
      const centerZ = THREE.MathUtils.lerp(a[3] ?? 0, b[3] ?? 0, t);
      const influence = weights(y);
      for (let column = 0; column <= sides; column++) {
        const u = column / sides, angle = u * Math.PI * 2;
        // Fine diagonal and transverse creases, interrupted rather than perfectly ribbed.
        const crease = foldSize * (0.55 * Math.sin(y*82 + Math.sin(angle*2+phase)*1.5)
          + 0.3 * Math.sin(angle*7+y*31+phase) + 0.15 * Math.sin(angle*13-y*47));
        point.set(Math.sin(angle)*(width+crease), y,
          centerZ + Math.cos(angle)*(depth+crease));
        point.applyMatrix4(toRoot);
        positions.push(point.x, point.y, point.z);
        normalsUV.push(u, v);
        for (let i=0; i<4; i++) {
          skinIndices.push(influence[i]?.[0] ?? 0);
          skinWeights.push(influence[i]?.[1] ?? 0);
        }
        tint.copy(base).multiplyScalar(0.9 + crease * 12 + 0.055*Math.cos(angle));
        colors.push(tint.r, tint.g, tint.b);
      }
    }
    for (let row=0; row<rows; row++) for (let column=0; column<sides; column++) {
      const a = first + row*(sides+1)+column, b = a+sides+1;
      indices.push(a,a+1,b,b,a+1,b+1);
    }
  }

  // Tailored padded torso tapers into the waist, expands across the chest and
  // narrows into a soft collar beneath the rigid gorget and enclosed helmet.
  tube(1, [[-.155,.155,.112],[-.10,.185,.126],[-.02,.16,.119],
    [.12,.145,.112],[.24,.17,.13],[.32,.17,.12],[.37,.125,.095],
    [.40,.09,.078],[.445,.078,.073]], 48, 32,
    y => y < .07 ? blend(0,1,smooth(-.12,.07,y)) : blend(1,2,smooth(.39,.46,y)), .0025, 0);

  for (let side=0; side<2; side++) {
    const arm = side ? 6 : 3, leg = side ? 12 : 9;
    // Elbow and shoulder receive broad transitions instead of rigid seams.
    tube(arm, [[-.455,.031,.034],[-.40,.032,.034],[-.31,.046,.047],
      [-.235,.052,.052],[-.18,.055,.057],[-.10,.068,.071],[-.025,.072,.073],
      [.045,.053,.058]], 54, 24, y => {
        if (y < -.38) return blend(arm+2,arm+1,smooth(-.45,-.38,y));
        if (y < -.18) return blend(arm+1,arm,smooth(-.29,-.18,y));
        return blend(arm,1,smooth(-.035,.045,y)*.35);
      }, .0032, side*1.7);
    // Calf fullness is behind the shin; thigh narrows at the flexible knee.
    tube(leg, [[-.60,.029,.035],[-.54,.033,.039],[-.45,.045,.054,.008],
      [-.37,.048,.053,.005],[-.30,.056,.061],[-.25,.058,.065],
      [-.16,.069,.077,.002],[-.075,.082,.09,.008],[.015,.077,.079],
      [.06,.062,.066]], 68, 24, y => {
        if (y < -.52) return blend(leg+2,leg+1,smooth(-.6,-.52,y));
        if (y < -.23) return blend(leg+1,leg,smooth(-.35,-.23,y));
        return blend(leg,0,smooth(-.03,.06,y)*.4);
      }, .0028, side*2.1);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(normalsUV, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85 });
  const mesh = new THREE.SkinnedMesh(geometry, material);
  mesh.name = 'Fitted padded underlayer';
  mesh.castShadow = mesh.receiveShadow = true;
  root.add(mesh);
  mesh.bind(new THREE.Skeleton(bones));
}

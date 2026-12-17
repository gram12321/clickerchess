import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fitGuardFace } from './guardFace.ts';

/** Local origin at the collar, looking down -Z. All dimensions in board squares. */
export function fitHelm(head: THREE.Object3D, light: boolean): void {
  const steel = light ? 0xb9cddc : 0x424553;
  const bevel = light ? 0xe7f4ff : 0x85818e;
  const brass = light ? 0xffc66b : 0xab7152;
  const shadow = 0x101523;
  const plating: THREE.BufferGeometry[] = [];

  // Bake the stationary metalwork into one vertex-coloured draw call.
  function plate(shape: THREE.BufferGeometry, color: number) {
    const geometry = shape.index ? shape.toNonIndexed() : shape;
    const count = geometry.getAttribute('position').count;
    const colors = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
    const tint = new THREE.Color(color);
    for (let i = 0; i < count; i++) colors.setXYZ(i, tint.r, tint.g, tint.b);
    geometry.setAttribute('color', colors);
    plating.push(geometry);
  }

  type Profile = [radius: number, height: number][];
  function shell(profile: Profile, color: number, depth = 1.06, arc = Math.PI * 2, angle = 0) {
    const shape = new THREE.LatheGeometry(profile.map(([r,y]) => new THREE.Vector2(r,y)), 32, angle - arc / 2, arc);
    shape.scale(1, 1, depth);
    plate(shape, color);
  }

  shell([[.081,-.085],[.085,.015],[.114,.062],[.116,.153],[0,.16]], shadow);
  shell([[.11,-.023],[.115,-.012],[.093,.008]], steel);
  // A flared skirt and separate cheek lames leave a deep, unlit eye slit.
  shell([[.137,.006],[.118,.048],[.119,.149]], steel, 1.03, 3.8);
  shell([[.137,.006],[.136,.012]], brass, 1.04, 3.8);
  for (const side of [-1, 1]) {
    shell([[.115,.018],[.125,.055],[.124,.142]], bevel, 1.08, .74, side * 2.03);
    plate(new THREE.SphereGeometry(.012, 8, 6).translate(side * .119,.113,-.043), brass);
  }
  shell([[.066,.001],[.106,.037],[.115,.076],[.108,.083]], steel, 1.29, 2.28, Math.PI);
  shell([[.116,.075],[.112,.082]], bevel, 1.3, 2.28, Math.PI);
  for (const side of [-1,1]) {
    for (let i = 1; i <= 3; i++) {
      const a = i * .19;
      plate(new THREE.SphereGeometry(.005, 8, 6).scale(1,1.9,1)
        .translate(side * .111 * Math.sin(a),.063,-.143 * Math.cos(a)), shadow);
    }
  }

  if (light) {
    // The kettle's rolled brim shades the visor; brass is confined to the fittings.
    shell([[0,.147],[.169,.126],[.182,.126]], shadow);
    shell([[.182,.126],[.184,.131],[.181,.137],[.175,.138]], bevel);
    shell([[.175,.138],[.132,.167],[.12,.176],[.109,.206],[.088,.232],[.051,.25],[0,.257]], steel);
    shell([[.133,.165],[.126,.171],[.123,.176]], bevel);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const angle = .28 + i * .29;
        plate(new THREE.SphereGeometry(.005, 6, 4)
          .translate(side * .128 * Math.sin(angle), .174, -.134 * Math.cos(angle)), brass);
      }
    }
    plate(new THREE.TorusGeometry(.117,.005,6,24,Math.PI)
      .scale(1.02,.92,1).rotateY(Math.PI/2).translate(0,.145,0), bevel);
    shell([[.028,.245],[.026,.259],[.021,.27],[.027,.276],[0,.276]], brass);
  } else {
    function sallet(profile: Profile, color: number) {
      const shape = new THREE.LatheGeometry(profile.map(([r,y]) => new THREE.Vector2(r,y)), 40);
      const positions = shape.getAttribute('position');
      for (let i = 0; i < positions.count; i++) {
        const x = positions.getX(i), y = positions.getY(i), z = positions.getZ(i);
        const angle = Math.atan2(x, z);
        const flute = 1 + .042 * Math.cos(10 * angle);
        const skirt = THREE.MathUtils.clamp((.197 - y) / .067, 0, 1);
        const nape = Math.max(0, Math.cos(angle)) ** 4;
        positions.setXYZ(i, x * flute, y - .112 * skirt * nape,
          z * flute * 1.08 + .064 * skirt * nape);
      }
      shape.computeVertexNormals();
      plate(shape, color);
    }
    function ridge(x: number, outline: [number, number][], color: number) {
      const shape = new THREE.Shape(outline.map(([z,y]) => new THREE.Vector2(z,y)));
      const fin = new THREE.ExtrudeGeometry(shape, {
        depth: .005, bevelEnabled: true, bevelSize: .002, bevelThickness: .002,
        bevelSegments: 1, steps: 1,
      });
      plate(fin.rotateY(-Math.PI / 2).translate(x + .0025, 0, 0), color);
    }

    sallet([[.115,.139],[.146,.132],[.149,.137]], shadow);
    sallet([[.149,.137],[.146,.143],[.137,.15]], bevel);
    sallet([[.137,.15],[.121,.189],[.106,.227],[.069,.252],[.024,.266],[0,.265]], steel);
    ridge(0, [[-.13,.157],[-.098,.213],[-.034,.264],[.027,.292],[.135,.302],
      [.11,.272],[.186,.274],[.136,.225],[.105,.223],[0,.203]], steel);
    ridge(0, [[-.034,.264],[.027,.292],[.135,.302],[.031,.285]], bevel);
    for (const side of [-1, 1]) {
      ridge(side * .062, [[-.08,.208],[-.027,.245],[.065,.268],[.131,.279],
        [.093,.244],[.13,.242],[.092,.212],[.012,.219]], steel);
      plate(new THREE.BoxGeometry(.035,.008,.012)
        .rotateZ(side * .24).translate(side * .048,.107,-.107), bevel);
    }
  }
  fitGuardFace(head, light);
  const armor = new THREE.Mesh(mergeGeometries(plating), new THREE.MeshStandardMaterial({
    metalness: .48, roughness: .34, vertexColors: true, side: THREE.DoubleSide,
  }));
  armor.name = light ? 'Kettle helm' : 'Fluted sallet';
  armor.castShadow = armor.receiveShadow = true;
  head.add(armor);
  if (!light) return;

  // Tapered, elliptical sections follow the fall of the horsehair crest.
  const sections = [
    [.266,-.006,.016], [.303,-.012,.023], [.328,.006,.029], [.342,.035,.038],
    [.343,.071,.043], [.334,.114,.046], [.318,.155,.041], [.296,.186,.033],
    [.269,.208,.024], [.243,.228,.014], [.219,.246,.005], [.207,.25,.0005],
  ];
  const points: number[] = [], indices: number[] = [], colors: number[] = [];
  const sides = 64;
  const blue = new THREE.Color(0x2257a0);
  sections.forEach(([y,z,r], i) => {
    const previous = sections[Math.max(0, i - 1)];
    const nextSection = sections[Math.min(sections.length - 1, i + 1)];
    const tilt = Math.atan2(nextSection[1] - previous[1], nextSection[0] - previous[0]);
    for (let j = 0; j < sides; j++) {
      const a = j * 2 * Math.PI / sides;
      const strand = Math.sin(15 * a + i * .16) * .07 + Math.cos(7 * a - i * .12) * .055;
      const radius = r * (1 + strand);
      const offset = Math.sin(a) * radius * .57;
      const shade = .85 + strand * 2 + i * .024;
      colors.push(blue.r * shade, blue.g * shade, blue.b * shade);
      points.push(Math.cos(a) * radius, y + offset * Math.sin(tilt), z - offset * Math.cos(tilt));
      if (i === 0) continue;
      const k = i * sides + j, next = i * sides + (j + 1) % sides;
      indices.push(k - sides, next - sides, k, k, next - sides, next);
    }
  });
  const crest = new THREE.BufferGeometry();
  crest.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  crest.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  crest.setIndex(indices);
  crest.computeVertexNormals();
  const plume = new THREE.Mesh(crest, new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: .79,
  }));
  plume.name = 'Swept crest';
  plume.castShadow = plume.receiveShadow = true;
  head.add(plume);
}

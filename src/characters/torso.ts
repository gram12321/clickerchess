import * as THREE from 'three';

/** Fitted cuirass, with varying chest depth, arm cutouts and a forged medial ridge. */
export function cuirass(light: boolean) {
  const shape = new THREE.PlaneGeometry(1,1,80,32);
  const position = shape.attributes.position;
  const colors = new THREE.BufferAttribute(new Float32Array(position.count*3),3);
  const steel = new THREE.Color(light ? 0xb5c5ce : 0x4c4956);
  const gold = new THREE.Color(light ? 0xd7ae62 : 0xbd8552);
  const tone = new THREE.Color();
  for (let i=0;i<position.count;i++) {
    const u = position.getX(i)+.5, v = position.getY(i)+.5;
    const a = u*2*Math.PI;
    const front = Math.max(0,-Math.cos(a));
    const x = Math.sin(a);
    const arch = Math.sin(v*Math.PI);
    const chest = Math.exp(-((v-.63)**2)/.085);
    const width = .145+.046*v+.014*arch-.036*v**5;
    const keel = front**6*Math.exp(-Math.abs(x)*13);
    const flutes = .004*front*arch*Math.cos((light ? 14 : 9)*Math.atan2(x,front+.001)*(1.3-.45*v));
    const y = .126+.241*v-.032*keel*(1-v)**3-.064*x**4*v**3;
    const z = Math.cos(a)*(.111+.045*chest+.013*arch+.016*keel+flutes);
    position.setXYZ(i,x*width,y,z);
    const band = v < .04 || v > .95 || (front>.99 && Math.abs(x)<.03);
    tone.copy(band ? gold : steel).multiplyScalar(.69+.31*arch+.09*front);
    colors.setXYZ(i,tone.r,tone.g,tone.b);
  }
  shape.setAttribute('color',colors);
  shape.computeVertexNormals();
  return shape;
}

/** Sewn edging and longitudinal folds, with a split tail for the dark faction. */
export function surcoat(light: boolean) {
  const geometry = new THREE.PlaneGeometry(1,1,40,36);
  const positions = geometry.attributes.position;
  const colors = new THREE.BufferAttribute(new Float32Array(positions.count*3),3);
  const thread = new THREE.Color(light ? 0xe9bd74 : 0xb38553);
  const wool = new THREE.Color(light ? 0x163e78 : 0x811329);
  const tint = new THREE.Color();
  for (let i=0;i<positions.count;i++) {
    const u = positions.getX(i)*2, t = .5-positions.getY(i);
    const fold = Math.cos(9*u+1.6*t)*.009 + Math.cos(15*u-2*t)*.003;
    const tail = light ? .049*u*u : .094*(1-Math.abs(u))**3;
    const y = -.316*t + tail*t**4;
    positions.setXYZ(i,-u*(.068+.029*t)+.014*t**3,y,-.021-.072*t-.026*Math.sin(t*Math.PI)+fold);
    const trim = Math.abs(u)>.93 || t>.957 || (t>.878 && t<.898);
    tint.copy(trim ? thread : wool).multiplyScalar(.86-13*fold-.21*t);
    colors.setXYZ(i,tint.r,tint.g,tint.b);
  }
  geometry.setAttribute('color',colors);
  geometry.computeVertexNormals();
  return geometry;
}

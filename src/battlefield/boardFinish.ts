import * as THREE from 'three';

function surface(size: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  draw(canvas.getContext('2d')!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** One continuous walnut rail, with brass file/rank engravings on all sides. */
export function addFrame(scene: THREE.Scene) {
  const rail = surface(1536, ctx => {
    ctx.translate(768, 768);
    ctx.scale(1536 / 9, 1536 / 9);
    ctx.fillStyle = '#37251f';
    ctx.fillRect(-4.5, -4.5, 9, 9);
    for (let side = 0; side < 4; side++) {
      const strip = ctx.createLinearGradient(0, 4, 0, 4.5);
      for (const [stop, tone] of [
        [0, '#302321'], [.06, '#eacc85'], [.11, '#8e6436'], [.15, '#43302a'],
        [.53, '#634431'], [.82, '#39231d'], [.85, '#c69754'], [.91, '#f2d594'], [1, '#523321'],
      ] as const) strip.addColorStop(stop, tone);
      ctx.fillStyle = strip;
      ctx.fillRect(-4, 4, 8, .5);
      ctx.font = 'bold .208px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffe4a3';
      const labels = ['ABCDEFGH', '87654321', 'HGFEDCBA', '12345678'][side];
      for (let i = 0; i < 8; i++) {
        ctx.fillText(labels[i], i - 3.5, 4.255);
        ctx.fillRect(i - 3.31, 4.24, .62, .009);
      }
      ctx.save();
      ctx.translate(4.25, 4.25);
      ctx.strokeStyle = '#dbb573';
      ctx.lineWidth = .018;
      ctx.strokeRect(-.205, -.205, .41, .41);
      ctx.rotate(Math.PI / 4);
      ctx.strokeRect(-.132, -.132, .264, .264);
      ctx.fillRect(-.066, -.066, .132, .132);
      ctx.restore();
      ctx.rotate(Math.PI / 2);
    }
  });
  const base = new THREE.Mesh(new THREE.BoxGeometry(9, .53, 9),
    new THREE.MeshStandardMaterial({ color: 0x492f25 }));
  base.position.y = -.13;
  base.castShadow = true;
  const rim = new THREE.Mesh(new THREE.PlaneGeometry(9, 9),
    new THREE.MeshStandardMaterial({ map: rail, roughness: .55 }));
  rim.rotation.x = -Math.PI / 2;
  rim.position.y = .138;
  rim.receiveShadow = true;
  scene.add(base, rim);
}

export function stoneMaterial(light: boolean) {
  const map = surface(256, ctx => {
    const stone = ctx.createLinearGradient(0, 0, 180, 256);
    stone.addColorStop(0, light ? '#e6dfc7' : '#567875');
    stone.addColorStop(1, light ? '#c8c0a3' : '#395654');
    ctx.fillStyle = stone;
    ctx.fillRect(0, 0, 256, 256);
    let seed = 41;
    const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    for (let i = 0; i < 8500; i++) {
      ctx.fillStyle = i % 2 ? '#fff9db0c' : '#30251a0c';
      ctx.fillRect(random() * 256, random() * 256, 1 + random() * 5, 2);
    }
    ctx.strokeStyle = '#30251a44';
    ctx.lineWidth = 3;
    ctx.strokeRect(1, 1, 254, 254);
    ctx.strokeStyle = '#fff6db55';
    ctx.strokeRect(4, 4, 248, 248);
  });
  return new THREE.MeshStandardMaterial({ map, roughness: .68 });
}

export type Mark = 'selected' | 'move' | 'melee' | 'ranged' | 'hover';

export function markerMaterial(kind: Mark, focused: boolean) {
  const tint = { selected: '#ffcb52', move: '#72fadd', melee: '#ff7652', ranged: '#82cdff', hover: '#fff2bb' }[kind];
  const map = surface(256, ctx => {
    ctx.translate(128, 128);
    ctx.lineJoin = 'round';
    const ink = (width: number) => {
      ctx.strokeStyle = '#182621cc'; ctx.lineWidth = width + 6; ctx.stroke();
      ctx.strokeStyle = tint; ctx.lineWidth = width; ctx.stroke();
      if (focused) {
        ctx.strokeStyle = '#fffbea'; ctx.lineWidth = 3; ctx.stroke();
      }
    };
    if (kind !== 'hover') {
      const gradient = ctx.createRadialGradient(0, 0, 22, 0, 0, 155);
      gradient.addColorStop(0, tint + '18');
      gradient.addColorStop(1, tint + (focused || kind === 'selected' ? 'b8' : kind === 'move' ? '48' : '73'));
      ctx.fillStyle = gradient;
      ctx.fillRect(-126, -126, 252, 252);
    }
    if (kind === 'move' && !focused) ctx.globalAlpha = .68;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      const end = kind === 'move' && !focused ? -82 : -61;
      ctx.moveTo(-114, end); ctx.lineTo(-114, -114); ctx.lineTo(end, -114);
      ink(kind === 'selected' || focused ? 11 : 7);
      ctx.rotate(Math.PI / 2);
    }
    if (kind === 'move') {
      ctx.globalAlpha = 1;
      ctx.beginPath(); ctx.arc(0, 0, 33, 0, Math.PI * 2); ink(10);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#123b36'; ctx.fillRect(-12, -12, 24, 24);
      ctx.fillStyle = '#bffff0'; ctx.fillRect(-8, -8, 16, 16);
    } else if (kind === 'selected' || kind === 'ranged') {
      ctx.beginPath(); ctx.arc(0, 0, 89, 0, Math.PI * 2); ink(7);
      if (kind === 'ranged') for (let i = 0; i < 4; i++) {
        ctx.beginPath(); ctx.moveTo(64, 0); ctx.lineTo(112, 0); ink(9);
        ctx.rotate(Math.PI / 2);
      }
    } else if (kind === 'melee') {
      for (let i = 0; i < 4; i++) {
        ctx.beginPath(); ctx.moveTo(-35, 101); ctx.lineTo(0, 72); ctx.lineTo(35, 101); ink(11);
        ctx.rotate(Math.PI / 2);
      }
    }
  });
  return new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false });
}

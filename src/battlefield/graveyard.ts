import * as THREE from 'three';
import { createCharacter } from '../characters/characters3d';
import type { Game, Unit } from '../game/rpg';

// Separate scene branch: captured figures never participate in picking or HP tracking.
export function createGraveyard(scene: THREE.Scene, dispose: (object: THREE.Object3D) => void) {
  const trays = new THREE.Group();
  scene.add(trays);
  for (const side of [-1, 1]) {
    const layer = (width: number, depth: number, bottom: number, height: number, color: number) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth),
        new THREE.MeshStandardMaterial({ color }));
      mesh.position.set(side * 5.07, bottom + height / 2, 0);
      mesh.receiveShadow = true;
      trays.add(mesh);
    };
    layer(.9, 7.5, -.28, .36, 0x392c26);
    layer(.89, 7.49, .08, .035, 0xbf9756);
    layer(.83, 7.41, .115, .025, side < 0 ? 0x502e32 : 0x243849);
  }

  const figures = new Map<Unit, THREE.Group>();
  return (game: Game) => {
    const fallen = new Set<Unit>();
    for (const record of game.history) {
      for (const event of record.events) {
        if (event.type === 'defeat' && event.unit) fallen.add(event.unit);
      }
    }
    for (const [unit, model] of figures) {
      if (fallen.has(unit)) continue;
      trays.remove(model);
      dispose(model);
      figures.delete(unit);
    }
    const count = { white: 0, black: 0 };
    for (const unit of fallen) {
      let model = figures.get(unit);
      if (!model) {
        model = createCharacter(unit);
        model.scale.setScalar(.52);
        figures.set(unit, model);
        trays.add(model);
      }
      const side = unit.color === 'white' ? 1 : -1;
      const slot = count[unit.color]++;
      // Stagger the second file so helmets remain distinct at the default tilt.
      const file = Math.floor(slot / 8);
      model.position.set(side * (4.87 + file * .4), .14, side * (3.15 - (slot % 8) * .86 - file * .28));
      model.rotation.y = side * Math.PI / 2;
    }
  };
}

import { formatStat, STAT_SCALE } from '../game/rules';
import { Vector3, type Object3D, type PerspectiveCamera } from 'three';
import type { Unit } from '../game/rpg';
import './healthBars.css';

type Meter = {
  model: Object3D;
  unit: Unit;
  previousHp: number;
  element: HTMLDivElement;
  value: HTMLSpanElement;
  hp: number;
  priority: number;
  x: number;
  y: number;
  size: number;
  headX: number;
  headY: number;
  width: number;
  height: number;
  top: number;
  left: number;
};

/** Project the living miniatures, not the tile centres, so meters follow jumps and dragging. */
export function createHealthBars(host: HTMLElement, camera: PerspectiveCamera) {
  const layer = document.createElement('div');
  layer.className = 'health-layer';
  layer.setAttribute('aria-hidden', 'true');
  host.appendChild(layer);
  const meters: Meter[] = [];
  const placed: Meter[] = [];
  const point = new Vector3();
  const feedback: { element: HTMLDivElement; origin: Vector3; stage: number; shown: boolean }[] = [];

  function queueImpact(origin: Vector3, damage: number | undefined, stage = 1) {
    const element = document.createElement('div');
    element.className = damage === undefined ? 'battle-impact evade' : 'battle-impact';
    element.textContent = damage === undefined ? 'Evade' : `−${formatStat(damage)}`;
    element.hidden = true;
    layer.appendChild(element);
    feedback.push({ element, origin, stage, shown: false });
  }

  function track(model: Object3D, unit: Unit, previousHp = unit.hp) {
    const element = document.createElement('div');
    element.className = 'health-meter';
    element.hidden = true;
    const value = document.createElement('span');
    element.appendChild(value);
    layer.appendChild(element);
    meters.push({
      model, unit, previousHp, element, value, hp: -1, priority: -1,
      x: 0, y: 0, size: 0, headX: 0, headY: 0, width: 0, height: 0, top: 0, left: 0,
    });
  }

  function render(selected: string | null, hovered: string | null = null, impactState = { stage: 2, primaryTargetId: undefined as string | undefined }) {
    const width = host.clientWidth, height = host.clientHeight;
    for (const item of feedback) {
      if (item.shown || impactState.stage < item.stage) continue;
      point.copy(item.origin);
      point.y += 1.25;
      point.project(camera);
      item.element.style.left = `${(point.x + 1) * width / 2}px`;
      item.element.style.top = `${(1 - point.y) * height / 2}px`;
      item.shown = true;
      item.element.addEventListener('animationend', () => { item.element.remove(); }, { once: true });
      item.element.hidden = false;
    }
    for (const meter of meters) {
      const { unit, model, element } = meter;
      const hp = impactState.stage === 0 || (impactState.stage === 1 && unit.id !== impactState.primaryTargetId)
        ? meter.previousHp : unit.hp;
      if (hp !== meter.hp) {
        meter.hp = hp;
        const ratio = hp / unit.maxHp;
        meter.value.textContent = `${formatStat(hp)}/${formatStat(unit.maxHp)}`;
        element.style.setProperty('--health-fill', `${100 * ratio}%`);
        element.dataset.health = ratio <= .25 ? 'critical' : ratio <= .5 ? 'wounded' : 'healthy';
      }
      const square = model.userData.square;
      const priority = selected === square ? 3 : hovered === square ? 2 : hp < unit.maxHp ? 1 : 0;
      if (meter.priority !== priority) {
        meter.priority = priority;
        element.classList.toggle('is-focused', priority >= 2);
      }
      // The pieces group is at the world origin. Project a second anchor to
      // keep the back rank's meters away from faces in the rank in front.
      point.copy(model.position).applyMatrix4(camera.matrixWorldInverse);
      meter.size = height * camera.projectionMatrix.elements[5] / (-2 * point.z);
      point.applyMatrix4(camera.projectionMatrix);
      meter.x = Math.round((point.x + 1) * width / 2);
      meter.y = Math.round((1 - point.y) * height / 2);
      point.copy(model.position);
      point.y += 1.05;
      point.project(camera);
      meter.headX = (point.x + 1) * width / 2;
      meter.headY = (1 - point.y) * height / 2;
    }

    // At shallow angles and on small displays, preserve the inspected unit
    // first. Suppress a conflicting idle meter rather than stack nameplates.
    meters.sort((a, b) => b.priority - a.priority || b.size - a.size);
    placed.length = 0;
    for (const meter of meters) {
      const { element, x, y, size, priority } = meter;
      const detailed = priority >= 2 || (priority === 1 && size >= 42);
      const small = size < 45;
      const w = detailed ? (small ? 27 : 38) : Math.max(12, Math.min(42, Math.round(size * .54)));
      const h = detailed ? (small ? 12 : 16) : (small ? 4 : 6);
      const left = Math.round(x - w / 2);
      let top = Math.round(y + size * .2 - h / 2);
      let visible = meter.model.visible && meter.hp > 0 && size > 0 && left >= 0 && left + w <= width && y >= 0 && y <= height;
      if (visible) {
        for (const other of meters) {
          if (!other.hp || !other.model.visible || other === meter) continue;
          const radius = other.size * .16;
          if (Math.abs(other.headX - x) < radius + w / 2 && Math.abs(other.headY - top - h / 2) < radius + h / 2) {
            // On a phone the number would cover most of its own miniature
            // if moved up. Keep it anchored just below the feet instead.
            top = small && detailed ? Math.round(y + 1) : Math.round(y - size * .22 - h / 2);
            break;
          }
        }
        top = Math.min(height - h, Math.max(0, top));
        for (const other of placed) {
          if (left < other.left + other.width + 2 && left + w + 2 > other.left &&
              top < other.top + other.height + 2 && top + h + 2 > other.top) {
            visible = false;
            break;
          }
        }
      }
      if (element.hidden === visible) element.hidden = !visible;
      if (!visible) continue;
      if (meter.width !== w || meter.height !== h) {
        meter.width = w;
        meter.height = h;
        element.classList.toggle('is-detailed', detailed);
        element.classList.toggle('is-small', small);
        element.style.width = `${w}px`;
        element.style.setProperty('--health-steps', String(meter.unit.maxHp % STAT_SCALE === 0 && w >= meter.unit.maxHp / STAT_SCALE * 4 ? meter.unit.maxHp / STAT_SCALE : 1));
      }
      if (left !== meter.left || top !== meter.top) {
        meter.left = left;
        meter.top = top;
        element.style.transform = `translate(${left}px, ${top}px)`;
      }
      placed.push(meter);
    }
  }

  function clear() {
    feedback.length = 0;
    layer.replaceChildren();
    meters.length = placed.length = 0;
  }

  return { track, queueImpact, render, clear, dispose() { clear(); layer.remove(); } };
}

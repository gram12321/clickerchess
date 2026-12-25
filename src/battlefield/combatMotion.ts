import * as THREE from 'three';
import { animatePawn, miniatureLimbs } from '../characters/characters3d';
import type { Game, Unit } from '../game/rpg';

type Place = (unit: Unit, square: string) => THREE.Group;
type Track = (t: number, seconds: number) => void;
const ease = THREE.MathUtils.smoothstep;
const impact = .48;
const release = .24;
const pi = Math.PI;

/** Match the articulated guard's planted steps, or swing a miniature's limbs. */
function stride(model: THREE.Group, seconds: number, travel: number, distance: number) {
  if (animatePawn(model, seconds, travel, distance)) return;
  const steps = Math.ceil(distance / .48);
  const phase = pi * travel * steps;
  const swing = .52 * Math.sin(phase) * Math.sin(pi * travel);
  const { leftArm, rightArm, leftLeg, rightLeg } = miniatureLimbs(model);
  leftArm.rotation.x = rightLeg.rotation.x = swing;
  rightArm.rotation.x = leftLeg.rotation.x = -swing;
  model.position.y += .045 * Math.sin(phase) ** 2;
}

// Characters face -Z. Turn through the shorter arc, including for Black.
function turnAngle(direction: THREE.Vector3, rest: number) {
  const delta = Math.atan2(-direction.x, -direction.z) - rest;
  return Math.atan2(Math.sin(delta), Math.cos(delta));
}

function march(model: THREE.Group, from: THREE.Vector3, to: THREE.Vector3, unit: Unit, castle: boolean): Track {
  const rest = model.rotation.y;
  const turn = turnAngle(to.clone().sub(from), rest);
  const distance = from.distanceTo(to);
  return (t, seconds) => {
    const travel = ease(t, .11, .89);
    const lift = Math.sin(pi * travel);
    model.rotation.y = rest + turn * ease(Math.min(t, 1 - t), 0, .13);
    model.position.lerpVectors(from, to, travel);
    stride(model, seconds, travel, distance);
    if (unit.type === 'knight') model.position.y += 1.15 * lift;
    // Let King and Rook pass shoulder-to-shoulder rather than intersect.
    if (castle) model.position.z += (unit.type === 'king' ? .4 : -.4) * lift;
  };
}

function attack(model: THREE.Group, from: THREE.Vector3, to: THREE.Vector3, target: THREE.Vector3,
  ranged: boolean, knight: boolean, victory: boolean): Track {
  const direction = target.clone().sub(from).normalize();
  const rest = model.rotation.y;
  const turn = turnAngle(direction, rest);
  const staff = model.getObjectByName('Standard');
  const weapon = staff ?? miniatureLimbs(model).rightArm;
  // Stop within striking distance. An unsuccessful knight vault rebounds to
  // its source; only the engine's final position determines where it lands.
  const approach = ranged ? 0 : Math.max(0, from.distanceTo(target) - 1);
  const contact = from.clone().addScaledVector(direction, approach);
  const recovery = contact.distanceTo(to);
  const strike = ranged ? release : impact;
  const advance = victory ? .71 : .56;
  return (t, seconds) => {
    const close = ease(t, .07, .42);
    const settle = ease(t, advance, .94);
    const windup = ease(t, .04, strike - .09) - ease(t, strike - .09, strike);
    const thrust = ease(t, strike - .1, strike) - ease(t, strike, strike + .17);
    const face = ease(t, 0, .16) - ease(t, .83, 1);
    model.rotation.set(.11 * windup - .16 * thrust, rest + turn * face, .07 * windup, 'YXZ');
    if (t < advance) {
      model.position.lerpVectors(from, contact, close);
      stride(model, seconds, close, approach);
      if (knight) model.position.y += 1.1 * Math.sin(pi * close);
    } else {
      model.position.lerpVectors(contact, to, settle);
      stride(model, seconds, settle, recovery);
      if (knight && !victory) model.position.y += 1.1 * Math.sin(pi * settle);
    }
    model.position.addScaledVector(direction, (ranged ? .09 : .3) * thrust - .07 * windup);
    // The guard carries a vertical standard; other figures carry their
    // weapons on a simple right shoulder pivot.
    if (staff) weapon.rotation.x = .33 * windup - 1.17 * thrust;
    else weapon.rotation.x += (ranged ? 1.4 : 1.9) * windup + .65 * thrust;
  };
}

function react(model: THREE.Group, target: THREE.Vector3, direction: THREE.Vector3, evade: boolean, lethal: boolean): Track {
  const side = new THREE.Vector3(-direction.z, 0, direction.x);
  const rest = model.quaternion.clone();
  const tilt = new THREE.Quaternion();
  return (t) => {
    const dodge = ease(t, impact - .15, impact) - ease(t, impact + .05, .86);
    const recoil = ease(t, impact, impact + .075) - ease(t, impact + .075, .82);
    const fall = lethal ? ease(t, impact + .035, .76) : 0;
    const sink = lethal ? ease(t, .69, .88) : 0;
    model.position.copy(target);
    if (evade) {
      model.position.addScaledVector(side, .41 * dodge);
      model.position.y += .085 * dodge;
      tilt.setFromAxisAngle(direction, .25 * dodge);
    } else {
      model.position.addScaledVector(direction, .17 * recoil + .09 * fall);
      model.position.y += .055 * recoil - .27 * sink;
      tilt.setFromAxisAngle(side, -.22 * recoil - 1.5 * fall);
      model.scale.setScalar(1 - .9 * sink);
    }
    model.quaternion.copy(rest).premultiply(tilt);
  };
}

/** A tapered comet. Each bead follows the same arc at a small time offset. */
function bolt(effects: THREE.Group, from: THREE.Vector3, target: THREE.Vector3, evade: boolean): Track {
  const beads = Array.from({ length: 10 }, (_, i) => {
    const bead = new THREE.Mesh(new THREE.IcosahedronGeometry(.095 - .008 * i, 1),
      new THREE.MeshBasicMaterial({ color: i < 2 ? 0xfffbd7 : 0xffad39, transparent: true, depthWrite: false }));
    effects.add(bead);
    return bead;
  });
  return (t) => {
    beads.forEach((bead, index) => {
      const progress = (t - release - index * .007) / (impact - release);
      bead.visible = progress >= 0 && progress < (evade ? 1.35 : 1);
      if (!bead.visible) return;
      bead.position.lerpVectors(from, target, progress);
      bead.position.y += .83 + .28 * Math.sin(pi * progress);
      bead.material.opacity = (1 - index * .08) * (1 - ease(progress, 1, 1.35));
    });
  };
}

function sparks(effects: THREE.Group, target: THREE.Vector3, evade: boolean): Track {
  const sparks = Array.from({ length: 12 }, (_, i) => {
    const angle = 2 * pi * i / 12;
    const axis = new THREE.Vector3(Math.cos(angle), evade ? .09 : .72 * Math.sin(5 * angle), Math.sin(angle)).normalize();
    const spark = new THREE.Mesh(new THREE.OctahedronGeometry(1), new THREE.MeshBasicMaterial({
      color: evade ? 0x9fffff : i % 2 ? 0xffb03f : 0xfff9c5, transparent: true, depthWrite: false,
    }));
    spark.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis);
    spark.visible = false;
    effects.add(spark);
    return { spark, axis };
  });
  return (t) => {
    const progress = ease(t, impact, impact + .26);
    sparks.forEach(({ spark, axis }, i) => {
      spark.visible = t >= impact && progress < 1;
      if (!spark.visible) return;
      spark.position.copy(target).addScaledVector(axis, .17 + (.36 + .07 * (i % 3)) * progress);
      spark.position.y += .78 - .21 * progress ** 2;
      spark.scale.set(.026, .16 * (1 - progress), .026);
      spark.material.opacity = 1 - progress;
    });
  };
}

/** One scene-local timeline. All pieces are placed at the engine's resulting
 * squares; only their visual transforms change while the tracks are active. */
export function createCombatMotion(scene: THREE.Scene, pieces: THREE.Group, position: (square: string) => THREE.Vector3,
  disposeObject: (object: THREE.Object3D) => void) {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const tracks: Track[] = [];
  const active = new Set<THREE.Group>();
  const effects = new THREE.Group();
  scene.add(effects);
  let started = 0;
  let duration = 0;
  let pending = false;
  let impactTime = impact;
  let impactStage = 2;
  let primaryTargetId: string | undefined;
  let retaliationImpactTime: number | undefined;

  function finish() {
    for (const track of tracks) track(1, 0);
    tracks.length = 0;
    active.clear();
    pending = false;
    impactStage = 2;
    primaryTargetId = undefined;
    retaliationImpactTime = undefined;
    disposeObject(effects);
    effects.clear();
  }

  function play(previous: Game, game: Game, place: Place) {
    const models = new Map<string, THREE.Group>();
    for (const [square, unit] of Object.entries(game.board)) {
      if (unit) models.set(unit.id, place(unit, square));
    }
    if (reduced.matches || game.history.length !== previous.history.length + 1) return;
    const last = game.history.at(-1)!;
    const actor = previous.board[last.from]!;
    const from = position(last.from);
    const hit = last.events.find(event => event.type === 'damage' || event.type === 'evade');
    const defeat = last.events.find(event => event.type === 'defeat');
    const moved = last.events.filter(event => event.type === 'move');
    // Transient figures live outside the picking group, even on a kill where
    // attacker and defeated unit share the same logical destination.
    const transient = (unit: Unit, square: string) => {
      const model = place(unit, square);
      effects.add(model);
      return model;
    };
    if (last.events.some(event => event.type === 'promotion')) {
      const promoted = models.get(actor.id)!;
      const pawn = transient(actor, last.from);
      models.set(actor.id, pawn);
      tracks.push(t => {
        pawn.visible = t < .92;
        promoted.visible = !pawn.visible;
        promoted.scale.setScalar(.78 + .22 * ease(t, .92, 1));
      });
    }
    if (hit) {
      const target = position(hit.square);
      const evade = hit.type === 'evade';
      const ranged = last.kind === 'ranged';
      const retaliation = last.events.find(event => event.type === 'damage' && event.unit.id === actor.id);
      const defenderDefeated = defeat?.unit.id === hit.unit.id;
      const attackerDefeated = defeat?.unit.id === actor.id;
      primaryTargetId = hit.unit.id;
      impactStage = 0;
      const defender = defenderDefeated ? transient(hit.unit, hit.square) : models.get(hit.unit.id)!;
      const attacker = attackerDefeated ? transient(retaliation!.unit, last.from) : models.get(actor.id)!;
      const destination = moved.find(event => event.unit.id === actor.id)?.to ?? last.from;
      active.add(attacker);
      active.add(defender);
      if (retaliation) {
        const firstAttack = attack(attacker, from, from, target, false, actor.type === 'knight', false);
        const firstReaction = react(defender, target, target.clone().sub(from).normalize(), false, false);
        const firstSparks = sparks(effects, target, false);
        const counterAttack = attack(defender, target, target, from, false, hit.unit.type === 'knight', !!attackerDefeated);
        const counterReaction = react(attacker, from, from.clone().sub(target).normalize(), false, !!attackerDefeated);
        const counterSparks = sparks(effects, from, false);
        const retreat = !attackerDefeated && destination !== last.from
          ? march(attacker, from, position(destination), actor, false) : undefined;
        const firstEnd = .38;
        const counterEnd = .82;
        tracks.push((t, seconds) => {
          const firstProgress = Math.min(1, t / firstEnd);
          const counterProgress = Math.max(0, Math.min(1, (t - firstEnd) / (counterEnd - firstEnd)));
          firstAttack(firstProgress, seconds);
          firstReaction(firstProgress, seconds);
          firstSparks(firstProgress, seconds);
          if (t >= firstEnd) {
            counterAttack(counterProgress, seconds);
            counterReaction(counterProgress, seconds);
            counterSparks(counterProgress, seconds);
          }
          if (t >= counterEnd) retreat?.((t - counterEnd) / (1 - counterEnd), seconds);
        });
        duration = Math.min(3600, 2900 + 100 * from.distanceTo(target));
        retaliationImpactTime = firstEnd + (counterEnd - firstEnd) * impact;
      } else {
        tracks.push(attack(attacker, from, position(destination), target, ranged, actor.type === 'knight', !!defenderDefeated));
        tracks.push(react(defender, target, target.clone().sub(from).normalize(), evade, !!defenderDefeated));
        if (ranged) tracks.push(bolt(effects, from, target, evade));
        tracks.push(sparks(effects, target, evade));
        duration = ranged ? 950 : Math.min(1600, 1120 + 65 * from.distanceTo(target));
      }
      impactTime = retaliation ? .38 * impact : impact;
      pending = true;
    } else {
      for (const event of moved) {
        const model = models.get(event.unit.id)!;
        active.add(model);
        tracks.push(march(model, position(event.from), position(event.to), event.unit, last.kind === 'castle'));
      }
      duration = Math.min(1050, 490 + 120 * from.distanceTo(position(last.to)));
    }
    started = performance.now();
    for (const track of tracks) track(0, started / 1000);
  }

  function frame(time: number) {
    if (reduced.matches) return;
    if (tracks.length) {
      const t = Math.max(0, (time - started) / duration);
      if (retaliationImpactTime !== undefined && t >= retaliationImpactTime) impactStage = 2;
      else if (t >= impactTime) impactStage = 1;
      if (t >= impactTime) pending = false;
      if (t >= 1) finish();
      else for (const track of tracks) track(t, time / 1000);
    }
    for (const model of pieces.children) {
      if (model instanceof THREE.Group && !active.has(model)) animatePawn(model, time / 1000, null);
    }
  }

  const reset = () => {
    if (!reduced.matches) return;
    finish();
    for (const model of pieces.children) if (model instanceof THREE.Group) animatePawn(model, 0, 1);
  };
  reduced.addEventListener('change', reset);
  return { play, frame, finish, running: () => tracks.length > 0, impactPending: () => pending,
    impactState: () => ({ stage: impactStage, primaryTargetId }), dispose() {
    reduced.removeEventListener('change', reset);
    finish();
    scene.remove(effects);
  } };
}

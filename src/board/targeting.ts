import type { Action } from '../game/rpg';

export type ActionMode = 'auto' | 'move' | 'ranged';
export type Targets = ReadonlyMap<string, readonly Action[]>;

export function actionMark(kind: Action['kind']) {
  switch (kind) {
    case 'melee':
    case 'enPassant': return 'melee';
    case 'ranged': return 'ranged';
    case 'castle':
    case 'move': return 'move';
  }
}

function autoPriority(action: Action) {
  const mark = actionMark(action.kind);
  if (mark === 'melee') {
    const fileDistance = Math.abs(action.to.charCodeAt(0) - action.from.charCodeAt(0));
    const rankDistance = Math.abs(Number(action.to[1]) - Number(action.from[1]));
    const faceToFace = Math.max(fileDistance, rankDistance) === 1;
    return faceToFace ? 4 : 2;
  }
  return { ranged: 3, move: 1 }[mark];
}

/** Index one unit's legal actions for both input and previews. Auto prefers
 * ranged attacks, except for adjacent melee; equal priorities stay together
 * in rules order so promotion choices are never collapsed. */
export function groupTargets(actions: readonly Action[], mode: ActionMode): Targets {
  const targets = new Map<string, Action[]>();
  for (const action of actions) {
    const mark = actionMark(action.kind);
    if (mode === 'ranged' && mark !== 'ranged') continue;
    if (mode === 'move' && mark === 'ranged') continue;

    const choices = targets.get(action.to);
    if (!choices) {
      targets.set(action.to, [action]);
      continue;
    }
    if (mode === 'auto') {
      const current = autoPriority(choices[0]);
      const priority = autoPriority(action);
      if (priority < current) continue;
      if (priority > current) choices.length = 0;
    }
    choices.push(action);
  }
  return targets;
}
